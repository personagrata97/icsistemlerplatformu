import { SetMetadata } from '@nestjs/common';
import { YetkiKodu } from '../permission-catalog';

export const PERMISSIONS_KEY = 'permissions';
export const OTURUM_YETERLI_KEY = 'oturumYeterli';

/** Ucu kullanabilmek için sayılan yetkilerden biri gerekir. Örnek: @RequirePermissions('AUDIT:VIEW') */
export const RequirePermissions = (...yetkiler: [YetkiKodu, ...YetkiKodu[]]) => SetMetadata(PERMISSIONS_KEY, yetkiler);

/** Yetki aramadan oturum açmış herkese açık uç (kendi profili, bildirimleri, ortak tanım listeleri). */
export const OturumYeterli = () => SetMetadata(OTURUM_YETERLI_KEY, true);
