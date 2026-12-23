import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModuleOptions } from '@nestjs/throttler';

const DAKIKA = 60_000;

/** Jetondaki kullanıcı kimliği. Yalnızca sayaç ayırmak için okunur; jetonu JwtAuthGuard doğrular. */
function jetonSahibi(req: any): string | null {
    const jeton = /^Bearer [^.]+\.([^.]+)\./.exec(req.headers?.authorization || '')?.[1];
    if (!jeton) return null;
    try {
        const { sub } = JSON.parse(Buffer.from(jeton, 'base64url').toString('utf8'));
        return typeof sub === 'string' ? sub : null;
    } catch {
        return null;
    }
}

/**
 * Bütün uçların istek sınırı. Sayaç bilgisayar ve kullanıcı ikilisine göre tutulur;
 * aynı sunucu üzerinden çalışan kullanıcılar birbirinin hakkını tüketmez.
 * Uygulama genelinde bir kez tanımlıdır, uçlar yalnızca @Throttle ile kendi sınırını yazar.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
    protected async getTracker(req: any): Promise<string> {
        const kullanici = jetonSahibi(req) ?? (typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '');
        return `${req.ip}|${kullanici}`;
    }
}

export const ISTEK_SINIRLARI: ThrottlerModuleOptions = [
    { name: 'default', ttl: DAKIKA, limit: 180 },
    // Bir bilgisayardan çok sayıda farklı kullanıcı adının denenmesini durdurur.
    {
        name: 'giris',
        ttl: DAKIKA,
        limit: 30,
        skipIf: ctx => ctx.getClass().name !== 'AuthController' || ctx.getHandler().name !== 'login',
        getTracker: (req: any) => req.ip,
    },
];
