import { Metin, Sayi, Secenek } from '../../common/alanlar';
import { ESLESME, EslesmeIslemi } from './eslesme-akisi';

export class EslesmeKarariDto {
    @Secenek('Sonuç', [ESLESME.YANLIS, ESLESME.DOGRULANDI], { zorunlu: true }) sonuc: string;
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 2000 }) gerekce: string;
}

export class EslesmeIslemDto {
    @Secenek('İşlem', ['GERI_CEK', 'IADE_ET', 'ONAYLA', 'YENIDEN_AC'], { zorunlu: true }) islem: EslesmeIslemi;
    @Metin('Gerekçe', { enFazla: 2000 }) not?: string;
}

export class EslesmeListesiDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 200, tam: true }) pageSize?: number;
    @Secenek('Sıralama', ['created_at', 'skor', 'durum', 'eslesmeTuru']) sortBy?: string;
    @Secenek('Yön', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    @Metin('Arama', { enFazla: 200 }) ara?: string;
    @Metin('Durum', { enFazla: 200 }) durum?: string;
    @Metin('Liste', { enFazla: 500 }) liste?: string;
}
