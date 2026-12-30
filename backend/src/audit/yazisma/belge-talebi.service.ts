import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { BelgeTalebi, Prisma } from '@prisma/client';
import * as fs from 'fs';
import { birimiYanitlayanlar, yanitBirimiDenetle, yanitVerenBirimler } from '../../common/birim-yanit';
import { validateUploadedFileSecurity } from '../../common/file-security.validator';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { gunAnahtari, isGunuSayisi, kalanGun } from '../../common/is-gunu';
import { KANIT_UZANTILARI, KanitService } from '../../common/kanit/kanit.service';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { bildir } from '../../common/notification/bildir';
import { PrismaService } from '../../common/prisma.service';
import { ZamanlanmisGorev } from '../../common/request-context';
import { tarihYaz } from '../../common/tarih';
import { yuklenenDosyaAdi } from '../../common/yuklenen-dosya';
import type { Tablo } from '../../eposta/sablonlar';
import { gelenAdimlar } from '../bulgu-takibi.service';
import { CommunicationService } from '../communication.service';
import { icerikDegisebilir } from '../denetim-akisi';
import {
    ACIK_TALEP, BELGE_TALEBI, belgeAdlari, birimdekiTalepler, birimeGore, gizliDenetim, sureMetni, talebiBildir, talebinMufettisleri, talepYolu, TALEP_DOSYASI, VERILMEME_NEDENI,
} from './belge-talebi';
import { KanitAktarimiService } from './kanit-aktarimi.service';
import type { BelgeKanitiDto, BelgeTalebiDto, BelgeTalebiDuzenleDto } from './yazisma.dto';

/** Birim ekranını kullanan kişi */
export interface BirimKisisi { id: string; ad: string; birimler: string[] }
export interface TalepDosyasi { id: string; ad: string; tarih: Date; yukleyen: string }

/** Bir talebe tek seferde eklenebilen dosya */
export const EN_COK_DOSYA = 10;
const EN_UZAK_GUN = 365, GECIKINCE = 1;
const AD = { select: { displayName: true } } as const;
const DENETIM_ADI = { select: { id: true, auditCode: true, title: true, type: true, status: true, isConfidential: true } } as const;

/** Denetimde birimden istenen belgeler: müfettiş ister, birim gönderir ya da neden veremediğini yazar, müfettiş kabul eder ya da iade eder. */
@Injectable()
export class BelgeTalebiService {
    private readonly logger = new Logger(BelgeTalebiService.name);

    constructor(private prisma: PrismaService, private yazismalar: CommunicationService, private kanitlar: KanitService, private aktarim: KanitAktarimiService, private kayitlar: AuditLogService) { }

    // ---- Müfettiş ----

    async liste(auditId: string, user: any) {
        const denetim = await this.yazismalar.denetim(auditId, user);
        const items = await this.prisma.belgeTalebi.findMany({ where: { auditId }, orderBy: [{ sonTarih: 'asc' }, { created_at: 'asc' }], include: { isteyen: AD, kisi: AD, gonderen: AD, kararVeren: AD } });
        const dosyalar = await this.dosyalar(items.map(t => t.id));
        return {
            duzenlenebilir: this.yazismalar.gorevli(denetim, user) && icerikDegisebilir(denetim.status),
            items: items.map(({ hatirlatmalar: _, isteyen, kisi, gonderen, kararVeren, verilmemeNedeni, ...t }) => ({
                ...t, isteyen: isteyen.displayName, kisi: kisi?.displayName ?? null, gonderen: gonderen?.displayName ?? null, kararVeren: kararVeren?.displayName ?? null,
                verilmemeNedeni: verilmemeNedeni && VERILMEME_NEDENI[verilmemeNedeni], gecikti: this.gecikti(t), dosyalar: dosyalar.get(t.id) ?? [],
            })),
        };
    }

    /** Talep penceresinin seçenekleri: yanıt verebilecek kişisi olan birimler ve kanıtın ekleneceği yerler */
    async secenekler(auditId: string, user: any) {
        await this.yazismalar.gorevliOlmali(auditId, user);
        const [d, birimler, hedefler] = await Promise.all([this.prisma.audit.findUniqueOrThrow({ where: { id: auditId }, select: { isConfidential: true, type: true, department: true } }), yanitVerenBirimler(this.prisma, 'AUDIT:UNIT_RESPOND'), this.aktarim.hedefler(auditId)]);
        return { gizli: gizliDenetim(d), birim: d.department, birimler, ...hedefler };
    }

