import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { computeLyoRegulatoryTrackers } from './balance-sheet.util';

/**
 * BDDK BVTS (Bankacılık Veri Transfer Sistemi) Formatında Rapor Üretici
 */
@Injectable()
export class BddkExportService {
    private readonly kurumKodu: string;
    private readonly lyoRaporKodu: string;
    private readonly nplRaporKodu: string;

    constructor(private prisma: PrismaService) {
        this.kurumKodu = process.env.BDDK_KURUM_KODU || 'TS-001';
        this.lyoRaporKodu = process.env.BDDK_LYO_RAPOR_KODU || 'BDDK_HFT_LYO_01';
        this.nplRaporKodu = process.env.BDDK_NPL_RAPOR_KODU || 'BDDK_AYL_NPL_02';
    }

    /**
     * Haftalık LYO (Likidite Yeterlilik Oranı) BVTS Cetveli
     * 28 Kasım 2025 tarih ve 33091 sayılı RG Tebliği Md. 4 uyarınca son 7 günün basit aritmetik ortalaması
     */
    async generateWeeklyLiquidityReport() {
        const bugun = new Date();
        const birHaftaOnce = new Date();
        birHaftaOnce.setDate(bugun.getDate() - 7);

        let pozisyonlar = await this.prisma.likiditePozisyonu.findMany({
            where: {
                tarih: {
                    gte: birHaftaOnce,
                    lte: bugun,
                }
            },
            orderBy: { tarih: 'asc' },
        });

        if (pozisyonlar.length === 0) {
            const sonYedi = await this.prisma.likiditePozisyonu.findMany({
                orderBy: { tarih: 'desc' },
                take: 7,
            });
            pozisyonlar = sonYedi.reverse();
        }

        let detaySatirlari: Array<{
            rapor_tarihi: string;
            kpi: string;
            deger: string;
            durum: string;
            nakit?: number;
            likit_varlik?: number;
            toplam_giris?: number;
            teslimat_yukumlulugu_30gun?: number;
            kisa_vadeli_yukumluluk?: number;
            toplam_cikis?: number;
        }> = [];

        let toplamDeger = 0;

        if (pozisyonlar.length > 0) {
            detaySatirlari = pozisyonlar.map((p) => {
                const nakit = Number(p.nakit || 0);
                const likitVarlik = Number(p.likit_varlik || 0);
                const teslimatCikis = Number(p.teslimat_yukumlulugu_30gun || 0);
                const kisaVadeliCikis = Number(p.kisa_vadeli_yukumluluk || 0);
                const toplamGiris = nakit + likitVarlik;
                const toplamCikis = teslimatCikis + kisaVadeliCikis;
                const lyoYuzde = toplamCikis > 0 ? (toplamGiris / toplamCikis) * 100 : (toplamGiris > 0 ? 999 : 100);
                const durum = lyoYuzde < 100 ? 'RED' : (lyoYuzde < 200 ? 'YELLOW' : 'GREEN');
                toplamDeger += lyoYuzde;
                return {
                    rapor_tarihi: p.tarih.toISOString().split('T')[0],
                    kpi: 'LYO',
                    deger: lyoYuzde.toFixed(2),
                    durum,
                    nakit,
                    likit_varlik: likitVarlik,
                    toplam_giris: toplamGiris,
                    teslimat_yukumlulugu_30gun: teslimatCikis,
                    kisa_vadeli_yukumluluk: kisaVadeliCikis,
                    toplam_cikis: toplamCikis,
                };
            });
        } else {
            const ozetler = await this.prisma.gunlukRiskOzet.findMany({
                where: {
                    kpi_kodu: 'LCR',
                    senaryo_kodu: 'BAZ',
                    tarih: {
                        gte: birHaftaOnce,
                        lte: bugun
                    }
                },
                orderBy: { tarih: 'asc' }
            });
            detaySatirlari = ozetler.map(o => {
                toplamDeger += Number(o.deger);
                return {
                    rapor_tarihi: o.tarih.toISOString().split('T')[0],
                    kpi: 'LYO',
                    deger: Number(o.deger).toFixed(2),
                    durum: o.risk_seviyesi
                };
            });
        }

        const haftalikOrtalama = detaySatirlari.length > 0 ? (toplamDeger / detaySatirlari.length) : 0;
        const uyumDurumu =
            detaySatirlari.length === 0
                ? 'VERI_YOK'
                : haftalikOrtalama < 100
                    ? 'İHLAL'
                    : haftalikOrtalama < 120
                        ? 'BDDK_BILDIRIM'
                        : haftalikOrtalama < 200
                            ? 'ERKEN_UYARI'
                            : 'UYUMLU';

        const donemBas = detaySatirlari.length > 0 ? detaySatirlari[0].rapor_tarihi : birHaftaOnce.toISOString().split('T')[0];
        const donemBit = detaySatirlari.length > 0 ? detaySatirlari[detaySatirlari.length - 1].rapor_tarihi : bugun.toISOString().split('T')[0];

        // Raporun doğrulanabilirliği için kaynak sözleşmeleri ve RG 33091 yıllık/6 haftalık takip serisini çekiyoruz
        const currentYear = bugun.getFullYear();
        const yearStart = new Date(Date.UTC(currentYear, 0, 1));
        const [sozlesmeler, yearlyPositions] = await Promise.all([
            this.prisma.sozlesme.findMany({
                include: { musteri: true, odeme_hareketleri: { select: { gecikme_gun: true } } },
                orderBy: { sozlesme_id: 'asc' }
            }),
            this.prisma.likiditePozisyonu.findMany({
                where: { tarih: { gte: yearStart, lte: bugun } },
                orderBy: { tarih: 'asc' },
            }),
        ]);

        const trackers = computeLyoRegulatoryTrackers(
            yearlyPositions.map((p) => {
                const tg = Number(p.nakit || 0) + Number(p.likit_varlik || 0);
                const tc = Number(p.teslimat_yukumlulugu_30gun || 0) + Number(p.kisa_vadeli_yukumluluk || 0);
                const lyo = tc > 0 ? (tg / tc) * 100 : (tg > 0 ? 999 : 100);
                return { tarih: p.tarih, gunluk_lyo: lyo };
            }),
            currentYear
        );

        return {
            kurum_kodu: this.kurumKodu,
            rapor_kodu: this.lyoRaporKodu,
            rapor_donemi: `${donemBas} / ${donemBit}`,
            gun_sayisi: detaySatirlari.length,
            haftalik_ortalama_lyo: haftalikOrtalama.toFixed(2),
            yasal_sinir: '100.00',
            uyum_durumu: uyumDurumu,
            ...trackers,
            gunluk_detaylar: detaySatirlari,
            kaynak_veriler: sozlesmeler.map(s => ({
                sozlesme_no: s.sozlesme_id,
                ad_soyad: s.musteri?.ad_soyad || '—',
                segment: s.musteri?.segment || '—',
                bolge: s.musteri?.bolge || '—',
                sube: s.musteri?.sube || '—',
                tutar: Number(s.toplam_tutar),
                vade: s.vade,
                gecikme_gunu: s.odeme_hareketleri.reduce((max, h) => Math.max(max, h.gecikme_gun), 0),
                durum: s.durum
            }))
        };
    }

