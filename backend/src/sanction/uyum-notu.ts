import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';
import type { PrismaService } from '../common/prisma.service';

export type NotKaynagi = 'ESLESME' | 'INCELEME';

/** Yaptırım eşleşmesi ve müşteri incelemesinin gerekçeleri. Eklenir, değişmez. */
export const notEkle = (prisma: PrismaService, kaynak: NotKaynagi, kayitId: string, islem: string | null, metin: string, yazanId: string) =>
    prisma.uyumNotu.create({ data: { kaynak, kayitId, islem, metin, yazanId } });

export async function notlariOku(prisma: PrismaService, kaynak: NotKaynagi, kayitId: string) {
    const notlar = await prisma.uyumNotu.findMany({ where: { kaynak, kayitId }, orderBy: { created_at: 'desc' } });
    const kisiler = new Map((await prisma.user.findMany({ where: { id: { in: notlar.flatMap(n => n.yazanId ?? []) } }, select: { id: true, displayName: true } })).map(k => [k.id, k.displayName]));
    return notlar.map(n => ({ id: n.id, islem: n.islem, metin: n.metin, yazan: kisiler.get(n.yazanId ?? '') ?? null, created_at: n.created_at }));
}

/** Kararı ikinci bir yetkili onaylar. Kişi yetkinin tek sahibiyse karar doğrudan geçerlidir. */
export async function ikinciOnayGerekir(prisma: PrismaService, yetki: YetkiKodu, user: any): Promise<boolean> {
    if (!yetkiliMi(user, yetki)) return true;
    return (await prisma.user.count({ where: { AND: [etkinYetkili(yetki), { id: { not: user.id } }] } })) > 0;
}
