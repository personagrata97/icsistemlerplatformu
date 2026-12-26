import { getActiveGovernanceConfig } from '../common/governance-config.types';
import type { Blok } from './sablonlar';

export interface EpostaIcerigi { bloklar: Blok[]; dugme?: string; baglanti?: string; gonderen: string }

const kacir = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const YAZI = 'font-family:Arial,Helvetica,sans-serif;';
const [KOYU, SOLUK, CIZGI] = ['#0f172a', '#64748b', '#e2e8f0'];
/** Baştan sona büyük harfle yazılan satır bölüm başlığıdır (AMAÇ, KAPSAM). */
const baslikMi = (s: string) => s.length < 60 && /\p{Lu}{2}/u.test(s) && s === s.toLocaleUpperCase('tr-TR');

function blokHtml(b: Blok): string {
    if (b.tur === 'metin') return `<p style="margin:0 0 16px;${YAZI}font-size:14px;line-height:22px;color:${KOYU}">${b.satirlar.map(s => (baslikMi(s) ? `<strong>${kacir(s)}</strong>` : kacir(s))).join('<br>')}</p>`;
    const tablo = (ic: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-collapse:collapse;border-top:1px solid ${CIZGI}">${ic}</table>`;
    const hucre = (ic: string, ek = '') => `<td valign="top" style="padding:9px 12px 9px 0;border-bottom:1px solid ${CIZGI};${YAZI}font-size:13px;line-height:19px;color:${KOYU};${ek}">${ic}</td>`;
    if (b.tur === 'bilgi') return tablo(b.satirlar.map(([ad, deger]) => `<tr>${hucre(kacir(ad), `width:150px;color:${SOLUK};`)}${hucre(kacir(deger).replace(/\n/g, '<br>'), 'font-weight:bold;')}</tr>`).join(''));
    return tablo(`<tr>${b.basliklar.map(x => hucre(kacir(x), `color:${SOLUK};font-size:12px;`)).join('')}</tr>${b.satirlar.map(s => `<tr>${s.map((x, i) => hucre(kacir(x), `${i ? '' : 'font-weight:bold;'}${i === 1 ? '' : 'white-space:nowrap;'}`)).join('')}</tr>`).join('')}`);
}

/** Bütün e-postaların tek tasarımı. Outlook'un desteklediği tablo düzeniyle çizilir; `logo` görselin adresidir. */
export function epostaHtml(konu: string, e: EpostaIcerigi, logo: string): string {
    const { primaryColor: renk, companyFullName } = getActiveGovernanceConfig().identity;
    const dugme = e.dugme && e.baglanti
        ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td bgcolor="${renk}" style="border-radius:8px"><a href="${kacir(e.baglanti)}" style="display:inline-block;padding:11px 22px;${YAZI}font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none">${kacir(e.dugme)}</a></td></tr></table>` : '';
    return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${kacir(konu)}</title></head><body style="margin:0;padding:0;background:#f1f5f9">`
        + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f1f5f9"><tr><td align="center" style="padding:24px 12px">`
        + `<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;border:1px solid ${CIZGI};border-radius:12px">`
        + `<tr><td style="padding:22px 28px 18px;border-bottom:3px solid ${renk}"><img src="${logo}" alt="${kacir(companyFullName)}" height="34" style="display:block;height:34px;width:auto;border:0"></td></tr>`
        + `<tr><td style="padding:26px 28px 8px"><h1 style="margin:0 0 18px;${YAZI}font-size:18px;line-height:25px;color:${KOYU}">${kacir(konu)}</h1>${e.bloklar.map(blokHtml).join('')}${dugme}</td></tr>`
        + `<tr><td style="padding:16px 28px 20px;border-top:1px solid ${CIZGI};${YAZI}font-size:12px;line-height:18px;color:${SOLUK}">${kacir(companyFullName)}<br>${kacir(e.gonderen).replace(/\n/g, '<br>')}</td></tr>`
        + `</table></td></tr></table></body></html>`;
}

/** Biçimsiz okuyan programlar için aynı içerik */
export function epostaMetni(e: EpostaIcerigi): string {
    const govde = e.bloklar.map(b => (b.tur === 'metin' ? b.satirlar.join('\n') : b.tur === 'bilgi' ? b.satirlar.map(([a, d]) => `${a}: ${d}`).join('\n') : b.satirlar.map(s => s.join(' | ')).join('\n')));
    if (e.baglanti) govde.push(`${e.dugme ?? 'Kayıt'}: ${e.baglanti}`);
    return [...govde, `${getActiveGovernanceConfig().identity.companyFullName}\n${e.gonderen}`].join('\n\n');
}