    async iste(auditId: string, dto: BelgeTalebiDto, user: any) {
        const d = await this.degisecek(auditId, user), yalnizKisi = gizliDenetim(d), sonTarih = this.sonGun(dto.sonTarih), kisiId = dto.kisiId || null;
        if (yalnizKisi && !kisiId) throw new BadRequestException('Bu denetim gizli olduğu için belgeyi isteyeceğiniz kişiyi seçin.');
        await yanitBirimiDenetle(this.prisma, 'AUDIT:UNIT_RESPOND', dto.birim, kisiId);
        await this.prisma.$transaction(dto.belgeler.map(b => this.prisma.belgeTalebi.create({
            data: { auditId, birim: dto.birim, kisiId, yalnizKisi, ad: b.ad, aciklama: b.aciklama || null, sonTarih, durum: BELGE_TALEBI.BEKLENIYOR, isteyenId: user.id },
        })));
        await talebiBildir(this.prisma, { id: '', birim: dto.birim, kisiId, yalnizKisi }, { title: 'Biriminizden belge isteniyor', type: 'warning', description: `${belgeAdlari(dto.belgeler)}. Son gün: ${tarihYaz(sonTarih)}` }, {
            kod: 'BELGE_TALEBI', gonderenId: user.id, auditId,
            alanlar: {
                Birim: dto.birim, Denetim: yalnizKisi ? null : d.title, 'Son Gün': tarihYaz(sonTarih), İsteyen: user.displayName || user.username,
                Kayıtlar: { basliklar: ['Belge', 'Açıklama'], satirlar: dto.belgeler.map(b => [b.ad, b.aciklama || '-']) },
            },
        });
        await this.kaydet(auditId, 'Birimden belge istendi', `${dto.birim}: ${dto.belgeler.map(b => b.ad).join(', ')}. Son gün: ${tarihYaz(sonTarih)}.`);
        return { sayi: dto.belgeler.length };
    }

    async duzenle(auditId: string, id: string, dto: BelgeTalebiDuzenleDto, user: any) {
        await this.degisecek(auditId, user);
        const t = await this.talep(auditId, id), gunDegisti = gunAnahtari(t.sonTarih) !== gunAnahtari(new Date(dto.sonTarih));
        const sonTarih = gunDegisti ? this.sonGun(dto.sonTarih) : t.sonTarih, aciklama = dto.aciklama || null;
        if (!gunDegisti && dto.ad === t.ad && aciklama === t.aciklama) return;
        await this.yaz(t, [BELGE_TALEBI.BEKLENIYOR], { ad: dto.ad, aciklama, sonTarih, ...(gunDegisti && { hatirlatmalar: null }) }, 'Birim yanıt verdiği için talep değiştirilemez.');
        await talebiBildir(this.prisma, t, { title: 'Belge talebi değişti', type: 'info', description: `${dto.ad}. Son gün: ${tarihYaz(sonTarih)}` });
        await this.kaydet(auditId, 'Belge talebi değiştirildi', `${t.birim}: "${t.ad}"${dto.ad !== t.ad ? `, yeni adı "${dto.ad}"` : ''}. Son gün: ${gunDegisti ? `${tarihYaz(t.sonTarih)} yerine ` : ''}${tarihYaz(sonTarih)}.`);
    }

    async geriCek(auditId: string, id: string, gerekce: string, user: any) {
        await this.degisecek(auditId, user);
        const t = await this.talep(auditId, id);
        await this.yaz(t, ACIK_TALEP, { durum: BELGE_TALEBI.GERI_CEKILDI, kararVerenId: user.id, kararTarihi: new Date(), kararNotu: gerekce }, 'Sonuçlanan talep geri çekilemez.');
        await talebiBildir(this.prisma, t, { title: 'Belge talebi geri çekildi', type: 'info', description: `${t.ad}. Bu belgeyi göndermenize gerek kalmadı.` });
        await this.kaydet(auditId, 'Belge talebi geri çekildi', `${t.birim}: "${t.ad}". Gerekçe: ${gerekce}`);
    }

