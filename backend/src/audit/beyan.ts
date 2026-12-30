import type { Prisma, PrismaClient } from '@prisma/client';
import { ilgiliBirimler, sade } from './bagimsizlik';

export const BEYAN = { GECERLI: 'Geçerli', ONAYDA: 'Onay Bekliyor', INCELEMEDE: 'İnceleme Bekliyor', GOREV_ALAMAZ: 'Görev Alamaz', YENILENDI: 'Yenilendi' } as const;
export const BEYAN_TURU = { YILLIK: 'Yıllık', DENETIM: 'Denetim' } as const;

/** Yönetici karar verene kadar ve görev alamaz kararından sonra kişi o birimin ya da denetimin kayıtlarını göremez. */
export const KAPATAN_BEYAN: string[] = [BEYAN.INCELEMEDE, BEYAN.GOREV_ALAMAZ];
/** Yöneticinin kararını bekleyen beyan */
export const BEKLEYEN_BEYAN: string[] = [BEYAN.ONAYDA, BEYAN.INCELEMEDE];

export interface BeyanBirimi { id: string; ad: string }
export const beyanBirimleri = (metin?: string | null): BeyanBirimi[] => (metin ? JSON.parse(metin) : []);

type Db = Pick<PrismaClient, 'independenceDeclaration' | 'orgUnit'>;
const YILLIK: Prisma.IndependenceDeclarationWhereInput = { auditId: null, status: { not: BEYAN.YENILENDI } };

/** Kişilerin son yıllık beyanları. Yeni yılın beyanı verilene kadar önceki yılın kararı geçerlidir. */
export async function sonBeyanlar(db: Db, kisiler: string[]) {
    const beyanlar = await db.independenceDeclaration.findMany({
        where: { ...YILLIK, userId: { in: kisiler } }, orderBy: [{ year: 'desc' }, { created_at: 'desc' }],
        select: { id: true, userId: true, year: true, status: true, birimler: true, conflictDetails: true, hasConflict: true },
    });
    const son = new Map<string, (typeof beyanlar)[number]>();
    for (const b of beyanlar) if (!son.has(b.userId)) son.set(b.userId, b);
    return son;
}

/** Kişi → çıkar çatışması nedeniyle göremediği birimler. Bildirilen birimle birlikte altındaki ve bağlı olduğu birimler de sayılır. */
export async function kapaliBirimler(db: Db, kisiler: string[]): Promise<Map<string, string[]>> {
    const sonuc = new Map<string, string[]>();
    const kapatanlar = [...(await sonBeyanlar(db, kisiler)).values()].filter(b => KAPATAN_BEYAN.includes(b.status) && beyanBirimleri(b.birimler).length);
    if (!kapatanlar.length) return sonuc;
    const sema = await db.orgUnit.findMany({ select: { id: true, name: true, parentId: true } });
    for (const b of kapatanlar) {
        const ilgili = new Set<string>();
        // Adı değişen birim kimliğinden bulunur, silinen birim beyandaki adıyla kalır.
        for (const { id, ad } of beyanBirimleri(b.birimler)) for (const x of ilgiliBirimler(sema.find(s => s.id === id)?.name ?? ad, sema)) ilgili.add(x);
        sonuc.set(b.userId, [...new Set([...sema.map(s => s.name).filter(ad => ilgili.has(sade(ad))), ...beyanBirimleri(b.birimler).map(x => x.ad)])]);
    }
    return sonuc;
}
