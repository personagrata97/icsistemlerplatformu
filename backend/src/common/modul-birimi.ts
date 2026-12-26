import type { PrismaService } from './prisma.service';

export const MODUL_ADI = { audit: 'Teftiş Kurulu', control: 'İç Kontrol ve Uyum', risk: 'Risk Yönetimi', sanction: 'MASAK Uyum' };
export type ModulKodu = keyof typeof MODUL_ADI;

/** Modülün işini yürüten birim; Organizasyon Yapısı ekranında seçilir. Seçilmediyse null döner. */
export async function modulBirimi(prisma: PrismaService, modul: ModulKodu): Promise<string | null> {
    return (await prisma.orgUnit.findFirst({ where: { moduller: { contains: modul }, isActive: true }, select: { name: true } }))?.name ?? null;
}

/** Belgelerde yazan birim adı; birim seçilmediyse modülün adı */
export const belgedekiBirim = async (prisma: PrismaService, modul: ModulKodu): Promise<string> => (await modulBirimi(prisma, modul)) ?? MODUL_ADI[modul];
