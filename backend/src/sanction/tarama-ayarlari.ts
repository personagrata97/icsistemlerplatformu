import type { PrismaService } from '../common/prisma.service';

export type AyarBirimi = 'PUAN' | 'GUN' | 'IS_GUNU' | 'ADET' | 'TL' | 'EVET_HAYIR' | 'METIN';
export interface TaramaAyari { kod: string; ad: string; grup: 'YAPTIRIM' | 'SENARYO' | 'BILDIRIM'; varsayilan: string; birim: AyarBirimi; minVal: number | null; maxVal: number | null; aciklama: string }

const sayi = (kod: string, ad: string, grup: TaramaAyari['grup'], varsayilan: number, birim: AyarBirimi, minVal: number, maxVal: number, aciklama = ''): TaramaAyari =>
    ({ kod, ad, grup, varsayilan: String(varsayilan), birim, minVal, maxVal, aciklama });

/** Modülün ayarları: adı, sınırları ve ilk değeri. Birimi EVET_HAYIR olan ayar 1 ya da 0 tutar. Ad ve sınır buradan, değer veritabanından okunur. */
export const TARAMA_AYARLARI: TaramaAyari[] = [
    sayi('eslesmeKesinEsigi', 'Yüksek benzerlik eşiği', 'YAPTIRIM', 95, 'PUAN', 50, 100, 'Bu puan ve üstündeki eşleşmeler listenin başında, kırmızı gösterilir.'),
    sayi('eslesmeSupheliEsigi', 'İnceleme eşiği', 'YAPTIRIM', 85, 'PUAN', 50, 100, 'Bu puanın altındaki benzerlikler eşleşme sayılmaz.'),
    sayi('listeEskimeUyariGun', 'Liste yenileme süresi', 'YAPTIRIM', 7, 'GUN', 1, 30, 'Liste bu süre içinde yenilenmezse uyum ekibine bildirim gider.'),
    sayi('listeOtomatikAl', 'Listeleri kaynağından al', 'YAPTIRIM', 0, 'EVET_HAYIR', 0, 1, 'Açıkken sunucu listeleri her gece yayımlandığı adresten indirir. Sunucunun bu adreslere erişimi gerekir.'),
    sayi('yuksekTutarEsigi', 'Yüksek tutar eşiği', 'SENARYO', 500000, 'TL', 10000, 100000000, 'Tek seferde bu tutara ulaşan işlem uyarı üretir. Öteki senaryolar da bu eşiği kullanır.'),
    sayi('parcaliOdemeGun', 'Parçalı ödeme aralığı', 'SENARYO', 7, 'GUN', 1, 60, 'Eşiğin altındaki ödemeler bu kadar gün içinde birlikte toplanır.'),
    sayi('parcaliOdemeAdet', 'Parçalı ödeme sayısı', 'SENARYO', 3, 'ADET', 2, 50, 'Aralıkta en az bu kadar ödeme varsa ve toplamı eşiğe ulaşıyorsa uyarı üretilir.'),
    sayi('erkenDevirGun', 'Kısa sürede devir', 'SENARYO', 60, 'GUN', 1, 365, 'Sözleşme başladıktan sonra bu süre içinde devredilirse uyarı üretilir.'),
    sayi('erkenFesihGun', 'Kısa sürede fesih', 'SENARYO', 90, 'GUN', 1, 365, 'Yüksek tutarlı sözleşmede fesih bu süre içinde istenirse uyarı üretilir.'),
    sayi('cokluSozlesmeAdet', 'Sözleşme sayısı', 'SENARYO', 3, 'ADET', 2, 50, 'Yürürlükteki sözleşmesi bu sayıya, toplamı da yüksek tutar eşiğinin üç katına ulaşan müşteri için uyarı üretilir.'),
    sayi('ulkeUyarisi', 'Riskli ülke uyruğunda uyarı', 'SENARYO', 1, 'EVET_HAYIR', 0, 1, 'Açıkken aşağıdaki ülkelerin uyruğundaki her müşteri için uyarı üretilir. Kapalıyken uyruk yalnızca müşterinin risk puanını yükseltir.'),
    { kod: 'riskliUlkeler', ad: 'Riskli ülkeler', grup: 'SENARYO', varsayilan: 'IR, KP, MM, SY, AF, YE, LY, SO, SS, VE, RU, BY, LB, IQ, SD', birim: 'METIN', minVal: null, maxVal: null, aciklama: 'İki harfli ülke kodları, virgülle ayrılır.' },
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
