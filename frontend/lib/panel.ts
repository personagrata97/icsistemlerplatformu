import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';
import type { RiskLevel } from './risk-colors';

export type RiskSayilari = Record<RiskLevel, number>;
export interface PanelIsi { id: string; tur: string; kod: string | null; baslik: string; aciklama: string | null; durum: string; yol: string }
export type IsSekmesi = 'onay' | 'calisma' | 'gorev';
export interface DenetimPaneli {
    aksiyonlar: { sahada: number; revizyon: number; onay: number; mutabakat: number; dogrulama: number; geciken: number; yaklasan: number };
    gostergeler: { denetim: number; bitenDenetim: number; bulgu: number; sonuclananBulgu: number; oncelikli: number; ortalamaSure: number | null; risk: RiskSayilari };
    grafikYili: number;
    aylik: { ay: string; acilan: number; sonuclanan: number }[];
    yillar: number[];
    isler: Record<IsSekmesi, { toplam: number; kayitlar: PanelIsi[] }>;
    sonBulgular: { id: string; code: string | null; title: string; department: string | null; status: string; dueDate: string | null }[];
    /** İşlem kayıtlarını görme yetkisi yoksa null */
    islemler: { id: string; islem: string; user: string | null; date: string; details: string | null }[] | null;
}
export interface YoneticiPaneli extends DenetimPaneli {
    surenDenetimler: { id: string; auditCode: string | null; title: string; type: string | null; status: string; birim: string | null }[];
    silmeTalepleri: { id: string; code: string; title: string; deletionReason: string; deletionComment?: string; type: 'Audit' | 'Finding' }[];
    personel: any[];
}

export interface KontrolPaneli {
    aksiyonlar: { denenmeyen: number; uyusmaz: number; ozDegerlendirme: number; aksiyonBekleyen: number; geciken: number; yaklasan: number; kanit: number };
    gostergeler: { test: number; etkin: number; beyan: number; dogrulanan: number; risk: RiskSayilari };
    yillar: number[];
    sonTestler: { id: string; testDate: string; kod: string; baslik: string; sonuc: string }[];
    sonEksiklikler: { id: string; code: string | null; title: string; status: string; dueDate: string | null; birim: string | null }[];
}

async function oku<T>(yol: string, yil?: number): Promise<T> {
    const yanit = await istek(`${API_BASE_URL}/${yol}${yil ? `?yil=${yil}` : ''}`);
    if (!yanit.ok) throw await parseApiError(yanit, 'Panel yüklenemedi.');
    return yanit.json();
}
export const panelApi = {
    denetim: (yil?: number) => oku<DenetimPaneli>('audit/panel', yil),
    kontrol: (yil?: number) => oku<KontrolPaneli>('control/panel', yil),
    yonetici: () => oku<YoneticiPaneli>('audit/panel/yonetici'),
};

/** Payda yoksa oran hesaplanmaz. */
export const oran = (pay: number, payda: number) => (payda ? `%${Math.round((pay / payda) * 100)}` : '-');
