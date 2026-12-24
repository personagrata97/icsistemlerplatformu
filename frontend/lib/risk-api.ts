import { API_BASE_URL } from './config';
import { istek, sorguMetni } from './http';
import { parseApiError } from './error-utils';
import type { AksiyonSuzgeci } from './aksiyon';
import { kanitFormu, type KanitBilgisi } from './kanit-api';
import type { RiskAksiyonListesi, RiskUyarisiDetayi, UyariIslemi, UyariListesi, YanitBirimi } from './risk-uyari';

async function cagir<T = unknown>(yol: string, hata: string, method = 'GET', govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/${yol}`, { method, ...(govde && { body: govde instanceof FormData ? govde : JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, hata);
    return res.json();
}

export const riskApi = {
    // Uyarılar
    getAlerts: (suzgec: { page: number; pageSize: number; durum?: string; seviye?: string; ara?: string; sortBy?: string; sortDir?: string }) =>
        cagir<UyariListesi>(`alerts?${sorguMetni(suzgec)}`, 'Risk uyarıları okunamadı.'),
    getAlert: (id: string) => cagir<RiskUyarisiDetayi>(`alerts/${id}`, 'Risk uyarısı okunamadı.'),
    getAlertUnits: () => cagir<YanitBirimi[]>('alerts/units', 'Birimler okunamadı.'),
    applyAlertWorkflow: (id: string, islem: UyariIslemi, not?: string) => cagir(`alerts/${id}/workflow`, 'İşlem yapılamadı.', 'POST', { islem, not }),
    assignAlert: (id: string, birim: string, atananId: string | null) => cagir(`alerts/${id}/assign`, 'Uyarı birime atanamadı.', 'POST', { birim, atananId }),
    addAlertAction: (id: string, aksiyon: { tanim: string; termin: string; sorumlu: string }) => cagir(`alerts/${id}/actions`, 'Aksiyon eklenemedi.', 'POST', aksiyon),
    getAlertActions: (suzgec: AksiyonSuzgeci) => cagir<RiskAksiyonListesi>(`alerts/actions?${sorguMetni({ ...suzgec })}`, 'Aksiyonlar okunamadı.'),
    decideAlertAction: (id: string, durum: 'TAMAMLANDI' | 'ACIK', aciklama: string) => cagir(`alerts/actions/${id}/status`, 'Aksiyon güncellenemedi.', 'PUT', { durum, aciklama }),
    addAlertActionEvidence: (id: string, dosya: File, bilgi: KanitBilgisi) => cagir(`alerts/actions/${id}/evidence`, 'Kanıt eklenemedi.', 'POST', kanitFormu(dosya, bilgi)),

    async getKpis(senaryo: string = 'BAZ') {
        const [summaryRes, limitsRes] = await Promise.all([
            istek(`${API_BASE_URL}/risk/summary?senaryo=${encodeURIComponent(senaryo)}`),
            istek(`${API_BASE_URL}/risk/limits?page=1&pageSize=200`),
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
        const res = await istek(`${API_BASE_URL}/risk/staff`);
        if (!res.ok) throw await parseApiError(res, 'Risk kadrosu alınamadı.');
        return res.json();
    },

    async createStaff(data: any) {
        const res = await istek(`${API_BASE_URL}/risk/staff`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        if (!res.ok) throw await parseApiError(res, 'Risk personeli oluşturulamadı.');
        return res.json();
    },

    async updateStaff(id: string, data: any) {
        const res = await istek(`${API_BASE_URL}/risk/staff/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
        if (!res.ok) throw await parseApiError(res, 'Risk personeli güncellenemedi.');
        return res.json();
    },

    async getLiquidityPositions(days: number = 30) {
        const res = await istek(`${API_BASE_URL}/risk/liquidity-positions?days=${days}`);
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
        const res = await istek(`${API_BASE_URL}/risk/liquidity-positions`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        if (!res.ok) throw await parseApiError(res, 'Likidite pozisyonu kaydedilemedi.');
        return res.json();
    },

    async deleteLiquidityPosition(id: string) {
        const res = await istek(`${API_BASE_URL}/risk/liquidity-positions/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        });
        if (!res.ok) throw await parseApiError(res, 'Likidite pozisyonu silinemedi.');
        return res.json();
    },

    async getBddkLyoReport() {
        const res = await istek(`${API_BASE_URL}/risk/bddk-export/lyo`);
        if (!res.ok) throw await parseApiError(res, 'BDDK LYO raporu alınamadı.');
        return res.json();
    },

    async getBalanceSheet() {
        const res = await istek(`${API_BASE_URL}/risk/balance-sheet`);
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
        const res = await istek(`${API_BASE_URL}/risk/balance-sheet`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        if (!res.ok) throw await parseApiError(res, 'Bilanço ve öz kaynak verisi kaydedilemedi.');
        return res.json();
    },

    async compareScenarios() {
        const res = await istek(`${API_BASE_URL}/risk/scenarios/compare`);
        if (!res.ok) throw await parseApiError(res, 'Karşılaştırmalı stres testi verileri alınamadı.');
        return res.json();
    }
};
