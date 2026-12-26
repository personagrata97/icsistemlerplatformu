import type { Prisma, PrismaClient } from '@prisma/client';
import { etkinYetkili } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';
import { ozelligi } from '../common/listeler/listeler';

type Db = Pick<PrismaClient, 'orgUnit' | 'user'>;
export interface OrgBirimi { id: string; name: string; type: string; parentId: string | null; moduller: string }
/** `birim` organizasyon yapısındaki yeri, `makam` onaylayacak yöneticinin makamı (Genel Müdür gibi) */
export interface OnayMakami { birim: string; makam: string; kisiler: { id: string; ad: string; unvan: string | null; vekil: boolean }[] }

const MAKAM_EKLERI: [RegExp, string][] = [[/Yardımcılığı$/, 'Yardımcısı'], [/Müdürlüğü$/, 'Müdürü'], [/Direktörlüğü$/, 'Direktörü'], [/Başkanlığı$/, 'Başkanı'], [/Koordinatörlüğü$/, 'Koordinatörü']];
/** Birimin başındaki yöneticinin makamı. Kurul, karar veren makamın kendisidir. */
export function makamAdi({ name, type }: { name: string; type: string }): string {
    const tur = ozelligi('BIRIM_TURU', type);
    if (tur === 'GM') return 'Genel Müdür';
    if (tur === 'KURUL') return name;
    const ek = MAKAM_EKLERI.find(([kalip]) => kalip.test(name));
    if (ek) return name.replace(...ek);
    if (tur === 'GMY') return /GMY$/.test(name) ? name : `${name} Genel Müdür Yardımcısı`;
    return `${name} Yöneticisi`;
}
/** İmzanın yanında yazan makam. Vekil kendi adına değil, vekili olduğu makam için imzalar. */
export const imzaMakami = ({ birim, makam, kisiler }: OnayMakami, kisiId: string) => (makam !== birim && kisiler.find(k => k.id === kisiId)?.vekil ? `${makam} Vekili` : makam);

/** Birimden başlayıp en üste kadar giden birimler */
export function ustZinciri(birimler: OrgBirimi[], ad: string): OrgBirimi[] {
    const kimlik = new Map(birimler.map(b => [b.id, b])), zincir: OrgBirimi[] = [];
    for (let b = birimler.find(x => x.name === ad); b && !zincir.includes(b); b = b.parentId ? kimlik.get(b.parentId) : undefined) zincir.push(b);
    return zincir;
}

/**
 * Riski kabul edebilecek yöneticilerin birimleri, aşağıdan yukarıya: birimin bağlı olduğu Genel Müdür Yardımcılığı ve Genel Müdürlük.
 * İç sistemler Kurula bağlı çalıştığı için onların talebini Kurul onaylar.
 */
export function onayBirimleri(birimler: OrgBirimi[], ad: string): string[] {
    const [kendi, ...ust] = ustZinciri(birimler, ad), bul = (tur: string) => ust.find(b => ozelligi('BIRIM_TURU', b.type) === tur);
    if (!kendi || !ust.length) return [];
    const enUst = bul('KURUL') ?? ust[ust.length - 1];
    if ([kendi, ...ust].some(b => b.moduller)) return [enUst.name];
    const yonetim = [bul('GMY'), bul('GM')].filter((b): b is OrgBirimi => !!b);
    return (yonetim.length ? yonetim : [enUst]).map(b => b.name);
}

/** Birim ya da bağlı olduğu bir birim Risk Yönetiminin birimiyse Risk Yönetimi bu talebe görüş vermez. */
export const riskBirimiMi = (birimler: OrgBirimi[], ad: string): boolean => ustZinciri(birimler, ad).some(b => b.moduller.split(',').includes('risk'));

export const orgBirimleri = (db: Pick<Db, 'orgUnit'>): Promise<OrgBirimi[]> => db.orgUnit.findMany({ where: { isActive: true }, select: { id: true, name: true, type: true, parentId: true, moduller: true } });

const kartinda = (birim: string): Prisma.UserWhereInput[] => [{ sorumluBirimler: { some: { name: birim, isActive: true } } }, { vekilBirimler: { some: { name: birim, isActive: true } } }];
/** Makamın sorumlusu ve vekili. Hesabı kapalı ya da portala giremeyen kişi ile talebi açan birimin kendi çalışanı sayılmaz. */
export async function makaminKisileri(db: Db, makam: string, talepBirimi: string, yetki: YetkiKodu): Promise<OnayMakami> {
    const [tanim, kisiler] = await Promise.all([db.orgUnit.findUnique({ where: { name: makam }, select: { name: true, type: true, sorumluId: true } }), db.user.findMany({
        where: { AND: [etkinYetkili(yetki), { OR: kartinda(makam) }], NOT: { OR: [{ department: talepBirimi }, ...kartinda(talepBirimi)] } }, select: { id: true, displayName: true, title: true },
    })]);
    return { birim: makam, makam: tanim ? makamAdi(tanim) : makam, kisiler: kisiler.map(k => ({ id: k.id, ad: k.displayName, unvan: k.title, vekil: k.id !== tanim?.sorumluId })) };
}

/**
 * Onay sırası. Boş makam atlanır, onayı bir üstü verir. İki kademe istenirse Genel Müdür Yardımcısından sonra Genel Müdür de onaylar.
 * En üst makam boşken iki kademe istenirse onay aşağıda bitmez: sıra boş döner, `eksik` tanımlanması gereken makamları verir.
 */
export async function onaySirasi(db: Db, birimler: OrgBirimi[], birim: string, yetki: YetkiKodu, ikiKademe: boolean): Promise<{ sira: OnayMakami[]; eksik: OnayMakami[] }> {
    const makamlar = await Promise.all(onayBirimleri(birimler, birim).map(m => makaminKisileri(db, m, birim, yetki))), dolu = makamlar.filter(m => m.kisiler.length);
    if (!dolu.length || (ikiKademe && !makamlar[makamlar.length - 1].kisiler.length)) return { sira: [], eksik: makamlar.filter(m => !m.kisiler.length) };
    return { sira: kademeler(dolu, ikiKademe), eksik: [] };
}

function kademeler(dolu: OnayMakami[], ikiKademe: boolean): OnayMakami[] {
    if (!ikiKademe || dolu.length < 2) return dolu.slice(0, 1);
    // Genel Müdür iki makamın da sorumlusuysa tek onay yeter.
    return dolu[1].kisiler.every(k => dolu[0].kisiler.some(x => x.id === k.id)) ? dolu.slice(1) : dolu;
}
