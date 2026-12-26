import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuditMeeting, Prisma } from '@prisma/client';
import { kurumIciAdres } from '../common/kurum/kurum-kimligi';
import { tarihSaatYaz, tarihYaz } from '../common/tarih';
import { birimAlicilari, epostaEkle, metniOku, tekilAdresler } from '../eposta/kuyruk';
import { doldur, duzMetin } from '../eposta/sablonlar';
import { EKIP_ROLU } from './denetim-ekibi';
import { YAZI_METNI, yaziAlanlari } from './yazi-metni';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { gorulebilirDenetim } from './audit-access.util';
import { icerikDegisebilir } from './denetim-akisi';
import { DENETIM } from './denetim-durumu';
import { TOPLANTI_DURUMU, ToplantiDto, ToplantiGuncelleDto, YAZI_DURUMU, YaziDto, YaziGuncelleDto } from './dto/iletisim.dto';
import { calisabilir } from './program/program-akisi';

interface Alicilar { kime: string[]; bilgi: string[] }

/** Denetimin yazışmaları ve toplantıları. Denetimi göremeyen okuyamaz, denetimde görevli olmayan değiştiremez. */
@Injectable()
export class CommunicationService {
    constructor(private prisma: PrismaService, private auditLogService: AuditLogService) { }

    async yazilar(auditId: string, user: any) {
        const denetim = await this.denetim(auditId, user);
        const duzenlenebilir = this.gorevli(denetim, user) && this.yaziYazilir(denetim.status);
        const items = await this.prisma.auditCommunication.findMany({
            where: { auditId }, orderBy: { created_at: 'desc' }, include: { sentBy: { select: { id: true, displayName: true, title: true } } },
        });
        return { duzenlenebilir, items };
    }

    async yaziEkle(auditId: string, dto: YaziDto, user: any) {
        await this.yaziIcin(auditId, user);
        const status = dto.status || YAZI_DURUMU.TASLAK, alicilar = await this.yaziAlicilari(auditId, dto.type, status, dto.epostayla);
        const yazi = await this.prisma.$transaction(async tx => {
            const y = await tx.auditCommunication.create({ data: { auditId, type: dto.type, subject: dto.subject, content: dto.content, status, ...this.gonderim(status, user, alicilar) } });
            if (alicilar) await this.yaziyiYolla(tx, y, alicilar, user);
            return y;
        });
        await this.kaydet(auditId, status === YAZI_DURUMU.GONDERILDI ? 'Yazı gönderildi' : 'Yazı eklendi', `"${yazi.subject}"${this.kime(alicilar)}.`);
        return yazi;
    }

    async yaziGuncelle(auditId: string, id: string, dto: YaziGuncelleDto, user: any) {
        await this.yaziIcin(auditId, user);
        const onceki = await this.prisma.auditCommunication.findFirst({ where: { id, auditId } });
        if (!onceki) throw new NotFoundException('Yazı bulunamadı.');
        const status = dto.status || undefined, alicilar = await this.yaziAlicilari(auditId, dto.type ?? onceki.type, status, dto.epostayla);
        const yazi = await this.prisma.$transaction(async tx => {
            // Koşul tek sorguda denetlenir: bu sırada gönderilen yazı değişmez.
            const { count } = await tx.auditCommunication.updateMany({
                where: { id, auditId, status: YAZI_DURUMU.TASLAK },
                data: { type: dto.type, subject: dto.subject, content: dto.content, status, ...this.gonderim(status, user, alicilar) },
            });
            if (!count) await this.yaziDegismez(auditId, id, 'değiştirilemez');
            const y = await tx.auditCommunication.findUniqueOrThrow({ where: { id } });
            if (alicilar) await this.yaziyiYolla(tx, y, alicilar, user);
            return y;
        });
        await this.kaydet(auditId, status === YAZI_DURUMU.GONDERILDI ? 'Yazı gönderildi' : 'Yazı güncellendi', `"${yazi.subject}"${this.kime(alicilar)}.`);
        return yazi;
    }

