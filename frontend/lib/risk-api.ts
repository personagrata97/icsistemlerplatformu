import { cagir, dosyaFormu } from './cagir';
import { API_BASE_URL } from './config';
import { yanitiIndir } from './dosya-indir';
import { istek, sorguMetni, UZUN_ISLEM } from './http';
import { parseApiError } from './error-utils';
import type { AksiyonDuzeltmesi, AksiyonGirdisi, AksiyonKarari, AksiyonSuzgeci } from './aksiyon';
import { kanitFormu, type KanitBilgisi } from './kanit-api';
import type { LyoRaporu, TakipRaporu } from './risk-rapor';
import type {
    Bilanco, BilancoGirisi, DosyaRaporu, DosyaSecimi, GostergeDetayi, GostergeListesi, HesapSonucu, LikiditeVerisi, PozisyonGirisi, SenaryoKarsilastirmasi, SozlesmeDetayi, SozlesmeListesi, Varsayim, VeriDurumu, VeriSeti,
    YuklemeSonucu,
} from './risk-gosterge';
import type { RiskAksiyonListesi, RiskUyarisiDetayi, UyariIslemi, UyariListesi, YanitBirimi } from './risk-uyari';

const secimliForm = (dosya: File, { tur, sutunlar }: DosyaSecimi) => {
    const form = dosyaFormu(dosya);
    if (tur) form.append('tur', tur);
    if (sutunlar && Object.keys(sutunlar).length) form.append('sutunlar', JSON.stringify(sutunlar));
    return form;
};

