import { gizliAnahtar } from '../common/secret-keys';

/** Değerler kullanıldıkları anda okunur; ortam dosyası bu dosyadan sonra yüklenebilir. */
export const jwtConstants = {
    get secret() { return gizliAnahtar('JWT_SECRET'); },
    get accessTokenExpiration() { return process.env.JWT_ACCESS_EXPIRATION || '15m'; },
    get refreshTokenExpiration() { return process.env.JWT_REFRESH_EXPIRATION || '7d'; },
};
