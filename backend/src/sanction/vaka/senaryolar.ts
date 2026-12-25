import { AyarDegerleri, ulkeKodlari } from '../tarama-ayarlari';

/** Tarama senaryoları. `ayar` senaryoyu açıp kapatan kuraldır; `tipler`, uyarıdan açılan vakada önce seçili gelen şüpheli işlem tipleridir; inceleyen değiştirir. */
export const SENARYOLAR = {
    YUKSEK_TUTAR: { ad: 'Yüksek Tutarlı İşlem', ayar: 'yuksekTutarUyarisi', tipler: ['T-020-1.4'] },
    PARCALI_ODEME: { ad: 'Parçalı Ödeme', ayar: 'parcaliOdemeUyarisi', tipler: ['T-020-2.3'] },
    UCUNCU_KISI: { ad: 'Üçüncü Kişiye Ödeme', ayar: 'ucuncuKisiUyarisi', tipler: ['T-020-2.7'] },
    ERKEN_DEVIR: { ad: 'Kısa Sürede Devir', ayar: 'erkenDevirUyarisi', tipler: ['T-020-2.1'] },
    ERKEN_FESIH: { ad: 'Kısa Sürede Fesih', ayar: 'erkenFesihUyarisi', tipler: ['T-020-2.1'] },
    COKLU_SOZLESME: { ad: 'Çok Sayıda Sözleşme', ayar: 'cokluSozlesmeUyarisi', tipler: ['T-020-2.17'] },
    RISKLI_ULKE: { ad: 'Riskli Ülke Uyruğu', ayar: 'ulkeUyarisi', tipler: [] },
} as const;
export type Senaryo = keyof typeof SENARYOLAR;

/** Kapatılmış senaryoların uyarılarını ayıklar. */
export const acikSenaryolar = (uyarilar: SenaryoUyarisi[], ayar: AyarDegerleri) => uyarilar.filter(u => ayar.sayi(SENARYOLAR[u.senaryo].ayar) === 1);

export interface SenaryoUyarisi { senaryo: Senaryo; anahtar: string; musteriId: string; aciklama: string; tutar: number | null; tarih: Date }

export interface TarananHareket {
    hareket_id: string; tarih: Date; tutar: unknown; tip: string; alacakliTuru: string; alacakliAdSoyad: string | null; alacakliIban: string | null; ibanSahipligiDogrulandi: boolean;
    sozlesme: { musteri_id: string; musteri: { musteriTuru: string } };
}
export interface TarananSozlesme {
    sozlesme_id: string; musteri_id: string; toplam_tutar: unknown; baslangic_tarihi: Date; fesihTalepTarihi: Date | null; devirVarMi: boolean; devirTarihi: Date | null; devralanAdSoyad: string | null;
}
export interface SozlesmeToplami { musteri_id: string; adet: number; tutar: number }

