import { Metin } from './alanlar';

/** Yalnızca gerekçe isteyen işlemler: geri alma, yeniden açma, silme */
export class GerekceDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
}
