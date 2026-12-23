import { CallHandler, ExecutionContext, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuditLogService } from '../logs/audit-log.service';
import { kayitTuruAdi } from '../logs/log-catalog';

const GORUNTULEME_KAYDI = 'goruntulemeKaydi';

/** Uçtan dönen hassas kaydı kimin görüntülediği işlem kayıtlarına yazılır. */
export const GoruntulemeKaydi = (kayitTuru: string) => SetMetadata(GORUNTULEME_KAYDI, kayitTuru);

@Injectable()
export class AccessLogInterceptor implements NestInterceptor {
    constructor(private readonly reflector: Reflector, private readonly auditLogService: AuditLogService) { }

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const targetType = this.reflector.get<string>(GORUNTULEME_KAYDI, context.getHandler());
        if (!targetType) return next.handle();
        const { params } = context.switchToHttp().getRequest();
        const targetId = params?.id ?? null;
        return next.handle().pipe(tap(() => {
            // Yanıt kaydın yazılmasını beklemez; createLog hata fırlatmaz.
            void this.auditLogService.createLog({
                action: 'VIEW',
                details: targetId ? `${kayitTuruAdi(targetType)} görüntülendi.` : `${kayitTuruAdi(targetType)} listesi görüntülendi.`,
                targetType,
                targetId,
            });
        }));
    }
}
