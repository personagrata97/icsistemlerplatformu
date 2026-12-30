import { Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { TALEP_DOSYASI } from './yazisma/belge-talebi';

/** Kalıcı silinen bulguların, veritabanı ilişkisi olmayan kanıt kayıtlarını siler; silinecek dosyaların adını döndürür. */
export async function bulguKanitlariniSil(tx: Prisma.TransactionClient, findingIds: string[]): Promise<string[]> {
    return kanitlariSil(tx, findingIds, []);
}

/** Kalıcı silinen denetimlerin bulgu, aksiyon ve test adımı kanıtlarını, birimlerin gönderdiği belgeleri siler. Denetime eklenen e-postaların kaydı denetimle birlikte silinir, dosyaları buradan döner. */
export async function denetimKanitlariniSil(tx: Prisma.TransactionClient, auditIds: string[]): Promise<string[]> {
    const [bulgular, adimlar, epostalar, talepler] = [
        await tx.finding.findMany({ where: { auditId: { in: auditIds } }, select: { id: true } }),
        await tx.auditTest.findMany({ where: { program: { auditId: { in: auditIds } } }, select: { id: true } }),
        await tx.denetimEpostasi.findMany({ where: { auditId: { in: auditIds } }, select: { dosya: true } }),
        await tx.belgeTalebi.findMany({ where: { auditId: { in: auditIds } }, select: { id: true } }),
    ];
    return [...await kanitlariSil(tx, bulgular.map(b => b.id), adimlar.map(a => a.id), talepler.map(t => t.id)), ...epostalar.map(e => e.dosya)];
}

async function kanitlariSil(tx: Prisma.TransactionClient, findingIds: string[], adimIds: string[], talepIds: string[] = []): Promise<string[]> {
    const aksiyonlar = await tx.findingAction.findMany({ where: { findingId: { in: findingIds } }, select: { id: true } });
    const where: Prisma.EvidenceWhereInput = {
        OR: [
            { kaynakTuru: 'BULGU', kaynakId: { in: findingIds } }, { kaynakTuru: 'AKSIYON', kaynakId: { in: aksiyonlar.map(a => a.id) } },
            { kaynakTuru: 'PROGRAM_ADIMI', kaynakId: { in: adimIds } }, { kaynakTuru: TALEP_DOSYASI, kaynakId: { in: talepIds } },
        ],
    };
    const kanitlar = await tx.evidence.findMany({ where, select: { dosyaId: true } });
    await tx.evidence.deleteMany({ where });
    return kanitlar.map(k => k.dosyaId).filter((ad): ad is string => Boolean(ad));
}

/** Kalıcı silinen çalışma kâğıtlarının bütün sürümlerini siler; silinecek dosyaların yolunu döndürür. */
export async function kagitlariSil(tx: Prisma.TransactionClient, where: Prisma.AuditWorkpaperWhereInput): Promise<string[]> {
    const kagitlar = await tx.auditWorkpaper.findMany({ where, select: { id: true, auditId: true, fileUrl: true, history: { select: { fileUrl: true } } } });
    await tx.auditWorkpaper.deleteMany({ where: { id: { in: kagitlar.map(k => k.id) } } });
    return kagitlar.flatMap(k => [k, ...k.history].map(({ fileUrl }) => path.join('workpapers', path.basename(k.auditId), path.basename(fileUrl))));
}
export async function kagitDosyalariniSil(yollar: string[]) {
    await Promise.all(yollar.map(yol => fs.promises.unlink(path.join(process.cwd(), 'uploads', yol)).catch(() => undefined)));
}

/** Kayıt silme işlemi tamamlandıktan sonra çağrılır; geri alınan işlemde dosya kaybolmaz. */
export async function kanitDosyalariniSil(adlar: string[]) {
    await Promise.all(adlar.map(ad => fs.promises.unlink(path.join(process.cwd(), 'uploads', 'evidence', path.basename(ad))).catch(() => undefined)));
}