    async yaziSil(auditId: string, id: string, user: any) {
        await this.yaziIcin(auditId, user);
        const yazi = await this.prisma.auditCommunication.findFirst({ where: { id, auditId } });
        const { count } = await this.prisma.auditCommunication.deleteMany({ where: { id, auditId, status: YAZI_DURUMU.TASLAK } });
        if (!yazi || !count) await this.yaziDegismez(auditId, id, 'silinemez');
        await this.kaydet(auditId, 'Yazı silindi', `"${yazi!.subject}" taslağı silindi.`);
        return { silinen: 1 };
    }

    /** Yanlışlıkla gönderildi işaretlenen yazı gerekçeyle taslağa döner; yazının önceki hali işlem kayıtlarında durur. */
    async yaziGeriCek(auditId: string, id: string, gerekce: string, user: any) {
        await this.yaziIcin(auditId, user);
        const { count } = await this.prisma.auditCommunication.updateMany({ where: { id, auditId, status: YAZI_DURUMU.GONDERILDI }, data: { status: YAZI_DURUMU.TASLAK, sentById: null, sentAt: null, alicilar: null } });
        const yazi = await this.prisma.auditCommunication.findFirst({ where: { id, auditId } });
        if (!yazi) throw new NotFoundException('Yazı bulunamadı.');
        if (!count) throw new BadRequestException('Yalnızca gönderilmiş yazı geri çekilebilir.');
        await this.kaydet(auditId, 'Yazı geri çekildi', `"${yazi.subject}" taslağa alındı. Gerekçe: ${gerekce}`);
        return yazi;
    }

    async toplantilar(auditId: string, user: any) {
        const denetim = await this.denetim(auditId, user);
        const duzenlenebilir = this.gorevli(denetim, user) && icerikDegisebilir(denetim.status);
        const [items, ekip, birim] = await Promise.all([
            this.prisma.auditMeeting.findMany({ where: { auditId }, orderBy: { meetingDate: 'desc' } }),
            duzenlenebilir ? this.ekipAdresleri(auditId) : [], duzenlenebilir ? birimAlicilari(this.prisma, denetim.department) : null,
        ]);
        return { duzenlenebilir, items: items.map(({ davetliler, ...t }) => ({ ...t, davetliler: davetliler ? JSON.parse(davetliler) : [] })), onerilenDavetliler: tekilAdresler([...ekip, ...(birim?.kime ?? [])]), eksik: birim?.eksik ?? null };
    }

    async toplantiEkle(auditId: string, dto: ToplantiDto, user: any) {
        await this.toplantiIcin(auditId, user);
        this.toplantiDenetle(dto);
        const davetliler = this.davetlileriDenetle(dto.davetliler, dto.status, dto.meetingDate);
        const toplanti = await this.prisma.$transaction(async tx => this.davetEt(tx, null, await tx.auditMeeting.create({ data: { auditId, ...this.toplantiAlanlari(dto), type: dto.type } }), davetliler, user));
        await this.kaydet(auditId, 'Toplantı eklendi', `"${toplanti.title}" (${toplanti.status}).${davetliler?.length ? ` Davet: ${davetliler.join(', ')}.` : ''}`);
        return toplanti;
    }

    async toplantiGuncelle(auditId: string, id: string, dto: ToplantiGuncelleDto, user: any) {
        await this.toplantiIcin(auditId, user);
        const onceki = await this.toplanti(auditId, id);
        this.toplantiDenetle({ meetingDate: onceki.meetingDate, status: onceki.status, minutes: onceki.minutes, ...dto });
        const davetliler = this.davetlileriDenetle(dto.davetliler, dto.status ?? onceki.status, dto.meetingDate ?? onceki.meetingDate);
        const toplanti = await this.prisma.$transaction(async tx => this.davetEt(tx, onceki, await tx.auditMeeting.update({ where: { id }, data: { ...this.toplantiAlanlari(dto), type: dto.type } }), davetliler, user));
        await this.kaydet(auditId, 'Toplantı güncellendi', `"${toplanti.title}" (${toplanti.status}).${toplanti.davetSira > onceki.davetSira ? ' Katılımcılara güncel davet gönderildi.' : ''}`);
        return toplanti;
    }