    /** Gelen belge alındı olarak kapanır; birim veremediğini bildirdiyse talep "Belge Alınamadı" olur. */
    async kabul(auditId: string, id: string, not: string | null | undefined, user: any) {
        await this.degisecek(auditId, user);
        const t = await this.talep(auditId, id), alinamadi = !!t.verilmemeNedeni, durum = alinamadi ? BELGE_TALEBI.ALINAMADI : BELGE_TALEBI.ALINDI;
        if (t.gonderenId === user.id) throw new ForbiddenException('Kendi gönderdiğiniz belgeyi siz kabul edemezsiniz.');
        // Müfettiş bakarken birim dosya eklemiş ya da yanıtını değiştirmiş olabilir.
        await this.yaz(t, [BELGE_TALEBI.INCELENIYOR], { durum, kararVerenId: user.id, kararTarihi: new Date(), kararNotu: not || null }, 'Yalnızca birimin yanıtladığı talep sonuçlandırılır.');
        await talebiBildir(this.prisma, t, { title: alinamadi ? 'Belge talebi kapatıldı' : 'Gönderdiğiniz belge kabul edildi', type: 'success', description: t.ad });
        await this.kaydet(auditId, alinamadi ? 'Belge alınamadı' : 'Belge alındı', `${t.birim}: "${t.ad}".${alinamadi ? ` Birimin yazdığı neden: ${VERILMEME_NEDENI[t.verilmemeNedeni!]}. ${t.gonderimNotu ?? ''}` : ''}${not ? ` Not: ${not}` : ''}`);
    }

    /** Eksik ya da yanlış belge yeni son günle birime döner. Yanlışlıkla kabul edilen talep de böyle açılır. */
    async iade(auditId: string, id: string, dto: { gerekce: string; sonTarih: string }, user: any) {
        await this.degisecek(auditId, user);
        const t = await this.talep(auditId, id), sonTarih = this.sonGun(dto.sonTarih);
        await yanitBirimiDenetle(this.prisma, 'AUDIT:UNIT_RESPOND', t.birim, t.yalnizKisi ? t.kisiId : null);
        await this.yaz(t, [BELGE_TALEBI.INCELENIYOR, BELGE_TALEBI.ALINDI, BELGE_TALEBI.ALINAMADI], {
            durum: BELGE_TALEBI.BEKLENIYOR, iadeTarihi: new Date(), iadeGerekcesi: dto.gerekce, sonTarih, hatirlatmalar: null, verilmemeNedeni: null, gonderimNotu: null, kararVerenId: null, kararTarihi: null, kararNotu: null,
        }, 'Yalnızca birimin yanıtladığı talep iade edilir.');
        await talebiBildir(this.prisma, t, { title: 'Belge talebi size iade edildi', type: 'warning', description: `${t.ad}. ${dto.gerekce} Son gün: ${tarihYaz(sonTarih)}` });
        await this.kaydet(auditId, 'Belge talebi birime iade edildi', `${t.birim}: "${t.ad}". Gerekçe: ${dto.gerekce} Yeni son gün: ${tarihYaz(sonTarih)}.`);
    }

    async kanitYap(auditId: string, id: string, dto: BelgeKanitiDto, user: any) {
        await this.yazismalar.gorevliOlmali(auditId, user);
        const t = await this.talep(auditId, id), dosya = await this.dosyaKaydi(id, dto.dosyaId), { yol, ad } = this.kanitlar.dosyaYolu(dosya);
        return this.aktarim.aktar(auditId, dto, { ad, icerik: await fs.promises.readFile(yol) }, {
            ad, kanitTuru: 'Belge', kaynagi: `${t.birim}, ${dosya.yukleyen.displayName}`.slice(0, 300), eldeEdilmeYontemi: `${tarihYaz(dosya.createdAt)} tarihinde birimden istenerek alındı`, aciklama: dto.aciklama?.trim() || `İstenen belge: ${t.ad}`,
        }, user);
    }

    // ---- Birim ----

