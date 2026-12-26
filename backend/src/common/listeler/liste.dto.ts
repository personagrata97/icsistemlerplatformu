import { EvetHayir, Kimlik, Metin, Secenek } from '../alanlar';

export class SecenekDto {
    @Metin('Ad', { zorunlu: true, enAz: 2, enFazla: 100 }) ad: string;
    @Metin('Açıklama', { enFazla: 200 }) aciklama?: string | null;
    @Metin('Özellik', { enFazla: 40 }) ozellik?: string | null;
    /** Yalnızca yeni denetim türünde: denetim numarasının kısaltması */
    @Metin('Numara kısaltması', { enFazla: 5 }) kisaltma?: string | null;
}
export class SecenekDurumDto { @EvetHayir('Durum', { zorunlu: true }) aktif: boolean; }
export class SecenekSiraDto { @Secenek('Yön', ['yukari', 'asagi'], { zorunlu: true }) yon: 'yukari' | 'asagi'; }
export class SecenekBaglaDto {
    @Metin('Kayıtlardaki ad', { zorunlu: true, enFazla: 500 }) ad: string;
    @Kimlik('Seçenek', { zorunlu: true }) secenekId: string;
}
