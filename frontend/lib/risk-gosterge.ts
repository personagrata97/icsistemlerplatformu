/** backend/src/risk-engine uçlarının yanıtları */
export type Seviye = 'RED' | 'YELLOW' | 'GREEN';
export interface Limit { id: string; seviye: Seviye; karsilastirma: 'GT' | 'LT'; esik_deger: number }
export interface Gosterge { kod: string; ad: string; birim: string; alan: string; deger: number | null; seviye: Seviye | null; not: string | null; limitler: Limit[] }
export interface GostergeListesi { tarih: string | null; gostergeler: Gosterge[] }
export interface Dagilim { baslik: string; satirlar: { ad: string; adet?: number; tutar?: number; oran?: number }[] }
export interface OlcumNoktasi { tarih: string; deger: number; seviye: Seviye | null }
export interface GostergeDetayi extends Gosterge {
    tarih: string | null; hesaplama: string; dayanak: string; veri: string; onlem: string;
    kalemler: { ad: string; deger: number; birim: string }[]; dagilimlar: Dagilim[]; acikUyari: { uyari_id: string; durum: string } | null; gecmis: OlcumNoktasi[];
}
export interface VeriDurumu { sozlesmeSayisi: number; sonYukleme: string | null; pozisyonTarihi: string | null; bilancoDonemi: string | null }
/** Kaydın ardından göstergeler yeniden hesaplanır; hesaplanamadıysa kayıt yine geçerlidir. */
export interface HesapSonucu { hesaplandi: boolean }

export interface Varsayim { iptalArtisi: number; gecikmeArtisi: number; teslimatArtisi: number; likiditeDususu: number }
export interface Senaryo extends Varsayim { senaryo_kodu: string; ad: string; gerceklesen: boolean }
export interface SenaryoKarsilastirmasi {
    tarih: string | null; senaryolar: Senaryo[];
    gostergeler: (Pick<Gosterge, 'kod' | 'ad' | 'birim' | 'not'> & { sonuclar: Record<string, { deger: number | null; seviye: Seviye | null }> })[];
}

export type LyoDurumu = 'UYUMLU' | 'ERKEN_UYARI' | 'BILDIRIM' | 'IHLAL';
export interface PozisyonGirisi { tarih: string; nakit: number; likitVarlik: number; kisaVadeliYukumluluk: number; teslimatYukumlulugu: number }
export interface Pozisyon extends PozisyonGirisi { id: string; giris: number; cikis: number; oran: number | null; durum: LyoDurumu | null }
export interface HaftalikLyo { baslangic: string; bitis: string; gunSayisi: number; ortalama: number | null; durum: LyoDurumu | null }
export interface LikiditeVerisi {
    pozisyonlar: Pozisyon[]; sonHafta: HaftalikLyo | null;
    izleme: { haftalar: HaftalikLyo[]; ardisikErkenUyari: number; gerekceBildirimi: boolean; yillikIhlal: number; kalanIhlalHakki: number };
    esikler: { ASGARI: number; BILDIRIM: number; ERKEN_UYARI: number; ARDISIK_HAFTA: number; YILLIK_IHLAL: number };
    durumlar: Record<LyoDurumu, { ad: string; seviye: Seviye; aciklama: string }>;
}

export interface BilancoGirisi {
    donemTarihi: string; odenmisSermaye: number; yedekAkceler: number; gecmisYilKarZarar: number; donemNetKarZarar: number; sermayeBenzeriKrediler: number; indirimKalemleri: number;
    tasarrufFonHavuzu: number | null; disMaliYukumluluk: number | null;
}
export interface Bilanco extends BilancoGirisi { id: string; ozKaynak: number; kaydeden: string | null; updated_at: string }

export interface VeriSeti { tur: string; ad: string; aciklama: string; sutunlar: { alan: string; ad: string; zorunlu: boolean; aciklama: string }[] }
/** KAYITLI: önceki yüklemede seçildi, SECILEN: bu pencerede seçildi, ONERI: adı benziyor, onay bekler */
export interface SutunEslesmesi { baslik: string; alan: string | null; nasil: 'KESIN' | 'KAYITLI' | 'SECILEN' | 'ONERI' | null; ornek: string }
/** Dosyadaki sütun adı → alan; boş alan sütunun okunmayacağını belirtir */
export interface DosyaSecimi { tur?: string; sutunlar?: Record<string, string> }
export interface DosyaRaporu {
    tur: string | null; ad: string; toplam: number; kabul: number; ret: number; hatalar: { satir: number; neden: string }[];
    eksikSutunlar: string[]; kullanilmayanSutunlar: string[]; sutunlar: SutunEslesmesi[]; yuklenebilir: boolean;
}
export interface YuklemeSonucu extends DosyaRaporu { yuklenen: number; ileti: string; tarama?: { musteri: number; eslesme: number }; uyarilar: string[] }

export interface SozlesmeSatiri {
    no: string; musteri: string; bolge: string | null; sube: string | null; tutar: number; vade: number; baslangic: string; planlananTeslim: string | null; gerceklesenTeslim: string | null; durum: string; gecikme: number | null;
}
export interface SozlesmeListesi { items: SozlesmeSatiri[]; total: number; ozet: Record<string, number> }
export interface SozlesmeDetayi {
    no: string; durum: string; tutar: number; vade: number; taksit: number; baslangic: string;
    musteri: { ad: string; tuzel: boolean; bolge: string | null; sube: string | null; riskGrubu: string | null };
    gecikme: number | null; gecikenTutar: number | null; planlananTeslim: string | null; gerceklesenTeslim: string | null; iptalTarihi: string | null;
    finansmanKonusu: string | null; planTuru: string | null; grupNo: string | null; finansmanVadesi: number | null;
    hareketler: { id: string; tarih: string; tutar: number; tip: string }[];
}

export const SOZLESME_DURUMU: Record<string, string> = { AKTIF: 'Aktif', TAKIPTE: 'Takipte', TAMAMLANDI: 'Tamamlandı', IPTAL: 'İptal Edildi' };
export const ODEME_KANALI: Record<string, string> = { NAKIT: 'Nakit', HAVALE_EFT: 'Havale / EFT', KART: 'Kart', DIGER: 'Diğer' };
export const HAREKET_TURU: Record<string, string> = {
    TAKSIT_ODEMESI: 'Taksit Ödemesi', TAKSIT: 'Taksit Ödemesi', ODEME: 'Ödeme', PESINAT: 'Peşinat', ORGANIZASYON_UCRETI: 'Organizasyon Ücreti',
    TAHSISAT_ODEMESI: 'Tahsisat Ödemesi', CAYMA_IADESI: 'Cayma İadesi', FESIH_IADESI: 'Fesih İadesi', IADE: 'İade',
};
export const GECIKME_ARALIKLARI = [
    { value: 'YOK', label: 'Gecikme yok' }, { value: '1-30', label: '1–30 gün' }, { value: '31-90', label: '31–90 gün' }, { value: '90+', label: '90 günden fazla' }, { value: 'BILINMIYOR', label: 'Bilgi yok' },
];
export const LIMIT_ADI: Record<Seviye, string> = { RED: 'Limit', YELLOW: 'Erken uyarı eşiği', GREEN: 'Hedef' };

export const hesapIletisi = (kayit: string, { hesaplandi }: HesapSonucu): [string, 'success' | 'warning'] =>
    hesaplandi ? [`${kayit} Göstergeler yeniden hesaplandı.`, 'success'] : [`${kayit} Göstergeler yeniden hesaplanamadı. Ana Panel'den yeniden deneyin.`, 'warning'];
