import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** İsteği yapan oturumdaki kullanıcı */
export const CurrentUser = createParamDecorator((_: unknown, baglam: ExecutionContext) => baglam.switchToHttp().getRequest().user);
