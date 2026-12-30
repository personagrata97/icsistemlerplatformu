import { ContractPeriodParameters, resolveContractPeriodParameters } from '../../savings-finance-rules';
import { gunAnahtari, isGunuFarki, Tatiller } from '../../../common/is-gunu';
import { aktifMi, ASGARI_GRUP_DOLULUGU, KONUT_AZAMI_VADE, riskGrubuAnahtari, TASIT_AZAMI_VADE, vadeSiniri } from '../../../common/sozlesme-kurallari';

/**
 * Mevzuat kurallarının sözleşme, teslimat ve ödeme kayıtlarına uygulanması.
 *
 * İlke: sonuç yalnızca kayıttaki gerçek alanlardan üretilir. Karar için gereken alan boşsa sonuç
 * VERI_EKSIK olur ve eksik alan adıyla bildirilir; varsayılan değerle karar verilmez.
 * Eşikler sözleşmenin tabi olduğu dönemden (resolveContractPeriodParameters) okunur.
 */

export type VeriKaynagi = 'SOZLESME' | 'TESLIMAT' | 'ODEME';
export type DonemModu = 'AUTO' | 'PRE_2025' | 'POST_2025';
export type KuralDurumu = 'UYGUN' | 'AYKIRI' | 'VERI_EKSIK' | 'KAPSAM_DISI';

export interface KuralSonucu {
    durum: KuralDurumu;
    aciklama?: string;
    eksikAlanlar?: string[];
}

export interface OdemeKaydi {
    tarih: Date;
    tutar: number;
    tip: string;
    alacakliTuru?: string | null;
}

export interface SozlesmeKaydi {
    sozlesmeId: string;
    musteriId: string;
    musteriTuru: string;
    riskGrubuKodu: string | null;
    tutar: number;
    vade: number;
    baslangic: Date;
    durum: string;
    iptal: boolean;
    fesihTalepTarihi: Date | null;
    teslimTarihi: Date | null;
    finansmanKonusu: string | null;
    planTuru: string | null;
    cekilisteAdiOkundu: boolean | null;
    grupNo: string | null;
    grupTasarrufAySayisi: number | null;
    finansmanVadesi: number | null;
    enDusukTaksit: number | null;
    enYuksekTaksit: number | null;
    organizasyonUcreti: number | null;
    tahsisatHakedisTarihi: Date | null;
    konuDegisikligiSayisi: number | null;
    teminatTesisTarihi: Date | null;
    odemeler: OdemeKaydi[];
}

export interface Portfoy {
    /** Müşterinin ya da risk grubunun aktif sözleşmeleri */
    grupSozlesmeleri(s: SozlesmeKaydi): SozlesmeKaydi[];
    /** Yüksek tutarlı sözleşmelerin aktif portföydeki payı (%); finansman konusu eksikse null */
    yuksekTutarPayi: number | null;
    /** Tüzel kişi sözleşmelerinin aktif portföydeki payı (%) */
    tuzelPayi: number;
    /** Çekiliş grubundaki aktif sözleşme sayısı */
    grupUyeSayisi(grupNo: string): number;
    /** Aynı grupta aynı ay içindeki tahsisat sayısı */
    grupAylikTahsisat(grupNo: string, tarih: Date): number;
    /** Konusu ve planı aynı sözleşmelerde organizasyon ücretinin sözleşme tutarına ortanca oranı (%); karşılaştıracak kadar sözleşme yoksa null */
    ortancaUcretOrani(s: SozlesmeKaydi): number | null;
}

export interface KuralBaglami {
    donem: ContractPeriodParameters;
    portfoy: Portfoy;
    bugun: Date;
    resmiTatiller: Tatiller;
    /** Ödeme kaynağında incelenen hareket; diğer kaynaklarda tanımsız */
    odeme?: OdemeKaydi;
}

type KuralFonksiyonu = (s: SozlesmeKaydi, b: KuralBaglami) => KuralSonucu;

const TASARRUF_TIPLERI = ['TAKSIT_ODEMESI', 'TAKSIT', 'ODEME', 'PESINAT'];
const TAKSIT_TIPLERI = ['TAKSIT_ODEMESI', 'TAKSIT', 'ODEME'];
const ORGANIZASYON_TIPI = 'ORGANIZASYON_UCRETI';
const IADE_TIPLERI = ['CAYMA_IADESI', 'FESIH_IADESI', 'IADE'];
const TAHSISAT_TIPI = 'TAHSISAT_ODEMESI';
const TAHSILAT_TIPLERI = [...TASARRUF_TIPLERI, ORGANIZASYON_TIPI];

/** 30.05.2025 düzenlemesiyle gelen ve öncesindeki sözleşmelere uygulanmayan kurallar için */
const GUNCEL_DONEM = 'DONEM_3_2025_GUNCEL';
const GUNCEL_DONEM_BASLANGICI = new Date('2025-05-30T00:00:00.000Z');

