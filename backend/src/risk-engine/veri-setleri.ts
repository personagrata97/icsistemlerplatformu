import { gunAnahtari } from '../common/is-gunu';
import { satirNo, sayiCoz, TabloSatiri, tarihCoz } from '../common/spreadsheet.util';
import { benzerlik, kanonik, kesinAlan, sade, SutunEslesmesi, sutunlariEslestir } from '../common/sutun-tanima';
import { bilancoHatasi, pozisyonHatasi } from './finansal-veri.service';

/**
 * Dosyadan yüklenen veri kümeleri. Şablon, sütun eşleştirme, denetim ve ekrandaki sütun rehberi bu tanımlardan üretilir.
 * Sütun yalnızca adıyla tanınır (sutun-tanima.ts); değerine bakılarak tahmin yürütülmez, eksik bilgi yerine varsayılan yazılmaz.
 */
type SutunTuru = 'metin' | 'kimlik' | 'tutar' | 'isaretliTutar' | 'tam' | 'tarih' | 'evetHayir' | 'secenek' | 'iban' | 'ulke' | 'telefon';

export interface Sutun {
    alan: string;
    ad: string;
    tur: SutunTuru;
    zorunlu?: boolean;
    aciklama: string;
    ornek: string | number;
    /** Kaynak sistemlerde aynı bilgi için kullanılan diğer başlıklar */
    esAdlar?: string[];
    /** Dosyadaki yazım → saklanan değer */
    secenekler?: Record<string, string>;
    /** Kaynak sistemlerdeki diğer yazımlar → saklanan değer; ekranda seçenek olarak gösterilmez */
    secenekEsleri?: Record<string, string>;
    enCok?: number;
    /** Tarih sütununda kabul edilen en eski yıl; boşsa 1990 */
    enEskiYil?: number;
}
export type Satir = Record<string, any>;
export type VeriTuru = 'MUSTERI' | 'SOZLESME' | 'DEVIR' | 'ODEME' | 'LIKIDITE' | 'BILANCO';
export interface VeriSeti {
    tur: VeriTuru;
    ad: string;
    aciklama: string;
    sutunlar: Sutun[];
    /** Aynı dosyada birlikte iki kez geçemeyecek alanlar */
    anahtar: string[];
    denetle(s: Satir): string | null;
}

const tutar = (alan: string, ad: string, ornek: number, aciklama: string, ek: Partial<Sutun> = {}): Sutun => ({ alan, ad, tur: 'tutar', ornek, aciklama, ...ek });
const tarih = (alan: string, ad: string, ornek: string, aciklama: string, ek: Partial<Sutun> = {}): Sutun => ({ alan, ad, tur: 'tarih', ornek, aciklama, ...ek });
const zorunlu = true;

const AD_ADLARI = ['Ad Soyad / Unvan', 'Ad Soyad / Ünvan', 'Müşteri Adı / Unvanı', 'Ad Soyad', 'Müşteri Adı', 'Müşteri', 'Unvan', 'Ünvan']; // eski dosyaların sütun adları (esAdlar)
const KIMLIK_ADLARI = ['TC Kimlik / VKN', 'TCKN', 'VKN', 'TC Kimlik No', 'Kimlik No', 'Vergi No'];

const MUSTERI: VeriSeti = {
    tur: 'MUSTERI', ad: 'Müşteri Bilgileri', anahtar: ['kimlikNo'],
    aciklama: 'Müşteri kimlik numarasıyla aranır. Kayıtlıysa güncellenir, değilse eklenir. Boş hücre eski bilgiyi silmez.',
    sutunlar: [
        { alan: 'kimlikNo', ad: 'TCKN / VKN', tur: 'kimlik', zorunlu, ornek: '10000000146', aciklama: 'Sıfırla başlayan numaralar için hücreyi metin yapın', esAdlar: KIMLIK_ADLARI },
        { alan: 'adSoyad', ad: 'Müşteri Adı / Ünvanı', tur: 'metin', zorunlu, enCok: 200, ornek: 'Örnek Müşteri', aciklama: '', esAdlar: AD_ADLARI },
        { alan: 'uyruk', ad: 'Uyruk', tur: 'ulke', ornek: 'TR', aciklama: 'İki harfli ülke kodu', esAdlar: ['Uyruk Kodu', 'Ülke Kodu'] },
        tarih('dogumTarihi', 'Doğum Tarihi', '15.05.1985', 'Tüzel kişide kuruluş tarihi', { esAdlar: ['Kuruluş Tarihi'], enEskiYil: 1850 }),
        { alan: 'telefon', ad: 'Telefon', tur: 'telefon', ornek: '05321234567', aciklama: '', esAdlar: ['Cep Telefonu', 'Telefon No', 'GSM'] },
        { alan: 'adres', ad: 'Adres', tur: 'metin', enCok: 500, ornek: 'Örnek Mah. Deniz Sok. No: 5 Kadıköy İstanbul', aciklama: '' },
        { alan: 'meslek', ad: 'Meslek', tur: 'metin', enCok: 120, ornek: 'Öğretmen', aciklama: 'Tüzel kişide faaliyet konusu', esAdlar: ['Mesleği', 'Faaliyet Konusu'] },
        tutar('aylikGelir', 'Aylık Gelir (TL)', 60000, 'Müşterinin beyanı', { esAdlar: ['Beyan Edilen Gelir', 'Gelir Beyanı'] }),
    ],
    denetle: s => (s.dogumTarihi > gunAnahtari(new Date()) ? 'Doğum tarihi ileri bir gün olamaz.' : null),
};

