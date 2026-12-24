import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RiskCalculationResult } from './risk-engine.types';
import { resolveEffectiveEquity } from './balance-sheet.util';

/**
 * Öz Kaynak Yeterlilik Oranı Hesaplama Modülü
 * 
 * Mevzuat Dayanağı: Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet
 * Esasları Hakkında Yönetmelik
 * 
 * Kural: Bir önceki çeyrek dönem itibarıyla hesaplanan öz kaynağın,
 * toplam sözleşme tutarına oranı asgari %3 olmalıdır.
 * 
 * Hesaplama:
 *   Öz Kaynak Yeterlilik Oranı = Öz Kaynak / Toplam Sözleşme Tutarı * 100
 *   Asgari Sınır: %3
 */
@Injectable()
export class EquityRatioCalculator {
    constructor(private prisma: PrismaService) { }

    async calculate(): Promise<RiskCalculationResult> {
        // 1. Toplam Sözleşme Tutarı (SQL Aggregate - tüm tabloyu belleğe çekmeden)
        let toplamSozlesmeTutari = 0;
        if (typeof this.prisma.sozlesme?.aggregate === 'function') {
            const agg = await this.prisma.sozlesme.aggregate({
                where: { durum: { not: 'IPTAL' } },
                _sum: { toplam_tutar: true },
            });
            toplamSozlesmeTutari = Number(agg?._sum?.toplam_tutar || 0);
        } else {
            const tumSozlesmeler = await this.prisma.sozlesme.findMany({
                where: { durum: { not: 'IPTAL' } },
                select: { toplam_tutar: true },
            });
            toplamSozlesmeTutari = tumSozlesmeler.reduce((sum, s) => sum + Number(s.toplam_tutar), 0);
        }

        // 2. Gerçek Bilanço Öz Kaynak öncelikli; girilmemişse son likidite pozisyonu nakit + likit varlık yedeği
        const [equityRes, pozisyon] = await Promise.all([
            resolveEffectiveEquity(this.prisma),
            this.prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' } }),
        ]);

        const fallbackOzkaynak = pozisyon
            ? Number(pozisyon.nakit) + Number(pozisyon.likit_varlik)
            : 0;
        const ozkaynak = equityRes.kaynak === 'GERCEK_BILANCO' ? equityRes.ozkaynak : fallbackOzkaynak;

        // 3. Hesaplama
        const ozkaynakOrani = toplamSozlesmeTutari > 0
            ? (ozkaynak / toplamSozlesmeTutari) * 100
            : (ozkaynak > 0 ? 100 : 0);

        // 4. Risk Seviyesi — Asgari %3
        let riskSeviyesi: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
        let mesaj = '✅ Öz Kaynak yeterlilik oranı mevzuat sınırları içinde.';

        if (ozkaynakOrani < 3) {
            riskSeviyesi = 'RED';
            mesaj = '🚨 YASAL İHLAL: Öz Kaynak oranı %3 asgari sınırının altında! Sermaye artırımı gereklidir.';
        } else if (ozkaynakOrani < 5) {
            riskSeviyesi = 'YELLOW';
            mesaj = '⚠️ ERKEN UYARI: Öz Kaynak oranı %5\'in altında. %3 yasal sınırına yaklaşılıyor.';
        }

        return {
            kpi_kodu: 'OZKAYNAK_YETERLILIK',
            deger: ozkaynakOrani,
            risk_seviyesi: riskSeviyesi,
            veriYok: equityRes.kaynak !== 'GERCEK_BILANCO' && !pozisyon,
            detay: {
                ozkaynak: ozkaynak,
                ozkaynak_kaynagi: equityRes.kaynak,
                bilanco_donemi: equityRes.donemTarihi,
                eksik_veri_uyarisi: equityRes.eksikVeriUyarisi,
                toplam_sozlesme_tutari: toplamSozlesmeTutari,
                asgari_sinir_yuzde: 3,
                bddk_mesaji: mesaj,
                mevzuat_dayanak: 'TFŞ Kuruluş ve Faaliyet Yönetmeliği — Öz Kaynak, toplam sözleşme tutarının asgari %3\'ü olmalıdır.'
            },
        };
    }
}
