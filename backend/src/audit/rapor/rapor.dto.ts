import { Matches } from 'class-validator';
import { Metin, Secenek, UZUN_METIN } from '../../common/alanlar';
import { RAPOR_KODLARI, type RaporKodu } from './rapor-turleri';

const uzun = { zorunlu: true, enFazla: UZUN_METIN };

export class DonemRaporuDto {
    @Secenek('Rapor türü', RAPOR_KODLARI, { zorunlu: true }) tur: RaporKodu;
    @Metin('Dönem', { enFazla: 7 }) @Matches(/^20\d{2}(-Q[1-4])?$/, { message: 'Dönem geçersiz.' }) donem?: string;
    @Metin('Yönetici özeti', { enFazla: UZUN_METIN }) ozet?: string;
}
export class BilgiNotuDto {
    @Metin('Konu', { zorunlu: true }) konu: string;
    @Metin('İlgi') ilgi?: string;
    @Metin('Açıklama ve değerlendirme', uzun) aciklama: string;
    @Metin('Sonuç ve öneri', uzun) sonuc: string;
}
export class RaporBicimiDto {
    @Secenek('Dosya biçimi', ['pdf', 'docx']) bicim?: 'pdf' | 'docx';
}