const SOZLESME: VeriSeti = {
    tur: 'SOZLESME', ad: 'Sözleşme Portföyü', anahtar: ['sozlesmeNo'],
    aciklama: 'Kayıtlı sözleşmeler güncellenir, yeni olanlar eklenir. Boş hücre eski bilgiyi silmez.',
    sutunlar: [
        { alan: 'sozlesmeNo', ad: 'Sözleşme No', tur: 'metin', zorunlu, enCok: 60, ornek: 'SZ-2026-0001', aciklama: '', esAdlar: ['Sözleşme Numarası', 'Sozlesme ID'] },
        { alan: 'adSoyad', ad: 'Müşteri Adı / Ünvanı', tur: 'metin', zorunlu, enCok: 200, ornek: 'Örnek Müşteri', aciklama: '', esAdlar: AD_ADLARI },
        { alan: 'kimlikNo', ad: 'TCKN / VKN', tur: 'kimlik', zorunlu, ornek: '10000000146', aciklama: 'Sıfırla başlayan numaralar için hücreyi metin yapın', esAdlar: KIMLIK_ADLARI },
        tutar('tutar', 'Sözleşme Tutarı (TL)', 2500000, 'Organizasyon ücreti hariç', { zorunlu, esAdlar: ['Toplam Tutar', 'Sözleşme Bedeli'] }),
        { alan: 'vade', ad: 'Vade (Ay)', tur: 'tam', zorunlu, enCok: 600, ornek: 120, aciklama: 'Tasarruf ve finansman dönemi toplamı', esAdlar: ['Toplam Vade', 'Vade Süresi'] },
        tarih('baslangic', 'Başlangıç Tarihi', '15.01.2026', '', { zorunlu, esAdlar: ['Sözleşme Tarihi'] }),
        { alan: 'durum', ad: 'Durum', tur: 'secenek', zorunlu, ornek: 'Aktif', aciklama: 'Aktif, Takipte, Tamamlandı, İptal', esAdlar: ['Sözleşme Durumu', 'Statü', 'Sözleşme Statüsü'], secenekEsleri: { 'Devam Ediyor': 'AKTIF', Yürürlükte: 'AKTIF', 'Takipteki Alacak': 'TAKIPTE', Tamamlanan: 'TAMAMLANDI', 'İptal Edildi': 'IPTAL', 'İptal Edilen': 'IPTAL' }, secenekler: { Aktif: 'AKTIF', Takipte: 'TAKIPTE', Tamamlandı: 'TAMAMLANDI', İptal: 'IPTAL' } },
        { alan: 'gecikmeGun', ad: 'Gecikme Günü', tur: 'tam', enCok: 20000, ornek: 0, aciklama: 'En eski ödenmemiş taksit, gecikme yoksa 0', esAdlar: ['Gecikme Gün Sayısı', 'Gecikme (Gün)'] },
        tutar('gecikenTutar', 'Geciken Tutar (TL)', 0, ''),
        tutar('taksit', 'Taksit Tutarı (TL)', 20833.33, 'Boşsa tutar vadeye bölünür', { esAdlar: ['Aylık Taksit'] }),
        tarih('planlananTeslim', 'Planlanan Teslim Tarihi', '15.07.2030', 'Boşsa teslimat göstergelerine girmez', { esAdlar: ['Planlanan Tahsisat Tarihi'] }),
        tarih('gerceklesenTeslim', 'Gerçekleşen Teslim Tarihi', '', '', { esAdlar: ['Teslim Tarihi', 'Tahsisat Tarihi'] }),
        tarih('iptalTarihi', 'İptal Tarihi', '', 'Yalnızca iptal edilen sözleşmeler', { esAdlar: ['Fesih Tarihi', 'Cayma Tarihi'] }),
        tarih('fesihTalepTarihi', 'Fesih Talep Tarihi', '', ''),
        { alan: 'bolge', ad: 'Bölge', tur: 'metin', enCok: 80, ornek: 'Marmara', aciklama: '' },
        { alan: 'sube', ad: 'Şube', tur: 'metin', enCok: 120, ornek: 'Kadıköy', aciklama: '' },
        { alan: 'riskGrubu', ad: 'Risk Grubu Kodu', tur: 'metin', enCok: 60, ornek: '', aciklama: 'Eş, çocuk ve ortaklar için aynı kod' },
        { alan: 'finansmanKonusu', ad: 'Finansman Konusu', tur: 'secenek', ornek: 'Konut', aciklama: 'Konut, Çatılı İş Yeri, Taşıt', secenekler: { Konut: 'KONUT', 'Çatılı İş Yeri': 'CATILI_IS_YERI', Taşıt: 'TASIT' } },
        { alan: 'planTuru', ad: 'Plan Türü', tur: 'secenek', ornek: 'Müşteri Bazlı', aciklama: 'Çekilişli, Müşteri Bazlı', secenekler: { Çekilişli: 'CEKILISLI', 'Müşteri Bazlı': 'MUSTERI_BAZLI' } },
        { alan: 'grupNo', ad: 'Grup No', tur: 'metin', enCok: 60, ornek: '', aciklama: 'Çekilişli sözleşmeler' },
        { alan: 'grupAy', ad: 'Grup Tasarruf Ay Sayısı', tur: 'tam', enCok: 600, ornek: '', aciklama: 'Çekilişli sözleşmeler' },
        { alan: 'cekilisteAdiOkundu', ad: 'Çekilişte Adı Okundu', tur: 'evetHayir', ornek: '', aciklama: 'Evet, Hayır' },
        { alan: 'finansmanVadesi', ad: 'Finansman Vadesi (Ay)', tur: 'tam', enCok: 600, ornek: 65, aciklama: 'Tahsisattan sonraki dönem' },
        tutar('enDusukTaksit', 'En Düşük Taksit (TL)', 20000, 'Peşinat hariç'),
        tutar('enYuksekTaksit', 'En Yüksek Taksit (TL)', 22000, 'Peşinat hariç'),
        tutar('organizasyonUcreti', 'Organizasyon Ücreti (TL)', 175000, ''),
        tarih('hakedisTarihi', 'Tahsisat Hakediş Tarihi', '', ''),
        { alan: 'konuDegisikligi', ad: 'Konu Değişikliği Sayısı', tur: 'tam', enCok: 100, ornek: 0, aciklama: '' },
        tarih('teminatTarihi', 'Teminat Tesis Tarihi', '', 'Teminat alınmadıysa boş'),
    ],
    denetle(s) {
        if (s.tutar <= 0) return 'Sözleşme tutarı sıfır olamaz.';
        if (s.vade < 1) return 'Vade en az 1 ay olabilir.';
        if (s.iptalTarihi && s.durum !== 'IPTAL') return 'İptal tarihi dolu, ancak durum İptal değil.';
        const bugun = gunAnahtari(new Date());
        for (const [alan, ad] of [['baslangic', 'Başlangıç tarihi'], ['gerceklesenTeslim', 'Gerçekleşen teslim tarihi'], ['iptalTarihi', 'İptal tarihi']]) if (s[alan] > bugun) return `${ad} ileri bir gün olamaz.`;
        for (const [alan, ad] of [['planlananTeslim', 'Planlanan teslim tarihi'], ['gerceklesenTeslim', 'Gerçekleşen teslim tarihi'], ['iptalTarihi', 'İptal tarihi']]) if (s[alan] && s[alan] < s.baslangic) return `${ad} sözleşmenin başlangıcından önce olamaz.`;
        if (s.enDusukTaksit != null && s.enYuksekTaksit != null && s.enDusukTaksit > s.enYuksekTaksit) return 'En düşük taksit en yüksek taksitten büyük olamaz.';
        return null;
    },
};

