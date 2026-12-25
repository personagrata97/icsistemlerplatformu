import { Metin, Sayi, Secenek } from '../common/alanlar';
import { BOLUM_KODLARI, type Bolum } from './bilgi-bankasi';

export class BelgeListesiDto {
    @Secenek('Bölüm', BOLUM_KODLARI, { zorunlu: true }) bolum: Bolum;
}

export class YeniBelgeDto {
    @Secenek('Bölüm', BOLUM_KODLARI, { zorunlu: true }) bolum: Bolum;
    /** Boşsa dosya adından yazılır. */
    @Metin('Doküman adı', { enFazla: 250 }) ad?: string;
}

export class BelgeAdiDto {
    @Metin('Doküman adı', { zorunlu: true, enFazla: 250 }) ad: string;
}

export class BelgeSurumuDto {
    @Metin('Değişiklik', { zorunlu: true, enFazla: 500 }) not: string;
}

export class BelgeDosyasiDto {
    @Sayi('Sürüm', { enAz: 1, tam: true }) surum?: number;
    /** Tarayıcıda açmak için "1"; verilmezse dosya iner. */
    @Secenek('Görünüm', ['1']) ac?: string;
}

export class BelgeSilDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
}
