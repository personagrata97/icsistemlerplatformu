import { Body, Controller, Delete, Get, Param, Post, Put, Query, Request } from '@nestjs/common';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { EFOR_YONETICISI, EforDto, EforKarariDto, EforSecimiDto, EforSorgusu, YeniEforDto } from './efor.dto';
import { EforService } from './efor.service';

const { AUDIT, CONTROL } = EFOR_YONETICISI;

/** Teftiş ve İç Kontrol'ün ortak efor uçları; kimin kaydına ulaşılacağını servis belirler. */
@Controller('timesheets')
@BeyanAranmaz()
export class EforController {
    constructor(private readonly efor: EforService) { }

    @Get() @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW')
    benim(@Request() req: any, @Query() { modul }: EforSorgusu) { return this.efor.benim(req.user, modul); }

    @Get('team') @RequirePermissions(AUDIT, CONTROL)
    ekibin(@Request() req: any, @Query() { modul, ay }: EforSorgusu) { return this.efor.ekibin(req.user, modul, ay); }

    @Get('audit/:auditId') @RequirePermissions('AUDIT:VIEW')
    denetimin(@Request() req: any, @Param('auditId') auditId: string) { return this.efor.denetimin(req.user, auditId); }

    @Post() @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW')
    ekle(@Request() req: any, @Body() dto: YeniEforDto) { return this.efor.ekle(req.user, dto); }

    @Post('submit') @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW')
    onayaGonder(@Request() req: any, @Body() { kayitlar }: EforSecimiDto) { return this.efor.onayaGonder(req.user, kayitlar); }

    @Put('team/decision') @RequirePermissions(AUDIT, CONTROL)
    karar(@Request() req: any, @Body() dto: EforKarariDto) { return this.efor.kararVer(req.user, dto); }

    @Put(':id') @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW')
    duzenle(@Request() req: any, @Param('id') id: string, @Body() dto: EforDto) { return this.efor.duzenle(req.user, id, dto); }

    @Delete(':id') @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW')
    sil(@Request() req: any, @Param('id') id: string) { return this.efor.sil(req.user, id); }
}