const DEVIR: VeriSeti = {
    tur: 'DEVIR', ad: 'Sözleşme Devirleri', anahtar: ['sozlesmeNo', 'tarih'],
    aciklama: 'Önce sözleşme portföyünü yükleyin. Her devir ayrı satırdır. Aynı sözleşmenin aynı günkü devri yeniden yüklenirse eski kaydın yerine geçer.',
    sutunlar: [
        { alan: 'sozlesmeNo', ad: 'Sözleşme No', tur: 'metin', zorunlu, enCok: 60, ornek: 'SZ-2026-0001', aciklama: '', esAdlar: ['Sözleşme Numarası'] },
        tarih('tarih', 'Devir Tarihi', '15.02.2026', '', { zorunlu }),
        { alan: 'devredenAd', ad: 'Devreden Adı / Ünvanı', tur: 'metin', zorunlu, enCok: 200, ornek: 'Örnek Müşteri', aciklama: '', esAdlar: ['Devreden', 'Devreden Ad Soyad', 'Eski Müşteri'] },
        { alan: 'devredenKimlik', ad: 'Devreden TCKN / VKN', tur: 'kimlik', ornek: '10000000146', aciklama: 'Boşsa tekrarlanan devirler kişi bazında bulunamaz', esAdlar: ['Devreden TCKN', 'Devreden VKN', 'Devreden Kimlik No'] },
        { alan: 'devralanAd', ad: 'Devralan Adı / Ünvanı', tur: 'metin', zorunlu, enCok: 200, ornek: 'Yeni Müşteri', aciklama: '', esAdlar: ['Devralan', 'Devralan Ad Soyad', 'Yeni Müşteri'] },
        { alan: 'devralanKimlik', ad: 'Devralan TCKN / VKN', tur: 'kimlik', ornek: '1234567890', aciklama: '', esAdlar: ['Devralan TCKN', 'Devralan VKN', 'Devralan Kimlik No'] },
        { alan: 'yakinlik', ad: 'Yakınlık', tur: 'metin', enCok: 120, ornek: 'Kardeş', aciklama: 'Devreden ile devralanın bildirdiği bağ', esAdlar: ['Yakınlık Derecesi', 'İlişki'] },
    ],
    denetle: s => (s.tarih > gunAnahtari(new Date()) ? 'Devir tarihi ileri bir gün olamaz.' : s.devredenKimlik && s.devredenKimlik === s.devralanKimlik ? 'Devreden ile devralan aynı kişi.' : null),
};

