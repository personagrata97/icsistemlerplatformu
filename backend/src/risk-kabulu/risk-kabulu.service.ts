import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { gorulebilirBulgu } from '../audit/audit-access.util';
import { FindingWorkflowService } from '../audit/finding-workflow.service';
import { yetkiliMi } from '../auth/permission.util';
import { akisKurali, ekDurumu } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { birimeBildir } from '../common/birim-yanit';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { gunAnahtari, isGunuFarki, kalanGun } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { bildir, type NotificationPayload } from '../common/notification/bildir';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { tarihYaz } from '../common/tarih';
import { EksiklikService } from '../control/eksiklik.service';
import { type ImzaliBelge, ImzaService } from '../imza/imza.service';
import { birUstMakam, imzaMakami, makaminKisileri, orgBirimleri, type OnayMakami, onaySirasi, type OrgBirimi, riskBirimiMi } from './onay-makami';
import {
    kaynakSahibi, KURAL, RISK_KABULU, RISK_KABULU_ADI, RISK_KABULU_ISLEMLERI, riskKabuluAkisi, type RiskKabuluBaglami, type RiskKabuluIslemi, type RiskKabuluKaynagi, TALEP_REDDEDILDI, TALEP_SURUYOR,
} from './risk-kabulu-akisi';
import { FORM_ADI, imzalanacakForm, imzasizForm, sonucuYaz } from './risk-kabul-formu';
import { belgedekiBirim } from '../common/modul-birimi';
import type { RiskKabuluTalebiDto } from './risk-kabulu.dto';

const kisi = { select: { id: true, displayName: true, title: true } } as const;
const ALANLAR = { isteyen: kisi, gorusVeren: kisi } satisfies Prisma.RiskKabuluInclude;
type Kabul = Prisma.RiskKabuluGetPayload<{ include: typeof ALANLAR }>;
export interface KabulOnayi { birim: string; makam: string; kisiId: string; ad: string; unvan: string | null; tarih: string; not: string }
/** Riskin kabulü istenen bulgu ya da kontrol eksikliği */
export interface KabulKaydi { kaynak: RiskKabuluKaynagi; id: string; no: string | null; konu: string; seviye: string; birim: string; tebligTarihi: Date | null }

const YANIT: Record<RiskKabuluKaynagi, 'AUDIT:UNIT_RESPOND' | 'CONTROL:UNIT_RESPOND'> = { TEFTIS: 'AUDIT:UNIT_RESPOND', KONTROL: 'CONTROL:UNIT_RESPOND' };
const KAYIT_YOLU: Record<RiskKabuluKaynagi, string> = { TEFTIS: '/audit/findings/', KONTROL: '/control/deficiencies/' };
const MODUL = { TEFTIS: 'audit', KONTROL: 'control' } as const;
/** Bitişine bu kadar gün kala birime haber verilir. */
const HATIRLATMA_GUNLERI = [30, 7];
/** İlk talepler yöneticinin makamını değil, biriminin adını taşır. */
const onaylari = (k: { onaylar: string }): KabulOnayi[] => JSON.parse(k.onaylar).map((o: KabulOnayi) => ({ ...o, makam: o.makam ?? o.birim }));
const adi = (k: { kayitNo: string | null; konu: string }) => [k.kayitNo, k.konu].filter(Boolean).join(' ');
const ayEkle = (t: Date, ay: number) => { const d = new Date(t); d.setMonth(d.getMonth() + ay); return d; };

const makamEksik = (eksik: OnayMakami[]) => (eksik.length
    ? `Talebi onaylayacak ${eksik.map(m => m.makam).join(' ve ')} sistemde tanımlı değil. Sistem yöneticisi Organizasyon Yapısı ekranında ${eksik.map(m => m.birim).join(' ve ')} için sorumlu kişiyi seçsin.`
    : 'Talebi onaylayacak yönetici sistemde tanımlı değil. Sistem yöneticisi Organizasyon Yapısı ekranından tanımlasın.');

/** Risk kabulü talebi: birim ister, Risk Yönetimi görüş verir, birimin bağlı olduğu en üst yönetici onaylar. */
@Injectable()
export class RiskKabuluService implements OnModuleInit {
    private readonly logger = new Logger(RiskKabuluService.name);

    constructor(
        private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService, private bulgular: FindingWorkflowService, private eksiklikler: EksiklikService, private imzalar: ImzaService,
    ) { }