    async toplantiSil(auditId: string, id: string, user: any) {
        await this.toplantiIcin(auditId, user);
        const toplanti = await this.toplanti(auditId, id);
        if (toplanti.status === TOPLANTI_DURUMU.GERCEKLESTI) throw new BadRequestException('Gerçekleşen toplantı silinemez. Yanlışlık varsa kaydı düzeltin.');
        await this.prisma.$transaction(async tx => { await this.davetEt(tx, toplanti, { ...toplanti, status: TOPLANTI_DURUMU.IPTAL }, undefined, user, true); await tx.auditMeeting.delete({ where: { id } }); });
        await this.kaydet(auditId, 'Toplantı silindi', `"${toplanti.title}" silindi.`);
        return { silinen: 1 };
    }

    // ---- Ortak ----

    private async denetim(id: string, user: any) {
        const denetim = await this.prisma.audit.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] },
            select: { id: true, status: true, department: true, creatorId: true, supervisorId: true, teamMembers: { where: { aktif: true }, select: { userId: true } } },
        });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        return denetim;
    }

    private gorevli(d: { creatorId: string | null; supervisorId: string | null; teamMembers: Array<{ userId: string }> }, user: any) {
        const idler = [d.creatorId, d.supervisorId, ...d.teamMembers.map(u => u.userId)].filter((x): x is string => Boolean(x));
        return calisabilir({ gorevliler: idler }, user);
    }

    /** Sonuç raporu yazısı denetim tamamlandıktan sonra yazılır; iptal edilen denetimde yazışma yapılmaz. */
    private yaziYazilir = (durum: string) => durum !== DENETIM.IPTAL;

    private async gorevliOlmali(auditId: string, user: any) {
        const denetim = await this.denetim(auditId, user);
        if (!this.gorevli(denetim, user)) throw new BadRequestException('Yazışma ve toplantıları yalnızca denetimde görevli olanlar değiştirebilir.');
        return denetim;
    }

    private async yaziIcin(auditId: string, user: any) {
        const denetim = await this.gorevliOlmali(auditId, user);
        if (!this.yaziYazilir(denetim.status)) throw new BadRequestException('İptal edilen denetimde yazışma yapılamaz.');
    }

    private async toplantiIcin(auditId: string, user: any) {
        const denetim = await this.gorevliOlmali(auditId, user);
        if (!icerikDegisebilir(denetim.status)) throw new BadRequestException(`Toplantı kayıtları değiştirilemez. Denetimin durumu: ${denetim.status}.`);
    }

    private async yaziDegismez(auditId: string, id: string, ne: string): Promise<never> {
        if (await this.prisma.auditCommunication.count({ where: { id, auditId } })) throw new BadRequestException(`Gönderilmiş yazı ${ne}.`);
        throw new NotFoundException('Yazı bulunamadı.');
    }

    private async toplanti(auditId: string, id: string) {
        const toplanti = await this.prisma.auditMeeting.findFirst({ where: { id, auditId } });
        if (!toplanti) throw new NotFoundException('Toplantı bulunamadı.');
        return toplanti;
    }

    private toplantiDenetle(t: { meetingDate?: string | Date | null; status?: string; minutes?: string | null }) {
        if (t.status !== TOPLANTI_DURUMU.GERCEKLESTI) return;
        if (t.meetingDate && new Date(t.meetingDate).getTime() > Date.now()) throw new BadRequestException('İleri tarihli toplantı gerçekleşmiş olarak kaydedilemez.');
        if (!t.minutes?.trim()) throw new BadRequestException('Gerçekleşen toplantı için görüşülenleri ve kararları yazın.');
    }

    private toplantiAlanlari(dto: ToplantiGuncelleDto) {
        const { title, meetingDate, dakika, location, agenda, minutes, attendees, status } = dto;
        return { dakika, title, meetingDate: meetingDate ? new Date(meetingDate) : undefined, location, agenda, minutes, attendees, status };
    }

    private gonderim = (durum: string | undefined, user: any, alicilar: Alicilar | null) => (durum === YAZI_DURUMU.GONDERILDI ? { sentById: user.id as string, sentAt: new Date(), alicilar: alicilar && JSON.stringify(alicilar) } : {});

    // ---- E-posta ----

    /** Türün hazır metni, denetimin bilgileriyle doldurulmuş olarak */
    async yaziTaslagi(auditId: string, tur: string, user: any) {
        await this.yaziIcin(auditId, user);
        const { kod, alici } = YAZI_METNI[tur], alicilar = await this.alicilar(auditId, alici);
        const [sablon, d] = await Promise.all([
            metniOku(this.prisma, kod), this.prisma.audit.findUniqueOrThrow({ where: { id: auditId }, include: { teamMembers: { where: { aktif: true, rol: { not: EKIP_ROLU.GOZETIM } }, include: { user: true }, orderBy: { rol: 'asc' } } } }),
        ]);
        const baslangic = d.plannedStartDate ?? (d.startDate || null), bitis = d.plannedEndDate ?? d.endDate, gun = (t: Date | string | null) => (t ? tarihYaz(new Date(t)) : '');
        const alanlar = yaziAlanlari({ ...d, birim: d.department ?? 'İlgili Birim', baslangic, bitis, donem: d.period?.trim() || [gun(baslangic), gun(bitis)].filter(Boolean).join(' - '), ekip: d.teamMembers.map(u => ({ ad: u.user.displayName, unvan: u.user.title })) });
        return { konu: doldur(sablon.konu, alanlar).replace(/^[\s-]+/, ''), metin: duzMetin(sablon.metin, alanlar), ...alicilar };
    }

    private async ekipAdresleri(auditId: string) {
        const uyeler = await this.prisma.auditTeamMember.findMany({ where: { auditId, aktif: true, user: { isActive: true, isDeleted: false } }, include: { user: { select: { email: true } } } });
        return tekilAdresler(uyeler.map(u => u.user.email)).filter(kurumIciAdres);
    }

    private async alicilar(auditId: string, alici: 'EKIP' | 'BIRIM') {
        if (alici === 'BIRIM') return birimAlicilari(this.prisma, (await this.prisma.audit.findUniqueOrThrow({ where: { id: auditId }, select: { department: true } })).department);
        const kime = await this.ekipAdresleri(auditId);
        return { kime, bilgi: [], eksik: kime.length ? null : 'Ekipte e-posta adresi kayıtlı kimse yok.' };
    }

    /** Yazı gönderilirken adresler belirlenir; adres yoksa yazı taslakta kalır. */
    private async yaziAlicilari(auditId: string, tur: string, durum: string | null | undefined, epostayla: boolean | undefined): Promise<Alicilar | null> {
        if (durum !== YAZI_DURUMU.GONDERILDI || !epostayla) return null;
        const { eksik, ...alicilar } = await this.alicilar(auditId, YAZI_METNI[tur].alici);
        if (eksik) throw new BadRequestException(`E-posta gönderilemez. ${eksik}`);
        return alicilar;
    }

    private yaziyiYolla(tx: Prisma.TransactionClient, y: { id: string; auditId: string; type: string; subject: string; content: string }, alicilar: Alicilar, user: any) {
        const { kod, alici } = YAZI_METNI[y.type];
        return epostaEkle(tx, kod, { ...alicilar, yazi: { konu: y.subject, metin: y.content }, yol: alici === 'EKIP' ? `/audit/audits/${y.auditId}` : '/portal', gonderenId: user.id, hedef: { tur: 'Audit', id: y.auditId } });
    }

    private kime = (a: Alicilar | null) => (a ? `. Kime: ${[...a.kime, ...a.bilgi].join(', ')}` : '');

    private davetlileriDenetle(davetliler: string[] | undefined, durum: string, tarih: string | Date | null): string[] | undefined {
        if (!davetliler || durum !== TOPLANTI_DURUMU.PLANLANDI) return undefined;
        const liste = tekilAdresler(davetliler), disarida = liste.find(a => !kurumIciAdres(a));
        if (disarida) throw new BadRequestException(`${disarida} kurumun e-posta uzantılarından birinde değil. Davet yalnızca kurum içine gönderilir.`);
        if (liste.length && (!tarih || new Date(tarih).getTime() < Date.now())) throw new BadRequestException('Tarihi geçmiş toplantıya davet gönderilemez. Tarihi değiştirin ya da davetlileri çıkarın.');
        return liste;
    }

    /**
     * Toplantının takvim davetini güncel tutar: ilk davet, değişen tarih ya da yer, çıkarılan kişi ve iptal.
     * Davetle ilgisi olmayan değişiklikte (örneğin görüşülenler yazılınca) e-posta gönderilmez.
     */
    private async davetEt(tx: Prisma.TransactionClient, onceki: AuditMeeting | null, t: AuditMeeting, istenen: string[] | undefined, user: any, siliniyor = false) {
        const eski: string[] = onceki?.davetliler ? JSON.parse(onceki.davetliler) : [], yeni = istenen ?? eski, iptal = t.status === TOPLANTI_DURUMU.IPTAL;
        if (!t.meetingDate || t.status === TOPLANTI_DURUMU.GERCEKLESTI || (!eski.length && !yeni.length)) return t;
        const alan = (m: AuditMeeting) => JSON.stringify([m.title, m.meetingDate, m.dakika, m.location, m.agenda, m.status]);
        const degisti = !onceki || alan(onceki) !== alan(t), iptaldeydi = onceki?.status === TOPLANTI_DURUMU.IPTAL;
        const cikan = iptal ? (iptaldeydi ? [] : eski) : iptaldeydi ? [] : eski.filter(a => !yeni.includes(a)), gidecek = iptal ? [] : degisti ? yeni : yeni.filter(a => !eski.includes(a));
        if (!cikan.length && !gidecek.length) return t;
        const denetim = await tx.audit.findUniqueOrThrow({ where: { id: t.auditId }, select: { title: true, department: true } }), davetSira = t.davetSira + 1;
        const yolla = (kime: string[], iptalMi: boolean) => kime.length && epostaEkle(tx, iptalMi ? 'TOPLANTI_IPTALI' : 'TOPLANTI_DAVETI', {
            kime, gonderenId: user.id, hedef: { tur: 'Audit', id: t.auditId },
            alanlar: { Toplantı: t.title, Denetim: denetim.title, Birim: denetim.department, Tarih: tarihSaatYaz(t.meetingDate!), Yer: t.location, Gündem: t.agenda, Düzenleyen: user.displayName || user.username },
            takvim: { uid: `${t.id}@pharos`, sira: davetSira, iptal: iptalMi, baslik: `${t.title}: ${denetim.title}`, baslangic: t.meetingDate!.toISOString(), dakika: t.dakika, yer: t.location, aciklama: t.agenda, duzenleyen: user.displayName || user.username },
        });
        await yolla(cikan, true);
        await yolla(gidecek, false);
        return siliniyor ? t : tx.auditMeeting.update({ where: { id: t.id }, data: { davetSira, davetliler: JSON.stringify(yeni), davetTarihi: new Date() } });
    }

    private kaydet(auditId: string, action: string, details: string) {
        return this.auditLogService.createLog({ action, details, targetType: 'Audit', targetId: auditId });
    }
}
