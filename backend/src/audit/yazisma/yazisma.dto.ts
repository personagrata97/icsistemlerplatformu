import { Kimlik, Metin, Sayi } from '../../common/alanlar';

export class KlasorDto {
    @Metin('Klasör adı', { zorunlu: true, enFazla: 200 }) ad: string;
    @Metin('Klasör adresi', { zorunlu: true, enFazla: 1000 }) adres: string;
    @Metin('Açıklama', { enFazla: 500 }) aciklama?: string | null;
}

export class EpostaKanitiDto {
    @Kimlik('Bulgu', { zorunlu: true }) bulguId: string;
    /** Verilmezse e-postanın kendisi kanıt olur. */
    @Sayi('Ek', { tam: true, enAz: 0 }) ek?: number;
    @Metin('Açıklama', { enFazla: 2000 }) aciklama?: string | null;
}
