import { Injectable, Logger } from '@nestjs/common';
import type { Finding } from '@prisma/client';
import { bitmemis } from '../common/aksiyon';
import { GecikmeKademesi, getActiveGovernanceConfig } from '../common/governance-config.types';
import { gunAnahtari, isGunuSayisi, kalanGun } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { bildir } from '../common/notification/bildir';
import { NotificationService } from '../common/notification/notification.service';
import { birimiYanitlayanlar } from '../common/birim-yanit';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { tarihYaz } from '../common/tarih';
import { birimAlicilari, epostaEkle } from '../eposta/kuyruk';
import type { Tablo } from '../eposta/sablonlar';
import { BULGU, SONUCLANMIS, TERMIN_IZLENEN } from './finding-workflow';
import { TALEP_SURUYOR } from '../risk-kabulu/risk-kabulu-akisi';
import { FindingWorkflowService } from './finding-workflow.service';

/** Bulgunun izlenen bir termini; açık aksiyonların terminleri bulgununkinden ayrı izlenir. */
interface Izlenen { bulgu: Pick<Finding, 'id' | 'code' | 'title' | 'department' | 'assignedUserId'>; termin: Date; konu: string; kalan: number }

/** Termin için zamanı gelen hatırlatma ve üst kademe adımları. Kaçırılan gün ertesi iş günü tamamlanır, eski adımlar ayrı ayrı gönderilmez. */
export function gelenAdimlar(kalan: number, once: number[], sonra: number[], kademeler: GecikmeKademesi[]): { hatirlatma: string[]; kademe: (GecikmeKademesi & { adim: string })[] } {
    return {
        hatirlatma: kalan >= 0 ? once.filter(g => kalan <= g).map(g => `ONCE:${g}`) : sonra.filter(g => -kalan >= g).map(g => `SONRA:${g}`),
        kademe: kademeler.filter(k => -kalan >= k.gun).map(k => ({ ...k, adim: `${k.alici}:${k.birimId ?? ''}` })),
    };
}

const YANIT = 'Birimin yanıtı bekleniyor';
/** Sırası birimde olan durumlar */
const YANIT_BEKLEYEN: string[] = [BULGU.TEBLIG_EDILDI, BULGU.REVIZYON];
const sure = (kalan: number) => (kalan > 0 ? `${kalan} gün kaldı` : kalan === 0 ? 'Bugün' : `${-kalan} gün geçti`);
const no = (b: Izlenen['bulgu']) => b.code ?? b.title;
const tablo = (liste: Izlenen[]): Tablo => ({ basliklar: ['Bulgu No', 'Konu', 'Son Tarih', 'Durum'], satirlar: [...liste].sort((a, b) => a.kalan - b.kalan).map(i => [i.bulgu.code ?? '-', i.konu, tarihYaz(i.termin), sure(i.kalan)]) });
const grupla = <T>(liste: T[], anahtar: (x: T) => string) => liste.reduce((m, x) => m.set(anahtar(x), [...(m.get(anahtar(x)) ?? []), x]), new Map<string, T[]>());

/** Bulgu terminlerinin izlenmesi: geciken bulgunun durumu, birime hatırlatma ve gecikmenin üst kademelere bildirilmesi. Günler Denetim Kuralları'ndadır. */
@Injectable()
export class BulguTakibiService {
    private readonly logger = new Logger(BulguTakibiService.name);