export const riskApi = {
    // Uyarılar
    getAlerts: (suzgec: { page: number; pageSize: number; durum?: string; seviye?: string; ara?: string; sortBy?: string; sortDir?: string }) =>
        cagir<UyariListesi>(`alerts?${sorguMetni(suzgec)}`, 'Risk uyarıları okunamadı.'),
    getAlert: (id: string) => cagir<RiskUyarisiDetayi>(`alerts/${id}`, 'Risk uyarısı okunamadı.'),
    getAlertUnits: () => cagir<YanitBirimi[]>('alerts/units', 'Birimler okunamadı.'),
    applyAlertWorkflow: (id: string, islem: UyariIslemi, not?: string) => cagir(`alerts/${id}/workflow`, 'İşlem yapılamadı.', 'POST', { islem, not }),
    assignAlert: (id: string, birim: string, atananId: string | null) => cagir(`alerts/${id}/assign`, 'Uyarı birime atanamadı.', 'POST', { birim, atananId }),
    addAlertAction: (id: string, aksiyon: AksiyonGirdisi) => cagir(`alerts/${id}/actions`, 'Aksiyon eklenemedi.', 'POST', aksiyon),
    getAlertActions: (suzgec: AksiyonSuzgeci) => cagir<RiskAksiyonListesi>(`alerts/actions?${sorguMetni({ ...suzgec })}`, 'Aksiyonlar okunamadı.'),
    decideAlertAction: (id: string, durum: AksiyonKarari, aciklama: string) => cagir(`alerts/actions/${id}/status`, 'Aksiyon güncellenemedi.', 'PUT', { durum, aciklama }),
    updateAlertAction: (id: string, aksiyon: AksiyonDuzeltmesi) => cagir(`alerts/actions/${id}`, 'Aksiyon düzeltilemedi.', 'PUT', aksiyon),
    addAlertActionEvidence: (id: string, dosya: File, bilgi: KanitBilgisi) => cagir(`alerts/actions/${id}/evidence`, 'Kanıt eklenemedi.', 'POST', kanitFormu(dosya, bilgi)),

    // Göstergeler
    getIndicators: () => cagir<GostergeListesi>('risk/indicators', 'Risk göstergeleri okunamadı.'),
    getIndicator: (kod: string) => cagir<GostergeDetayi>(`risk/indicators/${kod}`, 'Risk göstergesi okunamadı.'),
    calculate: () => cagir<{ tarih: string }>('risk/indicators/calculate', 'Göstergeler hesaplanamadı.', 'POST', {}, UZUN_ISLEM),
    updateLimits: (kod: string, limitler: { id: string; esik_deger: number }[], gerekce: string) =>
        cagir<HesapSonucu>(`risk/indicators/${kod}/limits`, 'Limitler kaydedilemedi.', 'PUT', { limitler, gerekce }, UZUN_ISLEM),
    getDataStatus: () => cagir<VeriDurumu>('risk/data-status', 'Veri durumu okunamadı.'),

    // Senaryolar
    getScenarios: () => cagir<SenaryoKarsilastirmasi>('risk/scenarios', 'Senaryolar okunamadı.'),
    saveScenario: (senaryo: Varsayim & { ad: string }, kod?: string) =>
        cagir<HesapSonucu>(kod ? `risk/scenarios/${kod}` : 'risk/scenarios', 'Senaryo kaydedilemedi.', kod ? 'PUT' : 'POST', senaryo, UZUN_ISLEM),
    deleteScenario: (kod: string) => cagir(`risk/scenarios/${kod}`, 'Senaryo silinemedi.', 'DELETE'),

    // Likidite ve bilanço
    getLiquidity: () => cagir<LikiditeVerisi>('risk/liquidity', 'Likidite pozisyonları okunamadı.'),
    savePosition: (p: PozisyonGirisi) => cagir<HesapSonucu>('risk/liquidity', 'Likidite pozisyonu kaydedilemedi.', 'POST', p, UZUN_ISLEM),
    deletePosition: (id: string, gerekce: string) => cagir<HesapSonucu>(`risk/liquidity/${id}`, 'Likidite pozisyonu silinemedi.', 'DELETE', { gerekce }, UZUN_ISLEM),
    getBalanceSheets: () => cagir<Bilanco[]>('risk/balance-sheets', 'Bilançolar okunamadı.'),
    saveBalanceSheet: (b: BilancoGirisi) => cagir<HesapSonucu>('risk/balance-sheets', 'Bilanço kaydedilemedi.', 'POST', b, UZUN_ISLEM),
    deleteBalanceSheet: (id: string, gerekce: string) => cagir<HesapSonucu>(`risk/balance-sheets/${id}`, 'Bilanço silinemedi.', 'DELETE', { gerekce }, UZUN_ISLEM),

    // Dosyadan veri yükleme
    getImportSets: () => cagir<VeriSeti[]>('risk/import', 'Veri kümeleri okunamadı.'),
    async downloadTemplate(tur: string) {
        const res = await istek(`${API_BASE_URL}/risk/import/template/${tur}`);
        if (!res.ok) throw await parseApiError(res, 'Şablon indirilemedi.');
        await yanitiIndir(res, 'Şablon.xlsx');
    },
    checkImport: (dosya: File, secim: DosyaSecimi) => cagir<DosyaRaporu>('risk/import/check', 'Dosya incelenemedi.', 'POST', secimliForm(dosya, secim), UZUN_ISLEM),
    runImport: (dosya: File, secim: DosyaSecimi, jobId: string) => cagir<YuklemeSonucu>(`risk/import?${sorguMetni({ jobId })}`, 'Dosya yüklenemedi.', 'POST', secimliForm(dosya, secim), UZUN_ISLEM),

    // Raporlar
    getLyoReport: () => cagir<LyoRaporu>('risk/reports/lyo', 'Likidite raporu hazırlanamadı.'),
    getNplReport: () => cagir<TakipRaporu>('risk/reports/npl', 'Takipteki alacak raporu hazırlanamadı.'),

    // Sözleşmeler
    getContracts: (suzgec: { page: number; pageSize: number; ara?: string; durum?: string; gecikme?: string; sortBy?: string; sortDir?: string }) =>
        cagir<SozlesmeListesi>(`contracts?${sorguMetni(suzgec)}`, 'Sözleşmeler okunamadı.'),
    getContract: (no: string) => cagir<SozlesmeDetayi>(`contracts/${encodeURIComponent(no)}`, 'Sözleşme okunamadı.'),
};
