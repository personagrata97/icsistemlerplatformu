import { HAZIR_ROLLER } from '../src/auth/permission-catalog';

/** Hazır rolün yetkilerini taşıyan test kullanıcısı; jwt.strategy'nin oluşturduğu biçimle aynıdır. */
export function rolKullanicisi(rolKodu: string, ek: Record<string, unknown> = {}) {
    const rol = HAZIR_ROLLER.find(r => r.kod === rolKodu);
    if (!rol) throw new Error(`Hazır rol bulunamadı: ${rolKodu}`);
    return {
        id: `${rolKodu}-kullanicisi`, username: rolKodu.toLowerCase(), roles: [rolKodu],
        permissions: rol.yetkiler.map(k => { const [module, action] = k.split(':'); return { module, action, scope: rol.kapsam as string }; }),
        ...ek,
    };
}
