import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { TabloSatiri } from '../../common/spreadsheet.util';
import { resolveContractPeriodParameters, SAVINGS_FINANCE_RULES } from '../savings-finance-rules';
import {
    DonemModu, gunAnahtari, KONU_ETIKETLERI, kuralDenetle, OdemeKaydi, ornekleDenetlenebilir, PLAN_ETIKETLERI,
    portfoyOlustur, SozlesmeKaydi, VeriKaynagi,
} from './rules/kural-motoru';

export const SONUC_KOLONU = 'Kural Kontrol Sonucu';
export const IHLAL_KOLONU = 'Tespit Edilen Kural İhlali';
export const EKSIK_KOLONU = 'Eksik Veri';
export const TUTAR_KOLONU: Record<VeriKaynagi, string> = {
    SOZLESME: 'Sözleşme Tutarı (TL)', TESLIMAT: 'Teslimat Tutarı (TL)', ODEME: 'Tutar (TL)',
};

const PARCA = 500;
const AZAMI_KAYIT = 500000;

const DURUM_ETIKETLERI: Record<string, string> = { AKTIF: 'Aktif', TAKIPTE: 'Takipte', TAMAMLANDI: 'Tamamlandı', IPTAL: 'İptal' };
const ODEME_ETIKETLERI: Record<string, string> = {
    TAKSIT_ODEMESI: 'Taksit Ödemesi', TAKSIT: 'Taksit Ödemesi', ODEME: 'Ödeme', PESINAT: 'Peşinat',
    ORGANIZASYON_UCRETI: 'Organizasyon Ücreti', CAYMA_IADESI: 'Cayma İadesi', FESIH_IADESI: 'Fesih İadesi',
    IADE: 'İade', TAHSISAT_ODEMESI: 'Tahsisat Ödemesi', GECIKME: 'Gecikme Kaydı',
};
const ALACAKLI_ETIKETLERI: Record<string, string> = {
    MUSTERI: 'Müşteri', SATICI: 'Satıcı', UCUNCU_TARAF: 'Üçüncü Taraf', GERCEK_KISI: 'Gerçek Kişi',
};

const sozlesmeSecimi = {
    sozlesme_id: true, musteri_id: true, toplam_tutar: true, vade: true, baslangic_tarihi: true, durum: true,
    iptal_durumu: true, fesihTalepTarihi: true, teslim_tarihi_gerceklesen: true, finansman_konusu: true, plan_turu: true,
    cekiliste_adi_okundu: true, grup_no: true, grup_tasarruf_ay_sayisi: true, finansman_vadesi: true, en_dusuk_taksit: true,
    en_yuksek_taksit: true, organizasyon_ucreti: true, tahsisat_hakedis_tarihi: true, konu_degisikligi_sayisi: true,
    tasarrufta_teminat_alindi: true, teminat_tesis_tarihi: true,
    musteri: { select: { musteriTuru: true, risk_grubu_kodu: true } },
    teslimatlar: { select: { teslimat_id: true, teslim_tarihi: true, teslim_tutar: true, teslim_tipi: true }, orderBy: { teslim_tarihi: 'asc' as const } },
} satisfies Prisma.SozlesmeSelect;

type SozlesmeSatiri = Prisma.SozlesmeGetPayload<{ select: typeof sozlesmeSecimi }>;

const sayi = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));
const tarih = (d: Date) => gunAnahtari(d).split('-').reverse().join('.');

function kayda(s: SozlesmeSatiri): SozlesmeKaydi {
    return {
        sozlesmeId: s.sozlesme_id,
        musteriId: s.musteri_id,
        musteriTuru: s.musteri.musteriTuru,
        riskGrubuKodu: s.musteri.risk_grubu_kodu,
        tutar: Number(s.toplam_tutar),
        vade: s.vade,
        baslangic: s.baslangic_tarihi,
        durum: s.durum,
        iptal: s.iptal_durumu,
        fesihTalepTarihi: s.fesihTalepTarihi,
        teslimTarihi: s.teslimatlar[0]?.teslim_tarihi ?? s.teslim_tarihi_gerceklesen,
        finansmanKonusu: s.finansman_konusu,
        planTuru: s.plan_turu,
        cekilisteAdiOkundu: s.cekiliste_adi_okundu,
        grupNo: s.grup_no,
        grupTasarrufAySayisi: s.grup_tasarruf_ay_sayisi,
        finansmanVadesi: s.finansman_vadesi,
        enDusukTaksit: sayi(s.en_dusuk_taksit),
        enYuksekTaksit: sayi(s.en_yuksek_taksit),
        organizasyonUcreti: sayi(s.organizasyon_ucreti),
        tahsisatHakedisTarihi: s.tahsisat_hakedis_tarihi,
        konuDegisikligiSayisi: s.konu_degisikligi_sayisi,
        tasarruftaTeminatAlindi: s.tasarrufta_teminat_alindi,
        teminatTesisTarihi: s.teminat_tesis_tarihi,
        odemeler: [],
    };
}

