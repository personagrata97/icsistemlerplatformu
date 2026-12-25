import { Kimlik, Liste, Metin, Sayi, Secenek, Tarih } from '../common/alanlar';
import { VERI_SETLERI } from './veri-setleri';

/** Ön incelemede yapılan seçimler dosyayla aynı formda metin olarak gelir. */
export class DosyaEslesmesiDto {
    @Secenek('Veri türü', VERI_SETLERI.map(s => s.tur)) tur?: string;
    @Metin('Sütun seçimleri', { enFazla: 50000 }) sutunlar?: string;
}

const PARA = { enCok: 1e13 };
const zorunluPara = { zorunlu: true, ...PARA };

export class LimitDto {
    @Kimlik('Limit', { zorunlu: true }) id: string;
    @Sayi('Eşik değeri', { zorunlu: true, enCok: 1e13 }) esik_deger: number;
}
export class LimitlerDto {
    @Liste('Limitler', () => LimitDto, { zorunlu: true, enCok: 10 }) limitler: LimitDto[];
    @Metin('Değişikliğin gerekçesi', { zorunlu: true, enAz: 10, enFazla: 500 }) gerekce: string;
}

/** Varsayımlar oran olarak gelir: 0,2 = %20 artış */
export class SenaryoDto {
    @Metin('Senaryo adı', { zorunlu: true, enAz: 3, enFazla: 80 }) ad: string;
    @Sayi('İptal artışı', { zorunlu: true, enAz: -1, enCok: 5 }) iptalArtisi: number;
    @Sayi('Gecikme artışı', { zorunlu: true, enAz: -1, enCok: 1 }) gecikmeArtisi: number;
    @Sayi('Teslimat artışı', { zorunlu: true, enAz: -1, enCok: 5 }) teslimatArtisi: number;
    @Sayi('Likidite düşüşü', { zorunlu: true, enAz: -5, enCok: 1 }) likiditeDususu: number;
}

export class PozisyonDto {
    @Tarih('Pozisyon tarihi', { zorunlu: true }) tarih: string;
    @Sayi('Nakit', zorunluPara) nakit: number;
    @Sayi('Likit varlık', zorunluPara) likitVarlik: number;
    @Sayi('Kısa vadeli yükümlülük', zorunluPara) kisaVadeliYukumluluk: number;
    @Sayi('30 günlük teslimat yükümlülüğü', zorunluPara) teslimatYukumlulugu: number;
}

export class BilancoDto {
    @Tarih('Bilanço dönemi', { zorunlu: true }) donemTarihi: string;
    @Sayi('Ödenmiş sermaye', zorunluPara) odenmisSermaye: number;
    @Sayi('Yedek akçeler', PARA) yedekAkceler?: number;
    @Sayi('Geçmiş yıl kâr veya zararı', { enAz: -1e13, ...PARA }) gecmisYilKarZarar?: number;
    @Sayi('Dönem net kâr veya zararı', { enAz: -1e13, ...PARA }) donemNetKarZarar?: number;
    @Sayi('Sermaye benzeri krediler', PARA) sermayeBenzeriKrediler?: number;
    @Sayi('İndirim kalemleri', PARA) indirimKalemleri?: number;
    @Sayi('Tasarruf fon havuzu', PARA) tasarrufFonHavuzu?: number | null;
    @Sayi('Banka ve dış mali yükümlülükler', PARA) disMaliYukumluluk?: number | null;
}
