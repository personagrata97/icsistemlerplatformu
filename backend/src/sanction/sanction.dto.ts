import { Metin, Secenek, Tarih } from '../common/alanlar';

export class YaptirimSorgusuDto {
    @Metin('Ad ya da kimlik numarası', { zorunlu: true, enAz: 3, enFazla: 200 }) aranan: string;
    @Tarih('Doğum tarihi') dogumTarihi?: string;
}

export class KurumIciKayitDto {
    @Secenek('Tür', ['GERCEK', 'TUZEL'], { zorunlu: true }) tur: string;
    @Metin('Ad', { zorunlu: true, enAz: 3, enFazla: 200 }) adSoyad: string;
    @Metin('Kimlik no', { enFazla: 30 }) kimlikNo?: string;
    @Tarih('Doğum tarihi') dogumTarihi?: string;
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
}

export class GerekceDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
}

export class ParametreDto {
    @Metin('Değer', { zorunlu: true, enFazla: 20 }) deger: string;
}

export class EslesmeKarariDto {
    @Secenek('Karar', ['YANLIS_ESLESME', 'DOGRULANDI'], { zorunlu: true }) decision: 'YANLIS_ESLESME' | 'DOGRULANDI';
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 2000 }) reason: string;
}
