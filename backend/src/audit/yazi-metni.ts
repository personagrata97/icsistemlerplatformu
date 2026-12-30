import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { tarihYaz } from '../common/tarih';
import type { Alanlar, MetinKodu } from '../eposta/sablonlar';

/** Yazı türünün hazır metni ve kime yazıldığı */
export const YAZI_METNI: Record<string, { kod: MetinKodu; alici: 'EKIP' | 'BIRIM' }> = {
    ASSIGNMENT_LETTER: { kod: 'YAZI_GOREVLENDIRME', alici: 'EKIP' }, OPENING_SCOPE_LETTER: { kod: 'YAZI_BASLANGIC', alici: 'BIRIM' }, NOTIFICATION: { kod: 'YAZI_BASLANGIC', alici: 'BIRIM' },
    DRAFT_REPORT: { kod: 'YAZI_TASLAK_RAPOR', alici: 'BIRIM' }, FINAL_REPORT: { kod: 'YAZI_KESIN_RAPOR', alici: 'BIRIM' }, OTHER: { kod: 'YAZI_DIGER', alici: 'BIRIM' },
};

/** Birim adının yönelme hâli ve ikinci çoğul iyeliği: "Mali İşler Müdürlüğüne", "Müdürlüğünüz" */
const HITAP: [son: string, ek: string, iyelik: string][] = [
    ['direktörlüğü', 'ne', 'Direktörlüğünüz'], ['müdürlüğü', 'ne', 'Müdürlüğünüz'], ['başkanlığı', 'na', 'Başkanlığınız'], ['şubesi', 'ne', 'Şubeniz'], ['birimi', 'ne', 'Biriminiz'],
    ['servisi', 'ne', 'Servisiniz'], ['departmanı', 'na', 'Departmanınız'], ['yardımcılığı', 'na', 'Genel Müdür Yardımcılığınız'],
];
export function birimeHitap(birim: string): { hitap: string; iyelik: string } {
    const kucuk = birim.toLocaleLowerCase('tr-TR'), h = HITAP.find(([son]) => kucuk.endsWith(son));
    return h ? { hitap: birim + h[1], iyelik: h[2] } : { hitap: `${birim} Birimine`, iyelik: 'Biriminiz' };
}

interface Denetim { auditCode: string | null; title: string; type: string; objective: string | null; scope: string | null; donem: string; birim: string; baslangic: Date | string | null; bitis: Date | string | null; ekip: { ad: string; unvan: string | null }[] }

const tarih = (t: Date | string | null) => (t ? tarihYaz(new Date(t)) : '');
export function yaziAlanlari(d: Denetim): Alanlar {
    const { hitap, iyelik } = birimeHitap(d.birim), kapsam = (d.scope ?? '').split(/\r?\n/).map(s => s.replace(/^[\s•\-*–—]+/, '').trim()).filter(Boolean);
    return {
        'Denetim No': d.auditCode, 'Denetim Adı': d.title, 'Denetim Türü': d.type, 'Denetim Dönemi': d.donem, Birim: d.birim, 'Birime Hitap': hitap, Biriminiz: iyelik,
        'Başlangıç Tarihi': tarih(d.baslangic), 'Bitiş Tarihi': tarih(d.bitis), Müfettişler: d.ekip.map(k => (k.unvan ? `${k.ad} (${k.unvan})` : k.ad)).join(', '),
        'Müfettişlere Hitap': d.ekip.length ? d.ekip.map(k => `Sayın ${k.ad}`).join(', ') : 'Sayın Görevli Müfettişler',
        Amaç: d.objective?.trim() || 'Süreçteki işlemlerin iç düzenlemelere ve mevzuata uygunluğunu, kontrollerin etkinliğini değerlendirmek.',
        Kapsam: kapsam.length ? kapsam.map(k => `• ${k}`).join('\n') : 'Dönem içindeki işlemler ve kontroller.',
        'Rapor Adı': `${d.type.replace(/ Denetimi$/, ' Denetim')} Raporu`, 'Teftiş Birimi': getActiveGovernanceConfig().identity.departmentName,
    };
}
/** Birime gönderilmeyen yazılar */
export const EKIBE_GIDEN_YAZILAR = Object.keys(YAZI_METNI).filter(t => YAZI_METNI[t].alici === 'EKIP');