/** Kurumdan çıkan paranın türleri; kalanlar müşteriden gelir. */
export const CIKIS_TURLERI = ['TAHSISAT_ODEMESI', 'CAYMA_IADESI', 'FESIH_IADESI'];
const ODEME: VeriSeti = {
    tur: 'ODEME', ad: 'Ödeme Hareketleri', anahtar: ['hareketNo'],
    aciklama: 'Önce sözleşme portföyünü yükleyin. Aynı hareket numarası yeniden yüklenirse eski kaydın yerine geçer.',
    sutunlar: [
        { alan: 'hareketNo', ad: 'Hareket No', tur: 'metin', zorunlu, enCok: 60, ornek: 'HRK-2026-000001', aciklama: '', esAdlar: ['İşlem No', 'Fiş No', 'Dekont No'] },
        { alan: 'sozlesmeNo', ad: 'Sözleşme No', tur: 'metin', zorunlu, enCok: 60, ornek: 'SZ-2026-0001', aciklama: '', esAdlar: ['Sözleşme Numarası'] },
        tarih('tarih', 'İşlem Tarihi', '15.02.2026', '', { zorunlu, esAdlar: ['Tarih', 'Hareket Tarihi', 'Ödeme Tarihi'] }),
        tutar('tutar', 'İşlem Tutarı (TL)', 20833.33, 'İadeler de artı yazılır', { zorunlu, esAdlar: ['Tutar', 'Hareket Tutarı', 'Ödeme Tutarı'] }),
        { alan: 'tip', ad: 'Hareket Türü', tur: 'secenek', zorunlu, ornek: 'Taksit Ödemesi', aciklama: 'Taksit Ödemesi, Peşinat, Organizasyon Ücreti, Tahsisat Ödemesi, Cayma İadesi, Fesih İadesi', esAdlar: ['Ödeme Türü', 'İşlem Türü'], secenekler: { 'Taksit Ödemesi': 'TAKSIT_ODEMESI', Peşinat: 'PESINAT', 'Organizasyon Ücreti': 'ORGANIZASYON_UCRETI', 'Tahsisat Ödemesi': 'TAHSISAT_ODEMESI', 'Cayma İadesi': 'CAYMA_IADESI', 'Fesih İadesi': 'FESIH_IADESI' } },
        { alan: 'kanal', ad: 'Ödeme Kanalı', tur: 'secenek', ornek: 'Havale / EFT', aciklama: 'Nakit, Havale / EFT, Kart, Diğer', esAdlar: ['Ödeme Şekli', 'Tahsilat Türü'], secenekler: { Nakit: 'NAKIT', 'Havale / EFT': 'HAVALE_EFT', Kart: 'KART', Diğer: 'DIGER' }, secenekEsleri: { Havale: 'HAVALE_EFT', EFT: 'HAVALE_EFT', FAST: 'HAVALE_EFT', 'Kredi Kartı': 'KART', 'Banka Kartı': 'KART', Kasa: 'NAKIT' } },
        { alan: 'odeyenAd', ad: 'Ödeyen Adı / Ünvanı', tur: 'metin', enCok: 200, ornek: 'Örnek Müşteri', aciklama: 'Parayı yatıran kişi, müşterinin kendisi de olabilir', esAdlar: ['Ödeyen', 'Ödeyen Adı', 'Ödeyen Ad Soyad', 'Gönderen', 'Gönderen Adı', 'Yatıran'] },
        { alan: 'odeyenKimlik', ad: 'Ödeyen TCKN / VKN', tur: 'kimlik', ornek: '10000000146', aciklama: '', esAdlar: ['Ödeyen TCKN', 'Ödeyen Kimlik No', 'Gönderen TCKN / VKN', 'Gönderen TCKN'] },
        { alan: 'alacakliTuru', ad: 'Alacaklı Türü', tur: 'secenek', ornek: '', aciklama: 'Tahsisat ve iadede zorunlu: Müşteri, Satıcı, Gerçek Kişi, Üçüncü Taraf', secenekler: { Müşteri: 'MUSTERI', Satıcı: 'SATICI', 'Gerçek Kişi': 'GERCEK_KISI', 'Üçüncü Taraf': 'UCUNCU_TARAF' } },
        { alan: 'alacakliAd', ad: 'Alacaklı Adı / Ünvanı', tur: 'metin', enCok: 200, ornek: '', aciklama: 'Alacaklı müşteri değilse zorunlu', esAdlar: ['Alacaklı', 'Alacaklı Adı'] },
        { alan: 'alacakliKimlik', ad: 'Alacaklı TCKN / VKN', tur: 'kimlik', ornek: '', aciklama: '' },
        { alan: 'iban', ad: 'Alacaklı IBAN', tur: 'iban', ornek: '', aciklama: '', esAdlar: ['IBAN'] },
        { alan: 'ibanDogrulandi', ad: 'IBAN Sahipliği Doğrulandı', tur: 'evetHayir', ornek: '', aciklama: 'IBAN doluysa zorunlu: Evet, Hayır' },
        { alan: 'gerekce', ad: 'Yönlendirme Gerekçesi', tur: 'metin', enCok: 500, ornek: '', aciklama: 'Ödeme müşteri dışında birine yapıldıysa' },
    ],
    denetle(s) {
        if (s.tutar <= 0) return 'İşlem tutarı sıfır olamaz.';
        if (s.tarih > gunAnahtari(new Date())) return 'İşlem tarihi ileri bir gün olamaz.';
        if (CIKIS_TURLERI.includes(s.tip) && !s.alacakliTuru) return 'Tahsisat ve iadede alacaklı türü boş olamaz.';
        if (s.alacakliTuru && s.alacakliTuru !== 'MUSTERI' && !s.alacakliAd) return 'Alacaklı müşteri değilse adı boş olamaz.';
        if (s.iban && s.ibanDogrulandi == null) return 'IBAN sahipliğinin doğrulanıp doğrulanmadığını yazın.';
        return null;
    },
};

