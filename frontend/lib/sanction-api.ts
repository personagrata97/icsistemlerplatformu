import { cagir, dosyaFormu } from './cagir';
import { API_BASE_URL } from './config';
import { istek, sorguMetni, UZUN_ISLEM } from './http';
import { parseApiError } from './error-utils';
import type { Eslesme, ListeGuncellemesi, ListeKaydi, ListeRaporu, ListeYuklemeSonucu, SorguKaydi, TaramaAyari, TaramaKaydi, TaramaSonucu, YaptirimListesi } from './yaptirim';

async function handleResponse(res: Response, fallbackMessage: string) {
    if (!res.ok) {
        throw await parseApiError(res, fallbackMessage);
    }
    return res.json();
}

export const sanctionApi = {
    getDashboardStats: () => cagir<{ musteri: number; yuksek: number; bekleyen: number; dogrulanan: number }>('sanction/dashboard', 'Ana panel okunamadı.'),

    // Eşleşmeler
    getMatches: (suzgec: { page: number; pageSize: number; ara?: string; durum?: string; liste?: string; sortBy?: string; sortDir?: string }) => cagir<{ items: Eslesme[]; total: number }>(`sanction/matches?${sorguMetni(suzgec)}`, 'Eşleşmeler okunamadı.'),
    decideMatch: (id: string, decision: 'YANLIS_ESLESME' | 'DOGRULANDI', reason: string) => cagir(`sanction/matches/${id}/decide`, 'Karar kaydedilemedi.', 'POST', { decision, reason }),
    reopenMatch: (id: string, gerekce: string) => cagir(`sanction/matches/${id}/reopen`, 'Eşleşme yeniden incelemeye alınamadı.', 'POST', { gerekce }),

    // Tarama
    query: (aranan: string, dogumTarihi?: string) => cagir<{ kayitSayisi: number; sonuclar: SorguKaydi[] }>('sanction/query', 'Sorgu yapılamadı.', 'POST', { aranan, dogumTarihi: dogumTarihi || undefined }),
    screenPortfolio: () => cagir<TaramaSonucu>('sanction/screening/portfolio', 'Tarama yapılamadı.', 'POST', undefined, UZUN_ISLEM),
    getHistory: (suzgec: { page: number; pageSize: number; ara?: string; neden?: string; sortBy?: string; sortDir?: string }) => cagir<{ items: TaramaKaydi[]; total: number }>(`sanction/history?${sorguMetni(suzgec)}`, 'Tarama geçmişi okunamadı.'),

    // Listeler
    getLists: () => cagir<YaptirimListesi[]>('sanction/lists', 'Yaptırım listeleri okunamadı.'),
    getListEntities: (kod: string, suzgec: { page: number; pageSize: number; search?: string; tur?: string; sortBy?: string; sortDir?: string }) => cagir<{ items: ListeKaydi[]; total: number }>(`sanction/lists/${kod}/entities?${sorguMetni(suzgec)}`, 'Liste kayıtları okunamadı.'),
    getListUpdates: (kod: string) => cagir<ListeGuncellemesi[]>(`sanction/lists/${kod}/updates`, 'Listenin geçmişi okunamadı.'),
    checkList: (dosya: File) => cagir<ListeRaporu>('sanction/lists/check', 'Dosya incelenemedi.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
    importList: (dosya: File, onay: boolean, jobId: string) => cagir<ListeYuklemeSonucu>(`sanction/lists/import?${sorguMetni({ onay: String(onay), jobId })}`, 'Liste yüklenemedi.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
    addCustomEntity: (veri: { tur: string; adSoyad: string; kimlikNo?: string; dogumTarihi?: string; gerekce: string }) => cagir<{ id: string; tarama: TaramaSonucu }>('sanction/lists/custom/entities', 'Kayıt eklenemedi.', 'POST', veri, UZUN_ISLEM),
    removeCustomEntity: (id: string, gerekce: string) => cagir(`sanction/lists/custom/entities/${id}/remove`, 'Kayıt çıkarılamadı.', 'POST', { gerekce }),

    // Ayarlar
    getParameters: () => cagir<TaramaAyari[]>('sanction/parameters', 'Tarama ayarları okunamadı.'),
    updateParameter: (kod: string, deger: string) => cagir(`sanction/parameters/${kod}`, 'Ayar kaydedilemedi.', 'POST', { deger }),

    async getReports() {
        const res = await istek(`${API_BASE_URL}/sanction/reports`);
        return handleResponse(res, 'Yaptırım raporları alınamadı.');
    },

    async getEDDRecords(params?: { page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        const res = await istek(`${API_BASE_URL}/sanction/edd?${query.toString()}`);
        return handleResponse(res, 'EDD kayıtları alınamadı.');
    },

    async createEDDRecord(data: any) {
        const res = await istek(`${API_BASE_URL}/sanction/edd`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res, 'EDD kaydı oluşturulamadı.');
    },

    async approveEDDRecord(id: string, decision: 'ONAYLANDI' | 'REDDEDILDI', note?: string) {
        const res = await istek(`${API_BASE_URL}/sanction/edd/${encodeURIComponent(id)}/approve`, {
            method: 'POST',
            body: JSON.stringify({ decision, note }),
        });
        return handleResponse(res, 'EDD üst onay kararı kaydedilemedi.');
    },

    async getSignals(musteriId?: string, params?: { page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (musteriId) query.append('musteriId', musteriId);
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        const res = await istek(`${API_BASE_URL}/sanction/reputation/signals?${query.toString()}`);
        return handleResponse(res, 'İtibar sinyalleri alınamadı.');
    },

    async createFindingFromMatch(matchId: string) {
        const res = await istek(`${API_BASE_URL}/sanction/matches/${encodeURIComponent(matchId)}/finding`, {
            method: 'POST',
        });
        return handleResponse(res, 'Uyum eksikliği kaydı oluşturulamadı.');
    },

    async runMasakScan() {
        const res = await istek(`${API_BASE_URL}/sanction/masak/scan`, {
            timeout: UZUN_ISLEM,
            method: 'POST',
        });
        return handleResponse(res, 'MASAK ŞİB taraması çalıştırılamadı.');
    },

    async getMasakCases(params?: { status?: string; search?: string; page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.status) query.append('status', params.status);
        if (params?.search) query.append('search', params.search);
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        const res = await istek(`${API_BASE_URL}/sanction/masak/cases?${query.toString()}`);
        return handleResponse(res, 'MASAK ŞİB vakaları alınamadı.');
    },

    async updateMasakCaseStatus(id: string, status: 'İncelemede' | 'MASAK_Bildirildi' | 'Kapatildi_Suphesiz', reason: string) {
        const res = await istek(`${API_BASE_URL}/sanction/masak/cases/${encodeURIComponent(id)}/status`, {
            method: 'POST',
            body: JSON.stringify({ status, reason }),
        });
        return handleResponse(res, 'MASAK ŞİB durumu güncellenemedi.');
    },

    async getKycRiskScores() {
        const res = await istek(`${API_BASE_URL}/sanction/kyc/risk-scores`);
        return handleResponse(res, 'Müşteri KYC risk skorları alınamadı.');
    },

    async evaluateAllKyc() {
        const res = await istek(`${API_BASE_URL}/sanction/kyc/evaluate-all`, {
            method: 'POST',
        });
        return handleResponse(res, 'KYC risk skorlaması ve otomatik EDD tetiklemesi çalıştırılamadı.');
    }
};

