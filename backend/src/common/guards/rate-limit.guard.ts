import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModuleOptions } from '@nestjs/throttler';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import { cerezdekiAnahtar } from '../../auth/session.service';

const DAKIKA = 60_000;

/**
 * Bütün uçların istek sınırı. Sayaç bilgisayar ve oturum ikilisine göre tutulur; aynı adresten çalışan
 * kullanıcılar birbirinin hakkını tüketmez. Uygulama genelinde bir kez tanımlıdır, uçlar yalnızca @Throttle ile kendi sınırını yazar.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
    protected async getTracker(req: any, context?: ExecutionContext): Promise<string> {
        // Herkese açık uçta çerez doğrulanmaz; uydurma çerezle yeni sayaç açılamasın diye orada dikkate alınmaz.
        const acik = context && this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
        const kim = acik ? (typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '') : cerezdekiAnahtar(req) ?? '';
        return `${req.ip}|${kim}`;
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
