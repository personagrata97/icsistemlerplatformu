/** Bütün yetkisi birimine iletilen kayıtlara yanıt vermek olan, iç sistemler personeli olmayan kullanıcı */
export function isUnitOnlyUser(permissions: { action: string }[]): boolean {
    return permissions.length > 0 && permissions.every(p => p.action === 'UNIT_RESPOND');
}

/** Birim çalışanının açtığı sayfanın birim ekranındaki karşılığı; sayfa ona açıksa null. */
export function unitPortalTarget(pathname: string, search: string): string | null {
    if (/^\/(portal|login|ethics)(\/|$)/.test(pathname)) return null;
    const birimimiz = pathname.match(/^\/(?:audit|control|risk|sanction)\/birimimiz(\/.*)?$/);
    if (birimimiz) return `/portal${birimimiz[1] ?? ''}${search}`;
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
