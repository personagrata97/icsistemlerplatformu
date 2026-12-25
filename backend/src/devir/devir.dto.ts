import { EvetHayir, Kimlik, Liste, Metin, Secenek } from '../common/alanlar';

export const DEVIR_TURLERI = ['DENETIM', 'BULGU', 'ETIK', 'KONTROL', 'TEST', 'EKSIKLIK', 'UYARI', 'VAKA', 'INCELEME'] as const;
export type DevirTuru = (typeof DEVIR_TURLERI)[number];

export class DevredilenIsDto {
    @Secenek('İş türü', DEVIR_TURLERI, { zorunlu: true }) tur: DevirTuru;
    @Kimlik('Kayıt', { zorunlu: true }) id: string;
    @Kimlik('Devralacak kişi', { zorunlu: true }) devralanId: string;
}
export class DevirDto {
    @Liste('Devredilecek işler', () => DevredilenIsDto, { zorunlu: true }) isler: DevredilenIsDto[];
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 500 }) gerekce: string;
    /** İzin ya da başka denetimle çakışan görevlendirme de yapılsın */
    @EvetHayir('Takvim çakışması') cakismaKabul?: boolean;
}
