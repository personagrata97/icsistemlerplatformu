import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AyarDegerleri, ayarlariOku } from './tarama-ayarlari';
import {
    acikSenaryolar, BIRIKIM_ODEMELERI, cokluSozlesmeTara, devirleriTara, fesihleriTara, GelirKaydi, gelirleriTara, GIREN_ODEMELER, hareketleriTara, OrtakBilgi, ortakBilgileriTara, SenaryoUyarisi, tahsisatlariTara, uyruklariTara,
} from './vaka/senaryolar';
import { VakaService } from './vaka/vaka.service';

const GUN = 86400000;

/** Şüpheli işlem taraması. Sonuçlar vakalara yazılır; taramayı ya da veri yüklemeyi yapana kimin hakkında uyarı çıktığı dönmez. */
@Injectable()
export class MasakService {
    private readonly logger = new Logger(MasakService.name);

    constructor(private prisma: PrismaService, private vakalar: VakaService) { }

    taramaHatasiniBildir() {
        return this.vakalar.isBildir(null, null, ['SANCTION:CASE_WORK'], 'Günlük tarama tamamlanamadı. Ekrandan yeniden başlatın.');
    }

    /** oncekiHareket: yeni yüklemeden önceki son ödemenin tarihi. Arada boşluk kalmasın diye tarama en geç o günden başlar. */
    async tara({ baslatanId, oncekiHareket }: { baslatanId?: string; oncekiHareket?: Date | null } = {}) {
        const bugun = new Date(), baslangic = new Date(Math.min(bugun.getTime() - 30 * GUN, oncekiHareket ? oncekiHareket.getTime() : Infinity));
        const uyarilar = await this.uyarilariBul(await ayarlariOku(this.prisma), bugun, baslangic);
        const adlar = new Map((await this.musteriAdlari([...new Set(uyarilar.map(u => u.musteriId))])).map(m => [m.musteri_id, m.ad_soyad]));
        const sonuc = await this.vakalar.uyariEkle(uyarilar.map(u => ({ ...u, kaynak: 'SENARYO', konu: adlar.get(u.musteriId) ?? u.musteriId })));
        if (sonuc.yeniUyari) await this.vakalar.isBildir(sonuc.vakaIds.length === 1 ? sonuc.vakaIds[0] : null, baslatanId, ['SANCTION:CASE_WORK']);
        this.logger.log(`Şüpheli işlem taraması: ${uyarilar.length} uyarı, ${sonuc.yeniUyari} yeni.`);
        return { yeniUyari: sonuc.yeniUyari, yeniVaka: sonuc.yeniVaka };
    }

    private async musteriAdlari(idler: string[]) {
        const adlar: { musteri_id: string; ad_soyad: string }[] = [];
        for (let i = 0; i < idler.length; i += 500) adlar.push(...await this.prisma.musteri.findMany({ where: { musteri_id: { in: idler.slice(i, i + 500) } }, select: { musteri_id: true, ad_soyad: true } }));
        return adlar;
    }

    /** Yazmadan, verilen ayarlarla son 90 günde hangi senaryonun kaç uyarı üreteceği */
    async uyariSayilari(ayar: AyarDegerleri): Promise<Record<string, number>> {
        const bugun = new Date(), sayi: Record<string, number> = {};
        for (const { senaryo } of await this.uyarilariBul(ayar, bugun, new Date(bugun.getTime() - 90 * GUN))) sayi[senaryo] = (sayi[senaryo] ?? 0) + 1;
        return sayi;
    }

