import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import type { EkipModulu } from './ekip-api';
import { istek } from './http';

export interface DevredilecekIs { id: string; kod: string; ad: string; durum: string; ayrinti: string | null }
export interface DevirGrubu { tur: string; ad: string; birim: string | null; kayitlar: DevredilecekIs[]; adaylar: { id: string; ad: string; unvan: string | null }[] }
export interface DevirListesi { kisi: { id: string; displayName: string; title: string | null; birim: string | null; aktif: boolean }; gruplar: DevirGrubu[] }
export interface DevirSonucu { devredilen: number; kalan: { tur: string; id: string; kod: string; ad: string; neden: string; cakisma: boolean }[] }
export interface DevirIstegi { isler: { tur: string; id: string; devralanId: string }[]; gerekce: string; cakismaKabul?: boolean }

async function cagir<T>(yol: string, hata: string, govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/devir/${yol}`, govde ? { method: 'POST', body: JSON.stringify(govde) } : {});
    if (!res.ok) throw await parseApiError(res, hata);
    return res.json();
}

export const devirApi = {
    oku: (m: EkipModulu, kisiId: string) => cagir<DevirListesi>(`${m}/${kisiId}`, 'Açık işler okunamadı.'),
    devret: (m: EkipModulu, kisiId: string, istegi: DevirIstegi) => cagir<DevirSonucu>(`${m}/${kisiId}`, 'İşler devredilemedi.', istegi),
};
