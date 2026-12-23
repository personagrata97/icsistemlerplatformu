import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';

export type KayitModulu = 'audit' | 'control' | 'risk' | 'sanction' | 'settings';
export type IslemTuru = 'create' | 'update' | 'delete' | 'status' | 'view' | 'login';

/** Sunucunun ekran için hazırladığı işlem kaydı. Adlar ve değişen alanlar Türkçe gelir. */
export interface IslemKaydi {
    id: string;
    sequence: number;
    date: string;
    user: string;
    actionLabel: string;
    targetLabel: string;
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
    brokenAt: { sequence: number; date: string } | null;
    brokenCount: number;
    totalChecked: number;
}

async function oku<T>(yol: string, hata: string): Promise<T> {
    const token = localStorage.getItem('access_token');
    const res = await fetch(`${API_BASE_URL}/logs${yol}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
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

    verify: (): Promise<ButunlukSonucu> => oku('/verify', 'Kayıt bütünlüğü doğrulanamadı.'),
};
