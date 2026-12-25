import { ConflictException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/** Sicil no ve e-posta tek kişinindir; aynı kişi iki hesapla açılmasın. */
export async function kimlikTekil(prisma: Pick<PrismaClient, 'user'>, d: { registerNumber?: string | null; email?: string | null }, haric?: string) {
    for (const [alan, ad] of [['registerNumber', 'sicil no'], ['email', 'e-posta adresi']] as const) {
        const u = d[alan] && await prisma.user.findFirst({ where: { [alan]: d[alan], isDeleted: false, ...(haric && { id: { not: haric } }) }, select: { displayName: true } });
        if (u) throw new ConflictException(`Bu ${ad} ${u.displayName} adına kayıtlı.`);
    }
}
