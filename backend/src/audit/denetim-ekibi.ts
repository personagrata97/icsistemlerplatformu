import { Prisma } from '@prisma/client';

export const EKIP_ROLU = { BASKAN: 'EKIP_BASKANI', UYE: 'EKIP_UYESI', GOZETIM: 'GOZETIM' } as const;
export type EkipRolu = typeof EKIP_ROLU[keyof typeof EKIP_ROLU];
export const EKIP_ROLU_ADI: Record<string, string> = {
    [EKIP_ROLU.BASKAN]: 'Ekip Lideri', [EKIP_ROLU.UYE]: 'Ekip Üyesi', [EKIP_ROLU.GOZETIM]: 'Gözetim Sorumlusu',
};

/** Denetimi ekibiyle birlikte okuyan sorgularda kullanılır; sonucu ekipGorunumu ile ekrana hazırlanır. */
export const EKIBIYLE = {
    teamMembers: {
        where: { aktif: true },
        orderBy: { atanmaTarihi: 'asc' as const },
        select: { id: true, userId: true, rol: true, user: { select: { id: true, displayName: true, title: true, email: true, photoUrl: true } } },
    },
    supervisorUser: { select: { id: true, displayName: true, title: true, email: true } },
} satisfies Prisma.AuditInclude;

/** Kullanıcısı bulunmayan eski ekip adları: ad listesi ya da virgülle ayrılmış metin */
export function eskiEkipAdlari(metin?: string | null): string[] {
    const temiz = metin?.trim();
    if (!temiz) return [];
    try {
        const liste = JSON.parse(temiz);
        return (Array.isArray(liste) ? liste : [liste]).map(x => String(typeof x === 'object' ? x?.name ?? '' : x).trim()).filter(Boolean);
    } catch {
        return temiz.split(',').map(x => x.trim()).filter(Boolean);
    }
}

type EkipliDenetim = {
    team: string | null; supervisor: string | null;
    teamMembers: Array<{ id: string; userId: string; rol: string; user: { displayName: string | null; title: string | null; email: string | null } | null }>;
    supervisorUser: { displayName: string | null } | null;
};

/** Ekranların ve belgelerin kullandığı ekip görünümü. Gözetim sorumlusu ayrı alandadır. */
export function ekipGorunumu(denetim: EkipliDenetim) {
    const uyeler = denetim.teamMembers.filter(u => u.rol !== EKIP_ROLU.GOZETIM).map(u => ({
        id: u.userId, name: u.user?.displayName || 'Kullanıcı', title: u.user?.title || '', rol: u.rol, role: EKIP_ROLU_ADI[u.rol] ?? 'Ekip Üyesi',
    }));
    const eskiler = eskiEkipAdlari(denetim.team).map(ad => ({ id: '', name: ad, title: '', rol: EKIP_ROLU.UYE as string, role: 'Ekip Üyesi' }));
    return { team: [...uyeler, ...eskiler], supervisor: denetim.supervisorUser?.displayName || denetim.supervisor || null };
}
