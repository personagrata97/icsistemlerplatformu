import { Body, Controller, Delete, Get, Param, Post, Put, Query, Request } from '@nestjs/common';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { EkipIzniDto, IzinDto, IZIN_YONETICISI, IzinKarariDto, IzinOnizlemeDto, IzinTalebiDto } from './izin.dto';
import { IzinService } from './izin.service';

const { AUDIT, CONTROL, RISK, SANCTION } = IZIN_YONETICISI;

/** Dört iç sistem modülünün ortak izin uçları; hangi ekibin kaydına ulaşılacağını servis belirler. */
@Controller('leaves')
@BeyanAranmaz()
export class IzinController {
    constructor(private readonly izinler: IzinService) { }

    @Post() @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:VIEW')
    talepEt(@Request() req: any, @Body() dto: IzinTalebiDto) { return this.izinler.talepEt(req.user, dto); }

    @Get('preview') @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:VIEW')
    onizle(@Request() req: any, @Query() dto: IzinOnizlemeDto) { return this.izinler.onizle(req.user, dto); }

    @Delete(':id') @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:VIEW')
    geriCek(@Request() req: any, @Param('id') id: string) { return this.izinler.geriCek(req.user, id); }

    @Get('team') @RequirePermissions(AUDIT, CONTROL, RISK, SANCTION)
    ekip(@Request() req: any, @Query() { modul }: EkipIzniDto) { return this.izinler.ekibinIzinleri(req.user, modul); }

    @Get('team/:userId') @RequirePermissions(AUDIT, CONTROL, RISK, SANCTION)
    kisinin(@Request() req: any, @Param('userId') userId: string) { return this.izinler.kisininIzinleri(req.user, userId); }

    @Post('team/:userId') @RequirePermissions(AUDIT, CONTROL, RISK, SANCTION)
    ekle(@Request() req: any, @Param('userId') userId: string, @Body() dto: IzinDto) { return this.izinler.yoneticiEkle(req.user, userId, dto); }

    @Put('team/:id') @RequirePermissions(AUDIT, CONTROL, RISK, SANCTION)
    duzenle(@Request() req: any, @Param('id') id: string, @Body() dto: IzinDto) { return this.izinler.yoneticiDuzenle(req.user, id, dto); }

    @Get('team/:id/impact') @RequirePermissions(AUDIT, CONTROL, RISK, SANCTION)
    etkisi(@Request() req: any, @Param('id') id: string) { return this.izinler.etkisi(req.user, id); }

    @Put('team/:id/decision') @RequirePermissions(AUDIT, CONTROL, RISK, SANCTION)
    karar(@Request() req: any, @Param('id') id: string, @Body() dto: IzinKarariDto) { return this.izinler.kararVer(req.user, id, dto); }
}
