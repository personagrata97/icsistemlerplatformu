import { Metin } from '../../common/alanlar';

export class AyarDegeriDto {
    @Metin('Değer', { enFazla: 500 }) deger?: string;
}
export class AyarDegisikligiDto extends AyarDegeriDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
}
