import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OTURUM_YETERLI_KEY, PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { BIRIME_ACIK_KEY } from '../decorators/unit-access.decorator';
import { YetkiKodu, yetkiAdi } from '../permission-catalog';
import { yalnizBirimMi, yetkiliMi } from '../permission.util';

/**
 * Uçların yetki denetimi. Hiçbir rol bu denetimin dışında değildir; ne açık, ne oturumla kullanılabilir,
 * ne de yetki tanımlı olan uç kapalı sayılır.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const oku = <T>(anahtar: string) => this.reflector.getAllAndOverride<T>(anahtar, [context.getHandler(), context.getClass()]);
        if (oku<boolean>(IS_PUBLIC_KEY)) return true;

        const { user } = context.switchToHttp().getRequest();
        if (!user) throw new ForbiddenException('Bu işlem için oturum açmanız gerekir.');

        if (yalnizBirimMi(user) && !oku<boolean>(BIRIME_ACIK_KEY)) {
            throw new ForbiddenException('Bu işlem birim kullanıcılarına kapalıdır.');
        }

        // Uca en yakın kural geçerlidir: uçtaki işaret, sınıfa konan yetkinin önüne geçer.
        const yer = [context.getHandler(), context.getClass()].find(h => this.reflector.get(PERMISSIONS_KEY, h) || this.reflector.get(OTURUM_YETERLI_KEY, h));
        const gereken = yer && this.reflector.get<YetkiKodu[]>(PERMISSIONS_KEY, yer);
        if (!gereken?.length) {
            if (yer) return true;
            throw new ForbiddenException('Bu işlem için yetkiniz yok.');
        }
        if (!yetkiliMi(user, ...gereken)) {
            throw new ForbiddenException(`Bu işlem için "${yetkiAdi(gereken[0])}" yetkisi gerekiyor. Sistem yöneticinize başvurun.`);
        }
        return true;
    }
}
