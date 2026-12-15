import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RiskCalculationResult, ScenarioParameters } from './risk-engine.types';

/**
 * Teslimat Baskısı (Delivery Pressure) Calculator
 * Hesaplama (BDDK/FKB Faz 3): Önümüzdeki 12 Ay Teslimat Taahhüdü / Mevcut Fon Havuzu Büyüklüğü
 */
@Injectable()
export class DeliveryPressureCalculator {
    constructor(private prisma: PrismaService) { }

    async calculate(params?: ScenarioParameters): Promise<RiskCalculationResult> {
        const bugun = new Date();
        const onIkiAySonra = new Date();
        onIkiAySonra.setMonth(bugun.getMonth() + 12);

        // 1. Önümüzdeki 12 Ay Teslimat Taahhüdü + 2. Mevcut Nakit + 3. 12 Aylık Taksit Hacmi (Paralel SQL Aggregate)
        let teslimatTaahhudu12Ay = 0;
        let teslimatAdedi = 0;
        let pozisyon: any = null;
        let gelecek12AyTaksitHacmi = 0;

        if (typeof this.prisma.sozlesme?.aggregate === 'function') {
            const [teslimatAgg, poz, aktifTaksitAgg] = await Promise.all([
                this.prisma.sozlesme.aggregate({
                    where: {
                        teslim_tarihi_planlanan: {
                            gte: bugun,
                            lte: onIkiAySonra,
                        },
                        durum: 'AKTIF',
                    },
                    _sum: { toplam_tutar: true },
                    _count: true,
                }),
                this.prisma.likiditePozisyonu.findFirst({
                    orderBy: { tarih: 'desc' },
                }),
                this.prisma.sozlesme.aggregate({
                    where: { durum: 'AKTIF' },
                    _sum: { taksit_tutari: true },
                }),
            ]);
            teslimatTaahhudu12Ay = Number(teslimatAgg?._sum?.toplam_tutar || 0);
            teslimatAdedi = teslimatAgg?._count || 0;
            pozisyon = poz;
            gelecek12AyTaksitHacmi = Number(aktifTaksitAgg?._sum?.taksit_tutari || 0) * 12;
        } else {
            const teslimatlar = await this.prisma.sozlesme.findMany({
                where: { teslim_tarihi_planlanan: { gte: bugun, lte: onIkiAySonra }, durum: 'AKTIF' },
            });
            teslimatTaahhudu12Ay = teslimatlar.reduce((sum, s) => sum + Number(s.toplam_tutar), 0);
            teslimatAdedi = teslimatlar.length;
            pozisyon = await this.prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' } });
            const aktifler = await this.prisma.sozlesme.findMany({ where: { durum: 'AKTIF' } });
            gelecek12AyTaksitHacmi = aktifler.reduce((sum, s) => sum + (Number(s.taksit_tutari) * 12), 0);
        }

        // Senaryo uygula (Teslimat öne çekilmesi veya maliyet artışı şoku - NaN korumalı)
        const teslimatArtis = Number(params?.teslimat_artis || 0);
        if (Number.isFinite(teslimatArtis) && teslimatArtis > 0) {
            teslimatTaahhudu12Ay = teslimatTaahhudu12Ay * (1 + teslimatArtis);
        }

        const mevcutNakit = pozisyon ? Number(pozisyon.nakit || 0) + Number(pozisyon.likit_varlik || 0) : 0;

        // İptal Senaryosu Nakit Girişini Düşürür
        const iptalArtis = Number(params?.iptal_artis || 0);
        if (Number.isFinite(iptalArtis) && iptalArtis > 0) {
            gelecek12AyTaksitHacmi = gelecek12AyTaksitHacmi * (1 - iptalArtis);
        }
        if (gelecek12AyTaksitHacmi < 0) gelecek12AyTaksitHacmi = 0;

        const fonHavuzuBuyuklugu = mevcutNakit + gelecek12AyTaksitHacmi;

        const teslimatBaskisi = fonHavuzuBuyuklugu > 0 ? (teslimatTaahhudu12Ay / fonHavuzuBuyuklugu) : (teslimatTaahhudu12Ay > 0 ? 9.99 : 0);
        const teslimatBaskisiYuzde = teslimatBaskisi * 100;

        // Risk seviyesi (Sektör standardı: Teslimat baskısının %80'i aşması tehlikelidir)
        let riskSeviyesi: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
        if (teslimatBaskisiYuzde > 80) {
            riskSeviyesi = 'RED';
        } else if (teslimatBaskisiYuzde > 60) {
            riskSeviyesi = 'YELLOW';
        }

        return {
            kpi_kodu: 'TESLIMAT_BASKI',
            deger: teslimatBaskisiYuzde, // Yüzde olarak gösteriyoruz
            risk_seviyesi: riskSeviyesi,
            detay: {
                teslimat_taahhudu_12ay: teslimatTaahhudu12Ay,
                fon_havuzu_buyuklugu: fonHavuzuBuyuklugu,
                mevcut_nakit_ve_likit: mevcutNakit,
                beklenen_taksit_girisi_12ay: gelecek12AyTaksitHacmi,
                teslim_bekleyen_sozlesme: teslimatAdedi,
            },
        };
    }
}