    onModuleInit() {
        akisBagla('RISK_KABULU', {
            targetType: 'RiskKabulu',
            oku: async id => { const k = await this.bul(id); return { baglam: await this.baglam(k), ad: adi(k), link: `/risk/acceptances/${id}` }; },
            bekleyenler: durumlar => this.prisma.riskKabulu.findMany({ where: { durum: { in: durumlar } }, select: { id: true, durum: true, created_at: true } }),
        });
    }

    // ------------------------------------------------------------ Okuma

    /** Risk Yönetiminin gördüğü bütün talepler */
    async listele() { return (await this.prisma.riskKabulu.findMany({ include: ALANLAR, orderBy: { created_at: 'desc' } })).map(k => this.satir(k)); }

    async getir(id: string, user: any) { return this.detay(await this.bul(id), user); }

    /** Birimin açtığı ve kişinin onaylayacağı ya da onayladığı talepler */
    async biriminTalepleri(user: any) {
        const kosul = this.portalKosulu(user);
        return (await this.prisma.riskKabulu.findMany({ where: kosul, include: ALANLAR, orderBy: { created_at: 'desc' } })).map(k => ({ ...this.satir(k), onayimda: k.durum === RISK_KABULU.ONAYDA && user.birimler.includes(k.onayBirimi) }));
    }

    async portaldaGetir(id: string, user: any) {
        const k = await this.prisma.riskKabulu.findFirst({ where: { AND: [{ id }, this.portalKosulu(user)] }, include: ALANLAR });
        if (!k) throw new NotFoundException('Risk kabulü talebi bulunamadı.');
        return this.detay(k, user);
    }

    /** Bulgunun ya da eksikliğin talepleri, en yenisi önce. Kaydı göremeyen kişi taleplerini de göremez. */
    async kaydinTalepleri(kaynak: RiskKabuluKaynagi, kayitId: string, user: any) {
        await this.kaydiGorur(kaynak, kayitId, user);
        const talepler = await this.prisma.riskKabulu.findMany({ where: { kaynak, kayitId }, include: ALANLAR, orderBy: { created_at: 'desc' } });
        return Promise.all(talepler.map(k => this.detay(k, user)));
    }

    private async kaydiGorur(kaynak: RiskKabuluKaynagi, kayitId: string, user: any) {
        const gorur = kaynak === 'TEFTIS'
            ? yetkiliMi(user, 'AUDIT:VIEW') && await this.prisma.finding.count({ where: { AND: [{ id: kayitId, isDeleted: false }, gorulebilirBulgu(user)] } })
            : yetkiliMi(user, 'CONTROL:VIEW');
        if (!gorur) throw new NotFoundException('Kayıt bulunamadı.');
    }

    /** Aynı anda bir kayıtta tek talep yürür. */
    surenTalep(kaynak: RiskKabuluKaynagi, kayitIdleri: string[]) {
        return this.prisma.riskKabulu.findMany({ where: { kaynak, kayitId: { in: kayitIdleri }, durum: { in: TALEP_SURUYOR } }, select: { id: true, kayitId: true, durum: true } });
    }

    /** Kaydın son tebliğinden sonra sonuçlanan talepleri. Geri çekilen talep sayılmaz. */
    async kaydinSonuclari(kaynak: RiskKabuluKaynagi, kayitId: string, tebligTarihi: Date | null) {
        const bitenler = await this.prisma.riskKabulu.findMany({
            where: { kaynak, kayitId, durum: { in: [...TALEP_REDDEDILDI, RISK_KABULU.KABUL, RISK_KABULU.SONA_ERDI] }, ...(tebligTarihi && { created_at: { gte: tebligTarihi } }) },
            orderBy: { created_at: 'desc' }, select: { id: true, durum: true, sonucNotu: true, sonucTarihi: true },
        });
        const sonaErdi = bitenler.find(x => x.durum === RISK_KABULU.SONA_ERDI);
        // Kabul sona erince yeniden talep açılabilir, ret ve kabul yeni talebi kapatır.
        return { sonuc: bitenler.find(x => x.durum !== RISK_KABULU.SONA_ERDI) ?? null, sonaErdi, istendi: bitenler.length > 0 };
    }

    private portalKosulu(user: any): Prisma.RiskKabuluWhereInput {
        const kaynaklar = (Object.keys(YANIT) as RiskKabuluKaynagi[]).filter(k => yetkiliMi(user, YANIT[k]));
        return { kaynak: { in: kaynaklar }, OR: [{ birim: { in: user.birimler } }, { onayBirimi: { in: user.birimler } }, { onaylar: { contains: `"kisiId":"${user.id}"` } }] };
    }

