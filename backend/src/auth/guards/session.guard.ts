import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { baglamaKullaniciEkle } from '../../common/request-context';
import { GECICI_SIFREYLE_KEY } from '../decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { cerezdekiAnahtar, SessionService } from '../session.service';

const YAZMAYAN = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Uygulama genelinde bir kez tanımlıdır; herkese açık olmayan her uçta oturumu doğrular. */
@Injectable()
export class SessionGuard implements CanActivate {
    constructor(private reflector: Reflector, private oturumlar: SessionService) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) return true;
        const req = context.switchToHttp().getRequest();
        const user = await this.oturumlar.dogrula(cerezdekiAnahtar(req), req.headers['x-arka-plan'] === '1');

        // Çerezi tarayıcı kendiliğinden ekler. Bu başlığı ise başka bir siteden gönderilen istek taşıyamaz.
        if (!YAZMAYAN.has(req.method) && req.headers['x-requested-with'] !== 'pharos') {
            throw new ForbiddenException('İstek doğrulanamadı. Sayfayı yenileyip yeniden deneyin.');
        }
        if (user.sifreDegismeli && !this.reflector.getAllAndOverride<boolean>(GECICI_SIFREYLE_KEY, [context.getHandler(), context.getClass()])) {
            throw new ForbiddenException('Devam etmek için önce şifrenizi değiştirin.');
        }
        req.user = { ...user, ipAddress: req.ip };
        // İşlem kayıtları yapan kişiyi istek bağlamından alır.
        baglamaKullaniciEkle(user);
        return true;
    }
}
