import { BadRequestException, Controller, ForbiddenException, Get, Query, Req } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { yetkiliMi } from '../../auth/permission.util';
import { AuditLogService, KayitSorgusu } from './audit-log.service';
import { KAYIT_MODULLERI, KayitModulu, MODUL_YETKISI } from './log-catalog';

/** Bütün modüllerin işlem kayıtları tek uçtan verilir; her modül kendi yetkisini ister. */
@Controller('logs')
export class LogsController {
    constructor(private readonly auditLogService: AuditLogService) { }

    @Get()
    @RequirePermissions('AUDIT:LOG_VIEW', 'CONTROL:LOG_VIEW', 'RISK:LOG_VIEW', 'SANCTION:LOG_VIEW', 'ADMIN:LOG_VIEW')
    getLogs(@Query('module') modul: string, @Query() sorgu: KayitSorgusu, @Req() req: any) {
        if (!KAYIT_MODULLERI.includes(modul as KayitModulu)) throw new BadRequestException('Geçersiz modül.');
        if (!yetkiliMi(req.user, MODUL_YETKISI[modul as KayitModulu])) throw new ForbiddenException('Bu modülün işlem kayıtlarını görme yetkiniz yok.');
        return this.auditLogService.getLogs(modul as KayitModulu, sorgu, yetkiliMi(req.user, 'ETHICS:VIEW_ALL'));
    }

    @Get('verify')
    @RequirePermissions('AUDIT:LOG_VIEW', 'CONTROL:LOG_VIEW', 'RISK:LOG_VIEW', 'SANCTION:LOG_VIEW', 'ADMIN:LOG_VIEW')
    verify() {
        return this.auditLogService.verifyLogIntegrity();
    }
}
