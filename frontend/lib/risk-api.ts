import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';

function getHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null;
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
}

export const riskApi = {
    async getAlerts(filters?: { durum?: string; risk_seviyesi?: string; birimId?: string; page?: number; pageSize?: number }) {
        const params = new URLSearchParams();
        if (filters?.durum) params.append('durum', filters.durum);
        if (filters?.risk_seviyesi) params.append('risk_seviyesi', filters.risk_seviyesi);
        if (filters?.birimId) params.append('birimId', filters.birimId);
        if (filters?.page) params.append('page', String(filters.page));
        if (filters?.pageSize) params.append('pageSize', String(filters.pageSize));

        const res = await fetch(`${API_BASE_URL}/alerts?${params.toString()}`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Risk uyarıları yüklenemedi.');
        return res.json();
    },

    async getKpis(senaryo: string = 'BAZ') {
        const [summaryRes, limitsRes] = await Promise.all([
            fetch(`${API_BASE_URL}/risk/summary?senaryo=${encodeURIComponent(senaryo)}`, { headers: getHeaders() }),
            fetch(`${API_BASE_URL}/risk/limits?page=1&pageSize=200`, { headers: getHeaders() }),
        ]);
        if (!summaryRes.ok) throw await parseApiError(summaryRes, 'Risk KPI verileri alınamadı.');
        const summaryData = await summaryRes.json();
        const limitsData = limitsRes.ok ? await limitsRes.json() : { data: [] };
        const ozetList: any[] = Array.isArray(summaryData) ? summaryData : (summaryData?.ozet || []);
        const limitsList: any[] = Array.isArray(limitsData) ? limitsData : (limitsData?.data || limitsData?.items || []);

        const limitByKpi = new Map<string, any>();
        limitsList.forEach((l: any) => {
            if (!limitByKpi.has(l.kpi_kodu) || l.seviye === 'RED') {
                limitByKpi.set(l.kpi_kodu, l);
            }
        });

        const sourceList = ozetList.length > 0 ? ozetList : Array.from(limitByKpi.values()).map((l: any) => ({
            id: l.id,
            kpi_kodu: l.kpi_kodu,
            kpi: l.kpi,
            deger: null,
            risk_seviyesi: 'GREEN',
        }));

        return sourceList.map((row: any) => {
            const lim = limitByKpi.get(row.kpi_kodu);
            return {
                ...row,
                id: row.id || row.kpi_kodu,
                kpi_kodu: row.kpi_kodu,
                kpi_adi: row.kpi?.aciklama || lim?.kpi?.aciklama || row.kpi_kodu,
                birim: row.kpi?.birim || lim?.kpi?.birim || 'YUZDE',
                kategori: row.kpi_kodu?.startsWith('KONSANTRASYON') ? 'Konsantrasyon Riski' : (row.kpi_kodu === 'LCR' || row.kpi_kodu?.includes('TESLIMAT') ? 'Likidite Riski' : 'Finansal & Mevzuat Riski'),
                sorumlu_birim: 'Risk Yönetimi Müdürlüğü',
                esik_deger: lim ? Number(lim.esik_deger) : undefined,
                durum: row.risk_seviyesi === 'RED' ? 'Kritik' : (row.risk_seviyesi === 'YELLOW' ? 'Uyarı' : 'Normal'),
            };
        });
    },

    async getStaff() {
        const res = await fetch(`${API_BASE_URL}/risk/staff`, { headers: getHeaders() });
        if (!res.ok) throw await parseApiError(res, 'Risk kadrosu alınamadı.');
        return res.json();
    },

    async createStaff(data: any) {
        const res = await fetch(`${API_BASE_URL}/risk/staff`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw await parseApiError(res, 'Risk personeli oluşturulamadı.');
        return res.json();
    },

    async updateStaff(id: string, data: any) {
        const res = await fetch(`${API_BASE_URL}/risk/staff/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw await parseApiError(res, 'Risk personeli güncellenemedi.');
        return res.json();
    },

    async getTrash() {
        const res = await fetch(`${API_BASE_URL}/risk/trash`, { headers: getHeaders() });
        if (!res.ok) throw await parseApiError(res, 'Geri dönüşüm kutusu verileri alınamadı.');
        return res.json();
    },

    async restoreTrashItem(entityType: string, id: string) {
        const res = await fetch(`${API_BASE_URL}/risk/trash/${entityType}/${id}/restore`, {
            method: 'POST',
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'Kayıt geri yüklenemedi.');
        return res.json();
    },

    async permanentDeleteTrashItem(entityType: string, id: string) {
        const res = await fetch(`${API_BASE_URL}/risk/trash/${entityType}/${id}/permanent`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'Kayıt kalıcı silinemedi.');
        return res.json();
    },

    async emptyTrash() {
        const res = await fetch(`${API_BASE_URL}/risk/trash/empty`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'Geri dönüşüm kutusu boşaltılamadı.');
        return res.json();
    },

    async getNotifications() {
        const res = await fetch(`${API_BASE_URL}/notifications`, {
            headers: getHeaders()
        });
        if (!res.ok) return [];
        return res.json();
    },

    async assignAlert(alertId: string, birimId: string, atananId?: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/${alertId}/assign`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ birimId, atananId })
        });
        if (!res.ok) throw await parseApiError(res, 'Uyarı ataması yapılamadı.');
        return res.json();
    },

    async submitUnitResponse(alertId: string, birimYaniti: string, yanitGerekcesi?: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/${alertId}/unit-response`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ birimYaniti, yanitGerekcesi })
        });
        if (!res.ok) throw await parseApiError(res, 'Birim yanıtı kaydedilemedi.');
        return res.json();
    },

    async createAction(alertId: string, aksiyonTanimi: string, sorumluId?: string, sorumluBirimId?: string, terminTarihi?: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/${alertId}/actions`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ aksiyonTanimi, sorumluId, sorumluBirimId, terminTarihi })
        });
        if (!res.ok) throw await parseApiError(res, 'Aksiyon oluşturulamadı.');
        return res.json();
    },

    async getActions(filters?: { alertId?: string; durum?: string; sorumluBirimId?: string; page?: number; pageSize?: number }) {
        const params = new URLSearchParams();
        if (filters?.alertId) params.append('alertId', filters.alertId);
        if (filters?.durum) params.append('durum', filters.durum);
        if (filters?.sorumluBirimId) params.append('sorumluBirimId', filters.sorumluBirimId);
        if (filters?.page) params.append('page', String(filters.page));
        if (filters?.pageSize) params.append('pageSize', String(filters.pageSize));

        const res = await fetch(`${API_BASE_URL}/alerts/actions?${params.toString()}`, {
            headers: getHeaders()
        });
        if (!res.ok) throw await parseApiError(res, 'Aksiyonlar alınamadı.');
        return res.json();
    },

    async updateActionStatus(actionId: string, durum: string, tamamlanmaTarihi?: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/actions/${actionId}/status`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ durum, tamamlanmaTarihi })
        });
        if (!res.ok) throw await parseApiError(res, 'Aksiyon durumu güncellenemedi.');
        return res.json();
    },

    async uploadActionEvidence(actionId: string, dosyaId: string, aciklama: string, filePath?: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/actions/${actionId}/evidence`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ dosyaId, aciklama, filePath })
        });
        if (!res.ok) throw await parseApiError(res, 'Kanıt yüklenemedi.');
        return res.json();
    },

    async approveActionEvidence(evidenceId: string, onayDurumu: 'ONAYLANDI' | 'REDDEDILDI', rejectionReason?: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/evidences/${evidenceId}/approval`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ onayDurumu, rejectionReason })
        });
        if (!res.ok) throw await parseApiError(res, 'Kanıt kararı verilemedi.');
        return res.json();
    },

    async closeAlertWithEvidence(alertId: string, kapanisGerekcesi: string) {
        const res = await fetch(`${API_BASE_URL}/alerts/${alertId}/close-with-evidence`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ kapanisGerekcesi })
        });
        if (!res.ok) throw await parseApiError(res, 'Uyarı kapatılamadı.');
        return res.json();
    },

    async getLiquidityPositions(days: number = 30) {
        const res = await fetch(`${API_BASE_URL}/risk/liquidity-positions?days=${days}`, {
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'Likidite pozisyonları alınamadı.');
        return res.json();
    },

    async saveLiquidityPosition(payload: {
        tarih: string;
        nakit: number;
        likit_varlik: number;
        kisa_vadeli_yukumluluk: number;
        teslimat_yukumlulugu_30gun: number;
    }) {
        const res = await fetch(`${API_BASE_URL}/risk/liquidity-positions`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload),
        });
        if (!res.ok) throw await parseApiError(res, 'Likidite pozisyonu kaydedilemedi.');
        return res.json();
    },

    async deleteLiquidityPosition(id: string) {
        const res = await fetch(`${API_BASE_URL}/risk/liquidity-positions/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'Likidite pozisyonu silinemedi.');
        return res.json();
    },

    async getBddkLyoReport() {
        const res = await fetch(`${API_BASE_URL}/risk/bddk-export/lyo`, {
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'BDDK LYO raporu alınamadı.');
        return res.json();
    },

    async getBalanceSheet() {
        const res = await fetch(`${API_BASE_URL}/risk/balance-sheet`, {
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'Bilanço ve öz kaynak verileri alınamadı.');
        return res.json();
    },

    async saveBalanceSheet(payload: {
        donemTarihi: string;
        odenmisSermaye: number;
        yedekAkceler: number;
        gecmisYilKarZarar: number;
        donemNetKarZarar: number;
        sermayeBenzeriKrediler: number;
        indirimKalemleri: number;
        tasarrufFonHavuzu: number;
        bankaVeDisMaliYukumluluk: number;
    }) {
        const res = await fetch(`${API_BASE_URL}/risk/balance-sheet`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload),
        });
        if (!res.ok) throw await parseApiError(res, 'Bilanço ve öz kaynak verisi kaydedilemedi.');
        return res.json();
    },

    async compareScenarios() {
        const res = await fetch(`${API_BASE_URL}/risk/scenarios/compare`, {
            headers: getHeaders(),
        });
        if (!res.ok) throw await parseApiError(res, 'Karşılaştırmalı stres testi verileri alınamadı.');
        return res.json();
    }
};
