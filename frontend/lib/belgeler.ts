import { yanitiIndir } from './dosya-indir';
import { DENETIM } from './denetim-durumu';
import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek, sorguMetni, UZUN_ISLEM } from './http';

/**
 * Bütün PDF ve Word belgelerini sunucu hazırlar (backend/src/common/belge). Ekran yalnızca hangi belgenin istendiğini söyler;
 * dosyanın adını, içeriğini ve biçimini sunucu belirler.
 */
export type BelgeBicimi = 'pdf' | 'docx';

async function indir(yol: string, govde?: unknown) {
    const yanit = await istek(`${API_BASE_URL}/${yol}`, { timeout: UZUN_ISLEM, ...(govde ? { method: 'POST', body: JSON.stringify(govde) } : {}) });
    if (!yanit.ok) throw await parseApiError(yanit, 'Belge indirilemedi.');
    await yanitiIndir(yanit, 'Belge.pdf');
}
const sorgu = (alanlar: Record<string, unknown>) => { const s = sorguMetni(alanlar); return s && `?${s}`; };

export const belgeIndir = {
    denetim: (id: string, secim: { bicim?: BelgeBicimi; birim?: string } = {}) => indir(`audit/belgeler/denetim/${id}${sorgu(secim)}`),
    denetimOzeti: (id: string) => indir(`audit/belgeler/denetim/${id}/ozet`),
    sorusturma: (id: string, bicim?: BelgeBicimi) => indir(`audit/belgeler/denetim/${id}/sorusturma${sorgu({ bicim })}`),
    yazi: (denetimId: string, yazi: { ad: string; metin: string; tarih?: string | null }) => indir(`audit/belgeler/denetim/${denetimId}/yazi`, { ...yazi, tarih: yazi.tarih || undefined }),
    mutabakat: (bulguId: string) => indir(`audit/belgeler/bulgu/${bulguId}/mutabakat`),
    riskKabulu: (id: string, portal: boolean) => indir(`${portal ? 'portal/' : ''}risk-acceptances/${id}/form`),
    ozluk: (kisi: string, belgeId: string) => indir(`ozluk/${kisi}/belgeler/${belgeId}`),
    beyan: (id: string) => indir(`audit/independence/${id}/belge`),
    testAdimi: (id: string, bicim: BelgeBicimi) => indir(`audit/belgeler/test-adimi/${id}${sorgu({ bicim })}`),
    calismaKagitlari: (denetimId: string, bicim: BelgeBicimi) => indir(`audit/belgeler/denetim/${denetimId}/calisma-kagitlari${sorgu({ bicim })}`),
    onaySayfasi: (kagitId: string) => indir(`audit/belgeler/calisma-kagidi/${kagitId}/onay-sayfasi`),
    plan: (id: string) => indir(`audit/belgeler/plan/${id}`),
    orneklem: (id: string, sutunlar: string[]) => indir(`audit/belgeler/orneklem/${id}`, { sutunlar }),
    rapor: (id: string, bicim?: BelgeBicimi) => indir(`audit/raporlar/${id}/dosya${sorgu({ bicim })}`),
    orneklemListesi: (suzgec: Record<string, unknown>) => indir(`audit/belgeler/orneklem${sorgu(suzgec)}`),
    kontrolRaporu: (id: string, bicim?: BelgeBicimi) => indir(`control/belgeler/rapor/${id}${sorgu({ bicim })}`),
    yaptirimTaramasi: (id: string) => indir(`sanction/belgeler/tarama/${id}`),
    /** kisi: "ben" ya da ekipteki personelin kimliği; amaç işlem kaydına yazılır */
    ozgecmis: (kisi: string, amac: string, bicim: BelgeBicimi) => indir(`ozluk/${kisi}/ozgecmis`, { amac, bicim }),
    ornek: (bicim: { fontFamily: string; bodyFontSizePt: number; textAlign: string }) => indir('governance/ornek-belge', bicim),
};

/** Denetimde bulgusu olan birimler; birim nüshası bunlar için hazırlanır. */
export async function nushaBirimleri(denetimId: string): Promise<string[]> {
    const yanit = await istek(`${API_BASE_URL}/audit/belgeler/denetim/${denetimId}/birimler`);
    if (!yanit.ok) throw await parseApiError(yanit, 'Birimler yüklenemedi.');
    return yanit.json();
}

/** Denetim sayfasından indirilen belgenin adı; backend/src/audit/belge/denetim-belgeleri.service.ts ile aynı tutulur. */
export const denetimBelgesiAdi = (durum: string, tur: string): string => {
    if (durum === DENETIM.TASLAK || durum === DENETIM.PLANLANDI) return 'Denetim Bildirimi';
    if (durum === DENETIM.SAHADA || durum === DENETIM.INCELEMEDE) return 'Denetim Çalışma Planı';
    return /Raporu$/.test(tur) ? tur : `${tur.replace(/ Denetimi$/, ' Denetim')} Raporu`;
};