const LIKIDITE: VeriSeti = {
    tur: 'LIKIDITE', ad: 'Günlük Likidite Pozisyonu', anahtar: ['tarih'],
    aciklama: 'Aynı gün yeniden yüklenirse eski kaydın yerine geçer.',
    sutunlar: [
        tarih('tarih', 'Tarih', '18.12.2026', '', { zorunlu, esAdlar: ['Pozisyon Tarihi'] }),
        tutar('nakit', 'Nakit (TL)', 42000000, 'Kasa ve katılım hesapları', { zorunlu }),
        tutar('likitVarlik', 'Likit Varlık (TL)', 38000000, '30 gün içindeki taksit ve ücret tahsilatı dahil', { zorunlu }),
        tutar('teslimatYukumlulugu', '30 Günlük Teslimat Yükümlülüğü (TL)', 24000000, '', { zorunlu, esAdlar: ['Teslimat Yükümlülüğü'] }),
        tutar('kisaVadeliYukumluluk', 'Kısa Vadeli Yükümlülük (TL)', 9000000, 'Cayma ve fesih iadeleri dahil', { zorunlu }),
    ],
    denetle: s => pozisyonHatasi(s as any),
};

const BILANCO: VeriSeti = {
    tur: 'BILANCO', ad: 'Bilanço', anahtar: ['donemTarihi'],
    aciklama: 'Aynı dönem yeniden yüklenirse eski kaydın yerine geçer.',
    sutunlar: [
        tarih('donemTarihi', 'Dönem Tarihi', '30.09.2026', 'Dönemin son günü', { zorunlu, esAdlar: ['Bilanço Dönemi'] }),
        tutar('odenmisSermaye', 'Ödenmiş Sermaye (TL)', 250000000, '', { zorunlu }),
        tutar('yedekAkceler', 'Yedek Akçeler (TL)', 35000000, ''),
        tutar('gecmisYilKarZarar', 'Geçmiş Yıl Kâr / Zararı (TL)', 18000000, 'Zarar eksi yazılır', { tur: 'isaretliTutar' }),
        tutar('donemNetKarZarar', 'Dönem Net Kâr / Zararı (TL)', 12000000, 'Zarar eksi yazılır', { tur: 'isaretliTutar' }),
        tutar('sermayeBenzeriKrediler', 'Sermaye Benzeri Krediler (TL)', 0, ''),
        tutar('indirimKalemleri', 'İndirim Kalemleri (TL)', 5000000, 'Öz kaynaktan düşülür'),
        tutar('tasarrufFonHavuzu', 'Tasarruf Fon Havuzu (TL)', 1850000000, 'Boşsa finansman oranı hesaplanmaz'),
        tutar('disMaliYukumluluk', 'Banka ve Dış Mali Yükümlülükler (TL)', 45000000, 'Boşsa mali yükümlülük oranı hesaplanmaz', { esAdlar: ['Dış Mali Yükümlülük'] }),
    ],
    denetle: s => bilancoHatasi(s as any),
};

