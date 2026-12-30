import { gunAnahtari } from '../../common/is-gunu';
import { sade } from '../../common/sutun-tanima';
import { tarihYaz } from '../../common/tarih';
import { AyarDegerleri, ulkeKodlari } from '../tarama-ayarlari';

/** Tarama senaryoları. `ayar` senaryoyu açıp kapatan kuraldır; `tipler`, uyarıdan açılan vakada önce seçili gelen şüpheli işlem tipleridir; inceleyen değiştirir. */
export const SENARYOLAR = {
    YUKSEK_TUTAR: { ad: 'Yüksek Tutarlı Ödeme', ayar: 'yuksekTutarUyarisi', tipler: ['T-020-1.4'] },
    PARCALI_ODEME: { ad: 'Parçalı Ödeme', ayar: 'parcaliOdemeUyarisi', tipler: ['T-020-2.3'] },
    NAKIT: { ad: 'Yoğun Nakit', ayar: 'nakitUyarisi', tipler: ['T-020-2.20'] },
    FARKLI_KISILER: { ad: 'Farklı Kişilerin Ödemesi', ayar: 'farkliKisiUyarisi', tipler: ['T-020-2.35'] },
    YABANCI_ODEME: { ad: 'Yabancı Müşteri Adına Ödeme', ayar: 'yabanciOdemeUyarisi', tipler: ['T-020-2.32'] },
    UCUNCU_KISI: { ad: 'Üçüncü Kişiye Ödeme', ayar: 'ucuncuKisiUyarisi', tipler: ['T-020-2.34'] },
    GELIR: { ad: 'Gelirle Uyumsuz Ödeme', ayar: 'gelirUyarisi', tipler: ['T-020-2.25'] },
    TOPLU_ODEME: { ad: 'Tahsisattan Önce Toplu Ödeme', ayar: 'topluOdemeUyarisi', tipler: ['T-020-2.22'] },
    ERKEN_KAPAMA: { ad: 'Tahsisattan Sonra Erken Kapama', ayar: 'erkenKapamaUyarisi', tipler: ['T-020-2.1'] },
    TAHSISAT_DEVRI: { ad: 'Tahsisata Yakın Devir', ayar: 'tahsisatDevirUyarisi', tipler: ['T-020-2.24'] },
    ERKEN_DEVIR: { ad: 'Kısa Sürede Devir', ayar: 'erkenDevirUyarisi', tipler: ['T-020-2.1'] },
    SIK_DEVIR: { ad: 'Tekrarlanan Devir', ayar: 'sikDevirUyarisi', tipler: ['T-020-2.24'] },
    ERKEN_FESIH: { ad: 'Kısa Sürede Fesih', ayar: 'erkenFesihUyarisi', tipler: ['T-020-2.1'] },
    TEKRARLI_FESIH: { ad: 'Tekrarlanan Fesih', ayar: 'tekrarliFesihUyarisi', tipler: ['T-020-2.28'] },
    COKLU_SOZLESME: { ad: 'Çok Sayıda Sözleşme', ayar: 'cokluSozlesmeUyarisi', tipler: ['T-020-2.17'] },
    ORTAK_ILETISIM: { ad: 'Ortak Telefon ya da Adres', ayar: 'ortakIletisimUyarisi', tipler: ['T-020-2.2'] },
    RISKLI_ULKE: { ad: 'Riskli Ülke Uyruğu', ayar: 'ulkeUyarisi', tipler: [] },
} as const;
export type Senaryo = keyof typeof SENARYOLAR;

/** Bildirim formuna işlem olarak aktarılan uyarılar; TOPLAM olanlar birden çok ödemeden oluşur. */
export const ODEME_UYARILARI: Partial<Record<Senaryo, 'TEK' | 'TOPLAM'>> = {
    YUKSEK_TUTAR: 'TEK', UCUNCU_KISI: 'TEK', YABANCI_ODEME: 'TEK', PARCALI_ODEME: 'TOPLAM', NAKIT: 'TOPLAM', FARKLI_KISILER: 'TOPLAM', TOPLU_ODEME: 'TOPLAM', ERKEN_KAPAMA: 'TOPLAM',
};

