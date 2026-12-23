import { Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

/** Kalıcı silinen bulguların, veritabanı ilişkisi olmayan kanıt kayıtlarını siler; silinecek dosyaların adını döndürür. */
export async function bulguKanitlariniSil(tx: Prisma.TransactionClient, findingIds: string[]): Promise<string[]> {
    const aksiyonlar = await tx.findingAction.findMany({ where: { findingId: { in: findingIds } }, select: { id: true } });
    const where: Prisma.EvidenceWhereInput = {
        OR: [{ kaynakTuru: 'BULGU', kaynakId: { in: findingIds } }, { kaynakTuru: 'AKSIYON', kaynakId: { in: aksiyonlar.map(a => a.id) } }],
    };
    const kanitlar = await tx.evidence.findMany({ where, select: { dosyaId: true } });
    await tx.evidence.deleteMany({ where });
    return kanitlar.map(k => k.dosyaId).filter((ad): ad is string => Boolean(ad));
}

/** Kayıt silme işlemi tamamlandıktan sonra çağrılır; geri alınan işlemde dosya kaybolmaz. */
export async function kanitDosyalariniSil(adlar: string[]) {
    await Promise.all(adlar.map(ad => fs.promises.unlink(path.join(process.cwd(), 'uploads', 'evidence', path.basename(ad))).catch(() => undefined)));
}
