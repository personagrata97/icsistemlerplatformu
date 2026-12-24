import { PrismaService } from '../common/prisma.service';
import { YASAYAN_DURUMLAR } from '../common/sozlesme-kurallari';
import { Pozisyon } from './likidite';

export interface RiskSozlesmesi {
    musteriId: string;
    tuzel: boolean;
    riskGrubuKodu: string | null;
    bolge: string | null;
    tutar: number;
    taksit: number;
    baslangic: Date;
    vade: number;
    finansmanVadesi: number | null;
    finansmanKonusu: string | null;
    planTuru: string | null;
    grupNo: string | null;
    grupTasarrufAySayisi: number | null;
    planlananTeslim: Date | null;
    teslimEdildi: boolean;
    /** Bugünkü gecikme günü; kaynakta gecikme bilgisi yoksa null */
    gecikme: number | null;
}

export interface Bilanco {
    donemTarihi: Date;
    ozKaynak: number;
    fonHavuzu: number | null;
    disMaliYukumluluk: number | null;
}

/** Göstergelerin hesaplandığı veri; bir hesaplamada bir kez okunur, bütün göstergeler ve senaryolar bunu kullanır. */
export interface RiskVerisi {
    bugun: Date;
    /** Sona ermemiş sözleşmeler */
    sozlesmeler: RiskSozlesmesi[];
    /** Tamamlanan sözleşmelerin toplam tutarı ve bunlardan teslim edilenler */
    tamamlanan: { tutar: number; teslimEdilenTutar: number };
    /** Son 30 günde sona eren (cayma ya da fesih) sözleşmeler; tarihsiz: iptal tarihi girilmemiş olanlar */
    iptal: { son30Gun: number; tarihsiz: number };
    pozisyon: Pozisyon | null;
    bilanco: Bilanco | null;
}

export const GUN = 86400000;
export const bosDegilseSayi = (d: unknown) => (d === null || d === undefined ? null : Number(d));

export const pozisyonaCevir = (p: { tarih: Date; nakit: unknown; likit_varlik: unknown; kisa_vadeli_yukumluluk: unknown; teslimat_yukumlulugu_30gun: unknown }): Pozisyon => ({
    tarih: p.tarih, nakit: Number(p.nakit), likitVarlik: Number(p.likit_varlik),
    kisaVadeliYukumluluk: Number(p.kisa_vadeli_yukumluluk), teslimatYukumlulugu: Number(p.teslimat_yukumlulugu_30gun),
});

export interface BilancoKalemleri {
    odenmisSermaye: unknown; yedekAkceler: unknown; gecmisYilKarZarar: unknown; donemNetKarZarar: unknown; sermayeBenzeriKrediler: unknown; indirimKalemleri: unknown;
}
/** Öz kaynak saklanmaz; kalemlerinden hesaplanır. */
export const ozKaynak = (b: BilancoKalemleri) =>
    Number(b.odenmisSermaye) + Number(b.yedekAkceler) + Number(b.gecmisYilKarZarar) + Number(b.donemNetKarZarar) + Number(b.sermayeBenzeriKrediler) - Number(b.indirimKalemleri);

export async function riskVerisiOku(prisma: PrismaService, bugun = new Date()): Promise<RiskVerisi> {
    const teslimat = { OR: [{ teslim_tarihi_gerceklesen: { not: null } }, { teslimatlar: { some: {} } }] };
    const tutar = { _sum: { toplam_tutar: true } } as const;
    const iptalEdilen = { OR: [{ durum: 'IPTAL' }, { iptal_durumu: true }] };
    const [satirlar, tamamlanan, teslimEdilen, son30Gun, tarihsiz, pozisyon, bilanco] = await Promise.all([
        prisma.sozlesme.findMany({
            where: { durum: { in: YASAYAN_DURUMLAR }, iptal_durumu: false },
            select: {
                musteri_id: true, gecikme_gun: true, toplam_tutar: true, taksit_tutari: true, baslangic_tarihi: true, vade: true, finansman_vadesi: true, finansman_konusu: true, plan_turu: true,
                grup_no: true, grup_tasarruf_ay_sayisi: true, teslim_tarihi_planlanan: true, teslim_tarihi_gerceklesen: true,
                teslimatlar: { select: { teslimat_id: true }, take: 1 },
                musteri: { select: { musteriTuru: true, risk_grubu_kodu: true, bolge: true } },
            },
        }),
        prisma.sozlesme.aggregate({ where: { durum: 'TAMAMLANDI', iptal_durumu: false }, ...tutar }),
        prisma.sozlesme.aggregate({ where: { durum: 'TAMAMLANDI', iptal_durumu: false, ...teslimat }, ...tutar }),
        prisma.sozlesme.count({ where: { ...iptalEdilen, iptal_tarihi: { gt: new Date(bugun.getTime() - 30 * GUN), lte: bugun } } }),
        prisma.sozlesme.count({ where: { ...iptalEdilen, iptal_tarihi: null } }),
        prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' } }),
        prisma.riskBilanco.findFirst({ orderBy: { donemTarihi: 'desc' } }),
    ]);
    return {
        bugun,
        sozlesmeler: satirlar.map(s => ({
            musteriId: s.musteri_id, tuzel: s.musteri.musteriTuru === 'TUZEL', riskGrubuKodu: s.musteri.risk_grubu_kodu || null, bolge: s.musteri.bolge.trim() || null,
            tutar: Number(s.toplam_tutar), taksit: Number(s.taksit_tutari), baslangic: s.baslangic_tarihi, vade: s.vade, finansmanVadesi: s.finansman_vadesi, finansmanKonusu: s.finansman_konusu,
            planTuru: s.plan_turu, grupNo: s.grup_no, grupTasarrufAySayisi: s.grup_tasarruf_ay_sayisi, planlananTeslim: s.teslim_tarihi_planlanan,
            teslimEdildi: Boolean(s.teslim_tarihi_gerceklesen || s.teslimatlar.length), gecikme: s.gecikme_gun,
        })),
        tamamlanan: { tutar: Number(tamamlanan._sum.toplam_tutar ?? 0), teslimEdilenTutar: Number(teslimEdilen._sum.toplam_tutar ?? 0) },
        iptal: { son30Gun, tarihsiz },
        pozisyon: pozisyon && pozisyonaCevir(pozisyon),
        bilanco: bilanco && {
            donemTarihi: bilanco.donemTarihi, ozKaynak: ozKaynak(bilanco),
            fonHavuzu: bosDegilseSayi(bilanco.tasarrufFonHavuzu), disMaliYukumluluk: bosDegilseSayi(bilanco.disMaliYukumluluk),
        },
    };
}
