import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RiskCalculationResult } from './risk-engine.types';
import { resolveEffectiveEquity } from './balance-sheet.util';

/**
 * Toplam Finansman Limiti Hesaplama Modülü
 * 
 * Mevzuat Dayanağı: Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet
 * Esasları Hakkında Yönetmelik
 * 
 * Kural: Bir şirket tarafından sağlanabilecek toplam finansman tutarı,
 * tasarruf fon havuzu ile öz kaynaklarının toplamının %200'ünü aşamaz.
 * 
 * Hesaplama:
 *   Kullanım Oranı = Toplam Sağlanan Finansman / (Fon Havuzu + Öz Kaynak) * 100
 *   Limit: %200
 */
@Injectable()
export class FinancingLimitCalculator {
    constructor(private prisma: PrismaService) { }

    async calculate(): Promise<RiskCalculationResult> {
        // 1. Toplam Sağlanan Finansman + 2. Fon Havuzu + 3. Öz Kaynak (Paralel SQL Aggregate)
        let toplamSaglananFinansman = 0;
        let fonHavuzu = 0;
        let pozisyon: any = null;
        if (typeof this.prisma.sozlesme?.aggregate === 'function') {
            const [teslimatAgg, aktifAgg, poz] = await Promise.all([
                this.prisma.sozlesme.aggregate({
                    where: {
                        teslim_tarihi_gerceklesen: { not: null },
                        durum: { not: 'IPTAL' },
                    },
                    _sum: { toplam_tutar: true },
                }),
                this.prisma.sozlesme.aggregate({
                    where: { durum: 'AKTIF' },
                    _sum: { toplam_tutar: true },
                }),
                this.prisma.likiditePozisyonu.findFirst({
                    orderBy: { tarih: 'desc' },
                }),
            ]);
            toplamSaglananFinansman = Number(teslimatAgg?._sum?.toplam_tutar || 0);
            fonHavuzu = Number(aktifAgg?._sum?.toplam_tutar || 0);
            pozisyon = poz;
        } else {
            const teslimatYapilmis = await this.prisma.sozlesme.findMany({
                where: { teslim_tarihi_gerceklesen: { not: null }, durum: { not: 'IPTAL' } },
                select: { toplam_tutar: true },
            });
            toplamSaglananFinansman = teslimatYapilmis.reduce((sum, s) => sum + Number(s.toplam_tutar), 0);
            const aktifler = await this.prisma.sozlesme.findMany({
                where: { durum: 'AKTIF' },
                select: { toplam_tutar: true },
            });
            fonHavuzu = aktifler.reduce((sum, s) => sum + Number(s.toplam_tutar), 0);
            pozisyon = await this.prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' } });
        }
        const equityRes = await resolveEffectiveEquity(this.prisma);
        const fallbackOzkaynak = pozisyon
            ? Number(pozisyon.nakit || 0) + Number(pozisyon.likit_varlik || 0)
            : 0;
        const ozkaynak = equityRes.kaynak === 'GERCEK_BILANCO' ? equityRes.ozkaynak : fallbackOzkaynak;
        const etkinFonHavuzu = equityRes.tasarrufFonHavuzu !== null && equityRes.tasarrufFonHavuzu > 0
            ? equityRes.tasarrufFonHavuzu
            : fonHavuzu;

        // 4. Hesaplama
        const tabanTutar = etkinFonHavuzu + ozkaynak;
        const yasalLimit = tabanTutar * 2.0; // %200 sınır
        const kullanimOrani = tabanTutar > 0
            ? (toplamSaglananFinansman / tabanTutar) * 100
            : 0;

        // 5. Risk Seviyesi
        let riskSeviyesi: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
        let mesaj = '✅ Toplam finansman limiti mevzuat sınırları içinde.';

        if (kullanimOrani > 200) {
            riskSeviyesi = 'RED';
            mesaj = '🚨 YASAL İHLAL: Toplam finansman tutarı, fon havuzu + öz kaynak toplamının %200\'ünü aştı!';
        } else if (kullanimOrani > 170) {
            riskSeviyesi = 'YELLOW';
            mesaj = '⚠️ ERKEN UYARI: Kullanım oranı %170\'i geçti. %200 yasal sınırına yaklaşılıyor.';
        }

        return {
            kpi_kodu: 'FINANSMAN_LIMITI',
            deger: kullanimOrani,
            risk_seviyesi: riskSeviyesi,
            detay: {
                toplam_saglanan_finansman: toplamSaglananFinansman,
                fon_havuzu: etkinFonHavuzu,
                ozkaynak: ozkaynak,
                ozkaynak_kaynagi: equityRes.kaynak,
                bilanco_donemi: equityRes.donemTarihi,
                eksik_veri_uyarisi: equityRes.eksikVeriUyarisi,
                taban_tutar: tabanTutar,
                yasal_limit: yasalLimit,
                bddk_mesaji: mesaj,
                mevzuat_dayanak: 'TFŞ Kuruluş ve Faaliyet Yönetmeliği — Toplam finansman, fon havuzu + öz kaynak toplamının %200\'ünü aşamaz.'
            },
        };
    }
}
