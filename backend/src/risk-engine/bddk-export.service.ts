import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditLogService } from '../common/logs/audit-log.service';
import { gunAnahtari } from '../common/is-gunu';
import { PrismaService } from '../common/prisma.service';
import { YASAYAN_DURUMLAR } from '../common/sozlesme-kurallari';
import { gostergeDegeri } from './limitler';
import { GostergeService } from './gosterge.service';
import { LYO, LYO_DURUMU, lyoIzleme, sonHaftaOrtalamasi } from './likidite';
import { pozisyonaCevir } from './portfoy';

/** BDDK'ya gönderilen raporların verisi. Kurum ve rapor kodları kurulum ayarlarından gelir; boşsa raporda boş bırakılır. */
@Injectable()
export class BddkExportService {
    private readonly kurumKodu = process.env.BDDK_KURUM_KODU ?? '';

    constructor(private prisma: PrismaService, private gostergeler: GostergeService, private kayitlar: AuditLogService) { }

    private raporKaydi(ad: string, donem: string) {
        return this.kayitlar.createLog({ action: 'Risk raporu indirildi', details: `${ad}, ${donem}.`, targetType: 'RiskKpi' });
    }

    /** Son pozisyon gününde biten haftanın günlük oranları ve ortalaması */
    async haftalikLyo() {
        const pozisyonlar = (await this.prisma.likiditePozisyonu.findMany({ orderBy: { tarih: 'desc' }, take: 400 })).map(pozisyonaCevir);
        const hafta = sonHaftaOrtalamasi(pozisyonlar);
        if (!hafta) throw new NotFoundException('Rapor için günlük likidite pozisyonu girilmemiş.');
        const izleme = lyoIzleme(pozisyonlar, Number(hafta.bitis.slice(0, 4)));
        await this.raporKaydi('Haftalık likidite yeterlilik oranı raporu', `${hafta.baslangic} – ${hafta.bitis}`);
        return {
            kurumKodu: this.kurumKodu, raporKodu: process.env.BDDK_LYO_RAPOR_KODU ?? '', ...hafta, asgari: LYO.ASGARI,
            durumAdi: hafta.durum && LYO_DURUMU[hafta.durum].ad, gunler: hafta.gunler.map(g => ({ ...g, tarih: gunAnahtari(g.tarih), durumAdi: g.durum && LYO_DURUMU[g.durum].ad })), izleme,
        };
    }

    /** Takipteki alacak oranı ve oranın dayandığı sözleşmeler. Müşteri adı yazılmaz; sözleşme numarası doğrulama için yeterlidir. */
    async aylikTakip() {
        const [gosterge, sozlesmeler] = await Promise.all([
            this.gostergeler.getir('NPL'),
            this.prisma.sozlesme.findMany({
                where: { durum: { in: YASAYAN_DURUMLAR }, iptal_durumu: false }, orderBy: { sozlesme_id: 'asc' },
                select: { sozlesme_id: true, toplam_tutar: true, vade: true, gecikme_gun: true, musteri: { select: { bolge: true, sube: true } } },
            }),
        ]);
        if (gosterge.deger === null || !gosterge.tarih) throw new NotFoundException(`Rapor hazırlanamadı: ${gosterge.not ?? 'veri yok.'}`);
        const donem = gunAnahtari(gosterge.tarih).slice(0, 7);
        await this.raporKaydi('Aylık takipteki alacak raporu', donem);
        return {
            kurumKodu: this.kurumKodu, raporKodu: process.env.BDDK_NPL_RAPOR_KODU ?? '', donem, deger: gosterge.deger, seviye: gosterge.seviye, not: gosterge.not,
            limitler: gosterge.limitler.map(l => ({ ad: l.seviye === 'RED' ? 'Kritik limit' : 'Erken uyarı eşiği', deger: gostergeDegeri(l.esik_deger, gosterge.birim) })),
            kalemler: gosterge.kalemler, gruplar: gosterge.dagilimlar[0]?.satirlar ?? [],
            sozlesmeler: sozlesmeler.map(s => ({ no: s.sozlesme_id, bolge: s.musteri.bolge, sube: s.musteri.sube, tutar: Number(s.toplam_tutar), vade: s.vade, gecikme: s.gecikme_gun })),
        };
    }
}
