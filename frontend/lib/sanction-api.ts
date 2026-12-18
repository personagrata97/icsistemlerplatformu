import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';

async function handleResponse(res: Response, fallbackMessage: string) {
    if (!res.ok) {
        throw await parseApiError(res, fallbackMessage);
    }
    return res.json();
}

export const sanctionApi = {
    async getDashboardStats() {
        const res = await fetch(`${API_BASE_URL}/sanction/dashboard`, { headers: getHeaders() });
        return handleResponse(res, 'Yaptırım paneli istatistikleri alınamadı.');
    },

    async getMatches(params?: { search?: string; status?: string; list?: string; page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.search) query.append('search', params.search);
        if (params?.status) query.append('status', params.status);
        if (params?.list) query.append('list', params.list);
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));

        const res = await fetch(`${API_BASE_URL}/sanction/matches?${query.toString()}`, { headers: getHeaders() });
        return handleResponse(res, 'Yaptırım eşleşmeleri alınamadı.');
    },

    async runScan(data: { query?: string; mode?: string }) {
        const res = await fetch(`${API_BASE_URL}/sanction/scan`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleResponse(res, 'Yaptırım taraması başarısız oldu.');
    },

    async screenPortfolio() {
        const res = await fetch(`${API_BASE_URL}/sanction/screening/portfolio`, {
            method: 'POST',
            headers: getHeaders(),
        });
        return handleResponse(res, 'Portföy taraması başarısız oldu.');
    },

    async syncList(kod: string) {
        const res = await fetch(`${API_BASE_URL}/sanction/sync/${encodeURIComponent(kod)}`, {
            method: 'POST',
            headers: getHeaders(),
        });
        return handleResponse(res, 'Liste senkronizasyonu başarısız oldu.');
    },

    async decideMatch(id: string, decision: 'YANLIS_ESLESME' | 'DOGRULANDI', reason?: string) {
        const res = await fetch(`${API_BASE_URL}/sanction/matches/${encodeURIComponent(id)}/decide`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ decision, reason }),
        });
        return handleResponse(res, 'Yaptırım kararı kaydedilemedi.');
    },

    async getLists() {
        const res = await fetch(`${API_BASE_URL}/sanction/lists`, { headers: getHeaders() });
        return handleResponse(res, 'Yaptırım listeleri alınamadı.');
    },

    async getListEntities(kod: string, search?: string, params?: { page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (search) query.append('search', search);
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));

        const res = await fetch(`${API_BASE_URL}/sanction/lists/${encodeURIComponent(kod)}/entities?${query.toString()}`, { headers: getHeaders() });
        return handleResponse(res, 'Yaptırım listesi kayıtları alınamadı.');
    },

    async createCustomEntity(data: { adSoyad: string; tckn?: string; gerekce?: string }) {
        const res = await fetch(`${API_BASE_URL}/sanction/lists/custom/entities`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleResponse(res, 'Özel kara liste kaydı eklenemedi.');
    },

    async getHistory(params?: { page?: number; pageSize?: number; search?: string; trigger?: string }) {
        const query = new URLSearchParams();
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        if (params?.search) query.append('search', params.search);
        if (params?.trigger) query.append('trigger', params.trigger);
        const res = await fetch(`${API_BASE_URL}/sanction/history?${query.toString()}`, { headers: getHeaders() });
        return handleResponse(res, 'Tarama geçmişi alınamadı.');
    },

    async getReports() {
        const res = await fetch(`${API_BASE_URL}/sanction/reports`, { headers: getHeaders() });
        return handleResponse(res, 'Yaptırım raporları alınamadı.');
    },

    async getParameters() {
        const res = await fetch(`${API_BASE_URL}/sanction/parameters`, { headers: getHeaders() });
        return handleResponse(res, 'Tarama parametreleri alınamadı.');
    },

    async updateParameter(id: string, deger: string) {
        const res = await fetch(`${API_BASE_URL}/sanction/parameters/${encodeURIComponent(id)}`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ deger }),
        });
        return handleResponse(res, 'Parametre güncellenemedi.');
    },

    async getEDDRecords(params?: { page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        const res = await fetch(`${API_BASE_URL}/sanction/edd?${query.toString()}`, { headers: getHeaders() });
        return handleResponse(res, 'EDD kayıtları alınamadı.');
    },

    async createEDDRecord(data: any) {
        const res = await fetch(`${API_BASE_URL}/sanction/edd`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleResponse(res, 'EDD kaydı oluşturulamadı.');
    },

    async approveEDDRecord(id: string, decision: 'ONAYLANDI' | 'REDDEDILDI', note?: string) {
        const res = await fetch(`${API_BASE_URL}/sanction/edd/${encodeURIComponent(id)}/approve`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ decision, note }),
        });
        return handleResponse(res, 'EDD üst onay kararı kaydedilemedi.');
    },

    async getSignals(musteriId?: string, params?: { page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (musteriId) query.append('musteriId', musteriId);
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        const res = await fetch(`${API_BASE_URL}/sanction/reputation/signals?${query.toString()}`, { headers: getHeaders() });
        return handleResponse(res, 'İtibar sinyalleri alınamadı.');
    },

    async createFindingFromMatch(matchId: string) {
        const res = await fetch(`${API_BASE_URL}/sanction/matches/${encodeURIComponent(matchId)}/finding`, {
            method: 'POST',
            headers: getHeaders()
        });
        return handleResponse(res, 'Uyum eksikliği kaydı oluşturulamadı.');
    },

    async runMasakScan() {
        const res = await fetch(`${API_BASE_URL}/sanction/masak/scan`, {
            method: 'POST',
            headers: getHeaders(),
        });
        return handleResponse(res, 'MASAK ŞİB taraması çalıştırılamadı.');
    },

    async getMasakCases(params?: { status?: string; search?: string; page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.status) query.append('status', params.status);
        if (params?.search) query.append('search', params.search);
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        const res = await fetch(`${API_BASE_URL}/sanction/masak/cases?${query.toString()}`, { headers: getHeaders() });
        return handleResponse(res, 'MASAK ŞİB vakaları alınamadı.');
    },

    async updateMasakCaseStatus(id: string, status: 'İncelemede' | 'MASAK_Bildirildi' | 'Kapatildi_Suphesiz', reason: string) {
        const res = await fetch(`${API_BASE_URL}/sanction/masak/cases/${encodeURIComponent(id)}/status`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ status, reason }),
        });
        return handleResponse(res, 'MASAK ŞİB durumu güncellenemedi.');
    },

    async getWhitelist(params?: { page?: number; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.page) query.append('page', String(params.page));
        if (params?.pageSize) query.append('pageSize', String(params.pageSize));
        const res = await fetch(`${API_BASE_URL}/sanction/whitelist?${query.toString()}`, { headers: getHeaders() });
        return handleResponse(res, 'Beyaz liste kayıtları alınamadı.');
    },

    async reopenWhitelist(id: string, reason: string) {
        const res = await fetch(`${API_BASE_URL}/sanction/whitelist/${encodeURIComponent(id)}/reopen`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ reason }),
        });
        return handleResponse(res, 'Beyaz liste muafiyeti kaldırılamadı.');
    },

    async getKycRiskScores() {
        const res = await fetch(`${API_BASE_URL}/sanction/kyc/risk-scores`, { headers: getHeaders() });
        return handleResponse(res, 'Müşteri KYC risk skorları alınamadı.');
    },

    async evaluateAllKyc() {
        const res = await fetch(`${API_BASE_URL}/sanction/kyc/evaluate-all`, {
            method: 'POST',
            headers: getHeaders(),
        });
        return handleResponse(res, 'KYC risk skorlaması ve otomatik EDD tetiklemesi çalıştırılamadı.');
    }
};

function getHeaders() {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null;
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
}