    async biriminTalepleri(kisi: BirimKisisi) {
        const l = await this.prisma.belgeTalebi.findMany({ where: birimdekiTalepler(kisi), orderBy: { sonTarih: 'asc' }, include: { audit: DENETIM_ADI, isteyen: { select: { displayName: true, email: true } }, gonderen: AD } });
        const dosyalar = await this.dosyalar(l.map(t => t.id));
        return l.map(t => ({
            id: t.id, birim: t.birim, ad: t.ad, aciklama: t.aciklama, sonTarih: t.sonTarih, durum: t.durum, istenme: t.created_at, gecikti: this.gecikti(t),
            denetim: gizliDenetim(t.audit) ? null : [t.audit.auditCode, t.audit.title].filter(Boolean).join(' '), isteyen: t.isteyen.displayName, isteyenEposta: t.isteyen.email,
            gonderen: t.gonderen?.displayName ?? null, gonderimTarihi: t.gonderimTarihi, gonderimNotu: t.gonderimNotu, verilmemeNedeni: t.verilmemeNedeni && VERILMEME_NEDENI[t.verilmemeNedeni],
            iadeGerekcesi: t.durum === BELGE_TALEBI.BEKLENIYOR ? t.iadeGerekcesi : null, dosyalar: dosyalar.get(t.id) ?? [], yanitlanir: this.yanitlanir(t, t.audit.status),
        }));
    }

    /** İnceleme bitene kadar birim dosya ekleyebilir. Gönderilen dosya geri alınmaz, müfettiş onu görmüş olabilir. */
    async gonder(id: string, dosyalar: Express.Multer.File[] | undefined, aciklama: string | null | undefined, kisi: BirimKisisi) {
        const t = await this.birimdeki(id, kisi);
        if (!dosyalar?.length) throw new BadRequestException('Göndereceğiniz dosyayı seçin.');
        for (const d of dosyalar) validateUploadedFileSecurity({ ...d, originalname: yuklenenDosyaAdi(d) } as Express.Multer.File, KANIT_UZANTILARI);
        const eklenen: string[] = [], ilk = t.durum === BELGE_TALEBI.BEKLENIYOR || !!t.verilmemeNedeni;
        try {
            for (const d of dosyalar) eklenen.push((await this.kanitlar.ekle(TALEP_DOSYASI, id, d, { birimden: true }, kisi)).id);
            await this.yaz(t, ACIK_TALEP, { durum: BELGE_TALEBI.INCELENIYOR, gonderenId: kisi.id, gonderimTarihi: new Date(), verilmemeNedeni: null, gonderimNotu: aciklama || (ilk ? null : t.gonderimNotu) }, 'Bu talep sonuçlandığı için dosya eklenemez.');
        } catch (hata) {
            await this.kanitlar.belgeleriSil(TALEP_DOSYASI, eklenen);
            throw hata;
        }
        const adlar = dosyalar.map(yuklenenDosyaAdi).join(', ');
        await this.mufettiseBildir(t, ilk ? 'İstediğiniz belge geldi' : 'Belge talebine dosya eklendi', `${t.birim}: ${t.ad}`);
        await this.kaydet(t.auditId, ilk ? 'Birim belge gönderdi' : 'Birim dosya ekledi', `${t.birim}: "${t.ad}". Dosyalar: ${adlar}.${aciklama ? ` Açıklama: ${aciklama}` : ''}`);
    }

    async verilemiyor(id: string, neden: string, aciklama: string, kisi: BirimKisisi) {
        const t = await this.birimdeki(id, kisi);
        await this.yaz(t, [BELGE_TALEBI.BEKLENIYOR], { durum: BELGE_TALEBI.INCELENIYOR, gonderenId: kisi.id, gonderimTarihi: new Date(), verilmemeNedeni: neden, gonderimNotu: aciklama }, 'Bu talebi daha önce yanıtladınız.');
        await this.mufettiseBildir(t, 'Birim istediğiniz belgeyi veremiyor', `${t.birim}: ${t.ad}. ${VERILMEME_NEDENI[neden]}`);
        await this.kaydet(t.auditId, 'Birim belgeyi veremediğini bildirdi', `${t.birim}: "${t.ad}". Neden: ${VERILMEME_NEDENI[neden]}. Açıklama: ${aciklama}`);
    }