export const VERI_SETLERI: VeriSeti[] = [MUSTERI, SOZLESME, DEVIR, ODEME, LIKIDITE, BILANCO];

// ---------------------------------------------------------------- Çözümleme

const taninan = (set: VeriSeti, basliklar: string[]) => {
    const alanlar = new Set(basliklar.map(b => kesinAlan(set.sutunlar, b)));
    return set.sutunlar.filter(s => alanlar.has(s.alan));
};
const enUygun = (basliklar: string[]) => VERI_SETLERI
    .map(set => {
        const t = taninan(set, basliklar), kalan = basliklar.filter(b => !kesinAlan(set.sutunlar, b)).map(kanonik);
        // Yazımı bozuk ad dosyanın türünü bulmaya yarar, ama kesin adın yarısı kadar sayılır.
        const benzeyen = set.sutunlar.filter(s => s.zorunlu && !t.includes(s) && kalan.some(b => benzerlik(b, kanonik(s.ad)) >= 0.8)).length;
        // Dosyadaki başlıkların ne kadarı tanındığına da bakılır; az zorunlu sütunu olan küme, eksik sütunlu başka bir dosyayı kendine çekmez.
        return { set, kapsam: t.length / Math.max(1, basliklar.length), puan: (t.filter(s => s.zorunlu).length + benzeyen / 2) / set.sutunlar.filter(s => s.zorunlu).length + t.length / 1000 };
    })
    .sort((a, b) => b.puan + b.kapsam - a.puan - a.kapsam)[0];
export const baslikPuani = (hucreler: string[]) => enUygun(hucreler.filter(Boolean)).puan;

const rakam = (m: string) => [...m].map(Number);
/** Kimlik ve vergi numarasının denetim hanesi; yanlış yazılmış numara başka bir müşteriye bağlanmasın diye bakılır. */
export function kimlikGecerli(no: string): boolean {
    const h = rakam(no);
    if (/^[1-9]\d{10}$/.test(no)) {
        const [tek, cift] = [h[0] + h[2] + h[4] + h[6] + h[8], h[1] + h[3] + h[5] + h[7]];
        return (((tek * 7 - cift) % 10) + 10) % 10 === h[9] && h.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === h[10];
    }
    if (!/^\d{10}$/.test(no)) return false;
    const toplam = h.slice(0, 9).reduce((t, x, i) => {
        const a = (x + 9 - i) % 10;
        return t + (a === 0 ? 0 : (a * 2 ** (9 - i)) % 9 || 9);
    }, 0);
    return (10 - (toplam % 10)) % 10 === h[9];
}

/** IBAN denetim hanesi: ilk dört karakter sona alınır, harfler sayıya çevrilir, 97'ye bölümden kalan 1 olur. */
export function ibanGecerli(iban: string): boolean {
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('TR') && !/^TR\d{24}$/.test(iban))) return false;
    const sayi = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, h => String(h.charCodeAt(0) - 55));
    return [...sayi].reduce((kalan, h) => (kalan * 10 + Number(h)) % 97, 0) === 1;
}