    constructor(private prisma: PrismaService, private akis: FindingWorkflowService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    @ZamanlanmisGorev('0 8 * * *', 'Bulgu termin takibi')
    async izle(bugun = new Date()) {
        await this.gecikenleriIsaretle(bugun);
        // Tatilde e-posta gönderilmez; o günlerin hatırlatması ilk iş gününde gider.
        if (isGunuSayisi(bugun, bugun)) await this.hatirlat(bugun);
    }

    private async gecikenleriIsaretle(bugun: Date) {
        const adaylar = await this.prisma.finding.findMany({ where: { status: { in: TERMIN_IZLENEN }, isDeleted: false, dueDate: { lt: bugun } }, select: { id: true, dueDate: true } });
        for (const f of adaylar) {
            if (kalanGun(f.dueDate!, bugun) >= 0) continue;
            await this.akis.kendiliginden(f.id, TERMIN_IZLENEN, BULGU.TARIHI_GECMIS, `Termin tarihi (${tarihYaz(f.dueDate!)}) geçtiği için bulgu "${BULGU.TARIHI_GECMIS}" durumuna alındı.`);
        }
    }

    private async izlenenler(bugun: Date): Promise<Izlenen[]> {
        const bulgular = await this.prisma.finding.findMany({
            where: { isDeleted: false, notificationDate: { not: null }, department: { not: null }, status: { notIn: [...SONUCLANMIS, BULGU.SILME_ONAYINDA] } },
            include: { findingActions: { where: bitmemis() } },
        });
        // Risk kabulü istenen bulguda sıra birimde değildir, yanıt beklenmez.
        const talepli = new Set((await this.prisma.riskKabulu.findMany({ where: { kaynak: 'TEFTIS', durum: { in: TALEP_SURUYOR } }, select: { kayitId: true } })).map(k => k.kayitId));
        return bulgular.flatMap(bulgu => {
            const gunler = new Map<string, Izlenen>();
            const ekle = (termin: Date, konu: string) => { const g = gunAnahtari(termin); if (!gunler.has(g)) gunler.set(g, { bulgu, termin, konu, kalan: kalanGun(termin, bugun) }); };
            if (bulgu.yanitSonTarihi && YANIT_BEKLEYEN.includes(bulgu.status) && !talepli.has(bulgu.id)) ekle(bulgu.yanitSonTarihi, YANIT);
            if (bulgu.dueDate) ekle(bulgu.dueDate, bulgu.title);
            for (const a of bulgu.findingActions) ekle(a.terminTarihi, a.aksiyonTanimi);
            return [...gunler.values()];
        });
    }

    private async hatirlat(bugun: Date) {
        const { reminderDaysBefore, overdueReminderDays, escalations } = getActiveGovernanceConfig().findingPolicy;
        const liste = await this.izlenenler(bugun), yapilan = new Set((await this.prisma.bulguHatirlatmasi.findMany()).map(h => `${h.bulguId}|${gunAnahtari(h.termin)}|${h.adim}`));
        const hatirlatilacak: (Izlenen & { adimlar: string[] })[] = [], kademeli: (Izlenen & { kademe: GecikmeKademesi & { adim: string } })[] = [];
        for (const i of liste) {
            const yeni = (adim: string) => !yapilan.has(`${i.bulgu.id}|${gunAnahtari(i.termin)}|${adim}`), { hatirlatma, kademe } = gelenAdimlar(i.kalan, reminderDaysBefore, overdueReminderDays, escalations);
            const adimlar = hatirlatma.filter(yeni);
            if (adimlar.length) hatirlatilacak.push({ ...i, adimlar });
            for (const k of kademe) if (yeni(k.adim)) kademeli.push({ ...i, kademe: k });
        }
        for (const [birim, kayitlar] of grupla(hatirlatilacak, i => i.bulgu.department!)) {
            await this.dene(`${birim} hatırlatması`, async () => { await this.birimeHatirlat(birim, kayitlar); await this.isaretle(kayitlar.flatMap(k => k.adimlar.map(adim => ({ ...k, adim })))); });
        }
        for (const [, kayitlar] of grupla(kademeli, i => `${i.bulgu.department}|${i.kademe.adim}`)) {
            await this.dene('Üst kademe bildirimi', async () => { await this.ustKademeye(kayitlar[0].bulgu.department!, kayitlar[0].kademe, kayitlar); await this.isaretle(kayitlar.map(k => ({ ...k, adim: k.kademe.adim }))); });
        }
    }

    private async birimeHatirlat(birim: string, liste: Izlenen[]) {
        const tek = new Set(liste.map(i => i.bulgu.id)).size === 1 ? liste[0].bulgu : null, yol = tek ? `/portal/TEFTIS/${tek.id}` : '/portal', geciken = liste.filter(i => i.kalan < 0).length;
        const alicilar = await birimAlicilari(this.prisma, birim), kisiler = await birimiYanitlayanlar(this.prisma, 'AUDIT:UNIT_RESPOND', birim);
        const gitti = await epostaEkle(this.prisma, 'BULGU_HATIRLATMA', { ...alicilar, yol, alanlar: { Birim: birim, Kayıtlar: tablo(liste) } });
        await bildir(this.prisma, kisiler, {
            title: liste.every(i => i.konu === YANIT) ? (geciken ? 'Bulgu yanıtı gecikti' : 'Bulgu yanıtınız bekleniyor') : geciken ? 'Bulgu termini geçti' : 'Bulgu termini yaklaşıyor', type: 'warning', category: 'Bulgu', link: yol, epostasiz: gitti,
            description: liste.slice(0, 3).map(i => `${no(i.bulgu)}: ${sure(i.kalan)}`).join(', ') + (liste.length > 3 ? ` ve ${liste.length - 3} kayıt daha` : ''),
        });
        await this.kaydet(liste, 'Bulgu hatırlatması gönderildi', `${birim} birimine hatırlatıldı`);
    }

    private async ustKademeye(birim: string, k: GecikmeKademesi, liste: Izlenen[]) {
        if (k.alici === 'TEFTIS') {
            await this.bildirimler.notifyByPermission('AUDIT:FINDING_APPROVE', {
                title: `${birim}: geciken bulgu`, type: 'warning', category: 'Bulgu', link: liste.length === 1 ? `/audit/findings/${liste[0].bulgu.id}` : '/audit/action-center',
                description: liste.slice(0, 5).map(i => `${no(i.bulgu)} (${sure(i.kalan)})`).join(', ') + (liste.length > 5 ? ` ve ${liste.length - 5} kayıt daha` : ''),
            });
            return this.kaydet(liste, 'Gecikme üst kademeye bildirildi', 'Teftiş Kurulu yönetimine bildirildi');
        }
        const kart = k.alici === 'UST_BIRIM' ? await this.adresliUstBirim(birim) : await this.prisma.orgUnit.findUnique({ where: { id: k.birimId ?? '' } });
        const alicilar = await birimAlicilari(this.prisma, kart?.name), gitti = await epostaEkle(this.prisma, 'BULGU_GECIKME', { ...alicilar, alanlar: { Birim: birim, Kayıtlar: tablo(liste) } });
        if (gitti) return this.kaydet(liste, 'Gecikme üst kademeye bildirildi', `${kart!.name} bilgilendirildi`);
        // Bildirim sessizce kaybolmaz: neden gitmediğini Teftiş Kurulu öğrenir.
        await this.bildirimler.notifyByPermission('AUDIT:FINDING_APPROVE', {
            title: 'Gecikme üst kademeye bildirilemedi', type: 'warning', category: 'Bulgu', link: `/audit/findings/${liste[0].bulgu.id}`,
            description: kart ? `${birim}, ${liste.map(i => no(i.bulgu)).join(', ')}. ${alicilar.eksik ?? 'Bu e-posta Ayarlar ekranından kapatılmış.'}` : `${birim} biriminin bağlı olduğu birim organizasyon yapısında tanımlı değil.`,
        });
        return this.kaydet(liste, 'Gecikme üst kademeye bildirilemedi', kart ? alicilar.eksik ?? 'E-posta metni kapalı' : 'Üst birim tanımlı değil');
    }

    /** Bir üst birim. Kadrosu boşsa ve adresi yoksa onun üstüne bakılır, hiçbirinde adres yoksa ilk üst birim döner. */
    private async adresliUstBirim(birim: string) {
        const ustu = async (nerede: { name: string } | { id: string }) => (await this.prisma.orgUnit.findUnique({ where: nerede, include: { parent: true } }))?.parent ?? null;
        const ilk = await ustu({ name: birim }), bakilan = new Set<string>();
        for (let b = ilk; b && !bakilan.has(b.id); b = await ustu({ id: b.id })) {
            if (!(await birimAlicilari(this.prisma, b.name)).eksik) return b;
            bakilan.add(b.id);
        }
        return ilk;
    }

    private async kaydet(liste: Izlenen[], action: string, ayrinti: string) {
        for (const i of liste) await this.kayitlar.createLog({ action, details: `${ayrinti}. Son tarih: ${tarihYaz(i.termin)}, ${sure(i.kalan).toLocaleLowerCase('tr-TR')}.`, targetType: 'Finding', targetId: i.bulgu.id });
    }

    private async isaretle(liste: (Izlenen & { adim: string })[]) {
        for (const { bulgu, termin, adim } of liste) await this.prisma.bulguHatirlatmasi.upsert({ where: { bulguId_termin_adim: { bulguId: bulgu.id, termin, adim } }, create: { bulguId: bulgu.id, termin, adim }, update: {} });
    }

    /** Bir birimdeki sorun ötekilerin hatırlatmasını engellemez; başarısız olan ertesi gün yeniden denenir. */
    private async dene(ne: string, is: () => Promise<unknown>) {
        try { await is(); } catch (hata) { this.logger.error(`${ne} gönderilemedi.`, hata instanceof Error ? hata.stack : undefined); }
    }

    @ZamanlanmisGorev('5 8 * * *', 'Kalite güvence takibi')
    async kaliteyiHatirlat(bugun = new Date()) {
        const [degerlendirmeler, aksiyonlar] = await Promise.all([this.prisma.qualityAssessment.findMany({ where: { nextDueDate: { gte: bugun } } }), this.prisma.qualityAction.findMany({ where: { status: 'Açık' } })]);
        const gonder = (title: string, description: string) => this.bildirimler.notifyByPermission('AUDIT:QUALITY_MANAGE', { title, description, type: 'warning', category: 'Kalite', link: '/audit/quality' });
        for (const d of degerlendirmeler) if ([30, 15, 7].includes(kalanGun(d.nextDueDate!, bugun))) await gonder('Kalite değerlendirmesi yaklaşıyor', `${tarihYaz(d.nextDueDate)}, ${sure(kalanGun(d.nextDueDate!, bugun))}.`);
        for (const a of aksiyonlar) if (a.dueDate && [5, 1, -1].includes(kalanGun(new Date(a.dueDate), bugun))) await gonder('Kalite aksiyonunun termini', `${a.title}. ${sure(kalanGun(new Date(a.dueDate), bugun))}.`);
    }
}