    async birimDosyasi(id: string, dosyaId: string, kisi: BirimKisisi) {
        if (!(await this.prisma.belgeTalebi.count({ where: { AND: [{ id }, birimdekiTalepler(kisi)] } }))) throw new NotFoundException('Belge talebi bulunamadı.');
        return this.kanitlar.dosyaYolu(await this.dosyaKaydi(id, dosyaId));
    }

    // ---- Hatırlatma ----

    /** Günler Denetim Kuralları'ndaki hatırlatma günleridir; son gün geçince ertesi iş günü ayrıca hatırlatılır ve müfettişe haber verilir. */
    @ZamanlanmisGorev('10 8 * * *', 'Belge talebi takibi')
    async hatirlat(bugun = new Date()) {
        if (!isGunuSayisi(bugun, bugun)) return;
        const { reminderDaysBefore, overdueReminderDays } = getActiveGovernanceConfig().findingPolicy, gun = gunAnahtari(bugun);
        const acik = await this.prisma.belgeTalebi.findMany({ where: { durum: BELGE_TALEBI.BEKLENIYOR, audit: { isDeleted: false } }, include: { audit: DENETIM_ADI }, orderBy: { sonTarih: 'asc' } });
        const gidecek = acik.filter(t => icerikDegisebilir(t.audit.status) && gunAnahtari(t.iadeTarihi ?? t.created_at) < gun).flatMap(t => {
            const yapilan = (t.hatirlatmalar ?? '').split(',').filter(Boolean), kalan = kalanGun(t.sonTarih, bugun);
            const yeni = gelenAdimlar(kalan, reminderDaysBefore, [...new Set([GECIKINCE, ...overdueReminderDays])], []).hatirlatma.filter(a => !yapilan.includes(a));
            return yeni.length ? [{ ...t, kalan, yeni, yapilan }] : [];
        });
        for (const grup of birimeGore(gidecek)) {
            // Bir birimdeki sorun ötekilerin hatırlatmasını engellemez; gönderilemeyen ertesi gün yeniden denenir.
            try {
                const geciken = grup.filter(t => t.kalan < 0), kayitlar: Tablo = { basliklar: ['Belge', 'Son Gün', 'Durum'], satirlar: grup.map(t => [t.ad, tarihYaz(t.sonTarih), sureMetni(t.sonTarih, bugun)]) };
                const gitti = await talebiBildir(this.prisma, grup[0], { title: geciken.length ? 'İstenen belgenin son günü geçti' : 'İstenen belgenin son günü yaklaşıyor', type: 'warning', description: belgeAdlari(grup) }, { kod: 'BELGE_HATIRLATMA', alanlar: { Birim: grup[0].birim, Kayıtlar: kayitlar } });
                for (const t of grup) {
                    await this.prisma.belgeTalebi.update({ where: { id: t.id }, data: { hatirlatmalar: [...t.yapilan, ...t.yeni].join(',') } });
                    if (gitti) await this.kaydet(t.auditId, 'Belge talebi hatırlatıldı', `${t.birim}: "${t.ad}". Son gün: ${tarihYaz(t.sonTarih)}, ${sureMetni(t.sonTarih, bugun).toLocaleLowerCase('tr-TR')}.`);
                    if (!gitti) await this.mufettiseBildir(t, 'Belge talebini yanıtlayacak kimse yok', `${t.birim}: ${t.ad}. Talebi geri çekip yetkili bir kişiden yeniden isteyin.`);
                    else if (t.yeni.includes(`SONRA:${GECIKINCE}`)) await this.mufettiseBildir(t, 'İstediğiniz belge gelmedi', `${t.birim}: ${t.ad}. Son gün ${tarihYaz(t.sonTarih)} idi, birime hatırlatıldı.`);
                }
            } catch (hata) {
                this.logger.error(`${grup[0].birim} belge hatırlatması gönderilemedi.`, hata instanceof Error ? hata.stack : undefined);
            }
        }
    }

    // ---- Ortak ----

    private gecikti = (t: Pick<BelgeTalebi, 'durum' | 'sonTarih'>) => t.durum === BELGE_TALEBI.BEKLENIYOR && kalanGun(t.sonTarih) < 0;
    private yanitlanir = (t: Pick<BelgeTalebi, 'durum'>, denetimDurumu: string) => ACIK_TALEP.includes(t.durum) && icerikDegisebilir(denetimDurumu);

