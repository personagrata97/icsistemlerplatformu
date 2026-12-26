import { Eposta, EvetHayir, Metin } from '../common/alanlar';
import { DURUM } from './gonderici.service';

export class MetinDto {
    @Metin('Konu', { zorunlu: true, enFazla: 200 }) konu: string;
    @Metin('Metin', { zorunlu: true, enFazla: 10000 }) metin: string;
    @EvetHayir('Gönderim', { zorunlu: true }) acik: boolean;
}
export class DenemeDto { @Eposta('Adres', { zorunlu: true }) kime: string; }
export class GidenListesiDto {
    @Metin('Sayfa', { enFazla: 6 }) page?: string;
    @Metin('Sayfa boyutu', { enFazla: 4 }) pageSize?: string;
    @Metin('Arama', { enFazla: 200 }) ara?: string;
    @Metin('Durum', { enFazla: 100 }) durum?: string;
    @Metin('Modül', { enFazla: 100 }) modul?: string;
}
export const GIDEN_DURUMLARI: string[] = Object.values(DURUM);
