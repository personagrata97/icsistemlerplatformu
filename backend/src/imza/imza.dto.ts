import { Metin } from '../common/alanlar';

export class ImzaDto {
    @Metin('Şifre', { zorunlu: true, enFazla: 200 }) sifre: string;
}
export class ImzaciCikarDto {
    @Metin('Gerekçe', { zorunlu: true, enFazla: 500 }) gerekce: string;
}
