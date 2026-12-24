import { Body, Controller, Get, Param, Post, Put, Query, Request } from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { EkipDurumuDto, EkipTakvimiDto, EkipUyesiDto, YeniEkipUyesiDto, YetkinlikDegerlendirmesiDto } from './ekip.dto';
import { EkipService } from './ekip.service';

@Controller('risk/team')
export class RiskEkibiController {
    constructor(private readonly ekip: EkipService) { }

    @Get() @RequirePermissions('RISK:VIEW')
    liste() { return this.ekip.liste('RISK'); }

    @Post() @RequirePermissions('RISK:STAFF_MANAGE')
    ekle(@Body() dto: YeniEkipUyesiDto, @Request() req: any) { return this.ekip.ekle('RISK', dto, req.user.id); }

    @Put(':id') @RequirePermissions('RISK:STAFF_MANAGE')
    guncelle(@Param('id') id: string, @Body() dto: EkipUyesiDto) { return this.ekip.guncelle('RISK', id, dto); }

    @Put(':id/status') @RequirePermissions('RISK:STAFF_MANAGE')
    durum(@Param('id') id: string, @Body() dto: EkipDurumuDto, @Request() req: any) { return this.ekip.durumDegistir('RISK', id, dto.aktif, req.user.id); }
}

@Controller('control/team')
export class KontrolEkibiController {
    constructor(private readonly ekip: EkipService) { }

    @Get() @RequirePermissions('CONTROL:VIEW')
    liste() { return this.ekip.liste('CONTROL'); }

    @Post() @RequirePermissions('CONTROL:STAFF_MANAGE')
    ekle(@Body() dto: YeniEkipUyesiDto, @Request() req: any) { return this.ekip.ekle('CONTROL', dto, req.user.id); }

    @Put(':id') @RequirePermissions('CONTROL:STAFF_MANAGE')
    guncelle(@Param('id') id: string, @Body() dto: EkipUyesiDto) { return this.ekip.guncelle('CONTROL', id, dto); }

    @Put(':id/status') @RequirePermissions('CONTROL:STAFF_MANAGE')
    durum(@Param('id') id: string, @Body() dto: EkipDurumuDto, @Request() req: any) { return this.ekip.durumDegistir('CONTROL', id, dto.aktif, req.user.id); }

    @Get('calendar') @RequirePermissions('CONTROL:VIEW')
    takvim(@Query() donem: EkipTakvimiDto, @Request() req: any) { return this.ekip.takvim('CONTROL', donem, req.user); }

    @Get('skills') @RequirePermissions('CONTROL:VIEW')
    yetkinlikler(@Request() req: any) { return this.ekip.yetkinlikler('CONTROL', req.user); }

    @Get(':id/skills') @RequirePermissions('CONTROL:VIEW')
    gecmis(@Param('id') id: string, @Request() req: any) { return this.ekip.yetkinlikGecmisi('CONTROL', id, req.user); }

    @Put(':id/skills') @RequirePermissions('CONTROL:STAFF_MANAGE')
    degerlendir(@Param('id') id: string, @Body() dto: YetkinlikDegerlendirmesiDto, @Request() req: any) { return this.ekip.yetkinlikDegerlendir('CONTROL', id, dto, req.user); }
}

/** Denetim ekibinin kayıtları AuditStaffService'tedir; yetkinlik değerlendirmesi iki modülde ortaktır. */
@Controller('audit/team')
export class DenetimEkibiController {
    constructor(private readonly ekip: EkipService) { }

    @Get('calendar') @RequirePermissions('AUDIT:VIEW')
    takvim(@Query() donem: EkipTakvimiDto, @Request() req: any) { return this.ekip.takvim('AUDIT', donem, req.user); }

    @Get('skills') @RequirePermissions('AUDIT:VIEW')
    yetkinlikler(@Request() req: any) { return this.ekip.yetkinlikler('AUDIT', req.user); }

    @Get(':id/skills') @RequirePermissions('AUDIT:VIEW')
    gecmis(@Param('id') id: string, @Request() req: any) { return this.ekip.yetkinlikGecmisi('AUDIT', id, req.user); }

    @Put(':id/skills') @RequirePermissions('AUDIT:STAFF_MANAGE')
    degerlendir(@Param('id') id: string, @Body() dto: YetkinlikDegerlendirmesiDto, @Request() req: any) { return this.ekip.yetkinlikDegerlendir('AUDIT', id, dto, req.user); }
}