    /** Ödemeler verilen günden, sözleşme olayları son bir yıldan taranır. */
    private async uyarilariBul(ayar: AyarDegerleri, bugun: Date, baslangic: Date): Promise<SenaryoUyarisi[]> {
        const geri = (gun: number, kimden = bugun) => new Date(kimden.getTime() - gun * GUN), birYil = geri(365);
        const pencere = Math.max(...['parcaliOdemeGun', 'nakitGun', 'farkliKisiGun'].map(ayar.sayi));
        const tarihler = { tahsisat_hakedis_tarihi: true, teslim_tarihi_planlanan: true, teslim_tarihi_gerceklesen: true };
        const [hareketler, devirler, fesihler, yeniler, tahsisatlar, gelirler, telefonlar, adresler, yabancilar] = await Promise.all([
            // Toplu bakan senaryolar geriye baktığı için ödemeler o kadar gün önceden okunur.
            this.prisma.odemeHareketi.findMany({
                where: { tarih: { gte: geri(pencere, baslangic), lte: bugun } },
                select: {
                    hareket_id: true, tarih: true, tutar: true, tip: true, alacakliTuru: true, alacakliAdSoyad: true, alacakliIban: true, ibanSahipligiDogrulandi: true, kanal: true, odeyenAdSoyad: true, odeyenOzeti: true,
                    sozlesme: { select: { musteri_id: true, musteri: { select: { musteriTuru: true, ad_soyad: true, kimlikOzeti: true, uyruk: true } } } },
                },
            }),
            this.prisma.sozlesmeDevri.findMany({
                where: { tarih: { gte: birYil, lte: bugun } },
                select: { id: true, sozlesme_id: true, tarih: true, devredenAd: true, devredenOzeti: true, devralanAd: true, devralanOzeti: true, yakinlik: true, sozlesme: { select: { musteri_id: true, toplam_tutar: true, baslangic_tarihi: true, ...tarihler } } },
            }),
            this.prisma.sozlesme.findMany({
                where: { OR: [{ fesihTalepTarihi: { gte: birYil } }, { fesihTalepTarihi: null, iptal_tarihi: { gte: birYil } }] },
                select: { sozlesme_id: true, musteri_id: true, toplam_tutar: true, baslangic_tarihi: true, fesihTalepTarihi: true, iptal_tarihi: true, sube: true },
            }),
            this.prisma.sozlesme.findMany({ where: { baslangic_tarihi: { gte: birYil } }, select: { sozlesme_id: true, musteri_id: true, toplam_tutar: true, baslangic_tarihi: true, sube: true } }),
            this.prisma.sozlesme.findMany({
                where: { OR: [{ teslim_tarihi_gerceklesen: { gte: birYil } }, { teslim_tarihi_gerceklesen: null, tahsisat_hakedis_tarihi: { gte: birYil, lte: geri(-ayar.sayi('topluOdemeGun')) } }] },
                select: {
                    sozlesme_id: true, musteri_id: true, toplam_tutar: true, ...tarihler,
                    odeme_hareketleri: { where: { tip: { in: BIRIKIM_ODEMELERI }, tarih: { gte: geri(ayar.sayi('topluOdemeGun') + 1, birYil), lte: bugun } }, select: { tarih: true, tutar: true } },
                },
            }),
            this.gelirler(birYil, bugun), this.ortakBilgiler('telefon', ayar), this.ortakBilgiler('adres', ayar),
            this.prisma.musteri.findMany({ where: { uyruk: { not: 'TR' } }, select: { musteri_id: true, uyruk: true } }),
        ]);
        return acikSenaryolar([
            ...hareketleriTara(hareketler, ayar, baslangic), ...devirleriTara(devirler, ayar), ...fesihleriTara(fesihler, ayar), ...cokluSozlesmeTara(yeniler, ayar), ...tahsisatlariTara(tahsisatlar, ayar),
            ...gelirleriTara(gelirler, ayar, bugun), ...ortakBilgileriTara([...telefonlar, ...adresler], ayar), ...uyruklariTara(yabancilar, ayar, bugun),
        ], ayar);
    }

    /** Geliri bildirilen müşterilerin verilen aralıkta yatırdığı toplam */
    private async gelirler(bas: Date, son: Date): Promise<GelirKaydi[]> {
        const musteriler = await this.prisma.musteri.findMany({ where: { aylikGelir: { gt: 0 } }, select: { musteri_id: true, aylikGelir: true, sozlesmeler: { select: { sozlesme_id: true } } } });
        if (!musteriler.length) return [];
        const odenen = new Map((await this.prisma.odemeHareketi.groupBy({ by: ['sozlesme_id'], where: { tip: { in: GIREN_ODEMELER }, tarih: { gte: bas, lte: son } }, _sum: { tutar: true } })).map(o => [o.sozlesme_id, Number(o._sum.tutar) || 0]));
        return musteriler.map(m => ({ musteriId: m.musteri_id, aylikGelir: Number(m.aylikGelir), odenen: m.sozlesmeler.reduce((t, s) => t + (odenen.get(s.sozlesme_id) ?? 0), 0) }));
    }

    /** Aynı telefonu ya da adresi bildiren müşteriler */
    private async ortakBilgiler(alan: 'telefon' | 'adres', ayar: AyarDegerleri): Promise<OrtakBilgi[]> {
        const ozet = `${alan}Ozeti` as 'telefonOzeti' | 'adresOzeti';
        const gruplar = await (this.prisma.musteri as any).groupBy({ by: [ozet], where: { [ozet]: { not: null } }, having: { [ozet]: { _count: { gte: ayar.sayi('ortakIletisimAdet') } } } }) as Record<string, string>[];
        const sonuc: OrtakBilgi[] = [];
        for (const g of gruplar) sonuc.push({ alan, ozet: g[ozet], musteriler: await this.prisma.musteri.findMany({ where: { [ozet]: g[ozet] }, select: { musteri_id: true, risk_grubu_kodu: true, created_at: true } }) });
        return sonuc;
    }

    /** Süresi yaklaşan ve geçen vakalar; beş iş günü kala, son iki iş gününde ve geçtikten sonra her iş günü hatırlatılır. */
    async sureleriHatirlat() {
        for (const { id, sure: { kalan } } of await this.vakalar.suresiIsleyenler()) {
            if (kalan !== 5 && kalan > 2) continue;
            const metin = kalan < 0 ? 'Süresi geçen işiniz var.' : kalan === 0 ? 'Bugün bitmesi gereken işiniz var.' : `${kalan} iş günü kalan işiniz var.`;
            await this.vakalar.isBildir(id, null, kalan > 2 ? ['SANCTION:CASE_WORK'] : undefined, metin);
        }
    }
}