    /**
     * Aylık NPL Raporu BVTS Cetveli
     */
    async generateMonthlyNplReport() {
        // En güncel BAZ senaryo NPL özetini al
        const sonOzet = await this.prisma.gunlukRiskOzet.findFirst({
            where: { kpi_kodu: 'NPL', senaryo_kodu: 'BAZ' },
            orderBy: { tarih: 'desc' }
        });

        // Raporun doğrulanabilirliği için kaynak sözleşmeleri çekiyoruz
        const sozlesmeler = await this.prisma.sozlesme.findMany({
            include: { musteri: true, odeme_hareketleri: { select: { gecikme_gun: true } } },
            orderBy: { sozlesme_id: 'asc' }
        });

        return {
            kurum_kodu: this.kurumKodu,
            rapor_kodu: this.nplRaporKodu,
            donem: new Date().toISOString().substring(0, 7), // YYYY-MM
            npl_orani: sonOzet ? Number(sonOzet.deger).toFixed(2) : '0.00',
            yasal_sinir: '5.00', // Sektörel takip sınırı
            durum: (sonOzet && Number(sonOzet.deger) > 5) ? 'İHLAL' : 'UYUMLU',
            kaynak_veriler: sozlesmeler.map(s => ({
                sozlesme_no: s.sozlesme_id,
                ad_soyad: s.musteri?.ad_soyad || '—',
                segment: s.musteri?.segment || '—',
                bolge: s.musteri?.bolge || '—',
                sube: s.musteri?.sube || '—',
                tutar: Number(s.toplam_tutar),
                vade: s.vade,
                gecikme_gunu: s.odeme_hareketleri.reduce((max, h) => Math.max(max, h.gecikme_gun), 0),
                durum: s.durum
            }))
        };
    }
}