/** Kapatılmış senaryoların uyarılarını ayıklar. */
export const acikSenaryolar = (uyarilar: SenaryoUyarisi[], ayar: AyarDegerleri) => uyarilar.filter(u => ayar.sayi(SENARYOLAR[u.senaryo].ayar) === 1);

/** Aynı olayın anahtarı hep aynıdır; yeniden taramada ikinci uyarı doğmaz. */
export interface SenaryoUyarisi { senaryo: Senaryo; anahtar: string; musteriId: string; aciklama: string; tutar: number | null; tarih: Date }

export interface TarananHareket {
    hareket_id: string; tarih: Date; tutar: unknown; tip: string; alacakliTuru: string; alacakliAdSoyad: string | null; alacakliIban: string | null; ibanSahipligiDogrulandi: boolean;
    kanal: string | null; odeyenAdSoyad: string | null; odeyenOzeti: string | null;
    sozlesme: { musteri_id: string; musteri: { musteriTuru: string; ad_soyad: string; kimlikOzeti: string | null; uyruk: string | null } };
}
export interface TahsisatTarihleri { tahsisat_hakedis_tarihi: Date | null; teslim_tarihi_planlanan: Date | null; teslim_tarihi_gerceklesen: Date | null }
export interface TarananDevir {
    id: string; sozlesme_id: string; tarih: Date; devredenAd: string | null; devredenOzeti: string | null; devralanAd: string | null; devralanOzeti: string | null; yakinlik: string | null;
    sozlesme: { musteri_id: string; toplam_tutar: unknown; baslangic_tarihi: Date } & TahsisatTarihleri;
}
export interface TarananFesih { sozlesme_id: string; musteri_id: string; toplam_tutar: unknown; baslangic_tarihi: Date; fesihTalepTarihi: Date | null; iptal_tarihi: Date | null; sube: string | null }
export interface TarananSozlesme { sozlesme_id: string; musteri_id: string; toplam_tutar: unknown; baslangic_tarihi: Date; sube: string | null }
export interface TahsisatliSozlesme extends TahsisatTarihleri { sozlesme_id: string; musteri_id: string; toplam_tutar: unknown; odeme_hareketleri: { tarih: Date; tutar: unknown }[] }
export interface GelirKaydi { musteriId: string; aylikGelir: number; odenen: number }
export interface OrtakBilgi { alan: 'telefon' | 'adres'; ozet: string; musteriler: { musteri_id: string; risk_grubu_kodu: string | null; created_at: Date }[] }

