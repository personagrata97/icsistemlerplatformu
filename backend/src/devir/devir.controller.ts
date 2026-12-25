import { Body, Controller, Get, Param, Post, Request } from '@nestjs/common';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { ekipModulu } from '../ekip/ekip.service';
import { IZIN_YONETICISI } from '../ekip/izin.dto';
import { DevirDto } from './devir.dto';
import { DevirService } from './devir.service';

const YONETICILER = [IZIN_YONETICISI.AUDIT, IZIN_YONETICISI.CONTROL, IZIN_YONETICISI.RISK, IZIN_YONETICISI.SANCTION] as const;

/** Modül yöneticisi, ekibinden ya da birimlerden birinin kendi modülündeki açık işlerini devreder. */
@Controller('devir/:modul/:kisiId')
@BeyanAranmaz()
export class DevirController {
    constructor(private readonly devir: DevirService) { }

    @Get() @RequirePermissions(...YONETICILER)
    oku(@Param('modul') m: string, @Param('kisiId') id: string, @Request() { user }: any) { return this.devir.oku(ekipModulu(user, m, true), id, user); }

    @Post() @RequirePermissions(...YONETICILER)
    devret(@Param('modul') m: string, @Param('kisiId') id: string, @Body() dto: DevirDto, @Request() { user }: any) { return this.devir.devret(ekipModulu(user, m, true), id, dto, user); }
}
