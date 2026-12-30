import { Kimlik, Liste, Metin, Sayi, Secenek, Tarih } from '../../common/alanlar';
import { VERILMEME_NEDENI } from './belge-talebi';

export class KlasorDto {
    @Metin('Klasör adı', { zorunlu: true, enFazla: 200 }) ad: string;
    @Metin('Klasör adresi', { zorunlu: true, enFazla: 1000 }) adres: string;
    @Metin('Açıklama', { enFazla: 500 }) aciklama?: string | null;
}

/** Kanıtın ekleneceği yer; ikisinden biri verilir. */
export class KanitHedefiDto {
    @Kimlik('Bulgu') bulguId?: string;
    @Kimlik('Test adımı') adimId?: string;
    @Metin('Açıklama', { enFazla: 2000 }) aciklama?: string | null;
}

export class EpostaKanitiDto extends KanitHedefiDto {
    /** Verilmezse e-postanın kendisi kanıt olur. */
    @Sayi('Ek', { tam: true, enAz: 0 }) ek?: number;
}

export class BelgeDto {
    @Metin('Belge', { zorunlu: true, enFazla: 200 }) ad: string;
    @Metin('Açıklama', { enFazla: 1000 }) aciklama?: string | null;
}
export class BelgeTalebiDuzenleDto extends BelgeDto {
    @Tarih('Son gün', { zorunlu: true }) sonTarih: string;
}
export class BelgeTalebiDto {
    @Metin('Birim', { zorunlu: true }) birim: string;
    @Kimlik('Kişi') kisiId?: string | null;
    @Tarih('Son gün', { zorunlu: true }) sonTarih: string;
    @Liste('Belge listesi', () => BelgeDto, { zorunlu: true, enCok: 50 }) belgeler: BelgeDto[];
}
export class BelgeIadeDto {
    @Metin('İade gerekçesi', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
    @Tarih('Yeni son gün', { zorunlu: true }) sonTarih: string;
}
export class BelgeKabulDto {
    @Metin('Not', { enFazla: 1000 }) not?: string | null;
}
export class BelgeKanitiDto extends KanitHedefiDto {
    @Kimlik('Dosya', { zorunlu: true }) dosyaId: string;
}

/** Birimin yanıtı */
export class BelgeGonderimDto {
    @Metin('Açıklama', { enFazla: 1000 }) aciklama?: string | null;
}
export class BelgeVerilemiyorDto {
    @Secenek('Neden', Object.keys(VERILMEME_NEDENI), { zorunlu: true }) neden: string;
    @Metin('Açıklama', { zorunlu: true, enAz: 10, enFazla: 1000 }) aciklama: string;
}
