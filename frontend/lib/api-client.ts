import { API_BASE_URL } from './config';
import { istek, UZUN_ISLEM } from './http';
import { parseApiError } from './error-utils';

export const apiClient = {
    async getRiskSummary(scenarioCode: string = 'BAZ') {
        const res = await istek(`${API_BASE_URL}/risk/summary?senaryo=${scenarioCode}`);
        if (!res.ok) throw await parseApiError(res, 'Risk özeti yüklenemedi.');
        return res.json();
    },

    async runAllScenarios() {
        const res = await istek(`${API_BASE_URL}/scenario-engine/run`, {
            timeout: UZUN_ISLEM,
            method: 'POST',
            body: JSON.stringify({}),
        });
        if (!res.ok) throw await parseApiError(res, 'Senaryolar çalıştırılamadı.');
        return res.json();
    },

    async getKpiProjections(kpiCode: string) {
        const res = await istek(`${API_BASE_URL}/projections/kpi?kod=${kpiCode}`);
        if (!res.ok) throw await parseApiError(res, 'KPI projeksiyonları yüklenemedi.');
        return res.json();
    },

    async getContracts(durum?: string, pagination?: { page?: number; pageSize?: number }) {
        const params = new URLSearchParams();
        if (durum) params.append('durum', durum);
        if (pagination?.page) params.append('page', String(pagination.page));
        if (pagination?.pageSize) params.append('pageSize', String(pagination.pageSize));
        const queryStr = params.toString();
        const res = await istek(`${API_BASE_URL}/contracts${queryStr ? '?' + queryStr : ''}`);
        if (!res.ok) throw await parseApiError(res, 'Sözleşme listesi yüklenemedi.');
        return res.json();
    },

    async getNplContracts() {
        const res = await istek(`${API_BASE_URL}/contracts/npl`);
        if (!res.ok) throw await parseApiError(res, 'Takipteki sözleşmeler yüklenemedi.');
        return res.json();
    },

    async getLiquidityStress() {
        const res = await istek(`${API_BASE_URL}/risk/liquidity-stress`);
        if (!res.ok) throw await parseApiError(res, 'Likidite stres testi verileri yüklenemedi.');
        return res.json();
    },

    async getLimits() {
        const res = await istek(`${API_BASE_URL}/risk/limits`);
        if (!res.ok) throw await parseApiError(res, 'Risk limitleri yüklenemedi.');
        return res.json();
    },

    async updateLimit(id: string, esikDeger: number) {
        const res = await istek(`${API_BASE_URL}/risk/limits`, {
            method: 'POST',
            body: JSON.stringify({ id, esik_deger: esikDeger }),
        });
        if (!res.ok) throw await parseApiError(res, 'Risk limiti güncellenemedi.');
        return res.json();
    }
};


