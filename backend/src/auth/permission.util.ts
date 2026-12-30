import { Prisma } from '@prisma/client';
import { YetkiKapsami, YetkiKodu } from './permission-catalog';

interface KullaniciYetkisi { module: string; action: string; scope?: string }

const yetkileri = (user: any): KullaniciYetkisi[] => (Array.isArray(user?.permissions) ? user.permissions : []);

/** Kullanıcı sayılan yetkilerden en az birine sahip mi? */
export function yetkiliMi(user: any, ...kodlar: YetkiKodu[]): boolean {
    return yetkileri(user).some(y => kodlar.includes(`${y.module}:${y.action}` as YetkiKodu));
}

export function yetkiKapsami(user: any, kod: YetkiKodu): YetkiKapsami | null {
    const yetki = yetkileri(user).find(y => `${y.module}:${y.action}` === kod);
    return yetki ? ((yetki.scope as YetkiKapsami) || 'ALL') : null;
}

/** İç sistemler ekiplerinin yetkileri. Birim ekranına giren çalışanlarda bulunmaz. */
export const EKIP_YETKILERI = ['AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:VIEW'] as const satisfies readonly YetkiKodu[];

/** İç sistemler çalışanının kendi birimine iletilen kayıtları gördüğü modül, "Birimimiz" bölümü. frontend/lib/navigation.ts ile aynı sırayı izler. */
export const birimModulu = (user: any) => EKIP_YETKILERI.find(k => yetkiliMi(user, k))?.split(':')[0].toLowerCase() ?? null;

/** Bütün yetkisi "birimine iletilene yanıt verme" olan kullanıcı; birim ekranı dışındaki uçlara giremez. */
export function yalnizBirimMi(user: any): boolean {
    const yetkiler = yetkileri(user);
    return yetkiler.length > 0 && yetkiler.every(y => y.action === 'UNIT_RESPOND');
}

/** Sayılan yetkilerden birini taşıyan bir role sahip kullanıcılar (pasifler dahil) */
export function yetkisiOlan(...kodlar: YetkiKodu[]): Prisma.UserWhereInput {
    const OR = kodlar.map(k => {
        const [module, action] = k.split(':');
        return { module, action };
    });
    return { isDeleted: false, roles: { some: { role: { isDeleted: false, permissions: { some: { permission: { OR } } } } } } };
}

/** Sayılan yetkilerden birini kullanabilecek durumdaki kullanıcılar; bildirim alıcıları bununla bulunur. */
export const etkinYetkili = (...kodlar: YetkiKodu[]): Prisma.UserWhereInput => ({ isActive: true, ...yetkisiOlan(...kodlar) });
