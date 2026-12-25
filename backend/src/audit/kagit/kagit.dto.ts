import { Metin, Secenek } from '../../common/alanlar';
import { KAGIT_ISLEMLERI, KagitIslemi, RAPOR_EKI_TURLERI } from './kagit-akisi';

export class YeniKagitDto {
    @Metin('Başlık') baslik?: string;
    @Metin('Açıklama', { enFazla: 1000 }) aciklama?: string;
    /** Verilirse belge rapor eki olarak saklanır */
    @Secenek('Ekin türü', RAPOR_EKI_TURLERI) ekTuru?: string;
}
export class SablondanKagitDto {
    @Metin('Başlık', { zorunlu: true, enFazla: 300 }) baslik!: string;
}
export class YeniSurumDto {
    @Metin('Ne değişti', { zorunlu: true, enFazla: 1000 }) not!: string;
}
export class KagitIslemDto {
    @Secenek('İşlem', Object.keys(KAGIT_ISLEMLERI).filter(i => i !== 'YENI_SURUM'), { zorunlu: true }) islem!: KagitIslemi;
    @Metin('Açıklama', { enFazla: 4000 }) not?: string;
}
export class SablonDto {
    @Metin('Şablonun adı', { zorunlu: true, enFazla: 150 }) ad!: string;
    @Metin('Açıklama', { enFazla: 500 }) aciklama?: string;
}
