import { Metin, Tarih, UZUN_METIN } from '../../common/alanlar';

const uzun = { zorunlu: true, enFazla: UZUN_METIN };

export class BilgiNotuDto {
    @Metin('Konu', { zorunlu: true }) konu: string;
    @Metin('İlgi') ilgi?: string;
    @Metin('Konu açıklaması', uzun) konuAciklama: string;
    @Metin('Açıklama ve değerlendirme', uzun) aciklamaVeDegerlendirme: string;
    @Metin('Sonuç, kanaat ve öneri', uzun) sonucKanaatOneri: string;
    @Metin('Hazırlayan', { zorunlu: true }) hazirlayanAd: string;
    @Metin('Hazırlayanın ünvanı', { zorunlu: true }) hazirlayanUnvan: string;
    @Metin('Gözden geçiren') gozdenGecirenAd?: string;
    @Metin('Gözden geçirenin ünvanı') gozdenGecirenUnvan?: string;
    @Tarih('Tarih') tarih?: string;
}
