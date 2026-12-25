import { KAPSAMLI_YETKILER, YETKI_KATALOGU, YetkiKapsami, YetkiKodu, YetkiModulu, YETKILER } from '../auth/permission-catalog';

export type YetkiKumesi = Map<YetkiKodu, YetkiKapsami>;
export interface YetkiSatiri { modul: YetkiModulu; modulAdi: string; ad: string }
export interface YetkiFarki { verilen: YetkiSatiri[]; kaldirilan: YetkiSatiri[] }

const SIRA: Record<string, number> = { OWN: 1, DEPARTMENT: 2, ALL: 3 };
export const KAPSAM_ADI: Record<YetkiKapsami, string> = { ALL: 'bütün kayıtlar', DEPARTMENT: 'kendi biriminin kayıtları', OWN: 'görevli olduğu kayıtlar' };
const kapsamli = (kod: YetkiKodu) => KAPSAMLI_YETKILER.includes(kod);

/** Rollerin birlikte verdiği yetkiler; aynı yetki birden çok rolde varsa en geniş kapsam geçerlidir. */
export function yetkiKumesi(satirlar: { scope: string; permission: { module: string; action: string } }[]): YetkiKumesi {
    const kume: YetkiKumesi = new Map();
    for (const { scope, permission: { module, action } } of satirlar) {
        const kod = `${module}:${action}` as YetkiKodu, kapsam = (kapsamli(kod) ? scope : 'ALL') as YetkiKapsami, onceki = kume.get(kod);
        if (!onceki || SIRA[kapsam] > SIRA[onceki]) kume.set(kod, kapsam);
    }
    return kume;
}

export const yetkiSatirlari = (kume: YetkiKumesi): YetkiSatiri[] =>
    YETKILER.filter(y => kume.has(y.kod)).map(y => ({ modul: y.modul, modulAdi: y.modulAdi, ad: kapsamli(y.kod) ? `${y.ad} (${KAPSAM_ADI[kume.get(y.kod)!]})` : y.ad }));

/** Kapsamı genişleyen yetki verilmiş, daralan yetki kaldırılmış sayılır. */
export function yetkiFarki(once: YetkiKumesi, sonra: YetkiKumesi): YetkiFarki {
    const fazlasi = (a: YetkiKumesi, b: YetkiKumesi) => yetkiSatirlari(new Map([...a].filter(([kod, kapsam]) => SIRA[kapsam] > (SIRA[b.get(kod) ?? ''] ?? 0))));
    return { verilen: fazlasi(sonra, once), kaldirilan: fazlasi(once, sonra) };
}

const YANIT = new Set(YETKILER.filter(y => y.islem === 'UNIT_RESPOND').map(y => y.ad));
/** Onayı gereken modüller. Birime yanıt verme onay istemez; bilgi bankası tek başına verilirse sistem yönetimi onaylar. */
export function onayModulleri({ verilen }: Pick<YetkiFarki, 'verilen'>): YetkiModulu[] {
    const onayli = verilen.filter(y => !YANIT.has(y.ad));
    const moduller = [...new Set(onayli.map(y => y.modul))].filter(m => m !== 'DOCUMENT');
    return moduller.length || !onayli.length ? moduller : ['ADMIN'];
}

/** Yalnızca okuma sağlayan işlemler görev ayrılığını bozmaz. */
const OKUMA = new Set(['VIEW', 'EXECUTIVE_VIEW', 'CONFIDENTIAL_VIEW', 'EXPORT', 'PII_VIEW', 'LOG_VIEW', 'UNIT_RESPOND']);
/** Aynı kişide birleşmemesi gereken görevler */
export function gorevCakismasi(kume: YetkiKumesi): string[] {
    const gorevli = new Set([...kume.keys()].map(k => k.split(':') as [YetkiModulu, string]).filter(([, islem]) => !OKUMA.has(islem)).map(([m]) => m));
    const adlar = (l: YetkiModulu[]) => l.filter(m => gorevli.has(m)).map(m => YETKI_KATALOGU[m].ad).join(', ');
    const denetlenen = adlar(['CONTROL', 'RISK', 'SANCTION']), icSistem = adlar(['AUDIT', 'CONTROL', 'RISK', 'SANCTION', 'ETHICS']);
    return [
        ...(gorevli.has('AUDIT') && denetlenen ? [`Teftiş Kurulu ile ${denetlenen} görevi aynı kişide birleşiyor. Kişi kendi işini denetlemiş olur.`] : []),
        ...(gorevli.has('ADMIN') && icSistem ? [`Sistem yönetimi ile ${icSistem} görevi aynı kişide birleşiyor. Kişi hem yetki verip hem kayıtlar üzerinde işlem yapabilir.`] : []),
    ];
}
