import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import { cagir, dosyaFormu } from './cagir';
import { API_BASE_URL } from './config';
import { yanitiIndir } from './dosya-indir';
import { parseApiError } from './error-utils';
import { istek, sorguMetni, UZUN_ISLEM } from './http';
import type { Kanit, KanitBilgisi } from './kanit-api';
import type { IslemKaydi } from './logs-api';

export type VakaDurumu = 'INCELEMEDE' | 'KARARDA' | 'HAZIRLIK' | 'HAZIR' | 'BILDIRILDI' | 'KAPANDI';
/** backend/src/sanction/vaka/vaka-akisi.ts ile aynı tutulur. */
export const VAKA_ADI: Record<VakaDurumu, string> = {
    INCELEMEDE: 'İnceleniyor', KARARDA: 'Karar Bekliyor', HAZIRLIK: 'Bildirim Hazırlanıyor', HAZIR: 'Bildirime Hazır', BILDIRILDI: 'Bildirildi', KAPANDI: 'Bildirilmedi',
};
export const KARAR_ADI = { BILDIRILSIN: 'MASAK’a bildirilsin', BILDIRILMESIN: 'Bildirilmesin' } as const;
export type VakaKarari = keyof typeof KARAR_ADI;
export const VAKA_KAYNAGI: Record<string, string> = { SENARYO: 'Tarama senaryosu', IC_BILDIRIM: 'Çalışan bildirimi', YAPTIRIM: 'Yaptırım eşleşmesi', INCELEME: 'Müşteri incelemesi', ELLE: 'Elle açılan vaka' };
export const VAKA_SURESI: Record<string, string> = { GECIKTI: 'Süresi Geçen', YAKLASIYOR: 'Son 2 İş Günü', NORMAL: 'Süresi Var' };
export type VakaIslemi = 'BILGI_DUZENLE' | 'ONER' | 'ONERIYI_GERI_CEK' | 'IADE_ET' | 'KARAR_VER' | 'TAMAMLA' | 'DUZELTMEYE_AL' | 'KARARI_GERI_AL' | 'BILDIRIMI_KAYDET' | 'BILDIRIMI_DUZELT' | 'EK_BILDIRIM' | 'YENIDEN_AC';

export interface VakaKisisi { id: string; displayName: string; title: string | null }
export interface VakaSuresi { sonGun: string; kalan: number; durum: 'GECIKTI' | 'YAKLASIYOR' | 'NORMAL' }
export interface VakaSatiri {
    id: string; no: string; konu: string; durum: VakaDurumu; ilkVakaId: string | null; bildirimTarihi: string | null; created_at: string; sorumlu: VakaKisisi | null; sure: VakaSuresi | null;
    uyariSayisi: number; nedenler: string[]; tutar: number | null;
}
export interface VakaListesi {
    items: VakaSatiri[]; total: number; sorumlular: VakaKisisi[];
    ozet: { incelemede: number; kararda: number; hazirlikta: number; bildirilen: number; yaklasan: number; geciken: number };
}

export type AlanTuru = 'metin' | 'uzun' | 'secim' | 'tarih' | 'evetHayir' | 'para' | 'tckn' | 'vkn' | 'eposta' | 'telefon';
export interface FormAlani { kod: string; ad: string; tur: AlanTuru; secenekler?: string[]; enFazla?: number; zorunlu?: boolean; kosul?: { alan: string; degerler: string[] }; ipucu?: string }
export type SatirliBolum = 'kisiler' | 'kuruluslar' | 'islemler';
export interface FormBolumu { kod: 'genel' | SatirliBolum; harf: string; ad: string; cogul?: { ekle: string; bos: string }; alanlar: FormAlani[] }
export type Satir = Record<string, string | number | boolean | null>;
export interface BildirimDosyasi { genel: Satir; kisiler: Satir[]; kuruluslar: Satir[]; islemler: Satir[]; kategoriler: string[]; aciklama: string }
export interface FormTanimi { bolumler: FormBolumu[]; kategoriler: { kod: string; ad: string }[]; tipler: { kod: string; ad: string; grup: string }[]; enCokKategori: number; aciklama: { enAz: number; enCok: number } }
export interface FormSorunu { bolum: string; ileti: string; engel: boolean }

