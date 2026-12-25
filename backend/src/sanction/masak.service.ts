import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AyarDegerleri, ayarlariOku } from './tarama-ayarlari';
import { acikSenaryolar, cokluSozlesmeTara, hareketleriTara, SenaryoUyarisi, sozlesmeleriTara, uyruklariTara } from './vaka/senaryolar';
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

    private async uyarilariBul(ayar: AyarDegerleri, bugun: Date, baslangic: Date): Promise<SenaryoUyarisi[]> {
        const [hareketler, sozlesmeler, toplamlar, musteriler] = await Promise.all([
            // Parçalı ödeme geriye baktığı için hareketler o kadar gün önceden okunur.
            this.prisma.odemeHareketi.findMany({
                where: { tarih: { gte: new Date(baslangic.getTime() - ayar.sayi('parcaliOdemeGun') * GUN), lte: bugun } },
                select: {
                    hareket_id: true, tarih: true, tutar: true, tip: true, alacakliTuru: true, alacakliAdSoyad: true, alacakliIban: true, ibanSahipligiDogrulandi: true,
                    sozlesme: { select: { musteri_id: true, musteri: { select: { musteriTuru: true } } } },
                },
            }),
            this.prisma.sozlesme.findMany({
                where: { OR: [{ devirVarMi: true }, { fesihTalepTarihi: { not: null } }] },
                select: { sozlesme_id: true, musteri_id: true, toplam_tutar: true, baslangic_tarihi: true, fesihTalepTarihi: true, devirVarMi: true, devirTarihi: true, devralanAdSoyad: true },
            }),
            this.prisma.sozlesme.groupBy({ by: ['musteri_id'], where: { durum: 'AKTIF' }, _count: true, _sum: { toplam_tutar: true } }),
            this.prisma.musteri.findMany({ where: { uyruk: { not: 'TR' } }, select: { musteri_id: true, uyruk: true } }),
        ]);
        return acikSenaryolar([
            ...hareketleriTara(hareketler as any, ayar, baslangic), ...sozlesmeleriTara(sozlesmeler, ayar),
            ...cokluSozlesmeTara(toplamlar.map(t => ({ musteri_id: t.musteri_id, adet: t._count, tutar: Number(t._sum.toplam_tutar) || 0 })), ayar, bugun), ...uyruklariTara(musteriler, ayar, bugun),
        ], ayar);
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
