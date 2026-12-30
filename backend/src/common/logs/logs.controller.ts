import { BadRequestException, Body, Controller, ForbiddenException, Get, Post, Query, Req } from '@nestjs/common';
import { OturumYeterli, RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { BirimeAcik } from '../../auth/decorators/unit-access.decorator';
import { Metin, Sayi, Secenek } from '../alanlar';
import { LogCheckService } from './log-check.service';
import { yetkiliMi } from '../../auth/permission.util';
import { gizliKayitlar } from '../../audit/etik-gizlilik';
import { PrismaService } from '../prisma.service';
import { AuditLogService, KayitSorgusu } from './audit-log.service';
import { KAYIT_MODULLERI, KayitModulu, MODUL_YETKISI } from './log-catalog';

const AKTARIM_TURLERI: Record<string, string> = { audit: 'AktarimAudit', control: 'AktarimControl', risk: 'AktarimRisk', sanction: 'AktarimSanction' };

export class AktarimDto {
    @Metin('Liste adı', { zorunlu: true, enFazla: 200 }) liste: string;
    @Sayi('Kayıt sayısı', { zorunlu: true, enAz: 0, tam: true }) kayitSayisi: number;
    @Secenek('Modül', [...KAYIT_MODULLERI, 'portal']) modul?: string;
}

/** Bütün modüllerin işlem kayıtları tek uçtan verilir; her modül kendi yetkisini ister. */
@Controller('logs')
export class LogsController {
    constructor(private readonly auditLogService: AuditLogService, private readonly kontroller: LogCheckService, private readonly prisma: PrismaService) { }

    @Get()
    @RequirePermissions('AUDIT:LOG_VIEW', 'CONTROL:LOG_VIEW', 'RISK:LOG_VIEW', 'SANCTION:LOG_VIEW', 'ADMIN:LOG_VIEW')
    async getLogs(@Query('module') modul: string, @Query() sorgu: KayitSorgusu, @Req() req: any) {
        if (!KAYIT_MODULLERI.includes(modul as KayitModulu)) throw new BadRequestException('Geçersiz modül.');
        if (!yetkiliMi(req.user, MODUL_YETKISI[modul as KayitModulu])) throw new ForbiddenException('Bu modülün işlem kayıtlarını görme yetkiniz yok.');
        const etik = modul === 'audit' && yetkiliMi(req.user, 'ETHICS:VIEW_ALL');
        return this.auditLogService.getLogs(modul as KayitModulu, sorgu, [
            ...(etik ? ['ethics' as const] : []), ...(yetkiliMi(req.user, 'SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE') ? ['masak' as const] : []),
        ], etik ? await gizliKayitlar(this.prisma, req.user.id) : []);
    }

    /** Son bütünlük kontrolü; kontrol her gece kendiliğinden yapılır. */
    @Get('verify')
    @RequirePermissions('AUDIT:LOG_VIEW', 'CONTROL:LOG_VIEW', 'RISK:LOG_VIEW', 'SANCTION:LOG_VIEW', 'ADMIN:LOG_VIEW')
    sonKontrol() { return this.kontroller.sonKontrol(); }

    @Post('verify')
    @RequirePermissions('AUDIT:LOG_VIEW', 'CONTROL:LOG_VIEW', 'RISK:LOG_VIEW', 'SANCTION:LOG_VIEW', 'ADMIN:LOG_VIEW')
    kontrolEt() { return this.kontroller.kontrolEt(); }

    /** Excel dosyasını tarayıcı üretir; kimin hangi listeden kaç kayıt aldığı buraya yazılır. */
    @Post('aktarim')
    @OturumYeterli()
    @BirimeAcik()
    async aktarim(@Body() { liste, kayitSayisi, modul }: AktarimDto) {
        await this.auditLogService.createLog({ action: 'EXCEL_AKTARILDI', details: `${liste} (${kayitSayisi.toLocaleString('tr-TR')} kayıt).`, targetType: AKTARIM_TURLERI[modul ?? ''] ?? 'Aktarim' });
        return { success: true };
    }
}