    private async bul(id: string): Promise<Kabul> {
        const k = await this.prisma.riskKabulu.findUnique({ where: { id }, include: ALANLAR });
        if (!k) throw new NotFoundException('Risk kabulü talebi bulunamadı.');
        return k;
    }

    private satir({ sonHatirlatma: _, asamaTarihi: __, ...k }: Kabul) { return { ...k, onaylar: onaylari(k) }; }

    private async detay(k: Kabul, user: any) {
        const [baglam, bolumler, history, makam, belge] = await Promise.all([
            this.baglam(k), this.kaydinMetni(k), this.kayitlar.getHistory({ targetType: 'RiskKabulu', targetId: k.id }), k.onayBirimi ? this.makam(k) : null, this.imzalar.aktif('RiskKabulu', k.id),
        ]);
        return { ...this.satir(k), bolumler, history, onaylayacaklar: makam?.kisiler.map(x => (x.izinli ? `${x.ad} (izinde)` : x.ad)) ?? [], onayMakami: makam?.makam ?? null, imza: this.imzalar.gorunum(belge, user), islemler: riskKabuluAkisi.sunulan(baglam, user, null) };
    }

    /** Risk Kabul Formu. Talebi görebilen herkes indirir. */
    async form(id: string, user: any, portal = false) {
        const k = portal
            ? await this.prisma.riskKabulu.findFirst({ where: { AND: [{ id }, this.portalKosulu(user)] }, include: ALANLAR })
            : await this.bul(id);
        if (!k) throw new NotFoundException('Risk kabulü talebi bulunamadı.');
        if (!portal && !yetkiliMi(user, 'RISK:VIEW')) await this.kaydiGorur(k.kaynak as RiskKabuluKaynagi, k.kayitId, user);
        const kayit = { ...k, onaylar: onaylari(k) }, belge = await this.imzalar.aktif('RiskKabulu', id), ad = this.formAdi(k);
        const icerik = belge ? await this.imzalar.ciz(belge, 'pdf', b => sonucuYaz(b, kayit)) : await imzasizForm(kayit, await this.tespit(k), await belgedekiBirim(this.prisma, 'risk'));
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: ad, targetType: 'RiskKabulu', targetId: id, user });
        return { icerik, ad, bicim: 'pdf' as const };
    }

    private formAdi = (k: Kabul) => `${k.kayitNo || k.konu} - ${FORM_ADI}`;
    private tespit = async (k: Kabul) => (await this.kaydinMetni(k)).find(x => x.baslik === 'Tespit')?.metin;

    /** Form yönetici onayına gelince imzaya açılır. Yönetici, onay verirken bu metni imzalar. */
    private async imzayaAc(id: string) {
        const k = await this.bul(id);
        await this.imzalar.imzayaAc('RiskKabulu', id, this.formAdi(k), imzalanacakForm({ ...k, onaylar: onaylari(k) }, await this.tespit(k), await belgedekiBirim(this.prisma, 'risk')), [{ unvan: (await this.makam(k)).makam }], 'SISTEM');
    }

    /** Görüş ve onay verecek kişinin okuyacağı tespit */
    private async kaydinMetni(k: Kabul): Promise<{ baslik: string; metin: string }[]> {
        const satirlar: [string, string | null | undefined][] = [];
        if (k.kaynak === 'TEFTIS') {
            const f = await this.prisma.finding.findUnique({ where: { id: k.kayitId }, select: { description: true, criteria: true, rootCause: true, effect: true, recommendation: true, departmentResponse: true } });
            satirlar.push(['Tespit', f?.description], ['Dayanak', f?.criteria], ['Kök Neden', f?.rootCause], ['Etki', f?.effect], ['Öneri', f?.recommendation], ['Birimin Yanıtı', f?.departmentResponse]);
        } else {
            const e = await this.prisma.controlDeficiency.findUnique({ where: { id: k.kayitId }, select: { description: true, rootCause: true, recommendation: true, unitResponseReason: true } });
            satirlar.push(['Tespit', e?.description], ['Kök Neden', e?.rootCause], ['Öneri', e?.recommendation], ['Birimin Yanıtı', e?.unitResponseReason]);
        }
        return satirlar.filter((x): x is [string, string] => !!x[1]?.trim()).map(([baslik, metin]) => ({ baslik, metin }));
    }

    private async baglam(k: Kabul): Promise<RiskKabuluBaglami> {
        const kaynak = k.kaynak as RiskKabuluKaynagi, makam = k.onayBirimi ? await this.makam(k) : (await this.sira(k)).sira[0];
        return {
            durum: k.durum, kaynak, isteyenId: k.isteyenId, gorusVerenId: k.gorusVerenId, ek: await ekDurumu(this.prisma, 'RISK_KABULU', k),
            birimdeMi: u => yetkiliMi(u, YANIT[kaynak]) && !!u?.birimler?.includes(k.birim),
            onaylayanlar: makam?.kisiler.map(x => x.id) ?? [],
            oncekiOnaylayanlar: onaylari(k).map(o => o.kisiId),
        };
    }

    /** Sıradaki onay makamı ve o makamda onay verebilecek kişiler */
    private makam = (k: { onayBirimi: string | null; birim: string; kaynak: string }) => makaminKisileri(this.prisma, k.onayBirimi!, k.birim, YANIT[k.kaynak as RiskKabuluKaynagi]);

    private async sira({ birim, seviye, kaynak, created_at }: { birim: string; seviye: string; kaynak: string; created_at?: Date }, birimler?: OrgBirimi[]) {
        const ikiKademe = seviye === 'Kritik' && !!akisKurali('RISK_KABULU', KURAL.GENEL_MUDUR, created_at);
        return onaySirasi(this.prisma, birimler ?? await orgBirimleri(this.prisma), birim, YANIT[kaynak as RiskKabuluKaynagi], ikiKademe);
    }

    // ------------------------------------------------------------ Birim

    /** Talep penceresinin açılışı: kimlerin karar vereceği, en geç bitiş tarihi ve talep açılamıyorsa nedeni */
    async hazirlik(kayit: KabulKaydi): Promise<{ engel: string | null; onaylayanlar: OnayMakami[]; atlanan: string[]; riskGorusu: boolean; enGec: string }> {
        const birimler = await orgBirimleri(this.prisma), { sira: onaylayanlar, eksik, atlanan } = await this.sira(kayit, birimler);
        const engel = await this.talepEngeli(kayit) ?? (onaylayanlar.length ? null
            : eksik.length ? makamEksik(eksik)
            : `${kayit.birim} organizasyon yapısında bir üst birime bağlı değil. Sistem yöneticisi Organizasyon Yapısı ekranından bağlasın.`);
        return { engel, onaylayanlar, atlanan: atlanan.map(m => m.makam), riskGorusu: !riskBirimiMi(birimler, kayit.birim), enGec: gunAnahtari(this.enGecBitis()) };
    }

    private enGecBitis = (acilis?: Date) => ayEkle(new Date(), akisKurali('RISK_KABULU', KURAL.EN_UZUN_SURE, acilis));

    private async talepEngeli({ kaynak, id, tebligTarihi }: KabulKaydi): Promise<string | null> {
        if ((await this.surenTalep(kaynak, [id])).length) return 'Bu kayıt için sonucu beklenen bir risk kabulü talebiniz var.';
        const { sonuc } = await this.kaydinSonuclari(kaynak, id, tebligTarihi);
        return sonuc && TALEP_REDDEDILDI.includes(sonuc.durum) ? 'Bu kayıt için risk kabulü talebiniz reddedildi, yeniden istenemez. Riski gidermek için aksiyon alın.' : null;
    }

    private bitis(deger: string, acilis?: Date): Date {
        const d = new Date(deger), enGec = this.enGecBitis(acilis);
        if (gunAnahtari(d) <= gunAnahtari(new Date())) throw new BadRequestException('Kabulün bitişi için ileri bir tarih seçin.');
        if (gunAnahtari(d) > gunAnahtari(enGec)) throw new BadRequestException(`Risk en geç ${tarihYaz(enGec)} tarihine kadar kabul edilebilir.`);
        return d;
    }

    /** Kaydın birime ait ve talebe uygun aşamada olduğunu portal denetler. */
    async iste(kayit: KabulKaydi, dto: RiskKabuluTalebiDto, user: any) {
        const { engel, onaylayanlar, riskGorusu } = await this.hazirlik(kayit);
        if (engel) throw new ConflictException(engel);
        const bitisTarihi = this.bitis(dto.bitisTarihi);
        const k = await this.prisma.riskKabulu.create({
            data: {
                kaynak: kayit.kaynak, kayitId: kayit.id, kayitNo: kayit.no, konu: kayit.konu, seviye: kayit.seviye, birim: kayit.birim, gerekce: dto.gerekce, onlem: dto.onlem, bitisTarihi, isteyenId: user.id,
                ...(riskGorusu ? { durum: RISK_KABULU.GORUSTE } : { durum: RISK_KABULU.ONAYDA, onayBirimi: onaylayanlar[0].birim }),
            }, include: ALANLAR,
        });
        await this.logla(k, 'Risk kabulü istendi', `Kabulün bitişi: ${tarihYaz(bitisTarihi)}.`);
        if (!riskGorusu) await this.imzayaAc(k.id);
        await this.siradakineBildir(k);
        await this.kaynagaBildir(k, 'Birim risk kabulü istedi', `${k.birim}, ${adi(k)}.`);
        return k.id;
    }

    async duzelt(id: string, dto: RiskKabuluTalebiDto, user: any) {
        await this.portaldaGetir(id, user);
        const k = await this.bul(id);
        riskKabuluAkisi.denetle('DUZELT', await this.baglam(k), user, null, undefined, 'Talebin');
        await this.yaz(k, 'DUZELT', { gerekce: dto.gerekce, onlem: dto.onlem, bitisTarihi: this.bitis(dto.bitisTarihi, k.created_at), isteyenId: user.id, durum: RISK_KABULU.GORUSTE, sonucNotu: null }, `Kabulün bitişi: ${tarihYaz(new Date(dto.bitisTarihi))}.`);
        await this.siradakineBildir(await this.bul(id));
        return this.portaldaGetir(id, user);
    }

    // ------------------------------------------------------------ İşlemler

    async islem(id: string, islem: RiskKabuluIslemi, not: string | undefined, user: any, sifre?: string) {
        const k = await this.bul(id), kaynak = k.kaynak as RiskKabuluKaynagi;
        if (kaynak === 'TEFTIS' && islem === 'DURDUR') await this.kaydinTalepleri(kaynak, k.kayitId, user);
        const metin = riskKabuluAkisi.denetle(islem, await this.baglam(k), user, null, not, 'Talebin');
        let belge: ImzaliBelge | undefined;
        if (islem === 'ONAYLA') {
            if (!(await this.imzalar.aktif('RiskKabulu', id))) await this.imzayaAc(id);
            belge = await this.imzalar.akisImzasiniDenetle('RiskKabulu', id, sifre ?? '', user.id);
        }
        const kisi = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { displayName: true, title: true } });
        const simdi = new Date(), gorus = { gorusMetni: metin, gorusVerenId: user.id, gorusTarihi: simdi }, son = { sonucNotu: metin, sonucTarihi: simdi, sonucVeren: kisi.displayName, sonucVerenUnvan: kisi.title, onayBirimi: null };
        if (islem === 'OLUMLU_GORUS') {
            const { sira, eksik } = await this.sira(k), onayBirimi = sira[0]?.birim;
            if (!onayBirimi) throw new ConflictException(makamEksik(eksik));
            await this.yaz(k, islem, { ...gorus, gorus: 'OLUMLU', durum: RISK_KABULU.ONAYDA, onayBirimi }, metin!);
            await this.imzayaAc(id);
            await this.siradakineBildir(await this.bul(id));
        } else if (islem === 'ONAYLA') {
            await this.onayla(k, metin!, user, kisi.title, belge!);
        } else if (islem === 'IADE_ET') {
            await this.yaz(k, islem, { durum: RISK_KABULU.IADEDE, sonucNotu: metin }, metin!);
            await this.birime(k, 'Risk kabulü talebiniz iade edildi', metin!, 'warning');
        } else if (islem === 'GERI_CEK') {
            // Geri çekilen talep yanıt süresini uzatmaz.
            await this.yaz(k, islem, { ...son, durum: RISK_KABULU.GERI_CEKILDI }, metin!);
            await this.kaynagaBildir(k, 'Birim risk kabulü talebini geri çekti', `${k.birim}, ${adi(k)}.`);
        } else if (islem === 'SONA_ERDIR') {
            await this.yaz(k, islem, { ...son, durum: RISK_KABULU.SONA_ERDI }, metin!);
            await this.kaydiYenidenAc(k, `Risk Yönetimi risk kabulünü sona erdirdi. ${metin}`);
        } else if (islem === 'OLUMSUZ_GORUS' || islem === 'ONAY_RED' || islem === 'DURDUR') {
            await this.yaz(k, islem, { ...son, ...(islem === 'OLUMSUZ_GORUS' && { ...gorus, gorus: 'OLUMSUZ' }), durum: islem === 'DURDUR' ? RISK_KABULU.DURDURULDU : RISK_KABULU.REDDEDILDI }, metin!);
            await this.yanitSuresiniBaslat(k);
            await this.birime(k, islem === 'DURDUR' ? 'Risk kabulü talebiniz durduruldu' : 'Risk kabulü talebiniz reddedildi', `${metin} Riski gidermek için aksiyon alın.`, 'warning');
            if (islem !== 'DURDUR') await this.kaynagaBildir(k, 'Risk kabulü talebi reddedildi', `${k.birim}, ${adi(k)}.`);
        } else {
            throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        }
        if (k.durum === RISK_KABULU.ONAYDA && islem !== 'ONAYLA') await this.imzalar.gecersizKil('RiskKabulu', id, 'Talep onaylanmadan bittiği için');
        return { success: true };
    }

    private async onayla(k: Kabul, metin: string, user: any, unvan: string | null, belge: ImzaliBelge) {
        const simdi = new Date(), birim = k.onayBirimi!, makam = imzaMakami(await this.makam(k), user.id), onay: KabulOnayi = { birim, makam, kisiId: user.id, ad: user.displayName, unvan, tarih: simdi.toISOString(), not: metin };
        const { sira, eksik } = await this.sira(k), son = sira[sira.length - 1], onaylar = JSON.stringify([...onaylari(k), onay]);
        if (!son) throw new ConflictException(makamEksik(eksik));
        const sonraki = sira.length > 1 && son.birim !== birim && !son.kisiler.some(x => x.id === user.id) ? son : null;
        if (gunAnahtari(k.bitisTarihi) <= gunAnahtari(simdi)) throw new ConflictException('Talep edilen bitiş tarihi geçti. Talebi reddedin, birim aksiyon alsın.');
        const imzala = (tx: Prisma.TransactionClient) => this.imzalar.akistaImzala(tx, belge, { userId: user.id, ad: user.displayName, unvan, makam, aciklama: metin, tarih: simdi, sonrakiMakam: sonraki?.makam ?? null });
        if (sonraki) {
            await this.yaz(k, 'ONAYLA', { onaylar, onayBirimi: sonraki.birim }, `${makam}: ${metin}`, imzala);
            return this.siradakineBildir(await this.bul(k.id));
        }
        const karar = { kabulEden: `${user.displayName}, ${makam}`, gerekce: k.gerekce, tarih: simdi, bitis: k.bitisTarihi, kisiId: user.id };
        if (k.kaynak === 'TEFTIS') await this.bulgular.riskKabulEdildi(k.kayitId, karar);
        else await this.eksiklikler.riskKabulEdildi(k.kayitId, karar);
        await this.yaz(k, 'ONAYLA', { onaylar, onayBirimi: null, durum: RISK_KABULU.KABUL, sonucTarihi: simdi }, `${makam}: ${metin}`, imzala);
        const ileti = `${adi(k)}. Bitiş: ${tarihYaz(k.bitisTarihi)}. Onaylayan: ${user.displayName}.`;
        await this.birime(k, 'Risk kabul edildi', ileti, 'success');
        await this.kaynagaBildir(k, 'Birimin risk kabulü onaylandı', `${k.birim}, ${ileti}`);
        await this.riske('Risk kabulü onaylandı', `${k.birim}, ${ileti}`, k.id, 'info');
    }

    /** Durum bu sırada değiştiyse yazmaz. */
    private async yaz(k: Kabul, islem: RiskKabuluIslemi, data: Prisma.RiskKabuluUncheckedUpdateManyInput, ayrinti: string, birlikte?: (tx: Prisma.TransactionClient) => Promise<() => Promise<unknown>>) {
        const imzaKaydi = await this.prisma.$transaction(async tx => {
            const { count } = await tx.riskKabulu.updateMany({ where: { id: k.id, durum: k.durum, onayBirimi: k.onayBirimi }, data: { ...data, asamaTarihi: new Date() } });
            if (!count) throw new ConflictException('Talep bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            return birlikte?.(tx);
        });
        await this.logla(k, RISK_KABULU_ISLEMLERI[islem].kayit, ayrinti);
        await imzaKaydi?.();
        await akisIlerledi('RISK_KABULU', k.id);
    }

    private logla = (k: Kabul, action: string, ayrinti: string) => this.kayitlar.createLog({ action, details: `${adi(k)}. ${ayrinti}`, targetType: 'RiskKabulu', targetId: k.id });

    /** Talep sonuçlanmadan yanıt süresi işlemez, sonuç olumsuzsa birim yeni süreyle aksiyon planını girer. */
    private yanitSuresiniBaslat = (k: Kabul) => (k.kaynak === 'TEFTIS' ? this.bulgular.yanitSuresiniYenile(k.kayitId) : this.eksiklikler.yanitSuresiniYenile(k.kayitId));

    private async kaydiYenidenAc(k: Kabul, neden: string) {
        if (k.kaynak === 'TEFTIS') await this.bulgular.riskKabuluSonaErdi(k.kayitId, neden);
        else await this.eksiklikler.riskKabuluSonaErdi(k.kayitId, neden);
        await this.birime(k, 'Risk kabulü sona erdi', `${adi(k)}. Aksiyon planı girin ya da yeniden risk kabulü isteyin.`, 'warning');
        await this.kaynagaBildir(k, 'Risk kabulü sona erdi', `${k.birim}, ${adi(k)}. Kayıt yeniden birimin yanıtını bekliyor.`);
    }

    // ------------------------------------------------------------ Bildirimler

    private async siradakineBildir(k: Kabul) {
        if (k.durum === RISK_KABULU.GORUSTE) return this.riske('Risk kabulü talebi görüşünüzü bekliyor', `${k.birim}, ${adi(k)}.`, k.id, 'warning');
        const { kisiler } = await this.makam(k);
        return bildir(this.prisma, kisiler.map(x => x.id), { title: 'Risk kabulü onayınızı bekliyor', description: `${k.birim}, ${adi(k)}.`, type: 'warning', category: 'Risk Kabulü', module: 'portal', link: `/portal/risk-kabulleri/${k.id}` });
    }
    private riske = (title: string, description: string, id: string, type: NotificationPayload['type']) =>
        this.bildirimler.notifyByPermission('RISK:ACCEPTANCE_REVIEW', { title, description, type, category: 'Risk Kabulü', module: 'risk', link: `/risk/acceptances/${id}` });
    private birime = (k: Kabul, title: string, description: string, type: NotificationPayload['type']) =>
        birimeBildir(this.prisma, YANIT[k.kaynak as RiskKabuluKaynagi], k.birim, null, { title, description, type, category: 'Risk Kabulü', link: `/portal/risk-kabulleri/${k.id}` });
    private kaynagaBildir = (k: Kabul, title: string, description: string) =>
        this.bildirimler.notifyByPermission(kaynakSahibi(k.kaynak as RiskKabuluKaynagi), { title, description, type: 'info', category: 'Risk Kabulü', module: MODUL[k.kaynak as RiskKabuluKaynagi], link: `${KAYIT_YOLU[k.kaynak as RiskKabuluKaynagi]}${k.kayitId}${k.kaynak === 'TEFTIS' ? '?tab=conciliation' : ''}` });

    // ------------------------------------------------------------ Süre

    /** Bir kayıttaki hata ötekilerin takibini durdurmaz, hata sunucu kaydına yazılır. */
    private async sirayla(durumlar: string[], is: (k: Kabul) => Promise<void>) {
        for (const k of await this.prisma.riskKabulu.findMany({ where: { durum: { in: durumlar } }, include: ALANLAR })) {
            await is(k).catch(hata => this.logger.error(`Risk kabulü takibi (${k.id}): ${hata?.message ?? hata}`));
        }
    }

    /** Bekleyen talep yanıt süresi kadar iş gününde bir hatırlatılır. İade edilen talep bu sürede düzeltilmezse düşer. */
    private async bekleyenleriIzle(bugun: Date) {
        const sure = getActiveGovernanceConfig().findingPolicy.unitResponseDeadlineDays;
        await this.sirayla(TALEP_SURUYOR, async k => {
            const gecen = isGunuFarki(k.asamaTarihi, bugun);
            if (k.durum === RISK_KABULU.ONAYDA && await this.onayiYukariTasi(k, gecen >= sure, bugun)) return;
            if (gecen < sure) return;
            if (k.durum !== RISK_KABULU.IADEDE) {
                if (gecen % sure) return;
                await this.siradakineBildir(k);
                await this.kaynagaBildir(k, 'Risk kabulü talebi sonuç bekliyor', `${k.birim}, ${adi(k)}. Bekleyen adım: ${RISK_KABULU_ADI[k.durum]}, ${gecen} iş günü.`);
                return;
            }
            const { count } = await this.prisma.riskKabulu.updateMany({ where: { id: k.id, durum: k.durum }, data: { durum: RISK_KABULU.GERI_CEKILDI, sonucNotu: 'İade edilen talep süresi içinde düzeltilmedi.', sonucTarihi: bugun } });
            if (!count) return;
            await this.logla(k, 'Risk kabulü talebi süresi dolduğu için kapandı', 'İade edilen talep süresi içinde düzeltilmedi.');
            await this.birime(k, 'Risk kabulü talebiniz kapandı', `${adi(k)}. İade edilen talep süresi içinde düzeltilmedi. Riski gidermek için aksiyon alın.`, 'warning');
        });
    }

    /**
     * Kadrosu boşalan ya da yanıt süresi boyunca bekletip hâlâ izinde olan ve vekili bulunmayan yöneticinin onayı bir üste geçer.
     * Üstte de onay verecek kimse yoksa sistem yöneticisi ve Risk Yönetimi haberdar edilir.
     */
    private async onayiYukariTasi(k: Kabul, sureDoldu: boolean, bugun: Date): Promise<boolean> {
        const { kisiler, makam } = await this.makam(k), bos = !kisiler.length;
        if (!bos && !(sureDoldu && kisiler.every(x => x.izinli))) return false;
        const yeni = await birUstMakam(this.prisma, await orgBirimleri(this.prisma), k.birim, k.onayBirimi, YANIT[k.kaynak as RiskKabuluKaynagi]);
        if (!yeni) {
            if (!bos) return false;
            const { eksik } = await this.sira(k), ileti = { title: 'Risk kabulünü onaylayacak yönetici yok', type: 'warning', category: 'Risk Kabulü' } as const;
            await this.bildirimler.notifyByPermission('ADMIN:ORG_MANAGE', { ...ileti, description: makamEksik(eksik), module: 'settings', link: '/settings/organization' });
            await this.riske(ileti.title, `${k.birim}, ${adi(k)}. ${makam} görevinde kimse yok. Kişi tanımlanınca talep kaldığı yerden devam eder.`, k.id, 'warning');
            return true;
        }
        const { count } = await this.prisma.riskKabulu.updateMany({ where: { id: k.id, durum: k.durum, onayBirimi: k.onayBirimi }, data: { onayBirimi: yeni.birim, asamaTarihi: bugun } });
        if (!count) return true;
        await this.imzalar.bekleyenMakamiDegistir('RiskKabulu', k.id, yeni.makam);
        await this.logla(k, 'Risk kabulünün onayı bir üst yöneticiye geçti', `${makam} ${bos ? 'görevinde kimse yok' : 'izinde ve vekili yok'}. Onayı ${yeni.makam} verecek.`);
        await this.siradakineBildir({ ...k, onayBirimi: yeni.birim });
        return true;
    }

    /** Süresi dolan kabulün kaydı yeniden açılır. Dolmasına 30 ve 7 gün kala birime haber verilir. */
    @ZamanlanmisGorev('20 8 * * *', 'Risk kabulü süre takibi')
    async sureleriIzle(bugun = new Date()) {
        await this.bekleyenleriIzle(bugun);
        await this.sirayla([RISK_KABULU.KABUL], async k => {
            const kalan = kalanGun(k.bitisTarihi, bugun);
            if (kalan < 0) {
                const { count } = await this.prisma.riskKabulu.updateMany({ where: { id: k.id, durum: RISK_KABULU.KABUL }, data: { durum: RISK_KABULU.SONA_ERDI, sonucNotu: 'Kabulün süresi doldu.', sonucTarihi: bugun } });
                if (!count) return;
                await this.logla(k, 'Risk kabulünün süresi doldu', `Bitiş: ${tarihYaz(k.bitisTarihi)}.`);
                await this.kaydiYenidenAc(k, `Risk kabulünün süresi ${tarihYaz(k.bitisTarihi)} tarihinde doldu.`);
                return;
            }
            const adim = HATIRLATMA_GUNLERI.filter(g => kalan <= g).pop();
            if (adim === undefined || (k.sonHatirlatma ?? Infinity) <= adim) return;
            await this.prisma.riskKabulu.update({ where: { id: k.id }, data: { sonHatirlatma: adim } });
            await this.birime(k, 'Risk kabulünün süresi doluyor', `${adi(k)}. Bitiş: ${tarihYaz(k.bitisTarihi)}. Süre dolunca kayıt yeniden açılır.`, 'warning');
        });
    }
}
