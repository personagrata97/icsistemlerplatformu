import type { PrismaService } from '../common/prisma.service';

export type AyarBirimi = 'PUAN' | 'GUN' | 'IS_GUNU' | 'AY' | 'ADET' | 'TL' | 'EVET_HAYIR' | 'METIN';
export interface TaramaAyari { kod: string; ad: string; grup: 'YAPTIRIM' | 'SENARYO' | 'RISK' | 'BILDIRIM'; varsayilan: string; birim: AyarBirimi; minVal: number | null; maxVal: number | null; aciklama: string }

const sayi = (kod: string, ad: string, grup: TaramaAyari['grup'], varsayilan: number, birim: AyarBirimi, minVal: number, maxVal: number, aciklama = ''): TaramaAyari =>
    ({ kod, ad, grup, varsayilan: String(varsayilan), birim, minVal, maxVal, aciklama });

/** Modülün ayarları: adı, sınırları ve ilk değeri. Birimi EVET_HAYIR olan ayar 1 ya da 0 tutar. Ad ve sınır buradan, değer veritabanından okunur. */
export const TARAMA_AYARLARI: TaramaAyari[] = [
    sayi('eslesmeKesinEsigi', 'Yüksek benzerlik eşiği', 'YAPTIRIM', 95, 'PUAN', 50, 100, 'Bu puan ve üstündeki eşleşmede “yanlış eşleşme” sonucu ikinci yetkilinin onayını ister.'),
    sayi('eslesmeSupheliEsigi', 'İnceleme eşiği', 'YAPTIRIM', 85, 'PUAN', 50, 100, 'Bu puanın altındaki benzerlikler eşleşme sayılmaz.'),
    sayi('listeEskimeUyariGun', 'Liste yenileme süresi', 'YAPTIRIM', 7, 'GUN', 1, 30, 'Liste bu süre içinde yenilenmezse uyum ekibine bildirim gider.'),
    sayi('listeOtomatikAl', 'Listeleri kaynağından al', 'YAPTIRIM', 0, 'EVET_HAYIR', 0, 1, 'Açıkken sunucu listeleri her gece yayımlandığı adresten indirir. Sunucunun bu adreslere erişimi gerekir.'),
    sayi('yuksekTutarUyarisi', 'Yüksek tutarlı işlem uyarısı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Tek seferde yüksek tutar eşiğine ulaşan işlem uyarı üretir.'),
    sayi('yuksekTutarEsigi', 'Yüksek tutar eşiği', 'SENARYO', 500000, 'TL', 10000, 100000000, 'Parçalı ödeme, kısa sürede fesih ve çok sayıda sözleşme uyarıları da bu eşiği kullanır.'),
    sayi('parcaliOdemeUyarisi', 'Parçalı ödeme uyarısı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Tek tek eşiğin altında kalan ödemelerin toplamı eşiğe ulaşınca uyarı üretilir.'),
    sayi('parcaliOdemeGun', 'Parçalı ödeme aralığı', 'SENARYO', 7, 'GUN', 1, 60, 'Eşiğin altındaki ödemeler bu kadar gün içinde birlikte toplanır.'),
    sayi('parcaliOdemeAdet', 'Parçalı ödeme sayısı', 'SENARYO', 3, 'ADET', 2, 50, 'Aralıkta en az bu kadar ödeme varsa ve toplamı eşiğe ulaşıyorsa uyarı üretilir.'),
    sayi('ucuncuKisiUyarisi', 'Üçüncü kişiye ödeme uyarısı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Alacaklı sözleşmenin tarafı değilse ya da IBAN’ın sahibi doğrulanmamışsa uyarı üretilir.'),
    sayi('erkenDevirUyarisi', 'Kısa sürede devir uyarısı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Sözleşme, başladıktan kısa süre sonra devredilirse uyarı üretilir.'),
    sayi('erkenDevirGun', 'Devir süresi', 'SENARYO', 60, 'GUN', 1, 365, 'Sözleşmenin başlangıcından sayılır.'),
    sayi('erkenFesihUyarisi', 'Kısa sürede fesih uyarısı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Yüksek tutarlı sözleşmede, başladıktan kısa süre sonra fesih ya da cayma istenirse uyarı üretilir.'),
    sayi('erkenFesihGun', 'Fesih süresi', 'SENARYO', 90, 'GUN', 1, 365, 'Sözleşmenin başlangıcından sayılır.'),
    sayi('cokluSozlesmeUyarisi', 'Çok sayıda sözleşme uyarısı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Aynı müşterinin yürürlükteki sözleşmeleri sayıca ve tutarca birikince uyarı üretilir.'),
    sayi('cokluSozlesmeAdet', 'Sözleşme sayısı', 'SENARYO', 3, 'ADET', 2, 50, 'Yürürlükteki sözleşmesi bu sayıya, toplamı da yüksek tutar eşiğinin üç katına ulaşan müşteri için uyarı üretilir.'),
    sayi('ulkeUyarisi', 'Riskli ülke uyruğu uyarısı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Açıkken aşağıdaki ülkelerin uyruğundaki her müşteri için uyarı üretilir. Kapalıyken uyruk yalnızca müşterinin risk puanını yükseltir.'),
    { kod: 'riskliUlkeler', ad: 'Riskli ülkeler', grup: 'SENARYO', varsayilan: 'IR, KP, MM, SY, AF, YE, LY, SO, SS, VE, RU, BY, LB, IQ, SD', birim: 'METIN', minVal: null, maxVal: null, aciklama: 'İki harfli ülke kodları, virgülle ayrılır.' },
    sayi('riskYuksekEsigi', 'Yüksek risk eşiği', 'RISK', 75, 'PUAN', 1, 100, 'Puanı buna ulaşan müşteri yüksek risklidir ve incelemeye alınır.'),
    sayi('riskOrtaEsigi', 'Orta risk eşiği', 'RISK', 40, 'PUAN', 1, 100, 'Puanı buna ulaşan müşteri orta risklidir.'),
    sayi('riskDogrulananEslesme', 'Doğrulanmış yaptırım eşleşmesi', 'RISK', 60, 'PUAN', 0, 100, 'Doğrulanmış eşleşmesi olan müşteri, puanı ne olursa olsun yüksek risklidir.'),
    sayi('riskAcikEslesme', 'Sonuçlanmamış yaptırım eşleşmesi', 'RISK', 35, 'PUAN', 0, 100, 'İncelemesi ya da onayı bekleyen eşleşme için eklenir.'),
    sayi('riskUlke', 'Riskli ülke uyruğu', 'RISK', 25, 'PUAN', 0, 100, 'Riskli ülkeler listesindeki uyruklar için eklenir.'),
    sayi('riskTuzelTutar', 'Yüksek tutarlı tüzel kişi', 'RISK', 15, 'PUAN', 0, 100, 'Yürürlükteki sözleşmeleri aşağıdaki tutara ulaşan şirketler için eklenir.'),
    sayi('riskTuzelTutarEsigi', 'Tüzel kişi tutarı', 'RISK', 2000000, 'TL', 0, 1e12),
    sayi('riskTutar', 'Yüksek sözleşme tutarı', 'RISK', 10, 'PUAN', 0, 100, 'Yürürlükteki sözleşmeleri aşağıdaki tutara ulaşan öteki müşteriler için eklenir.'),
    sayi('riskTutarEsigi', 'Sözleşme tutarı', 'RISK', 5000000, 'TL', 0, 1e12),
    sayi('riskDevirFesih', 'Devir ya da fesih talebi', 'RISK', 15, 'PUAN', 0, 100, 'Devredilen ya da feshi istenen sözleşmesi olan müşteri için eklenir.'),
    sayi('riskUcuncuKisi', 'Üçüncü kişiye ödeme', 'RISK', 15, 'PUAN', 0, 100, 'Son bir yılda sözleşmenin tarafı olmayan birine ödeme yapıldıysa eklenir. Satıcıya yapılan tahsisat ödemesi sayılmaz.'),
    sayi('incelemeAraligi', 'İnceleme aralığı', 'RISK', 12, 'AY', 1, 24, 'Yüksek riskli müşterinin incelemesi en geç bu kadar ayda bir yenilenir.'),
    sayi('bildirimSuresi', 'Bildirim süresi', 'BILDIRIM', 10, 'IS_GUNU', 1, 30, 'Şüphenin oluştuğu günü izleyen iş gününden sayılır.'),
    sayi('ertelemeSuresi', 'Erteleme süresi', 'BILDIRIM', 7, 'IS_GUNU', 1, 30, 'Ertelenmesi istenen işlemin bekletileceği süre.'),
    { kod: 'kurulusKodu', ad: 'Kuruluş kodu', grup: 'BILDIRIM', varsayilan: '', birim: 'METIN', minVal: null, maxVal: null, aciklama: 'MASAK’ın kuruma verdiği kod. Bildirim dosyasında yazar.' },
];

export const ulkeKodlari = (metin: string) => new Set(metin.toLocaleUpperCase('en-US').split(/[\s,;]+/).filter(Boolean));

export type AyarDegerleri = { sayi: (kod: string) => number; metin: (kod: string) => string };

/** Ayarların yürürlükteki değerleri; hiç değiştirilmemiş ayarda ilk değer geçerlidir. */
export async function ayarlariOku(prisma: PrismaService): Promise<AyarDegerleri> {
    const kayitli = new Map((await prisma.sanctionParameter.findMany({ select: { kod: true, deger: true } })).map(p => [p.kod, p.deger]));
    const metin = (kod: string) => kayitli.get(kod) ?? TARAMA_AYARLARI.find(a => a.kod === kod)!.varsayilan;
    return {
        metin,
        sayi: kod => {
            const deger = Number(metin(kod));
            return Number.isFinite(deger) ? deger : Number(TARAMA_AYARLARI.find(a => a.kod === kod)!.varsayilan);
        },
    };
}