export interface KuralEvreni {
    satirlar: TabloSatiri[];
    kapsamDisi: number;
}

/** Sözleşme, teslimat ve ödeme tablolarından kural denetimi yapılmış evreni kurar. */
@Injectable()
export class KuralEvreniService {
    constructor(private readonly prisma: PrismaService) { }

    async olustur(p: { kaynak: VeriKaynagi; durumFiltresi?: string; kuralId?: string; donemModu: DonemModu }): Promise<KuralEvreni> {
        const kurallar = this.uygulanacakKurallar(p.kaynak, p.kuralId);
        const filtre = p.durumFiltresi && !['HEPSI', 'ALL'].includes(p.durumFiltresi) ? p.durumFiltresi : undefined;

        if (p.kaynak === 'ODEME') {
            const adet = await this.prisma.odemeHareketi.count({ where: filtre ? { tip: filtre } : {} });
            if (adet > AZAMI_KAYIT) {
                throw new BadRequestException(`Ödeme kaynağında ${adet.toLocaleString('tr-TR')} kayıt var; tek seferde en fazla ${AZAMI_KAYIT.toLocaleString('tr-TR')} kayıt taranabilir. Ödeme türü seçerek daraltın.`);
            }
        }

        const [sozlesmeler, tatiller] = await Promise.all([
            this.prisma.sozlesme.findMany({ select: sozlesmeSecimi, orderBy: { sozlesme_id: 'asc' } }),
            this.prisma.holiday.findMany({ select: { date: true } }),
        ]);
        const kayitlar = sozlesmeler.map(kayda);
        const portfoy = portfoyOlustur(kayitlar, p.donemModu);
        const resmiTatiller = new Set(tatiller.map(t => gunAnahtari(t.date)));
        const bugun = new Date();
        const satirlar: TabloSatiri[] = [];
        let kapsamDisi = 0;

        for (let i = 0; i < kayitlar.length; i += PARCA) {
            const parca = kayitlar.slice(i, i + PARCA);
            const odemeler = await this.prisma.odemeHareketi.findMany({
                where: { sozlesme_id: { in: parca.map(s => s.sozlesmeId) } },
                select: { hareket_id: true, sozlesme_id: true, tarih: true, tutar: true, tip: true, alacakliTuru: true },
                orderBy: [{ tarih: 'asc' }, { hareket_id: 'asc' }],
            });
            const sozlesmeyeGore = new Map<string, (OdemeKaydi & { hareketId: string })[]>();
            for (const o of odemeler) {
                const kayit = { hareketId: o.hareket_id, tarih: o.tarih, tutar: Number(o.tutar), tip: o.tip, alacakliTuru: o.alacakliTuru };
                const liste = sozlesmeyeGore.get(o.sozlesme_id);
                if (liste) liste.push(kayit); else sozlesmeyeGore.set(o.sozlesme_id, [kayit]);
            }

            parca.forEach((s, j) => {
                const ham = sozlesmeler[i + j];
                const hareketler = sozlesmeyeGore.get(s.sozlesmeId) ?? [];
                s.odemeler = hareketler;
                const donem = resolveContractPeriodParameters(s.baslangic, p.donemModu);
                const ekle = (temel: TabloSatiri, kayit: SozlesmeKaydi, odeme?: OdemeKaydi) => {
                    const sonuclar = kurallar.map(k => ({
                        kod: k.code, sonuc: kuralDenetle(k.id, kayit, { donem, portfoy, bugun, resmiTatiller, odeme }),
                    }));
                    if (p.kuralId && sonuclar.every(x => x.sonuc.durum === 'KAPSAM_DISI')) { kapsamDisi++; return; }
                    const ihlaller = sonuclar.filter(x => x.sonuc.durum === 'AYKIRI').map(x => `${x.kod}: ${x.sonuc.aciklama}`);
                    const eksikler = sonuclar.filter(x => x.sonuc.durum === 'VERI_EKSIK').map(x => `${x.kod}: ${x.sonuc.eksikAlanlar?.join(', ')}`);
                    satirlar.push({
                        ...temel,
                        'Dönem Kural Seti': donem.periodLabel,
                        [SONUC_KOLONU]: ihlaller.length > 0 ? 'AYKIRI' : eksikler.length > 0 ? 'VERİ EKSİK' : 'UYGUN',
                        [IHLAL_KOLONU]: ihlaller.join(' | ') || '-',
                        [EKSIK_KOLONU]: eksikler.join(' | ') || '-',
                    });
                };

                if (p.kaynak === 'SOZLESME') {
                    if (!filtre || s.durum === filtre) ekle(this.sozlesmeSatiri(s), s);
                } else if (p.kaynak === 'TESLIMAT') {
                    for (const t of ham.teslimatlar) {
                        if (filtre && t.teslim_tipi !== filtre) continue;
                        ekle({
                            'Teslimat No': t.teslimat_id,
                            ...this.sozlesmeSatiri(s),
                            'Teslim Tarihi': tarih(t.teslim_tarihi),
                            [TUTAR_KOLONU.TESLIMAT]: Number(t.teslim_tutar),
                        }, { ...s, teslimTarihi: t.teslim_tarihi });
                    }
                } else {
                    for (const o of hareketler) {
                        if (filtre && o.tip !== filtre) continue;
                        ekle({
                            'İşlem No': o.hareketId,
                            'Sözleşme No': s.sozlesmeId,
                            'İşlem Tarihi': tarih(o.tarih),
                            'Ödeme Türü': ODEME_ETIKETLERI[o.tip] ?? o.tip,
                            [TUTAR_KOLONU.ODEME]: o.tutar,
                            'Alacaklı Türü': o.alacakliTuru ? ALACAKLI_ETIKETLERI[o.alacakliTuru] ?? o.alacakliTuru : '-',
                            'Sözleşme Tarihi': tarih(s.baslangic),
                        }, s, o);
                    }
                }
                s.odemeler = [];
            });
        }
        return { satirlar, kapsamDisi };
    }

