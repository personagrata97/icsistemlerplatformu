import { CheckCircle2, AlertTriangle, Info, LucideIcon, XCircle } from 'lucide-react';
import type { Anlam } from './anlam';
import { cagir } from './cagir';
import { istek, sorguMetni } from './http';
import { API_BASE_URL } from './config';
import type { ModulKodu } from './navigation';

export interface Bildirim { id: string; title: string; description: string; type: 'success' | 'warning' | 'info' | 'error'; category: string; link: string | null; isRead: boolean; createdAt: string }
export interface BildirimListesi { items: Bildirim[]; total: number; ozet: { toplam: number; okunmamis: number; dikkat: number }; konular: string[] }

export const BILDIRIM_TURU: Record<Bildirim['type'], { anlam: Anlam; simge: LucideIcon }> = {
    success: { anlam: 'success', simge: CheckCircle2 },
    info: { anlam: 'info', simge: Info },
    warning: { anlam: 'warning', simge: AlertTriangle },
    error: { anlam: 'danger', simge: XCircle },
};

/** Bildirimler sayfası olan modüller; modül seçim ekranında, ayarlarda ve birim portalında bütün bildirimler birlikte gösterilir. */
const SAYFASI_OLAN: ModulKodu[] = ['audit', 'control', 'risk', 'sanction'];
export const bildirimModulu = (yol: string) => SAYFASI_OLAN.find(m => yol.startsWith(`/${m}/`) || yol === `/${m}`);

/** Okundu işareti konunca üst çubuktaki sayı ile açık liste birlikte yenilenir. */
const OLAY = 'pharos:bildirim';
export const bildirimDinle = (yap: () => void) => {
    window.addEventListener(OLAY, yap);
    return () => window.removeEventListener(OLAY, yap);
};
const duyur = async <T,>(is: Promise<T>) => { const sonuc = await is; window.dispatchEvent(new Event(OLAY)); return sonuc; };

const HATA = 'Bildirimler okunamadı.';
export const bildirimApi = {
    listele: (s: { module?: string; page?: number; pageSize?: number; ara?: string; durum?: string; konu?: string }) => cagir<BildirimListesi>(`notifications?${sorguMetni(s)}`, HATA),
    /** Dakikada bir kendiliğinden okunur; kullanıcının oturum süresini uzatmaz. */
    okunmamis: async (module?: string): Promise<number> => {
        const res = await istek(`${API_BASE_URL}/notifications/unread-count?${sorguMetni({ module })}`, { arkaPlan: true });
        return res.ok ? (await res.json()).count : 0;
    },
    oku: (id: string) => duyur(cagir(`notifications/${id}/read`, 'Bildirim okundu işaretlenemedi.', 'PATCH')),
    hepsiniOku: (module?: string) => duyur(cagir(`notifications/read-all?${sorguMetni({ module })}`, 'Bildirimler okundu işaretlenemedi.', 'PATCH')),
};
