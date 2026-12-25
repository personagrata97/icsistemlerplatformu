import type { Kanit } from './kanit-api';

/** Aksiyon kayıtlarının kodları ve ekrandaki adları; bulguda, kontrol eksikliğinde ve risk uyarısında ortaktır. */
export const AKSIYON_DURUMU: Record<string, string> = {
    ACIK: 'Açık',
    KANIT_BEKLENIYOR: 'Kanıt İncelemede',
    TAMAMLANDI: 'Tamamlandı',
    KAPATILDI: 'Yapılmadan Kapandı',
};

export const AKSIYON_BITTI = ['TAMAMLANDI', 'KAPATILDI'];

export interface Aksiyon {
    id: string;
    aksiyonTanimi: string;
    sorumlu: string | null;
    terminTarihi: string;
    durum: string;
    tamamlanmaTarihi: string | null;
    evidences: Kanit[];
    kararVerebilir?: boolean;
}

export interface AksiyonGirdisi { tanim: string; termin: string; sorumlu?: string }
export type AksiyonDuzeltmesi = AksiyonGirdisi & { gerekce: string };
/** Belge beklenmeden verilen karar */
export type AksiyonKarari = 'TAMAMLANDI' | 'ACIK' | 'KAPATILDI';

export interface AksiyonSuzgeci { page: number; pageSize: number; durum: string; ara: string; sortBy: string; sortDir: 'asc' | 'desc' }

export interface AksiyonListesi<T extends Aksiyon = Aksiyon> {
    items: T[];
    total: number;
    ozet: { acik: number; incelemede: number; geciken: number; tamamlanan: number };
}
