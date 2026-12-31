import { BIRIM_ORTAK_MODULLERI, ortakTur, type KayitModulu } from './log-catalog';

const EKIP_ALANLARI = ['AUDIT', 'CONTROL', 'RISK', 'SANCTION'];

/** Bilgi bankası belgesinin bölümü. Mevzuat ve diğer birimlerin belgeleri bütün modüllerindir. */
const BELGE_MODULU: [RegExp, KayitModulu][] = [[/^(TEFTIS_KURULU|TEMPLATES)$/, 'audit'], [/^IC_KONTROL/, 'control'], [/^RISK_/, 'risk'], [/^MASAK_/, 'sanction']];

/**
 * Birden çok modülün kullandığı bir kaydın hangi modüllerin işlem kayıtlarında görüneceği. Belge bölümünün,
 * personel kaydı ise kişinin ekibinin modülüne yazılır. Bulunamazsa null döner, kayıt yalnız Ayarlar'da görünür.
 */
export async function kaydinModulleri(db: any, tur: string, kimlik?: string | null, kayit?: any): Promise<string | null> {
    if (!ortakTur(tur)) return null;
    const k = tur === 'Staff' ? { userId: kimlik } : kayit ?? (kimlik ? await db[tur.charAt(0).toLowerCase() + tur.slice(1)].findUnique({ where: { id: kimlik } }) : null);
    if (!k) return null;
    if (k.category && tur === 'AiDocument') return BELGE_MODULU.find(([b]) => b.test(k.category))?.[1] ?? BIRIM_ORTAK_MODULLERI.join(',');
    if (k.modul) return String(k.modul).toLowerCase();
    if (!k.userId) return null;
    const yetkiler = await db.permission.findMany({
        where: { module: { in: EKIP_ALANLARI }, action: { not: 'UNIT_RESPOND' }, roles: { some: { role: { isDeleted: false, users: { some: { userId: k.userId } } } } } }, distinct: ['module'], select: { module: true },
    });
    return yetkiler.map((y: { module: string }) => y.module.toLowerCase()).sort().join(',') || null;
}
