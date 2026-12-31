import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';
import type { RiskLevel } from './risk-colors';
import type { VakaSuresi } from './vaka-api';

export type RiskSayilari = Record<RiskLevel, number>;
export interface PanelIsi { id: string; tur: string; kod: string | null; baslik: string; aciklama: string | null; durum: string; yol: string }
export type IsSekmesi = 'onay' | 'calisma' | 'gorev';
export interface DenetimPaneli {
    aksiyonlar: { sahada: number; revizyon: number; onay: number; yanitta: number; dogrulama: number; geciken: number; yaklasan: number };
    gostergeler: { denetim: number; bitenDenetim: number; bulgu: number; sonuclananBulgu: number; oncelikli: number; ortalamaSure: number | null; risk: RiskSayilari };
    grafikYili: number;
    aylik: { ay: string; acilan: number; sonuclanan: number }[];
    yillar: number[];
    isler: Record<IsSekmesi, { toplam: number; kayitlar: PanelIsi[] }>;
    sonBulgular: { id: string; code: string | null; title: string; department: string | null; status: string; dueDate: string | null }[];
    /** İşlem kayıtlarını görme yetkisi yoksa null */
    islemler: { id: string; islem: string; user: string | null; date: string; details: string | null }[] | null;
}
export interface GorevKaydi { auditId: string; title: string; role: string; gozetim: boolean; startDate: string | null; endDate: string | null }
export interface BekleyenBeyan { id: string; status: string; year: number; hasConflict: boolean; createdAt: string; audit: { id: string; auditCode: string | null; title: string } | null }
export interface EkipKisisi { id: string; displayName: string; title: string | null; photoUrl: string | null; izinli: boolean; gorevler: GorevKaydi[]; declarations: BekleyenBeyan[] }
export interface YoneticiPaneli extends DenetimPaneli {
    surenDenetimler: { id: string; auditCode: string | null; title: string; type: string | null; status: string; birim: string | null }[];
    silmeTalepleri: { id: string; code: string; title: string; deletionReason: string; deletionComment?: string; type: 'Audit' | 'Finding' }[];
    personel: EkipKisisi[];
}

export interface KontrolPaneli {
    aksiyonlar: { testiGeciken: number; onaydakiTest: number; yanitlanan: number; ozDegerlendirme: number; geciken: number; yaklasan: number; kanit: number };
    gostergeler: { test: number; etkin: number; degerlendirme: number; onaylanan: number; risk: RiskSayilari };
    yillar: number[];
    sonTestler: { id: string; testDate: string; kod: string; baslik: string; result: string | null }[];
    sonEksiklikler: { id: string; code: string; title: string; status: string; severity: string; birim: string }[];
}

export interface KontrolYoneticiPaneli {
    yil: number;
    geciken: { id: string; aksiyonTanimi: string; terminTarihi: string; eksiklikId: string; kod: string; birim: string }[];
    testiGeciken: { id: string; code: string; title: string; birim: string; testTarihi: string }[];
    birimler: { ad: string; test: number; etkin: number; acikEksiklik: number }[];
    ekip: (PanelKisisi & { test: number })[];
}

export interface PanelKisisi { id: string; displayName: string; title: string | null; photoUrl: string | null; egitimSaati: number }
export interface RiskYoneticiPaneli {
    yil: number;
    /** Birime atanmamış uyarı sayısı */
    atanmamis: number;
    geciken: { id: string; aksiyonTanimi: string; terminTarihi: string; uyariId: string; birim: string | null; gosterge: string }[];
    dolacakKabuller: { id: string; konu: string; kayitNo: string | null; birim: string; bitisTarihi: string }[];
    birimler: { ad: string; uyari: number; limitAsimi: number; geciken: number; kabul: number }[];
    ekip: (PanelKisisi & { aksiyon: number; kapatilan: number; gorus: number })[];
}
export interface UyumYoneticiPaneli {
    yil: number;
    /** Şüpheli işlemleri görme yetkisi yoksa null */
    vakalar: { id: string; no: string; konu: string; durum: string; sorumlu: string | null; sure: VakaSuresi }[] | null;
    sahipsiz: { vaka: number; inceleme: number };
    incelemeler: { id: string; no: string; neden: string; durum: string; musteri: string; sorumlu: string | null; created_at: string }[];
    ekip: (PanelKisisi & { vaka: number | null; geciken: number | null; inceleme: number; eslesme: number })[];
}

async function oku<T>(yol: string, yil?: number): Promise<T> {
    const yanit = await istek(`${API_BASE_URL}/${yol}${yil ? `?yil=${yil}` : ''}`);
    if (!yanit.ok) throw await parseApiError(yanit, 'Panel yüklenemedi.');
    return yanit.json();
}
export const panelApi = {
    denetim: (yil?: number) => oku<DenetimPaneli>('audit/panel', yil),
    kontrol: (yil?: number) => oku<KontrolPaneli>('control/panel', yil),
    kontrolYonetici: () => oku<KontrolYoneticiPaneli>('control/panel/yonetici'),
    riskYonetici: () => oku<RiskYoneticiPaneli>('risk/panel/yonetici'),
    uyumYonetici: () => oku<UyumYoneticiPaneli>('sanction/panel/yonetici'),
    yonetici: () => oku<YoneticiPaneli>('audit/panel/yonetici'),
};

/** Payda yoksa oran hesaplanmaz. */
export const oran = (pay: number, payda: number) => (payda ? `%${Math.round((pay / payda) * 100)}` : '-');
