import type { FilterOption } from './filter-utils';

/**
 * Aranan ve süzülen alanların sistemdeki tek adı. Arama kutusunun yazısı ve filtre başlıkları buradan gelir.
 * Aynı bilgi iki ekranda iki ayrı adla geçmesin diye yeni ad yalnızca burada tanımlanır.
 */
export const ALANLAR = {
    aciklama: 'Açıklama',
    ad: 'Ad',
    adSoyad: 'Ad Soyad',
    aksiyon: 'Aksiyon',
    alan: 'Alan',
    alici: 'Alıcı',
    baslik: 'Başlık',
    bildirimSuresi: 'Bildirim Süresi',
    birim: 'Birim',
    birimKodu: 'Birim Kodu',
    birimTuru: 'Birim Türü',
    bulgu: 'Bulgu',
    bulguNo: 'Bulgu No',
    calismaTuru: 'Çalışma Türü',
    denetim: 'Denetim',
    denetimNo: 'Denetim No',
    denetimTuru: 'Denetim Türü',
    degerlendirme: 'Risk Değerlendirmesi',
    digerAd: 'Diğer Ad',
    dokuman: 'Belge',
    dokumanKodu: 'Belge Kodu',
    dokumanTuru: 'Belge Türü',
    donem: 'Dönem',
    durum: 'Durum',
    ePosta: 'E-posta',
    egitim: 'Eğitim',
    eksiklik: 'Eksiklik',
    eksiklikNo: 'Eksiklik No',
    egitimDurumu: 'Eğitim Durumu',
    gecikme: 'Gecikme',
    gelisYolu: 'Geliş Yolu',
    gerekce: 'Gerekçe',
    gorevli: 'Görevli',
    gosterge: 'Gösterge',
    orneklem: 'Örneklem',
    hazirlayan: 'Hazırlayan',
    hesapDurumu: 'Hesap Durumu',
    iseGirisYili: 'İşe Giriş Yılı',
    incelemeNo: 'İnceleme No',
    incelemeSuresi: 'İnceleme Süresi',
    inceleyen: 'İnceleyen',
    islem: 'İşlem',
    isteyen: 'İsteyen',
    islemGrubu: 'İşlem Grubu',
    islemTarihi: 'İşlem Tarihi',
    islemTuru: 'İşlem Türü',
    kanaat: 'Kanaat',
    kararNo: 'Karar No',
    kategori: 'Kategori',
    katilimci: 'Katılımcı',
    kayitNo: 'Kayıt No',
    kayitTuru: 'Kayıt Türü',
    kaynak: 'Kaynak',
    kimlikNo: 'Kimlik No',
    konu: 'Konu',
    kontrol: 'Kontrol',
    kontrolKodu: 'Kontrol Kodu',
    kontrolTuru: 'Kontrol Türü',
    limitDurumu: 'Limit Durumu',
    kontrolor: 'Testi Yapan',
    kullanici: 'Kullanıcı',
    kullaniciAdi: 'Kullanıcı Adı',
    kural: 'Kural',
    kurum: 'Kurum',
    liste: 'Liste',
    secenek: 'Seçenek',
    listedekiAd: 'Listedeki Ad',
    modul: 'Modül',
    asama: 'Aşama',
    isAkisi: 'İş Akışı',
    kisaltma: 'Kısaltma',
    masakKayitNo: 'MASAK Kayıt No',
    metin: 'Metin',
    mufettis: 'Sorumlu Müfettiş',
    musteri: 'Müşteri',
    musteriNo: 'Müşteri No',
    neden: 'Neden',
    oncelik: 'Öncelik',
    personel: 'Personel',
    plan: 'Plan',
    planTuru: 'Plan Türü',
    rapor: 'Rapor',
    raporNo: 'Rapor No',
    raporTuru: 'Rapor Türü',
    risk: 'Risk',
    riskSeviyesi: 'Risk Seviyesi',
    rol: 'Rol',
    rolKodu: 'Rol Kodu',
    senaryo: 'Senaryo',
    sertifika: 'Sertifika',
    sonuc: 'Sonuç',
    sicilNo: 'Sicil No',
    silen: 'Silen',
    silinmeTarihi: 'Silinme Tarihi',
    siklik: 'Sıklık',
    sorumlu: 'Sorumlu',
    yanitlayacaklar: 'Yanıtlayacaklar',
    surec: 'Süreç',
    sozlesmeNo: 'Sözleşme No',
    talepTuru: 'Talep Türü',
    tarama: 'Tarama',
    taramayiBaslatan: 'Taramayı Başlatan',
    tatil: 'Tatil',
    testDurumu: 'Test Durumu',
    testSonucu: 'Test Sonucu',
    tur: 'Tür',
    takipKodu: 'Takip Kodu',
    takvim: 'Denetim Sırası',
    unvan: 'Ünvan',
    vakaNo: 'Vaka No',
    uyruk: 'Uyruk',
    yanitDurumu: 'Yanıt Durumu',
    yil: 'Yıl',
    yetki: 'Yetki',
    kanit: 'Kanıt',
    termin: 'Termin',
    yontem: 'Yöntem',
    yukleyen: 'Yükleyen',
    zorunluDenetim: 'Zorunlu Denetim',
} as const;

export type Alan = keyof typeof ALANLAR;

export interface TarihAraligi { bas: string; son: string }
export const TARIHSIZ: TarihAraligi = { bas: '', son: '' };
/** Kurumun saatine göre gün: 2026-12-24 */
export const gunu = (tarih: string | number | Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date(tarih));
/** "2026-12" ya da "2026-12-24" için "Aralık 2026" */
export const ayAdi = (tarih: string) => new Date(`${tarih.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export interface CubukSuzgeci { alan: Alan; secenekler: FilterOption[]; secili: string[]; sec: (secim: string[]) => void; tek?: boolean }

/** Liste kancalarının araç çubuğuna verdiği bilgi */
export interface ListeCubugu { aranan: readonly Alan[]; arama: string; setArama: (metin: string) => void; suzgecler: CubukSuzgeci[]; tarih?: TarihAraligi & { alan: Alan; sec: (aralik: TarihAraligi) => void }; temizle: () => void; yenile?: () => Promise<void> | void }

/** "Denetim no, başlık ya da birim ara"; TCKN gibi kısaltmalar olduğu gibi kalır. */
export function aramaMetni(alanlar: readonly Alan[]): string {
    const adlar = alanlar.map((a, i) => ALANLAR[a].split(' ').map((k, j) => (k === k.toLocaleUpperCase('tr-TR') || (i === 0 && j === 0) ? k : k.toLocaleLowerCase('tr-TR'))).join(' '));
    return `${adlar.length > 1 ? `${adlar.slice(0, -1).join(', ')} ya da ${adlar.at(-1)}` : adlar[0]} ara`;
}

const HARF: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
/** Büyük küçük harf ve Türkçe harf farkı gözetmeden aramak için: "kadikoy" yazan "Kadıköy"ü bulur. */
export const aramaBicimi = (metin: unknown) => String(metin ?? '').toLocaleLowerCase('tr-TR').replace(/[ışğüöçâîû]/g, h => HARF[h]);

/** Seçenek listesi için: durum adları gibi değeri ile adı aynı olanlar dizi, kodlu olanlar sözlük verilir. */
export const secenekler = (kaynak: readonly string[] | Record<string, string>): FilterOption[] =>
    (Array.isArray(kaynak) ? kaynak.map(d => ({ value: d, label: d })) : Object.entries(kaynak).map(([value, label]) => ({ value, label })));

/** Risk ve öncelik süzgeçlerinin sırası */
export const RISK_DUZEYLERI = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