const gunMetni = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Hücreyi sütunun türüne çevirir; çevrilemezse nedenini döner. */
function hucre(s: Sutun, ham: unknown): { deger?: any; hata?: string } {
    const metin = String(ham ?? '').trim();
    if (!metin) return s.zorunlu ? { hata: `${s.ad} boş.` } : { deger: null };
    switch (s.tur) {
        case 'metin': return metin.length > (s.enCok ?? 300) ? { hata: `${s.ad} en fazla ${s.enCok ?? 300} karakter olabilir.` } : { deger: metin };
        case 'kimlik': {
            const no = metin.replace(/\s/g, '');
            if (!/^\d{10,11}$/.test(no)) return { hata: `${s.ad} 10 ya da 11 haneli değil. Excel baştaki sıfırı silmiş olabilir.` };
            return kimlikGecerli(no) ? { deger: no } : { hata: `${s.ad} geçerli bir numara değil.` };
        }
        case 'iban': {
            const iban = metin.replace(/\s/g, '').toUpperCase();
            return ibanGecerli(iban) ? { deger: iban } : { hata: `${s.ad} geçerli bir IBAN değil.` };
        }
        case 'ulke': {
            const kod = metin.toLocaleUpperCase('en-US');
            return /^[A-Z]{2}$/.test(kod) ? { deger: kod } : { hata: `${s.ad} için iki harfli ülke kodu yazın (örneğin TR).` };
        }
        case 'telefon': {
            const no = metin.replace(/\D/g, '').replace(/^00/, '').replace(/^90(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
            return no.length >= 7 && no.length <= 15 ? { deger: no } : { hata: `${s.ad} geçerli bir numara değil.` };
        }
        case 'tarih': {
            const d = tarihCoz(metin);
            return d && d.getFullYear() >= (s.enEskiYil ?? 1990) && d.getFullYear() <= 2100 ? { deger: gunMetni(d) } : { hata: `${s.ad} geçerli bir tarih değil. GG.AA.YYYY biçiminde yazın.` };
        }
        case 'evetHayir': {
            const v = sade(metin);
            return ['evet', 'e', 'var', 'true', '1', 'yes'].includes(v) ? { deger: true } : ['hayir', 'h', 'yok', 'false', '0', 'no'].includes(v) ? { deger: false } : { hata: `${s.ad} için Evet ya da Hayır yazın.` };
        }
        case 'secenek': {
            const aranan = sade(metin);
            const bulunan = Object.entries({ ...s.secenekler!, ...s.secenekEsleri }).find(([ad, kod]) => [sade(ad), sade(kod)].includes(aranan));
            return bulunan ? { deger: bulunan[1] } : { hata: `${s.ad} "${metin.slice(0, 40)}" olamaz. Seçenekler: ${Object.keys(s.secenekler!).join(', ')}` };
        }
        default: {
            const n = sayiCoz(ham);
            if (n === null) return { hata: `${s.ad} sayı değil.` };
            if (s.tur !== 'isaretliTutar' && n < 0) return { hata: `${s.ad} eksi olamaz.` };
            if (s.tur === 'tam' && !Number.isInteger(n)) return { hata: `${s.ad} için tam sayı girin.` };
            return Math.abs(n) > (s.enCok ?? 1e13) ? { hata: `${s.ad} çok büyük.` } : { deger: n };
        }
    }
}

export interface DosyaRaporu {
    tur: VeriTuru | null;
    ad: string;
    toplam: number;
    kabul: number;
    ret: number;
    /** Reddedilen satırlar ve nedenleri; en çok AZAMI_HATA kadarı */
    hatalar: { satir: number; neden: string }[];
    eksikSutunlar: string[];
    kullanilmayanSutunlar: string[];
    /** Dosyadaki her sütunun sistemdeki karşılığı ve nasıl bulunduğu */
    sutunlar: SutunEslesmesi[];
    yuklenebilir: boolean;
}
export const AZAMI_HATA = 200;

/** Sütunlar uygun olsa da sistemdeki kayıtlarla uyuşmayan satırları yüklenecekler arasından çıkarır. */
export function satirlariEle({ rapor, kayitlar, satirNolari }: Cozum, neden: (k: Satir) => string | null): Cozum {
    const kalan = kayitlar.map((k, i) => ({ k, no: satirNolari[i], neden: neden(k) }));
    const elenen = kalan.filter(x => x.neden);
    const uygun = kalan.filter(x => !x.neden);
    return {
        kayitlar: uygun.map(x => x.k), satirNolari: uygun.map(x => x.no),
        rapor: {
            ...rapor, kabul: uygun.length, ret: rapor.ret + elenen.length, yuklenebilir: uygun.length > 0,
            hatalar: [...rapor.hatalar, ...elenen.map(x => ({ satir: x.no, neden: x.neden! }))].sort((a, b) => a.satir - b.satir).slice(0, AZAMI_HATA),
        },
    };
}

/** satirNolari: kayıtların dosyadaki satırları, aynı sırayla */
export interface Cozum { rapor: DosyaRaporu; kayitlar: Satir[]; satirNolari: number[] }
/** Kullanıcının ön incelemede yaptığı seçimler ve önceki yüklemelerden hatırlananlar */
export interface EslesmeBilgisi { tur?: string; secilen?: Record<string, string>; kayitli?: { tur: string; baslik: string; alan: string }[] }

export function dosyayiCozumle(satirlar: TabloSatiri[], { tur, secilen, kayitli = [] }: EslesmeBilgisi = {}): Cozum {
    const dolu = satirlar.filter(s => Object.values(s).some(h => String(h ?? '').trim() !== ''));
    const basliklar = Object.keys(satirlar[0] ?? {}).filter(b => !/^__EMPTY/.test(b));
    const secilenSet = VERI_SETLERI.find(s => s.tur === tur);
    const hatirlanan = (set: VeriSeti) => Object.fromEntries(kayitli.filter(k => k.tur === set.tur).map(k => [k.baslik, k.alan]));
    const { set, puan } = secilenSet ? { set: secilenSet, puan: 1 } : enUygun(basliklar);
    const rapor: DosyaRaporu = { tur: null, ad: 'Tanınmayan dosya', toplam: dolu.length, kabul: 0, ret: 0, hatalar: [], eksikSutunlar: [], kullanilmayanSutunlar: [], sutunlar: [], yuklenebilir: false };
    if (puan < 0.3) return { rapor, kayitlar: [], satirNolari: [] };

    const sutunlar = sutunlariEslestir(
        set.sutunlar, basliklar.map(baslik => ({ baslik, ornekler: dolu.slice(0, 200).map(s => String(s[baslik] ?? '').trim()).filter(Boolean).slice(0, 20) })), {
            secilen, kayitli: hatirlanan(set),
            uyuyor: (alan, ornekler) => { const s = set.sutunlar.find(x => x.alan === alan)!; return ornekler.filter(o => hucre(s, o).hata).length <= ornekler.length / 5; },
        },
    );
    const eslesme = new Map(sutunlar.flatMap(e => (e.alan ? [[set.sutunlar.find(s => s.alan === e.alan)!, e.baslik] as const] : [])));
    Object.assign(rapor, {
        tur: set.tur, ad: set.ad, sutunlar,
        eksikSutunlar: set.sutunlar.filter(s => s.zorunlu && !eslesme.has(s)).map(s => s.ad), kullanilmayanSutunlar: sutunlar.filter(e => !e.alan).map(e => e.baslik),
    });
    if (rapor.eksikSutunlar.length) return { rapor, kayitlar: [], satirNolari: [] };

    const kayitlar: Satir[] = [];
    const satirNolari: number[] = [];
    const gorulen = new Map<string, number>();
    for (const ham of dolu) {
        const no = satirNo(ham);
        const kayit: Satir = {};
        const nedenler: string[] = [];
        for (const [s, baslik] of eslesme) {
            const { deger, hata } = hucre(s, ham[baslik]);
            if (hata) nedenler.push(hata);
            else kayit[s.alan] = deger;
        }
        const anahtar = set.anahtar.map(a => String(kayit[a] ?? '')).join('|').toLocaleUpperCase('tr-TR');
        if (!nedenler.length) {
            const hata = gorulen.has(anahtar) ? `${set.anahtar.map(a => set.sutunlar.find(s => s.alan === a)!.ad).join(' ve ')} ${gorulen.get(anahtar)}. satırda da var.` : set.denetle(kayit);
            if (hata) nedenler.push(hata);
        }
        if (nedenler.length) {
            rapor.ret++;
            if (rapor.hatalar.length < AZAMI_HATA) rapor.hatalar.push({ satir: no, neden: nedenler.join(' ') });
        } else {
            gorulen.set(anahtar, no);
            kayitlar.push(kayit);
            satirNolari.push(no);
        }
    }
    rapor.kabul = kayitlar.length;
    rapor.yuklenebilir = kayitlar.length > 0;
    return { rapor, kayitlar, satirNolari };
}