const GUN = 86400000;
/** Müşteriden gelen ödemeler */
export const GIREN_ODEMELER = ['TAKSIT_ODEMESI', 'PESINAT', 'ORGANIZASYON_UCRETI'];
/** Sözleşme borcuna sayılan ödemeler; organizasyon ücreti tasarrufa girmez. */
export const BIRIKIM_ODEMELERI = ['TAKSIT_ODEMESI', 'PESINAT'];
const TIP_ADI: Record<string, string> = { TAKSIT_ODEMESI: 'taksit ödemesi', PESINAT: 'peşinat', ORGANIZASYON_UCRETI: 'organizasyon ücreti', TAHSISAT_ODEMESI: 'tahsisat ödemesi', CAYMA_IADESI: 'cayma iadesi', FESIH_IADESI: 'fesih iadesi' };
export const tutarYaz = (n: number) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}\u00a0TL`;
const yuzde = (n: number) => `%${(n * 100).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}`;
const gunFarki = (a: Date, b: Date) => Math.round((Date.parse(gunAnahtari(b)) - Date.parse(gunAnahtari(a))) / GUN);
const toplam = (l: { tutar: number }[]) => l.reduce((t, o) => t + o.tutar, 0);
const grupla = <T>(l: T[], anahtar: (x: T) => string | null | undefined) => {
    const m = new Map<string, T[]>();
    for (const x of l) { const a = anahtar(x); if (a) m.set(a, [...(m.get(a) ?? []), x]); }
    return m;
};

/**
 * Tarihe göre sıralı olaylarda, son `gun` günün olayları koşulu ilk kez sağladığında o olayı döner.
 * Koşul sürdükçe sonraki olaylar yeni uyarı sayılmaz.
 */
function esigiAsanlar<T extends { id: string; tarih: Date }>(olaylar: T[], gun: number, asar: (pencere: T[]) => boolean): { son: T; pencere: T[] }[] {
    const sirali = [...olaylar].sort((a, b) => a.tarih.getTime() - b.tarih.getTime() || a.id.localeCompare(b.id));
    const sonuc: { son: T; pencere: T[] }[] = [];
    let bas = 0, onceki = false;
    sirali.forEach((son, i) => {
        while (son.tarih.getTime() - sirali[bas].tarih.getTime() > gun * GUN) bas++;
        const pencere = sirali.slice(bas, i + 1), simdi = asar(pencere);
        if (simdi && !onceki) sonuc.push({ son, pencere });
        onceki = simdi;
    });
    return sonuc;
}

/** Parayı müşteriden başkası yatırdıysa o kişiyi, müşteri yatırdıysa ya da yatıran bildirilmediyse null döner. */
function baskaOdeyen(h: TarananHareket): { anahtar: string; ad: string } | null {
    const { musteri } = h.sozlesme, ad = sade(h.odeyenAdSoyad ?? '');
    if (h.odeyenOzeti && musteri.kimlikOzeti) return h.odeyenOzeti === musteri.kimlikOzeti ? null : { anahtar: h.odeyenOzeti, ad: h.odeyenAdSoyad || 'Adı bildirilmeyen kişi' };
    return !ad || ad === sade(musteri.ad_soyad) ? null : { anahtar: ad, ad: h.odeyenAdSoyad! };
}

export function hareketleriTara(hareketler: TarananHareket[], ayar: AyarDegerleri, baslangic: Date): SenaryoUyarisi[] {
    const uyarilar: SenaryoUyarisi[] = [];
    const esik = ayar.sayi('yuksekTutarEsigi'), turk = (u: string | null) => ['', 'TR'].includes((u ?? '').trim().toLocaleUpperCase('en-US'));
    const giren = hareketler.filter(h => Number(h.tutar) > 0 && GIREN_ODEMELER.includes(h.tip)).map(h => ({ h, id: h.hareket_id, tarih: h.tarih, tutar: Number(h.tutar), musteriId: h.sozlesme.musteri_id, odeyen: baskaOdeyen(h) }));

    for (const { h, id, tarih, tutar, musteriId, odeyen } of giren) {
        if (tarih < baslangic) continue;
        if (tutar >= esik) uyarilar.push({ senaryo: 'YUKSEK_TUTAR', anahtar: id, musteriId, tutar, tarih, aciklama: `Tek seferde ${tutarYaz(tutar)} ${TIP_ADI[h.tip]}. Eşik ${tutarYaz(esik)}.` });
        if (odeyen && !turk(h.sozlesme.musteri.uyruk)) uyarilar.push({ senaryo: 'YABANCI_ODEME', anahtar: `YABANCI-${id}`, musteriId, tutar, tarih, aciklama: `${h.sozlesme.musteri.uyruk} uyruklu müşterinin ${tutarYaz(tutar)} ${TIP_ADI[h.tip]}, ${odeyen.ad} tarafından yatırıldı.` });
    }

    const dizi = (senaryo: Senaryo, on: string, odemeler: typeof giren, gun: number, asar: (p: typeof giren) => boolean, metin: (p: typeof giren) => string) => {
        for (const [musteriId, l] of grupla(odemeler, o => o.musteriId)) for (const { son, pencere } of esigiAsanlar(l, gun, asar)) {
            if (son.tarih >= baslangic) uyarilar.push({ senaryo, anahtar: `${on}-${son.id}`, musteriId, tutar: toplam(pencere), tarih: son.tarih, aciklama: metin(pencere) });
        }
    };
    const [pGun, pAdet, nGun, kGun, kAdet] = ['parcaliOdemeGun', 'parcaliOdemeAdet', 'nakitGun', 'farkliKisiGun', 'farkliKisiAdet'].map(ayar.sayi);
    dizi('PARCALI_ODEME', 'PARCALI', giren.filter(o => o.tutar < esik), pGun, p => p.length >= pAdet && toplam(p) >= esik, p => `${pGun} gün içinde ${p.length} ödemede toplam ${tutarYaz(toplam(p))}. Tek tek eşiğin altında.`);
    dizi('NAKIT', 'NAKIT', giren.filter(o => o.h.kanal === 'NAKIT'), nGun, p => toplam(p) >= ayar.sayi('nakitEsigi'), p => `${nGun} gün içinde ${p.length} işlemde ${tutarYaz(toplam(p))} nakit yatırıldı.`);
    const kisiler = (p: typeof giren) => new Map(p.map(o => [o.odeyen!.anahtar, o.odeyen!.ad]));
    dizi('FARKLI_KISILER', 'KISILER', giren.filter(o => o.odeyen), kGun, p => kisiler(p).size >= kAdet, p => `${kGun} gün içinde müşteri dışında ${kisiler(p).size} kişi toplam ${tutarYaz(toplam(p))} yatırdı: ${[...kisiler(p).values()].slice(0, 10).join(', ')}.`);

    // Kurumdan çıkan ödemeler: tahsisat satıcıya, iade müşterinin kendisine yapılır.
    for (const h of hareketler) {
        const tutar = Number(h.tutar) || 0;
        if (tutar <= 0 || h.tarih < baslangic || GIREN_ODEMELER.includes(h.tip)) continue;
        const tahsisat = h.tip === 'TAHSISAT_ODEMESI';
        const nedenler = [
            tahsisat && ['UCUNCU_TARAF', 'MUSTERI'].includes(h.alacakliTuru) && `tahsisat satıcıya değil ${h.alacakliTuru === 'MUSTERI' ? 'müşteriye' : 'üçüncü bir kişiye'} ödeniyor`,
            !tahsisat && ['UCUNCU_TARAF', 'SATICI'].includes(h.alacakliTuru) && 'alacaklı sözleşmenin tarafı değil',
            !tahsisat && h.alacakliTuru === 'GERCEK_KISI' && (h.sozlesme.musteri.musteriTuru === 'TUZEL' ? 'şirketin sözleşmesinden gerçek kişiye ödeniyor' : 'iade müşteriden başka birine ödeniyor'),
            !!h.alacakliIban && !h.ibanSahipligiDogrulandi && 'IBAN’ın alacaklıya ait olduğu doğrulanmamış',
        ].filter(Boolean);
        const alacakli = h.alacakliAdSoyad || (h.alacakliTuru === 'MUSTERI' ? h.sozlesme.musteri.ad_soyad : 'Adı bildirilmeyen alacaklı');
        if (nedenler.length) uyarilar.push({ senaryo: 'UCUNCU_KISI', anahtar: `IBAN-${h.hareket_id}`, musteriId: h.sozlesme.musteri_id, tutar, tarih: h.tarih, aciklama: `${alacakli} için ${tutarYaz(tutar)} ${TIP_ADI[h.tip] ?? 'ödeme'}: ${nedenler.join(', ')}.` });
    }
    return uyarilar;
}

/** Devrin tahsisata göre yeri. Tahsisat tarihi, gerçekleştiyse o gün; değilse hakediş, o da yoksa planlanan gündür. */
function tahsisataYakinlik(tarih: Date, s: TahsisatTarihleri, gun: number): string | null {
    if (s.teslim_tarihi_gerceklesen) {
        const fark = gunFarki(tarih, s.teslim_tarihi_gerceklesen);
        if (Math.abs(fark) > gun) return null;
        return fark === 0 ? 'tahsisat günü' : fark > 0 ? `tahsisattan ${fark} gün önce` : `tahsisattan ${-fark} gün sonra`;
    }
    const beklenen = s.tahsisat_hakedis_tarihi ?? s.teslim_tarihi_planlanan;
    if (!beklenen) return null;
    const fark = gunFarki(tarih, beklenen), ad = s.tahsisat_hakedis_tarihi ? 'tahsisat hakkının doğduğu gün' : 'planlanan tahsisat günü';
    if (fark > gun) return null;
    return fark === 0 ? ad : fark > 0 ? `${s.tahsisat_hakedis_tarihi ? 'tahsisat hakkının doğmasına' : 'planlanan tahsisata'} ${fark} gün kala` : `${s.tahsisat_hakedis_tarihi ? 'tahsisat hakkı doğduktan' : 'planlanan tahsisat tarihinden'} ${-fark} gün sonra, tahsisat ödenmeden`;
}

const BIR_YIL = 365;
export function devirleriTara(devirler: TarananDevir[], ayar: AyarDegerleri): SenaryoUyarisi[] {
    const taraflar = (d: TarananDevir) => `Devreden: ${d.devredenAd || 'bildirilmemiş'}, devralan: ${d.devralanAd || 'bildirilmemiş'}, ${d.yakinlik ? `bağı: ${d.yakinlik}` : 'aralarındaki bağ bildirilmemiş'}.`;
    const kayit = (senaryo: Senaryo, anahtar: string, d: TarananDevir, aciklama: string): SenaryoUyarisi => ({ senaryo, anahtar, musteriId: d.sozlesme.musteri_id, tutar: Number(d.sozlesme.toplam_tutar) || null, tarih: d.tarih, aciklama });
    const uyarilar = devirler.flatMap(d => {
        const yakin = tahsisataYakinlik(d.tarih, d.sozlesme, ayar.sayi('tahsisatDevirGun')), gun = gunFarki(d.sozlesme.baslangic_tarihi, d.tarih);
        return [
            ...(yakin ? [kayit('TAHSISAT_DEVRI', `TAHSISAT-DEVIR-${d.id}`, d, `${d.sozlesme_id} numaralı sözleşme ${yakin} devredildi. ${taraflar(d)}`)] : []),
            ...(gun >= 0 && gun <= ayar.sayi('erkenDevirGun') ? [kayit('ERKEN_DEVIR', `DEVIR-${d.id}`, d, `${d.sozlesme_id} numaralı sözleşme ${gun}. gününde devredildi. ${taraflar(d)}`)] : []),
        ];
    });
    const adet = ayar.sayi('sikDevirAdet');
    const tekrar = (anahtar: (d: TarananDevir) => string | null, metin: (p: TarananDevir[]) => string) => {
        for (const l of grupla(devirler, anahtar).values()) for (const { son, pencere } of esigiAsanlar(l, BIR_YIL, p => p.length >= adet)) uyarilar.push(kayit('SIK_DEVIR', `SIK-DEVIR-${son.id}`, son, metin(pencere)));
    };
    const nolar = (p: TarananDevir[]) => p.map(d => d.sozlesme_id).join(', ');
    tekrar(d => d.sozlesme_id, p => `${p[0].sozlesme_id} numaralı sözleşme bir yıl içinde ${p.length} kez devredildi. ${taraflar(p[p.length - 1])}`);
    tekrar(d => d.devredenOzeti, p => `${p[p.length - 1].devredenAd || 'Aynı kişi'} bir yıl içinde ${p.length} sözleşme devretti: ${nolar(p)}.`);
    tekrar(d => d.devralanOzeti, p => `${p[p.length - 1].devralanAd || 'Aynı kişi'} bir yıl içinde ${p.length} sözleşme devraldı: ${nolar(p)}.`);
    // Bir devir birden çok nedenle yakalanırsa tek uyarı olur, nedenler birleşir.
    return [...grupla(uyarilar, u => u.anahtar).values()].map(l => ({ ...l[0], aciklama: [...new Set(l.map(u => u.aciklama))].join(' ') }));
}

export function fesihleriTara(sozlesmeler: TarananFesih[], ayar: AyarDegerleri): SenaryoUyarisi[] {
    const fesihler = sozlesmeler.flatMap(s => { const tarih = s.fesihTalepTarihi ?? s.iptal_tarihi; return tarih ? [{ id: s.sozlesme_id, tarih, tutar: Number(s.toplam_tutar) || 0, s }] : []; });
    const erken = fesihler.map(f => ({ ...f, gun: gunFarki(f.s.baslangic_tarihi, f.tarih) })).filter(f => f.gun >= 0 && f.gun <= ayar.sayi('erkenFesihGun') && f.tutar >= ayar.sayi('yuksekTutarEsigi'))
        .map((f): SenaryoUyarisi => ({ senaryo: 'ERKEN_FESIH', anahtar: `FESIH-${f.id}`, musteriId: f.s.musteri_id, tutar: f.tutar, tarih: f.tarih, aciklama: `${f.id} numaralı, ${tutarYaz(f.tutar)} tutarındaki sözleşmenin ${f.gun}. gününde fesih ya da cayma istendi.` }));
    const tekrarli = [...grupla(fesihler, f => f.s.musteri_id)].flatMap(([musteriId, l]) => esigiAsanlar(l, BIR_YIL, p => p.length >= ayar.sayi('tekrarliFesihAdet')).map(({ son, pencere }): SenaryoUyarisi => {
        const subeler = new Set(pencere.map(f => f.s.sube).filter(Boolean)), ayni = new Set(pencere.map(f => f.tutar)).size === 1;
        return { senaryo: 'TEKRARLI_FESIH', anahtar: `TEKRAR-FESIH-${son.id}`, musteriId, tutar: toplam(pencere), tarih: son.tarih, aciklama: `Bir yıl içinde ${pencere.length} sözleşmesi feshedildi${ayni ? ', hepsi aynı tutarda' : ''}${subeler.size > 1 ? `, ${subeler.size} ayrı şubede` : ''}: ${pencere.map(f => f.id).join(', ')}.` };
    }));
    return [...erken, ...tekrarli];
}

export function cokluSozlesmeTara(sozlesmeler: TarananSozlesme[], ayar: AyarDegerleri): SenaryoUyarisi[] {
    const [adet, gun, esik] = [ayar.sayi('cokluSozlesmeAdet'), ayar.sayi('cokluSozlesmeGun'), 3 * ayar.sayi('yuksekTutarEsigi')];
    const kayitlar = sozlesmeler.map(s => ({ id: s.sozlesme_id, tarih: s.baslangic_tarihi, tutar: Number(s.toplam_tutar) || 0, s }));
    return [...grupla(kayitlar, k => k.s.musteri_id)].flatMap(([musteriId, l]) => esigiAsanlar(l, gun, p => p.length >= adet && toplam(p) >= esik).map(({ son, pencere }): SenaryoUyarisi => {
        const subeler = new Set(pencere.map(k => k.s.sube).filter(Boolean));
        return { senaryo: 'COKLU_SOZLESME', anahtar: `HACIM-${son.id}`, musteriId, tutar: toplam(pencere), tarih: son.tarih, aciklama: `${gun} gün içinde${subeler.size > 1 ? ` ${subeler.size} ayrı şubede` : ''} ${pencere.length} sözleşme yaptı, toplamı ${tutarYaz(toplam(pencere))}.` };
    }));
}

export function tahsisatlariTara(sozlesmeler: TahsisatliSozlesme[], ayar: AyarDegerleri): SenaryoUyarisi[] {
    const [once, sonra, topluOran, kapamaOrani] = ['topluOdemeGun', 'erkenKapamaGun', 'topluOdemeOrani', 'erkenKapamaOrani'].map(ayar.sayi);
    return sozlesmeler.flatMap(s => {
        const tahsisat = s.teslim_tarihi_gerceklesen ?? s.tahsisat_hakedis_tarihi, tutar = Number(s.toplam_tutar) || 0;
        if (!tahsisat || tutar <= 0) return [];
        const odemeler = s.odeme_hareketleri.map(o => ({ tarih: o.tarih, tutar: Number(o.tutar) || 0, fark: gunFarki(o.tarih, tahsisat) }));
        const oncekiler = odemeler.filter(o => o.fark >= 0 && o.fark <= once), sonrakiler = s.teslim_tarihi_gerceklesen ? odemeler.filter(o => o.fark < 0 && -o.fark <= sonra) : [];
        const onceki = toplam(oncekiler), sonraki = toplam(sonrakiler);
        const sonOdeme = (l: { tarih: Date }[]) => new Date(Math.max(...l.map(o => o.tarih.getTime())));
        const kayit = (senaryo: Senaryo, on: string, t: number, tarih: Date, aciklama: string): SenaryoUyarisi => ({ senaryo, anahtar: `${on}-${s.sozlesme_id}`, musteriId: s.musteri_id, tutar: t, tarih, aciklama });
        return [
            ...(onceki / tutar >= topluOran / 100 ? [kayit('TOPLU_ODEME', 'TOPLU', onceki, sonOdeme(oncekiler), `${s.sozlesme_id} numaralı sözleşmede ${tarihYaz(tahsisat)} ${s.teslim_tarihi_gerceklesen ? 'tarihli tahsisattan' : 'tarihli tahsisat hakkından'} önceki ${once} günde ${tutarYaz(onceki)} yatırıldı. Bu, sözleşme tutarının ${yuzde(onceki / tutar)} kadarı.`)] : []),
            ...(sonraki / tutar >= kapamaOrani / 100 ? [kayit('ERKEN_KAPAMA', 'KAPAMA', sonraki, sonOdeme(sonrakiler), `${s.sozlesme_id} numaralı sözleşmede ${tarihYaz(tahsisat)} tarihli tahsisattan sonraki ${sonra} günde ${tutarYaz(sonraki)} ödendi. Bu, sözleşme tutarının ${yuzde(sonraki / tutar)} kadarı.`)] : []),
        ];
    });
}

export const gelirleriTara = (kayitlar: GelirKaydi[], ayar: AyarDegerleri, bugun: Date): SenaryoUyarisi[] => kayitlar
    .filter(k => k.aylikGelir > 0 && k.odenen > k.aylikGelir * 12 * (ayar.sayi('gelirOrani') / 100))
    .map(k => ({ senaryo: 'GELIR', anahtar: `GELIR-${k.musteriId}-${gunAnahtari(bugun).slice(0, 4)}`, musteriId: k.musteriId, tutar: k.odenen, tarih: bugun, aciklama: `Son bir yılda ${tutarYaz(k.odenen)} yatırdı, beyan ettiği yıllık gelir ${tutarYaz(k.aylikGelir * 12)}.` }));

export const ortakBilgileriTara = (gruplar: OrtakBilgi[], ayar: AyarDegerleri): SenaryoUyarisi[] => gruplar.flatMap(({ alan, ozet, musteriler }) => {
    const bagimsiz = new Set(musteriler.map(m => m.risk_grubu_kodu || m.musteri_id)).size;
    if (bagimsiz < ayar.sayi('ortakIletisimAdet')) return [];
    const son = [...musteriler].sort((a, b) => b.created_at.getTime() - a.created_at.getTime() || b.musteri_id.localeCompare(a.musteri_id))[0];
    return [{ senaryo: 'ORTAK_ILETISIM' as const, anahtar: `ORTAK-${alan}-${ozet.slice(0, 24)}-${bagimsiz}`, musteriId: son.musteri_id, tutar: null, tarih: son.created_at, aciklama: `Birbirinden bağımsız görünen ${bagimsiz} müşteri aynı ${alan === 'telefon' ? 'telefonu' : 'adresi'} bildirdi. Müşteri numaraları: ${musteriler.slice(0, 20).map(m => m.musteri_id).join(', ')}.` }];
});

export const uyruklariTara = (musteriler: { musteri_id: string; uyruk: string | null }[], ayar: AyarDegerleri, bugun: Date): SenaryoUyarisi[] => {
    const riskli = ulkeKodlari(ayar.metin('riskliUlkeler'));
    return musteriler.map(m => ({ ...m, uyruk: (m.uyruk ?? '').trim().toLocaleUpperCase('en-US') })).filter(m => riskli.has(m.uyruk))
        .map(m => ({ senaryo: 'RISKLI_ULKE', anahtar: `UYRUK-${m.musteri_id}-${m.uyruk}`, musteriId: m.musteri_id, tutar: null, tarih: bugun, aciklama: `Müşterinin uyruğu ${m.uyruk}, riskli ülkeler listesinde.` }));
};
