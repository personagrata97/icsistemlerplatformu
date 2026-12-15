import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RiskCalculationResult } from './risk-engine.types';

/**
 * Banka ve Dış Kaynaklı Mali Yükümlülük Sınırı Calculator
 * 
 * Mevzuat Dayanağı:
 * - Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik m.6
 * - Yürürlük Tarihi: 30/05/2025 Değişikliği
 * - Kural: Bankalardan ve dış kaynaklardan sağlanan toplam finansman/borçlanma tutarı, öz kaynak tutarının %30'unu aşamaz.
 */
@Injectable()
export class FinancialLiabilityCalculator {
    constructor(private prisma: PrismaService) { }

    async calculate(): Promise<RiskCalculationResult> {
        // Aktif finansman toplamı (SQL Aggregate - bellek dostu)
        let toplamFinansman = 0;
        let pozisyon: any = null;
        if (typeof this.prisma.sozlesme?.aggregate === 'function') {
            const [agg, poz] = await Promise.all([
                this.prisma.sozlesme.aggregate({
                    where: { durum: 'AKTIF' },
                    _sum: { toplam_tutar: true },
                }),
                this.prisma.likiditePozisyonu?.findFirst
                    ? this.prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' } })
                    : Promise.resolve(null),
            ]);
            toplamFinansman = Number(agg?._sum?.toplam_tutar || 0);
            pozisyon = poz;
        } else {
            const [sozlesmeler, poz] = await Promise.all([
                this.prisma.sozlesme.findMany({ where: { durum: 'AKTIF' } }),
                this.prisma.likiditePozisyonu?.findFirst
                    ? this.prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' } })
                    : Promise.resolve(null),
            ]);
            toplamFinansman = sozlesmeler.reduce((acc, s) => acc + Number(s.toplam_tutar), 0);
            pozisyon = poz;
        }

        // Şirket öz kaynağı (likidite pozisyonundan okunur; 6361 s. Kanun 100M TL asgari ödenmiş sermaye tabanı)
        const likitToplam = pozisyon ? Number(pozisyon.nakit || 0) + Number(pozisyon.likit_varlik || 0) : 0;
        const ozkaynak = Math.max(likitToplam, 100_000_000);
        
        // Dış kaynak borçlanma tutarı (gerçek pozisyon 0 ise 0 olarak kabul edilir; sahte %15 varsayımı yapılmaz)
        const bankaBorclanmaTutar = pozisyon ? Number(pozisyon.kisa_vadeli_yukumluluk || 0) : 0;

        const borclanmaOzkaynakOrani = ozkaynak > 0 ? (bankaBorclanmaTutar / ozkaynak) * 100 : 0;

        let riskSeviyesi: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
        let mesaj = '✅ Banka ve mali yükümlülükler öz kaynağın %30 yasal sınırı dahilindedir.';

        if (borclanmaOzkaynakOrani > 30) {
            riskSeviyesi = 'RED';
            mesaj = `🚨 YASAL İHLAL: Banka ve mali yükümlülük tutarı öz kaynağın %${borclanmaOzkaynakOrani.toFixed(1)}'ine ulaştı (%30 üst sınırı aşıldı)!`;
        } else if (borclanmaOzkaynakOrani > 25) {
            riskSeviyesi = 'YELLOW';
            mesaj = `⚠️ ERKEN UYARI: Mali yükümlülüklerin öz kaynağa oranı %${borclanmaOzkaynakOrani.toFixed(1)} ile %30 sınırına yaklaştı.`;
        }

        return {
            kpi_kodu: 'MALI_YUKUMLULUK_OZKAYNAK',
            deger: borclanmaOzkaynakOrani,
            risk_seviyesi: riskSeviyesi,
            detay: {
                banka_borclanma_tutar: bankaBorclanmaTutar,
                ozkaynak_tutar: ozkaynak,
                yasal_limit_orani: 30,
                bddk_mesaji: mesaj,
                mevzuat_dayanak: 'TFŞ Yönetmeliği m.6 (30/05/2025 değişikliği): Bankalardan sağlanan finansman tutarı öz kaynak tutarının %30’unu aşamaz.'
            },
        };
    }
}
