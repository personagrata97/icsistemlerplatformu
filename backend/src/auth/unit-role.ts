/** Birim kullanıcısı rolleri. Bu kullanıcılar iç sistemler personeli değildir. */
export const BIRIM_ROLLERI = ['AUDIT_UNIT', 'BIRIM_KULLANICISI', 'AUDIT_VIEWER', 'AUDITEE', 'UNIT_USER', 'UNIT_MANAGER'];

/** Rol kodları; jeton (metin) ve veritabanı (nesne) biçimlerini birlikte okur. */
export function rolKodlari(user: any): string[] {
    if (!Array.isArray(user?.roles)) return [];
    return user.roles.map((r: any) => (typeof r === 'string' ? r : r?.code || r?.role?.code)).filter(Boolean);
}

/** Yalnızca birim rolü olan kullanıcı; başka herhangi bir rol onu personel yapar. */
export function yalnizBirimMi(user: any): boolean {
    const roller = rolKodlari(user);
    return roller.length > 0 && roller.every(r => BIRIM_ROLLERI.includes(r));
}