export interface VakaMusterisi {
    musteri_id: string; ad_soyad: string; musteriTuru: string; sube: string | null; segment: string | null; uyruk: string | null; dogumTarihi: string | null; pasaportNo: string | null; tckn: string | null; vergiNo: string | null;
    sozlesmeler: { sozlesme_id: string; toplam_tutar: number; baslangic_tarihi: string; durum: string; devirVarMi: boolean; devirTarihi: string | null; devralanAdSoyad: string | null; fesihTalepTarihi: string | null }[];
    hareketler: { hareket_id: string; sozlesme_id: string; tarih: string; tutar: number; tip: string; odemeYonu: string | null; alacakliAdSoyad: string | null; alacakliIban: string | null }[];
    eslesmeler: { id: string; durum: string; skor: number; eslesenAd: string | null; entity: { adSoyad: string; list: { ad: string } } }[];
}
export interface VakaDetayi {
    id: string; no: string; konu: string; musteriId: string | null; durum: VakaDurumu; supheTarihi: string | null; sorumluId: string | null; tipler: string[]; oneri: VakaKarari | null; onerenId: string | null; oneriTarihi: string | null;
    karar: VakaKarari | null; kararTarihi: string | null; ilkVakaId: string | null; hazirTarihi: string | null; bildirimTarihi: string | null; bildirimNo: string | null; alindiAdi: string | null; alindiVar: boolean; created_at: string; updated_at: string;
    sorumlu: VakaKisisi | null; oneren: VakaKisisi | null; kararVeren: VakaKisisi | null; hazirlayan: VakaKisisi | null; bildiren: VakaKisisi | null;
    sure: VakaSuresi | null; bildirimSuresi: number; ertelemeSonu: string | null; kurulusKodu: string | null;
    digerleri: { id: string; no: string; durum: VakaDurumu; created_at: string }[]; ilkVaka: { id: string; no: string } | null; musteri: VakaMusterisi | null; belgeler: Kanit[]; history: IslemKaydi[]; sorunlar: FormSorunu[];
    uyarilar: { id: string; ad: string; kaynak: string; aciklama: string | null; tutar: number | null; islemTarihi: string | null; olusturan: VakaKisisi | null; created_at: string }[];
    notlar: { id: string; islem: string | null; metin: string | null; yazan: VakaKisisi | null; created_at: string }[];
    dosya: BildirimDosyasi | null; olgular: string | null; calisabilir: boolean; acik: boolean; sorumlular: VakaKisisi[]; islemler: AkisIslemi<VakaIslemi>[];
}
export interface SupheBilgisi { konu: string; musteriNo?: string; islemTarihi?: string; tutar?: number; aciklama: string }

const VAKA = 'sanction/cases', KAYDEDILMEDI = 'Vaka kaydedilemedi.';
const vaka = (id: string, son = '') => `${VAKA}/${encodeURIComponent(id)}${son && `/${son}`}`;
const form = (dosya: File | null, alanlar: object) => {
    const f = dosya ? dosyaFormu(dosya) : new FormData();
    Object.entries(alanlar).forEach(([k, v]) => { if (v) f.append(k, String(v)); });
    return f;
};
const indir = async (yol: string, yedekAd: string) => {
    const res = await istek(`${API_BASE_URL}/${yol}`, { timeout: UZUN_ISLEM });
    if (!res.ok) throw await parseApiError(res, 'Belge indirilemedi.');
    await yanitiIndir(res, yedekAd);
};
let tanim: Promise<FormTanimi> | null = null;

export const vakaApi = {
    /** Her çalışan kullanır; vaka ekranını görmesi gerekmez. */
    icBildirim: (b: SupheBilgisi) => cagir('sanction/ic-bildirim', 'Bildirim gönderilemedi.', 'POST', b),
    liste: (suzgec: object) => cagir<VakaListesi>(`${VAKA}?${sorguMetni({ ...suzgec })}`, 'Şüpheli işlemler okunamadı.'),
    ac: (b: SupheBilgisi) => cagir<{ id: string }>(VAKA, 'Vaka açılamadı.', 'POST', b),
    tara: () => cagir<{ yeniUyari: number; yeniVaka: number }>(`${VAKA}/scan`, 'Tarama yapılamadı.', 'POST', undefined, UZUN_ISLEM),
    /** Formun tanımı oturum boyunca değişmez, bir kez okunur. */
    formTanimi: () => (tanim ??= cagir<FormTanimi>(`${VAKA}/form`, 'Bildirim formu okunamadı.').catch(e => { tanim = null; throw e; })),
    getir: (id: string) => cagir<VakaDetayi>(vaka(id), 'Vaka okunamadı.'),
    bilgi: (id: string, b: { konu: string; sorumluId: string | null; supheTarihi: string | null; tipler: string[] }) => cagir(vaka(id), KAYDEDILMEDI, 'PUT', b),
    islem: (id: string, islem: VakaIslemi, not?: string) => cagir<{ id: string }>(vaka(id, 'workflow'), 'İşlem yapılamadı.', 'POST', { islem, not }),
    oner: (id: string, o: { oneri: VakaKarari; supheTarihi: string; tipler: string[]; gerekce: string }) => cagir(vaka(id, 'proposal'), 'Öneri kaydedilemedi.', 'POST', o),
    karar: (id: string, k: { karar: VakaKarari; gerekce: string }) => cagir(vaka(id, 'decision'), 'Karar kaydedilemedi.', 'POST', k),
    not: (id: string, metin: string) => cagir(vaka(id, 'notes'), 'Not eklenemedi.', 'POST', { metin }),
    belge: (id: string, dosya: File, bilgi: KanitBilgisi) => cagir(vaka(id, 'evidence'), 'Belge eklenemedi.', 'POST', form(dosya, bilgi), UZUN_ISLEM),
    dosya: (id: string, dosya: BildirimDosyasi, surum: string) => cagir<VakaDetayi>(vaka(id, 'dossier'), 'Bildirim dosyası kaydedilemedi.', 'PUT', { dosya, surum }),
    bildir: (id: string, b: { tarih: string; bildirimNo: string }, alindi: File) => cagir(vaka(id, 'report'), 'Bildirim kaydedilemedi.', 'POST', form(alindi, b)),
    bildirimDuzelt: (id: string, b: { tarih: string; bildirimNo: string; gerekce: string }, alindi: File | null) => cagir(vaka(id, 'report'), 'Bildirim bilgileri düzeltilemedi.', 'PUT', form(alindi, b)),
    alindi: (id: string) => indir(vaka(id, 'receipt'), 'Alındı.pdf'),
    pdf: (id: string) => indir(vaka(id, 'pdf'), 'Şüpheli İşlem Bildirimi.pdf'),
};
