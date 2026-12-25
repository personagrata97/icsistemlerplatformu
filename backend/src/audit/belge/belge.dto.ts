import { Metin, Metinler, Secenek, Tarih, UZUN_METIN } from '../../common/alanlar';

export const BICIMLER = ['pdf', 'docx'] as const;
export type BelgeBicimi = typeof BICIMLER[number];

export class DenetimBelgesiDto {
    @Secenek('Dosya biçimi', BICIMLER) bicim?: BelgeBicimi;
    /** Verilirse belgeye yalnızca bu birimin bulguları girer */
    @Metin('Birim', { enFazla: 200 }) birim?: string;
}

export class CalismaKagidiBelgesiDto {
    @Secenek('Dosya biçimi', BICIMLER) bicim?: BelgeBicimi;
}

export class OrneklemBelgesiDto {
    @Metinler('Kolonlar', { zorunlu: true, enCok: 100 }) kolonlar: string[];
}

/** Yazının penceredeki hali; gönderilmeden önce de indirilebilir. */
export class YaziBelgesiDto {
    @Metin('Belge adı', { zorunlu: true, enFazla: 200 }) ad: string;
    @Metin('Yazı metni', { zorunlu: true, enFazla: UZUN_METIN * 2 }) metin: string;
    @Tarih('Yazı tarihi') tarih?: string;
}
