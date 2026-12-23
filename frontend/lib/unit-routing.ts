import { ROLES } from './auth-constants';

const PERSONEL_ROLLERI = new Set([...ROLES.AUDITOR_ALL, ...ROLES.CONTROL_ALL, ...ROLES.RISK_ALL, ...ROLES.SANCTION_ALL, ...ROLES.EXECUTIVE]);

/** Yalnızca birim rolü olan, iç sistemler personeli olmayan kullanıcı */
export function isUnitOnlyUser(roles: string[]): boolean {
    return roles.some(r => ROLES.UNIT.includes(r)) && !roles.some(r => PERSONEL_ROLLERI.has(r));
}

/** Birim kullanıcısının açtığı sayfanın portaldaki karşılığı; sayfa ona açıksa null. */
export function unitPortalTarget(pathname: string, search: string): string | null {
    if (/^\/(portal|login|ethics)(\/|$)/.test(pathname) || pathname.startsWith('/audit/ethics/submit') || pathname.endsWith('/ozgecmis')) return null;
    const id = new URLSearchParams(search).get('id');
    const bulgu = pathname.match(/^\/audit\/findings\/([^/]+)/)?.[1];
    if (bulgu) return `/portal/TEFTIS/${bulgu}`;
    if (/^\/audit\/(unit\/)?audits/.test(pathname)) return `/portal/audits${id ? `?id=${encodeURIComponent(id)}` : ''}`;
    if (id) {
        const kaynak = pathname.startsWith('/control') ? 'KONTROL' : pathname.startsWith('/risk') ? 'RISK' : pathname.startsWith('/audit') ? 'TEFTIS' : null;
        if (kaynak) return `/portal/${kaynak}/${encodeURIComponent(id)}`;
    }
    return '/portal';
}