    private async degisecek(auditId: string, user: any) {
        const { status } = await this.yazismalar.gorevliOlmali(auditId, user);
        if (!icerikDegisebilir(status)) throw new BadRequestException(`Belge talepleri değiştirilemez. Denetimin durumu: ${status}.`);
        return this.prisma.audit.findUniqueOrThrow({ where: { id: auditId }, ...DENETIM_ADI });
    }

    private async talep(auditId: string, id: string) {
        const t = await this.prisma.belgeTalebi.findFirst({ where: { id, auditId } });
        if (!t) throw new NotFoundException('Belge talebi bulunamadı.');
        return t;
    }

    private async birimdeki(id: string, kisi: BirimKisisi) {
        const t = await this.prisma.belgeTalebi.findFirst({ where: { AND: [{ id }, birimdekiTalepler(kisi)] }, include: { audit: DENETIM_ADI } });
        if (!t) throw new NotFoundException('Belge talebi bulunamadı.');
        if (!(await birimiYanitlayanlar(this.prisma, 'AUDIT:UNIT_RESPOND', t.birim)).includes(kisi.id)) throw new ForbiddenException('Bu birim adına yanıt veremezsiniz.');
        if (!this.yanitlanir(t, t.audit.status)) throw new BadRequestException('Bu belge talebi artık yanıt beklemiyor.');
        return t;
    }

    /** Kayıt okunduktan sonra değiştiyse yazılmaz. */
    private async yaz(t: Pick<BelgeTalebi, 'id' | 'durum' | 'updated_at'>, durumlar: string[], data: Prisma.BelgeTalebiUncheckedUpdateManyInput, uygunDegil: string) {
        if (!durumlar.includes(t.durum)) throw new BadRequestException(uygunDegil);
        const { count } = await this.prisma.belgeTalebi.updateMany({ where: { id: t.id, durum: t.durum, updated_at: t.updated_at }, data });
        if (!count) throw new ConflictException('Belge talebi bu sırada değişti. Sayfayı yenileyip yeniden deneyin.');
    }

    private sonGun(tarih: string): Date {
        const gun = new Date(tarih), kalan = kalanGun(gun);
        if (kalan < 0) throw new BadRequestException('Son gün geçmiş bir tarih olamaz.');
        if (kalan > EN_UZAK_GUN) throw new BadRequestException('Son gün en çok bir yıl sonrası olabilir.');
        if (!isGunuSayisi(gun, gun)) throw new BadRequestException(`${tarihYaz(gun)} iş günü değil. Son gün için bir iş günü seçin.`);
        return gun;
    }

    private async dosyalar(idler: string[]): Promise<Map<string, TalepDosyasi[]>> {
        const l = idler.length ? await this.prisma.evidence.findMany({ where: { kaynakTuru: TALEP_DOSYASI, kaynakId: { in: idler } }, orderBy: { createdAt: 'asc' }, include: { yukleyen: AD } }) : [];
        return l.reduce((m, k) => m.set(k.kaynakId, [...(m.get(k.kaynakId) ?? []), { id: k.id, ad: k.ad, tarih: k.createdAt, yukleyen: k.yukleyen.displayName }]), new Map<string, TalepDosyasi[]>());
    }

    private async dosyaKaydi(id: string, dosyaId: string) {
        const k = await this.prisma.evidence.findFirst({ where: { id: dosyaId, kaynakTuru: TALEP_DOSYASI, kaynakId: id }, include: { yukleyen: AD } });
        if (!k) throw new NotFoundException('Dosya bulunamadı.');
        return k;
    }

    private mufettiseBildir = async (t: Pick<BelgeTalebi, 'id' | 'auditId' | 'isteyenId'>, title: string, description: string) =>
        bildir(this.prisma, await talebinMufettisleri(this.prisma, t), { title, description, type: 'warning', category: 'Belge Talebi', link: talepYolu(t) });

    private kaydet = (auditId: string, action: string, details: string) => this.kayitlar.createLog({ action, details, targetType: 'Audit', targetId: auditId });
}