const CAYMA_SURESI_GUN = 14;
const CAYMA_IADE_SURESI_GUN = 14;
const FESIH_IADE_SURESI_GUN = 180;
const ASGARI_SURE_ORANI = 40;
const PORTFOY_KOTASI = 5;
const ORGANIZASYON_ASGARI_PESIN = 50;
const ORGANIZASYON_AZAMI_TAKSIT = 4;

const UCRET_TAHSIL_SURESI_GUN = 180;
const UCRET_SAPMASI = 25;
const UCRET_KARSILASTIRMA_ENAZ = 20;
const ILK_TAKSIT_SURESI_GUN = 90;

const GUN_MS = 86400000;

const UYGUN: KuralSonucu = { durum: 'UYGUN' };
const KAPSAM_DISI: KuralSonucu = { durum: 'KAPSAM_DISI' };
const aykiri = (aciklama: string): KuralSonucu => ({ durum: 'AYKIRI', aciklama });
const eksik = (...eksikAlanlar: string[]): KuralSonucu => ({ durum: 'VERI_EKSIK', eksikAlanlar });

const tl = (n: number) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`;
const yuzde = (n: number) => `%${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`;

export const KONU_ETIKETLERI: Record<string, string> = { KONUT: 'Konut', CATILI_IS_YERI: 'Çatılı İş Yeri', TASIT: 'Taşıt' };
export const PLAN_ETIKETLERI: Record<string, string> = { CEKILISLI: 'Çekilişli', MUSTERI_BAZLI: 'Müşteri Bazlı' };

const konu = (s: SozlesmeKaydi) => (s.finansmanKonusu ? KONU_ETIKETLERI[s.finansmanKonusu] ?? s.finansmanKonusu : '');
const tasinmaz = (s: SozlesmeKaydi) => s.finansmanKonusu === 'KONUT' || s.finansmanKonusu === 'CATILI_IS_YERI';

export function takvimGunFarki(baslangic: Date, bitis: Date): number {
    return Math.round((Date.parse(gunAnahtari(bitis)) - Date.parse(gunAnahtari(baslangic))) / GUN_MS);
}

const k01: KuralFonksiyonu = (s, b) => {
    if (!b.donem.enforceContractCountLimit || !aktifMi(s)) return KAPSAM_DISI;
    const grup = b.portfoy.grupSozlesmeleri(s);
    const tasit = grup.filter(x => x.finansmanKonusu === 'TASIT').length;
    const tasinmazSayisi = grup.filter(tasinmaz).length;
    if (grup.length > 2 || tasit > 1 || tasinmazSayisi > 1) {
        const bilinmeyen = grup.length - tasit - tasinmazSayisi;
        return aykiri(`Aktif sözleşme sayısı ${grup.length} (${tasinmazSayisi} konut/iş yeri, ${tasit} taşıt${bilinmeyen ? `, ${bilinmeyen} konusu belirtilmemiş` : ''}). En çok 1 konut ya da iş yeri ve 1 taşıt olabilir.`);
    }
    return grup.length === 2 && grup.some(x => !x.finansmanKonusu) ? eksik('Finansman konusu') : UYGUN;
};

const k02: KuralFonksiyonu = (s, b) => {
    const { maxVehicleAmount, maxHousingAmount } = b.donem;
    if (!s.finansmanKonusu) {
        if (s.tutar <= Math.min(maxVehicleAmount, maxHousingAmount)) return UYGUN;
        if (s.tutar <= Math.max(maxVehicleAmount, maxHousingAmount)) return eksik('Finansman konusu');
        return aykiri(`Sözleşme tutarı ${tl(s.tutar)}, dönemin en yüksek tavanı olan ${tl(Math.max(maxVehicleAmount, maxHousingAmount))} üzerinde.`);
    }
    const tavan = s.finansmanKonusu === 'TASIT' ? maxVehicleAmount : maxHousingAmount;
    return s.tutar > tavan ? aykiri(`${konu(s)} sözleşme tutarı ${tl(s.tutar)}, dönem tavanı ${tl(tavan)}.`) : UYGUN;
};

const k03: KuralFonksiyonu = (s, b) => {
    const sonuc = yuksekTutarliMi(s, b.donem);
    if (sonuc === null) return eksik('Finansman konusu');
    if (!sonuc || !aktifMi(s)) return KAPSAM_DISI;
    if (b.portfoy.yuksekTutarPayi === null) return eksik('Portföydeki bazı sözleşmelerin finansman konusu');
    return b.portfoy.yuksekTutarPayi > PORTFOY_KOTASI
        ? aykiri(`Yüksek tutarlı sözleşme (${tl(s.tutar)}). Bu sözleşmelerin portföydeki payı ${yuzde(b.portfoy.yuksekTutarPayi)}, kota ${yuzde(PORTFOY_KOTASI)}.`)
        : UYGUN;
};

/** Yüksek tutarlı sözleşme mi? Finansman konusu bilinmeden karar verilemiyorsa null. */
export function yuksekTutarliMi(s: SozlesmeKaydi, donem: ContractPeriodParameters): boolean | null {
    const tasitEsigi = donem.highValueVehicleThreshold;
    const konutEsigi = donem.highValueHousingThreshold;
    if (tasitEsigi === null || konutEsigi === null) return false;
    if (!s.finansmanKonusu) {
        if (s.tutar <= Math.min(tasitEsigi, konutEsigi)) return false;
        return s.tutar > Math.max(tasitEsigi, konutEsigi) ? true : null;
    }
    return s.tutar > (s.finansmanKonusu === 'TASIT' ? tasitEsigi : konutEsigi);
}

const k04: KuralFonksiyonu = (s, b) => {
    if (!b.donem.forbidCorporateHousingAndLottery || s.musteriTuru !== 'TUZEL') return KAPSAM_DISI;
    const ihlaller: string[] = [];
    if (s.finansmanKonusu === 'KONUT') ihlaller.push('konut sözleşmesi yapılmış');
    if (s.planTuru === 'CEKILISLI') ihlaller.push('çekilişli plan uygulanmış');
    if (b.portfoy.tuzelPayi > PORTFOY_KOTASI) ihlaller.push(`tüzel kişi portföy payı ${yuzde(b.portfoy.tuzelPayi)} (sınır ${yuzde(PORTFOY_KOTASI)})`);
    if (ihlaller.length > 0) return aykiri(`Tüzel kişi müşteride ${ihlaller.join(', ')}.`);
    const alanlar = [!s.finansmanKonusu && 'Finansman konusu', !s.planTuru && 'Plan türü'].filter(Boolean) as string[];
    return alanlar.length > 0 ? eksik(...alanlar) : UYGUN;
};

const k05: KuralFonksiyonu = (s, b) => {
    const tavan = b.donem.maxRiskGroupAmount;
    if (tavan === null || !aktifMi(s)) return KAPSAM_DISI;
    const toplam = b.portfoy.grupSozlesmeleri(s).reduce((t, x) => t + x.tutar, 0);
    if (toplam > tavan) {
        return aykiri(`${s.riskGrubuKodu ? 'Risk grubunun' : 'Müşterinin'} aktif sözleşme toplamı ${tl(toplam)}, sınır ${tl(tavan)}.`);
    }
    // Müşterinin kendi toplamı sınırın altında olsa da grubu bilinmeden uygun denemez.
    return s.riskGrubuKodu ? UYGUN : eksik('Risk grubu kodu');
};

const k06: KuralFonksiyonu = (s, b) => {
    if (!s.teslimTarihi) return KAPSAM_DISI;
    if (s.planTuru === 'CEKILISLI' && s.cekilisteAdiOkundu === true) return KAPSAM_DISI;
    const birikimler = s.odemeler.filter(o => TASARRUF_TIPLERI.includes(o.tip));
    if (birikimler.length === 0) return eksik('Tasarruf ödemeleri');
    const teslimGunu = gunAnahtari(s.teslimTarihi);
    const birikim = birikimler.filter(o => gunAnahtari(o.tarih) <= teslimGunu).reduce((t, o) => t + o.tutar, 0);
    const oran = (birikim / s.tutar) * 100;
    const sureOrani = (takvimGunFarki(s.baslangic, s.teslimTarihi) / 30.4375 / s.vade) * 100;

    const ihlaller: string[] = [];
    if (oran < b.donem.minSavingsRatePct) ihlaller.push(`tahsisat anındaki birikim ${yuzde(oran)} (asgari ${yuzde(b.donem.minSavingsRatePct)})`);
    if (sureOrani < ASGARI_SURE_ORANI) ihlaller.push(`geçen sürenin toplam vadeye oranı ${yuzde(sureOrani)} (asgari ${yuzde(ASGARI_SURE_ORANI)})`);
    if (ihlaller.length === 0) return UYGUN;
    // Çekilişte adı okunanlarda bu şart aranmaz; bilinmiyorsa ihlal denemez.
    if (!s.planTuru) return eksik('Plan türü');
    if (s.planTuru === 'CEKILISLI' && s.cekilisteAdiOkundu === null) return eksik('Çekilişte adının okunup okunmadığı');
    return aykiri(`Tahsisat şartı oluşmadan ödeme: ${ihlaller.join(', ')}.`);
};

const k07: KuralFonksiyonu = (s, b) => {
    if (!s.teslimTarihi) return KAPSAM_DISI;
    const gun = takvimGunFarki(s.baslangic, s.teslimTarihi);
    const teslimGunu = gunAnahtari(s.teslimTarihi);
    const taksitler = s.odemeler.filter(o => TAKSIT_TIPLERI.includes(o.tip));
    const odenen = taksitler.filter(o => gunAnahtari(o.tarih) <= teslimGunu).length;
    const ihlaller: string[] = [];
    if (gun < b.donem.minDeliveryDays) ihlaller.push(`${gun} gün sonra teslim (asgari ${b.donem.minDeliveryDays} gün)`);
    if (taksitler.length > 0 && odenen < b.donem.minPaidInstallments) ihlaller.push(`${odenen} taksit ödenmiş (asgari ${b.donem.minPaidInstallments})`);
    if (ihlaller.length > 0) return aykiri(`Erken teslim: ${ihlaller.join(', ')}.`);
    return taksitler.length === 0 ? eksik('Taksit ödemeleri') : UYGUN;
};

const k08: KuralFonksiyonu = (s) => {
    if (s.finansmanKonusu && !KONU_ETIKETLERI[s.finansmanKonusu]) {
        return aykiri(`Finansman konusu "${s.finansmanKonusu}". Yalnızca konut, çatılı iş yeri ve taşıt finanse edilebilir.`);
    }
    switch (vadeSiniri(s)) {
        case 'UYGUN': return UYGUN;
        case 'VADE_EKSIK': return eksik('Finansman dönemi vadesi');
        case 'KONU_EKSIK': return eksik('Finansman konusu');
        default: return aykiri(`${konu(s) || 'Sözleşme'} finansman vadesi ${s.finansmanVadesi} ay, azami ${s.finansmanKonusu === 'TASIT' ? TASIT_AZAMI_VADE : KONUT_AZAMI_VADE} ay.`);
    }
};

const k09: KuralFonksiyonu = (s, b) => {
    if (b.donem.periodCode !== GUNCEL_DONEM) return KAPSAM_DISI;
    if (!s.organizasyonUcreti) return eksik('Organizasyon ücreti');
    const odemeler = s.odemeler.filter(o => o.tip === ORGANIZASYON_TIPI).sort((x, y) => x.tarih.getTime() - y.tarih.getTime());
    if (odemeler.length === 0) return eksik('Organizasyon ücreti ödemeleri');
    const ilkGun = gunAnahtari(odemeler[0].tarih);
    const ilk = odemeler.filter(o => gunAnahtari(o.tarih) === ilkGun).reduce((t, o) => t + o.tutar, 0);
    const pesinOran = (ilk / s.organizasyonUcreti) * 100;
    const kalanTaksit = new Set(odemeler.map(o => gunAnahtari(o.tarih))).size - 1;
    const ihlaller: string[] = [];
    if (pesinOran < ORGANIZASYON_ASGARI_PESIN - 0.005) ihlaller.push(`ilk tahsilat ${yuzde(pesinOran)} (asgari ${yuzde(ORGANIZASYON_ASGARI_PESIN)})`);
    if (kalanTaksit > ORGANIZASYON_AZAMI_TAKSIT) ihlaller.push(`kalan tutar ${kalanTaksit} taksitte alınmış (azami ${ORGANIZASYON_AZAMI_TAKSIT})`);
    return ihlaller.length > 0 ? aykiri(`Organizasyon ücreti: ${ihlaller.join(', ')}.`) : UYGUN;
};

const k10: KuralFonksiyonu = (s, b) => {
    if (b.donem.periodCode !== GUNCEL_DONEM) return KAPSAM_DISI;
    if (s.enDusukTaksit === null || !s.enYuksekTaksit) return eksik('En düşük ve en yüksek taksit');
    const ortalama = s.tutar / s.vade;
    if (s.enDusukTaksit * 3 < s.enYuksekTaksit - 0.01) {
        return aykiri(`En düşük taksit ${tl(s.enDusukTaksit)}, en yüksek taksit ${tl(s.enYuksekTaksit)}. Oran ${yuzde((s.enDusukTaksit / s.enYuksekTaksit) * 100)} (asgari 1/3).`);
    }
    if (s.planTuru === null && s.enDusukTaksit < ortalama - 0.01) return eksik('Plan türü');
    if (s.planTuru === 'CEKILISLI' && s.enDusukTaksit < ortalama - 0.01) {
        // En düşük taksitin tahsisattan önce olup olmadığı yalnızca ödeme hareketlerinden görülebilir.
        const teslim = s.teslimTarihi;
        const oncekiler = s.odemeler.filter(o => TAKSIT_TIPLERI.includes(o.tip) && (!teslim || o.tarih <= teslim));
        if (oncekiler.length === 0) return eksik('Taksit ödemeleri');
        const enDusuk = Math.min(...oncekiler.map(o => o.tutar));
        if (enDusuk < ortalama - 0.01) return aykiri(`Çekilişli planda tahsisat öncesi taksit ${tl(enDusuk)}. Sözleşme tutarının vadeye bölünmesiyle bulunan ${tl(ortalama)} tutarından az olamaz.`);
    }
    return UYGUN;
};

const k11: KuralFonksiyonu = (s, b) => {
    if (s.planTuru === 'MUSTERI_BAZLI') return KAPSAM_DISI;
    if (!s.planTuru) return eksik('Plan türü');
    if (!s.grupNo) return eksik('Grup numarası');
    if (s.teslimTarihi && s.teslimTarihi >= GUNCEL_DONEM_BASLANGICI) {
        const adet = b.portfoy.grupAylikTahsisat(s.grupNo, s.teslimTarihi);
        if (adet > 1) return aykiri(`${s.grupNo} grubunda teslimin yapıldığı ay içinde ${adet} tahsisat var (azami 1).`);
    }
    if (!s.grupTasarrufAySayisi) return eksik('Grup tasarruf ay sayısı');
    const uye = b.portfoy.grupUyeSayisi(s.grupNo);
    const doluluk = (uye / s.grupTasarrufAySayisi) * 100;
    return doluluk < ASGARI_GRUP_DOLULUGU
        ? aykiri(`${s.grupNo} grubunun doluluğu ${yuzde(doluluk)} (${uye} üye / ${s.grupTasarrufAySayisi} ay, asgari ${yuzde(ASGARI_GRUP_DOLULUGU)}). Eksik kısmın öz kaynakla tamamlanıp tamamlanmadığını kontrol edin.`)
        : UYGUN;
};

/** Tasarruf dönemi tahsisat hakedişiyle biter; öncesinde kurulan teminat aykırıdır. */
const k12: KuralFonksiyonu = (s) => {
    const teminat = s.teminatTesisTarihi && gunAnahtari(s.teminatTesisTarihi);
    if (!teminat) return s.teslimTarihi ? eksik('Teminat tesis tarihi') : UYGUN;
    if (s.tahsisatHakedisTarihi ? teminat < gunAnahtari(s.tahsisatHakedisTarihi) : !s.teslimTarihi) return aykiri('Tasarruf döneminde müşteriden teminat alınmış.');
    if (s.teslimTarihi && teminat > gunAnahtari(s.teslimTarihi)) return aykiri('Teminat, teslimat ödemesinden sonra tesis edilmiş.');
    return s.tahsisatHakedisTarihi ? UYGUN : eksik('Tahsisat hakediş tarihi');
};

const k13: KuralFonksiyonu = (s, b) => {
    if (b.odeme && !IADE_TIPLERI.includes(b.odeme.tip)) return KAPSAM_DISI;
    if (!s.fesihTalepTarihi) return s.iptal || s.durum === 'IPTAL' || b.odeme ? eksik('Cayma/fesih talep tarihi') : KAPSAM_DISI;
    const cayma = takvimGunFarki(s.baslangic, s.fesihTalepTarihi) <= CAYMA_SURESI_GUN;
    const azami = cayma ? CAYMA_IADE_SURESI_GUN : FESIH_IADE_SURESI_GUN;
    const ad = cayma ? 'Cayma' : 'Fesih';
    const iadeler = s.odemeler.filter(o => IADE_TIPLERI.includes(o.tip)).sort((x, y) => x.tarih.getTime() - y.tarih.getTime());
    if (iadeler.length === 0) {
        const gecen = takvimGunFarki(s.fesihTalepTarihi, b.bugun);
        return gecen > azami ? aykiri(`${ad} talebinin üzerinden ${gecen} gün geçmiş, iade kaydı yok (azami ${azami} gün).`) : UYGUN;
    }
    const sonTarih = iadeler[iadeler.length - 1].tarih;
    const sure = takvimGunFarki(s.fesihTalepTarihi, sonTarih);
    const ihlaller: string[] = [];
    if (sure > azami) ihlaller.push(`iade ${sure} günde tamamlanmış (azami ${azami} gün)`);
    if (cayma) {
        const odenen = s.odemeler.filter(o => TAHSILAT_TIPLERI.includes(o.tip)).reduce((t, o) => t + o.tutar, 0);
        const iade = iadeler.reduce((t, o) => t + o.tutar, 0);
        if (odenen - iade > 0.01) ihlaller.push(`${tl(odenen)} tahsilata karşılık ${tl(iade)} iade edilmiş (caymada kesinti yapılamaz)`);
    } else if (new Set(iadeler.map(o => gunAnahtari(o.tarih))).size > 1) {
        ihlaller.push(`iade ${iadeler.length} parçada yapılmış (fesih iadesi tek seferde ödenir)`);
    }
    return ihlaller.length > 0 ? aykiri(`${ad}: ${ihlaller.join(', ')}.`) : UYGUN;
};

const k14: KuralFonksiyonu = (s, b) => {
    const ihlaller: string[] = [];
    if (s.konuDegisikligiSayisi !== null && s.konuDegisikligiSayisi > 1) {
        ihlaller.push(`sözleşme konusu ${s.konuDegisikligiSayisi} kez değiştirilmiş (azami 1)`);
    }
    if (s.teslimTarihi && s.tahsisatHakedisTarihi) {
        const gun = isGunuFarki(s.tahsisatHakedisTarihi, s.teslimTarihi, b.resmiTatiller);
        if (gun > b.donem.maxPayoutBusinessDays) ihlaller.push(`tahsisat ${gun} iş gününde ödenmiş (azami ${b.donem.maxPayoutBusinessDays} iş günü)`);
    }
    if (ihlaller.length > 0) return aykiri(`${ihlaller.join(', ')}.`);
    if (s.teslimTarihi && !s.tahsisatHakedisTarihi) return eksik('Tahsisat hak ediş tarihi');
    if (!s.teslimTarihi && s.konuDegisikligiSayisi === null) return KAPSAM_DISI;
    return UYGUN;
};

const k15: KuralFonksiyonu = (s, b) => {
    const incelenen = (b.odeme ? [b.odeme] : s.odemeler).filter(o => o.tarih >= GUNCEL_DONEM_BASLANGICI);
    const ihlaller: string[] = [];
    const erken = incelenen.filter(o => TAHSILAT_TIPLERI.includes(o.tip) && gunAnahtari(o.tarih) < gunAnahtari(s.baslangic));
    if (erken.length > 0) ihlaller.push(`sözleşme tarihinden önce ${tl(erken.reduce((t, o) => t + o.tutar, 0))} tahsilat yapılmış`);
    if (incelenen.some(o => o.tip === TAHSISAT_TIPI && o.alacakliTuru === 'MUSTERI')) ihlaller.push('tahsisat satıcı yerine müşteriye ödenmiş');
    if (ihlaller.length > 0) return aykiri(`${ihlaller.join(', ')}.`);
    return incelenen.some(o => TAHSILAT_TIPLERI.includes(o.tip) || o.tip === TAHSISAT_TIPI) ? UYGUN : KAPSAM_DISI;
};

const toplami = (s: SozlesmeKaydi, tipler: string[]) => s.odemeler.filter(o => tipler.includes(o.tip)).reduce((t, o) => t + o.tutar, 0);
/** İade kuralları yalnızca iadesi olan sözleşmeye, ödeme listesinde de iade satırına uygulanır. */
const iadesiYok = (s: SozlesmeKaydi, b: KuralBaglami) => (b.odeme ? !IADE_TIPLERI.includes(b.odeme.tip) : !s.odemeler.some(o => IADE_TIPLERI.includes(o.tip)));

const r01: KuralFonksiyonu = (s, b) => {
    if (iadesiYok(s, b)) return KAPSAM_DISI;
    if (!s.fesihTalepTarihi) return eksik('Cayma/fesih talep tarihi');
    const gun = takvimGunFarki(s.baslangic, s.fesihTalepTarihi);
    if (gun <= CAYMA_SURESI_GUN) return KAPSAM_DISI;
    const birikim = toplami(s, TASARRUF_TIPLERI), iade = toplami(s, IADE_TIPLERI);
    return iade - birikim > 0.01
        ? aykiri(`Müşteri ${gun} gün sonra ayrılmış, ${tl(birikim)} birikimine karşılık ${tl(iade)} iade edilmiş, ${tl(iade - birikim)} fazla ödenmiş.`)
        : UYGUN;
};

const r02: KuralFonksiyonu = (s, b) => {
    if (!s.fesihTalepTarihi || takvimGunFarki(s.baslangic, s.fesihTalepTarihi) > CAYMA_SURESI_GUN || (b.odeme && iadesiYok(s, b))) return KAPSAM_DISI;
    const talep = gunAnahtari(s.fesihTalepTarihi), sonra = s.odemeler.filter(o => TAHSILAT_TIPLERI.includes(o.tip) && gunAnahtari(o.tarih) > talep);
    return sonra.length ? aykiri(`Müşteri cayma talebinden sonra ${sonra.length} ödeme daha yapmış (${tl(sonra.reduce((t, o) => t + o.tutar, 0))}).`) : UYGUN;
};

const r03: KuralFonksiyonu = (s, b) => {
    if (iadesiYok(s, b)) return KAPSAM_DISI;
    const odenen = toplami(s, TAHSILAT_TIPLERI), iade = toplami(s, IADE_TIPLERI);
    if (!odenen) return eksik('Müşterinin ödemeleri');
    return iade - odenen > 0.01 ? aykiri(`Müşteri toplam ${tl(odenen)} ödemiş, ${tl(iade)} iade edilmiş.`) : UYGUN;
};

const r04: KuralFonksiyonu = (s, b) => {
    if (iadesiYok(s, b)) return KAPSAM_DISI;
    const iadeler = b.odeme ? [b.odeme] : s.odemeler.filter(o => IADE_TIPLERI.includes(o.tip));
    const baskasi = iadeler.filter(o => o.alacakliTuru && o.alacakliTuru !== 'MUSTERI');
    if (baskasi.length) return aykiri(`${tl(baskasi.reduce((t, o) => t + o.tutar, 0))} iade müşteri dışında birine ödenmiş.`);
    return iadeler.some(o => !o.alacakliTuru) ? eksik('Alacaklı türü') : UYGUN;
};

const r05: KuralFonksiyonu = (s, b) => {
    if (!s.teslimTarihi && (!aktifMi(s) || takvimGunFarki(s.baslangic, b.bugun) < UCRET_TAHSIL_SURESI_GUN)) return KAPSAM_DISI;
    if (s.organizasyonUcreti === null) return eksik('Organizasyon ücreti');
    const alinan = toplami(s, [ORGANIZASYON_TIPI]);
    return s.organizasyonUcreti - alinan > 0.01
        ? aykiri(`Organizasyon ücreti ${tl(s.organizasyonUcreti)}, tahsil edilen ${tl(alinan)}, ${tl(s.organizasyonUcreti - alinan)} alınmamış.`)
        : UYGUN;
};

const r06: KuralFonksiyonu = (s, b) => {
    if (s.organizasyonUcreti === null) return eksik('Organizasyon ücreti');
    const ortanca = b.portfoy.ortancaUcretOrani(s);
    if (ortanca === null) return KAPSAM_DISI;
    const oran = (s.organizasyonUcreti / s.tutar) * 100;
    return oran < ortanca * (1 - UCRET_SAPMASI / 100) - 0.005 ? aykiri(`Ücret oranı ${yuzde(oran)}, benzer sözleşmelerde ${yuzde(ortanca)}.`) : UYGUN;
};

const r07: KuralFonksiyonu = (s) => {
    if (!s.teslimTarihi) return KAPSAM_DISI;
    if (!s.tahsisatHakedisTarihi) return eksik('Tahsisat hak ediş tarihi');
    const gun = takvimGunFarki(s.teslimTarihi, s.tahsisatHakedisTarihi);
    return gun > 0 ? aykiri(`Tahsisat, hak ediş tarihinden ${gun} gün önce yapılmış.`) : UYGUN;
};

const r08: KuralFonksiyonu = (s, b) => {
    if (!s.teslimTarihi || s.durum === 'TAMAMLANDI') return KAPSAM_DISI;
    const gun = takvimGunFarki(s.teslimTarihi, b.bugun), teslim = gunAnahtari(s.teslimTarihi);
    if (gun < ILK_TAKSIT_SURESI_GUN) return KAPSAM_DISI;
    return s.odemeler.some(o => TAKSIT_TIPLERI.includes(o.tip) && gunAnahtari(o.tarih) > teslim) ? UYGUN : aykiri(`Teslimatın üzerinden ${gun} gün geçmiş, müşteri hiç taksit ödememiş.`);
};

const r09: KuralFonksiyonu = (s) => {
    const tahsisatlar = s.odemeler.filter(o => o.tip === TAHSISAT_TIPI);
    if (!tahsisatlar.length) return s.teslimTarihi ? eksik('Tahsisat ödemeleri') : KAPSAM_DISI;
    const toplam = tahsisatlar.reduce((t, o) => t + o.tutar, 0), ihlaller: string[] = [];
    if (toplam - s.tutar > 0.01) ihlaller.push(`sözleşme tutarı ${tl(s.tutar)}, ödenen tahsisat ${tl(toplam)}`);
    const fesih = s.fesihTalepTarihi && gunAnahtari(s.fesihTalepTarihi), sonra = fesih ? tahsisatlar.filter(o => gunAnahtari(o.tarih) > fesih) : [];
    if (sonra.length) ihlaller.push(`fesih talebinden sonra ${tl(sonra.reduce((t, o) => t + o.tutar, 0))} tahsisat ödenmiş`);
    return ihlaller.length ? aykiri(`Tahsisat: ${ihlaller.join(', ')}.`) : UYGUN;
};

/** Kütüphane kimliği → denetim. null: kural şirket düzeyi oranla ilgilidir, kayıt örneklemesiyle denetlenmez. */
export const KURAL_DENETIMLERI: Record<string, KuralFonksiyonu | null> = {
    KURAL_01_KISI_BASI_AKTIF_SOZLESME_ADET_SINIRI: k01,
    KURAL_02_AZAMI_SOZLESME_TUTAR_TAVANI: k02,
    KURAL_03_YUKSEK_TUTARLI_SOZLESME_ESIGI_VE_KOTA: k03,
    KURAL_04_TUZEL_KISI_SINIRLAMALARI: k04,
    KURAL_05_RISK_GRUBU_SINIRLANDIRMA: k05,
    KURAL_06_BIRIKIM_SURE_ORANI: k06,
    KURAL_07_EN_ERKEN_TESLIM_GUN: k07,
    KURAL_08_AZAMI_VADE_SINIRI: k08,
    KURAL_09_ORGANIZASYON_UCRETI_TAKSIT: k09,
    KURAL_10_TAKSIT_DENGESI_1_3: k10,
    KURAL_11_CEKILISLI_GRUP_DOLULUK: k11,
    KURAL_12_TASARRUF_DONEMI_TEMINAT_YASAGI: k12,
    KURAL_13_CAYMA_14_GUN_VE_FESIH_6_AY_IADE: k13,
    KURAL_14_TAHSISAT_10_IS_GUNU_VE_KONU_DEGISIKLIGI: k14,
    KURAL_15_SOZLESMESIZ_TAHSILAT_PROMOSYON_ACENTE_YASAGI: k15,
    KURAL_16_LIKIDITE_YETERLILIK_ORANI_TEBLIGI: null,
    KURAL_17_KORUYUCU_FINANSAL_RASYOLAR_VE_SUBE_OZKAYNAK: null,
    RISK_01_SURE_SONRASI_UCRET_IADESI: r01,
    RISK_02_GERIYE_TARIHLI_CAYMA: r02,
    RISK_03_FAZLA_IADE: r03,
    RISK_04_IADENIN_BASKASINA_ODENMESI: r04,
    RISK_05_EKSIK_UCRET_TAHSILATI: r05,
    RISK_06_DUSUK_UCRET: r06,
    RISK_07_HAK_EDISTEN_ONCE_TAHSISAT: r07,
    RISK_08_TESLIMDEN_SONRA_ODEME_YOK: r08,
    RISK_09_FAZLA_YA_DA_FESIHTEN_SONRA_TAHSISAT: r09,
};

export function ornekleDenetlenebilir(kuralId: string): boolean {
    return Boolean(KURAL_DENETIMLERI[kuralId]);
}

export function kuralDenetle(kuralId: string, s: SozlesmeKaydi, baglam: KuralBaglami): KuralSonucu {
    const denetim = KURAL_DENETIMLERI[kuralId];
    if (!denetim) throw new Error(`Kural örneklem verisiyle denetlenemez: ${kuralId}`);
    return denetim(s, baglam);
}

export function portfoyOlustur(sozlesmeler: SozlesmeKaydi[], donemModu: DonemModu): Portfoy {
    const aktifler = sozlesmeler.filter(aktifMi);
    const anahtar = riskGrubuAnahtari;
    const gruplar = new Map<string, SozlesmeKaydi[]>();
    const uyeler = new Map<string, number>();
    const tahsisatlar = new Map<string, number>();
    let toplam = 0, tuzel = 0, yuksek = 0, belirsiz = false;

    for (const s of aktifler) {
        const g = gruplar.get(anahtar(s));
        if (g) g.push(s); else gruplar.set(anahtar(s), [s]);
        if (s.grupNo) uyeler.set(s.grupNo, (uyeler.get(s.grupNo) ?? 0) + 1);
        toplam += s.tutar;
        if (s.musteriTuru === 'TUZEL') tuzel += s.tutar;
        const yuksekMi = yuksekTutarliMi(s, resolveContractPeriodParameters(s.baslangic, donemModu));
        if (yuksekMi === null) belirsiz = true;
        else if (yuksekMi) yuksek += s.tutar;
    }
    const benzer = (s: SozlesmeKaydi) => `${s.finansmanKonusu ?? ''}|${s.planTuru ?? ''}`, oranlar = new Map<string, number[]>();
    for (const s of sozlesmeler) {
        if (s.organizasyonUcreti === null || !(s.tutar > 0)) continue;
        const liste = oranlar.get(benzer(s)), oran = (s.organizasyonUcreti / s.tutar) * 100;
        if (liste) liste.push(oran); else oranlar.set(benzer(s), [oran]);
    }
    const ortancalar = new Map([...oranlar].filter(([, l]) => l.length >= UCRET_KARSILASTIRMA_ENAZ).map(([k, l]) => {
        const sirali = l.sort((x, y) => x - y), n = sirali.length >> 1;
        return [k, sirali.length % 2 ? sirali[n] : (sirali[n - 1] + sirali[n]) / 2] as const;
    }));
    const ayAnahtari = (grupNo: string, d: Date) => `${grupNo}|${gunAnahtari(d).slice(0, 7)}`;
    for (const s of sozlesmeler) {
        if (s.grupNo && s.teslimTarihi) {
            const a = ayAnahtari(s.grupNo, s.teslimTarihi);
            tahsisatlar.set(a, (tahsisatlar.get(a) ?? 0) + 1);
        }
    }
    return {
        grupSozlesmeleri: s => gruplar.get(anahtar(s)) ?? [],
        yuksekTutarPayi: belirsiz ? null : toplam > 0 ? (yuksek / toplam) * 100 : 0,
        tuzelPayi: toplam > 0 ? (tuzel / toplam) * 100 : 0,
        grupUyeSayisi: no => uyeler.get(no) ?? 0,
        ortancaUcretOrani: s => ortancalar.get(benzer(s)) ?? null,
        grupAylikTahsisat: (no, d) => tahsisatlar.get(ayAnahtari(no, d)) ?? 0,
    };
}
