import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';

const getHeaders = (customHeaders: HeadersInit = {}): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    return {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...customHeaders,
    };
};

export const apiClient = {
    async getRiskSummary(scenarioCode: string = 'BAZ') {
        const res = await fetch(`${API_BASE_URL}/risk/summary?senaryo=${scenarioCode}`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Risk özeti yüklenemedi.');
        return res.json();
    },

    async runAllScenarios() {
        const res = await fetch(`${API_BASE_URL}/scenario-engine/run`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({}),
        });
        if (!res.ok) throw await parseApiError(res, 'Senaryolar çalıştırılamadı.');
        return res.json();
    },

    async runRiskLogs() {
        const res = await fetch(`${API_BASE_URL}/risk/logs`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Risk kayıtları yüklenemedi.');
        return res.json();
    },

    async getAlerts(filters?: { durum?: string; risk_seviyesi?: string; page?: number; pageSize?: number }) {
        const params = new URLSearchParams();
        if (filters?.durum) params.append('durum', filters.durum);
        if (filters?.risk_seviyesi) params.append('risk_seviyesi', filters.risk_seviyesi);
        if (filters?.page) params.append('page', String(filters.page));
        if (filters?.pageSize) params.append('pageSize', String(filters.pageSize));

        const res = await fetch(`${API_BASE_URL}/alerts?${params.toString()}`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Risk uyarıları yüklenemedi.');
        return res.json();
    },

    async closeAlert(alertId: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/${alertId}/close`, {
            method: 'POST',
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Uyarı kapatılamadı.');
        return res.json();
    },

    async getKpiProjections(kpiCode: string) {
        const res = await fetch(`${API_BASE_URL}/projections/kpi?kod=${kpiCode}`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'KPI projeksiyonları yüklenemedi.');
        return res.json();
    },

    async getContracts(durum?: string, pagination?: { page?: number; pageSize?: number }) {
        const params = new URLSearchParams();
        if (durum) params.append('durum', durum);
        if (pagination?.page) params.append('page', String(pagination.page));
        if (pagination?.pageSize) params.append('pageSize', String(pagination.pageSize));
        const queryStr = params.toString();
        const res = await fetch(`${API_BASE_URL}/contracts${queryStr ? '?' + queryStr : ''}`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Sözleşme listesi yüklenemedi.');
        return res.json();
    },

    async getNplContracts() {
        const res = await fetch(`${API_BASE_URL}/contracts/npl`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Takipteki sözleşmeler yüklenemedi.');
        return res.json();
    },

    async getLiquidityStress() {
        const res = await fetch(`${API_BASE_URL}/risk/liquidity-stress`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Likidite stres testi verileri yüklenemedi.');
        return res.json();
    },

    async getSanctionLogs() {
        const res = await fetch(`${API_BASE_URL}/sanction/logs`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Yaptırım kayıtları yüklenemedi.');
        return res.json();
    },

    async createSanctionLog(data: any) {
        const res = await fetch(`${API_BASE_URL}/sanction/logs`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw await parseApiError(res, 'Yaptırım kaydı oluşturulamadı.');
        return res.json();
    },

    async getLimits() {
        const res = await fetch(`${API_BASE_URL}/risk/limits`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Risk limitleri yüklenemedi.');
        return res.json();
    },

    async updateLimit(id: string, esikDeger: number) {
        const res = await fetch(`${API_BASE_URL}/risk/limits`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ id, esik_deger: esikDeger }),
        });
        if (!res.ok) throw await parseApiError(res, 'Risk limiti güncellenemedi.');
        return res.json();
    }
};


