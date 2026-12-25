import { Prisma } from '@prisma/client';

/** Kullanıcıyı silinmemiş rolleri ve yetkileriyle okur. */
export const ROLLERIYLE = {
    roles: {
        where: { role: { isDeleted: false } },
        include: { role: { include: { permissions: { include: { permission: true } } } } },
    },
} satisfies Prisma.UserInclude;
export type RolleriyleKullanici = Prisma.UserGetPayload<{ include: typeof ROLLERIYLE }>;

const KAPSAM_SIRASI: Record<string, number> = { OWN: 1, DEPARTMENT: 2, ALL: 3 };

/** İstekte ve ekranda kullanılan oturum bilgisi. Aynı yetkiyi birden çok rol veriyorsa en geniş kapsam geçerlidir. */
export function oturumKullanicisi(user: RolleriyleKullanici) {
    const yetkiler = new Map<string, { module: string; action: string; scope: string }>();
    for (const { role } of user.roles) {
        for (const { scope, permission: { module, action } } of role.permissions) {
            const onceki = yetkiler.get(`${module}:${action}`);
            if (!onceki || (KAPSAM_SIRASI[scope] ?? 0) > (KAPSAM_SIRASI[onceki.scope] ?? 0)) yetkiler.set(`${module}:${action}`, { module, action, scope });
        }
    }
    return {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        department: user.department,
        photoUrl: user.photoUrl,
        sirketHesabi: user.isAdUser,
        sifreDegismeli: !user.isAdUser && Boolean(user.geciciSifreBitis),
        roles: user.roles.map(r => r.role.code),
        roleNames: user.roles.map(r => r.role.name),
        permissions: [...yetkiler.values()],
    };
}
export type OturumKullanicisi = ReturnType<typeof oturumKullanicisi>;