    private uygulanacakKurallar(kaynak: VeriKaynagi, kuralId?: string) {
        if (!kuralId) {
            return SAVINGS_FINANCE_RULES.filter(k => k.sourceTables.includes(kaynak) && ornekleDenetlenebilir(k.id));
        }
        const kural = SAVINGS_FINANCE_RULES.find(k => k.id === kuralId);
        if (!kural) throw new BadRequestException('Seçilen mevzuat kuralı bulunamadı.');
        if (!ornekleDenetlenebilir(kural.id)) {
            throw new BadRequestException(`${kural.code} şirket düzeyindeki oranlarla ilgilidir; sözleşme örneklemiyle değil Risk Yönetimi modülündeki hesaplamayla izlenir.`);
        }
        if (!kural.sourceTables.includes(kaynak)) {
            throw new BadRequestException(`${kural.code} seçilen veri kaynağında denetlenemez.`);
        }
        return [kural];
    }

    private sozlesmeSatiri(s: SozlesmeKaydi): TabloSatiri {
        const belirsiz = 'Belirtilmemiş';
        return {
            'Sözleşme No': s.sozlesmeId,
            'Sözleşme Tarihi': tarih(s.baslangic),
            'Müşteri Türü': s.musteriTuru === 'TUZEL' ? 'Tüzel Kişi' : 'Gerçek Kişi',
            'Finansman Konusu': s.finansmanKonusu ? KONU_ETIKETLERI[s.finansmanKonusu] ?? s.finansmanKonusu : belirsiz,
            'Plan Türü': s.planTuru ? PLAN_ETIKETLERI[s.planTuru] ?? s.planTuru : belirsiz,
            'Durum': DURUM_ETIKETLERI[s.durum] ?? s.durum,
            'Vade (Ay)': s.vade,
            [TUTAR_KOLONU.SOZLESME]: s.tutar,
        };
    }
}
