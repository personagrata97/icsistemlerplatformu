import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { baglamaKullaniciEkle } from '../../common/request-context';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
    constructor(private reflector: Reflector) {
        super();
    }

    canActivate(context: ExecutionContext) {
        const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (isPublic) {
            return true;
        }
        return super.canActivate(context);
    }

    /** Oturumu doğrulanan kullanıcı istek bağlamına eklenir; işlem kayıtları yapan kişiyi buradan alır. */
    handleRequest<T = any>(err: any, user: any, info: any, context: ExecutionContext): T {
        const dogrulanan = super.handleRequest<T>(err, user, info, context);
        baglamaKullaniciEkle(dogrulanan as any);
        return dogrulanan;
    }
}
