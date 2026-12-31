import { API_BASE_URL } from './config';
import { istek, UZUN_ISLEM } from './http';
import { parseApiError } from './error-utils';

export type KayitModulu = 'audit' | 'control' | 'risk' | 'sanction' | 'settings';
export type IslemTuru = 'create' | 'update' | 'delete' | 'status' | 'view' | 'login' | 'security';

/** Sunucunun ekran için hazırladığı işlem kaydı. Adlar ve değişen alanlar Türkçe gelir. */
export interface IslemKaydi {
    id: string;
    sequence: number;
    date: string;
    user: string;
    actionLabel: string;
    targetLabel: string;
    /** İşlem yapılan kaydın kodu ve adı */
    targetName: string;
    requestId?: string | null;
    device?: string | null;
    kind: IslemTuru;
    details: string;
    ipAddress?: string | null;
    changes: { alan: string; once?: string; sonra: string }[];
}

export interface KayitSorgusu {
    page?: number;
    pageSize?: number;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    search?: string;
    kind?: string;
    targetType?: string;
    from?: string;
    to?: string;
    critical?: boolean;
    /** Görüntülemeler çok yer tuttuğu için öteki işlemlerden ayrı listelenir */
    grup?: 'islem' | 'goruntuleme';
    requestId?: string;
}

type Secenek = { value: string; label: string };
export interface KayitSayfasi {
    items: IslemKaydi[];
    total: number;
    summary: { total: number; today: number; critical: number };
    kinds: Secenek[];
    targetTypes: Secenek[];
}

export interface ButunlukSonucu {
    valid: boolean;
    /** Son kontrolde görülen kayıtlardan bir bölümü artık yok */
    missingTail: boolean;
    date: string;
    startedBy: string;
    brokenAt: { sequence: number; date: string } | null;
    brokenCount: number;
    totalChecked: number;
}

async function oku<T>(yol: string, hata: string, method = 'GET'): Promise<T> {
    const res = await istek(`${API_BASE_URL}/logs${yol}`, { method, timeout: UZUN_ISLEM });
    if (!res.ok) throw await parseApiError(res, hata);
    return res.json();
}

/** Bütün modüllerin işlem kayıtları. Kayıtları yalnızca sunucu yazar; arayüzden kayıt gönderilmez. */
export const logsApi = {
    getLogs(module: KayitModulu, sorgu: KayitSorgusu = {}): Promise<KayitSayfasi> {
        const q = new URLSearchParams({ module });
        Object.entries(sorgu).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== false) q.append(k, String(v)); });
        return oku(`?${q}`, 'İşlem kayıtları yüklenemedi.');
    },

    /** Süzgece uyan bütün kayıtlar; dışa aktarmada kullanılır. */
    async getAll(module: KayitModulu, sorgu: KayitSorgusu, azami: number): Promise<IslemKaydi[]> {
        const kayitlar: IslemKaydi[] = [];
        for (let page = 1; kayitlar.length < azami; page++) {
            const { items, total } = await logsApi.getLogs(module, { ...sorgu, page, pageSize: 500 });
            kayitlar.push(...items);
            if (!items.length || kayitlar.length >= total) break;
        }
        return kayitlar;
    },

    /** Son kontrolün sonucu; kontrol her gece kendiliğinden yapılır */
    sonKontrol: (): Promise<ButunlukSonucu | null> => oku('/verify', 'Kayıt kontrolü okunamadı.'),
    kontrolEt: (): Promise<ButunlukSonucu> => oku('/verify', 'Kayıtlar kontrol edilemedi.', 'POST'),
};