const GUN = 86400000;
const TIP_ADI: Record<string, string> = { TAKSIT_ODEMESI: 'taksit ödemesi', PESINAT: 'peşinat', ORGANIZASYON_UCRETI: 'organizasyon ücreti', TAHSISAT_ODEMESI: 'tahsisat ödemesi', CAYMA_IADESI: 'cayma iadesi', FESIH_IADESI: 'fesih iadesi' };
export const tutarYaz = (n: number) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`;
const gunFarki = (a: Date, b: Date) => Math.floor((b.getTime() - a.getTime()) / GUN);

/** Bir uyarının anahtarı aynı işlem için hep aynıdır; yeniden taramada ikinci uyarı doğmaz. */
export function hareketleriTara(hareketler: TarananHareket[], ayar: AyarDegerleri, baslangic: Date): SenaryoUyarisi[] {
    const uyarilar: SenaryoUyarisi[] = [], kucukOdemeler = new Map<string, { id: string; tarih: Date; tutar: number }[]>();
    const [esik, gun, adet] = [ayar.sayi('yuksekTutarEsigi'), ayar.sayi('parcaliOdemeGun'), ayar.sayi('parcaliOdemeAdet')];
    for (const h of hareketler) {
        const tutar = Number(h.tutar) || 0, musteriId = h.sozlesme.musteri_id;
        if (tutar <= 0) continue;
        const icinde = h.tarih >= baslangic;
        if (tutar >= esik) {
            if (icinde) uyarilar.push({ senaryo: 'YUKSEK_TUTAR', anahtar: h.hareket_id, musteriId, tutar, tarih: h.tarih, aciklama: `Tek seferde ${tutarYaz(tutar)} ${TIP_ADI[h.tip] ?? 'ödeme'}. Eşik ${tutarYaz(esik)}.` });
        } else kucukOdemeler.set(musteriId, [...(kucukOdemeler.get(musteriId) ?? []), { id: h.hareket_id, tarih: h.tarih, tutar }]);

        // Tahsisat ödemesi olağan akışta satıcıya yapılır; alacaklının sözleşmenin tarafı olmaması uyarı nedeni değildir.
        const satici = h.tip === 'TAHSISAT_ODEMESI';
        const nedenler = [
            !satici && h.alacakliTuru === 'UCUNCU_TARAF' && 'alacaklı sözleşmenin tarafı değil',
            !!h.alacakliIban && !h.ibanSahipligiDogrulandi && 'IBAN’ın alacaklıya ait olduğu doğrulanmamış',
            !satici && h.sozlesme.musteri.musteriTuru === 'TUZEL' && h.alacakliTuru === 'GERCEK_KISI' && 'şirketin sözleşmesinden gerçek kişiye ödeniyor',
        ].filter(Boolean);
        if (icinde && nedenler.length) uyarilar.push({ senaryo: 'UCUNCU_KISI', anahtar: `IBAN-${h.hareket_id}`, musteriId, tutar, tarih: h.tarih, aciklama: `${h.alacakliAdSoyad || 'Adı bildirilmeyen alacaklı'} için ${tutarYaz(tutar)}: ${nedenler.join(', ')}.` });
    }
    for (const [musteriId, odemeler] of kucukOdemeler) {
        odemeler.sort((a, b) => a.tarih.getTime() - b.tarih.getTime() || a.id.localeCompare(b.id));
        const pencere = (i: number) => odemeler.slice(0, i + 1).filter(o => odemeler[i].tarih.getTime() - o.tarih.getTime() <= gun * GUN);
        const toplam = (p: { tutar: number }[]) => p.reduce((t, o) => t + o.tutar, 0);
        const asar = (p: { tutar: number }[]) => p.length >= adet && toplam(p) >= esik;
        // Eşiği ilk aşan ödeme uyarı üretir; aynı dizinin sonraki ödemeleri yeni uyarı sayılmaz.
        odemeler.forEach((o, i) => {
            const p = pencere(i);
            if (o.tarih < baslangic || !asar(p) || (i > 0 && asar(pencere(i - 1)))) return;
            uyarilar.push({ senaryo: 'PARCALI_ODEME', anahtar: `PARCALI-${o.id}`, musteriId, tutar: toplam(p), tarih: o.tarih, aciklama: `${gun} gün içinde ${p.length} ödemede toplam ${tutarYaz(toplam(p))}. Tek tek eşiğin altında.` });
        });
    }
    return uyarilar;
}

export function sozlesmeleriTara(sozlesmeler: TarananSozlesme[], ayar: AyarDegerleri): SenaryoUyarisi[] {
    return sozlesmeler.flatMap((s): SenaryoUyarisi[] => {
        const tutar = Number(s.toplam_tutar) || 0;
        const devir = s.devirVarMi && s.devirTarihi ? gunFarki(s.baslangic_tarihi, s.devirTarihi) : -1;
        const fesih = s.fesihTalepTarihi ? gunFarki(s.baslangic_tarihi, s.fesihTalepTarihi) : -1;
        return [
            ...(devir >= 0 && devir <= ayar.sayi('erkenDevirGun') ? [{ senaryo: 'ERKEN_DEVIR' as const, anahtar: `DEVIR-${s.sozlesme_id}`, musteriId: s.musteri_id, tutar, tarih: s.devirTarihi!, aciklama: `${s.sozlesme_id} numaralı sözleşme ${devir}. gününde devredildi. Devralan: ${s.devralanAdSoyad || 'bildirilmemiş'}.` }] : []),
            ...(fesih >= 0 && fesih <= ayar.sayi('erkenFesihGun') && tutar >= ayar.sayi('yuksekTutarEsigi') ? [{ senaryo: 'ERKEN_FESIH' as const, anahtar: `FESIH-${s.sozlesme_id}`, musteriId: s.musteri_id, tutar, tarih: s.fesihTalepTarihi!, aciklama: `${s.sozlesme_id} numaralı, ${tutarYaz(tutar)} tutarındaki sözleşmenin ${fesih}. gününde fesih ya da cayma istendi.` }] : []),
        ];
    });
}

export const cokluSozlesmeTara = (toplamlar: SozlesmeToplami[], ayar: AyarDegerleri, bugun: Date): SenaryoUyarisi[] => toplamlar
    .filter(t => t.adet >= ayar.sayi('cokluSozlesmeAdet') && t.tutar >= 3 * ayar.sayi('yuksekTutarEsigi'))
    .map(t => ({ senaryo: 'COKLU_SOZLESME', anahtar: `HACIM-${t.musteri_id}-${t.adet}`, musteriId: t.musteri_id, tutar: t.tutar, tarih: bugun, aciklama: `Yürürlükte ${t.adet} sözleşmesi var, toplamı ${tutarYaz(t.tutar)}.` }));

export const uyruklariTara = (musteriler: { musteri_id: string; uyruk: string | null }[], ayar: AyarDegerleri, bugun: Date): SenaryoUyarisi[] => {
    const riskli = ulkeKodlari(ayar.metin('riskliUlkeler'));
    return musteriler.map(m => ({ ...m, uyruk: (m.uyruk ?? '').trim().toLocaleUpperCase('en-US') })).filter(m => riskli.has(m.uyruk))
        .map(m => ({ senaryo: 'RISKLI_ULKE', anahtar: `UYRUK-${m.musteri_id}-${m.uyruk}`, musteriId: m.musteri_id, tutar: null, tarih: bugun, aciklama: `Müşterinin uyruğu ${m.uyruk}, riskli ülkeler listesinde.` }));
};
