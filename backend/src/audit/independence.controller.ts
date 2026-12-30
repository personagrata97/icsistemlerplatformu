import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../common/current-user.decorator';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { belgeyiGonder } from '../common/belge/gonder';
import { BeyanKarariDto, BeyanVerDto, BeyanYiliDto } from './dto/independence.dto';
import { IndependenceService } from './independence.service';

@Controller('audit/independence')
@BeyanAranmaz()
export class IndependenceController {
    constructor(private readonly beyanlar: IndependenceService) { }

    @Get() @RequirePermissions('AUDIT:INDEPENDENCE_REVIEW')
    yilin(@Query() { yil }: BeyanYiliDto) { return this.beyanlar.yilin(yil); }

    /** Oturum sahibinin beyanları ve bu yılki durumu */
    @Get('my') @RequirePermissions('AUDIT:VIEW')
    benim(@CurrentUser() user: any) { return this.beyanlar.benim(user); }

    @Get('my/status') @RequirePermissions('AUDIT:VIEW')
    yillikDurum(@CurrentUser() user: any) { return this.beyanlar.yillikDurum(user); }

    @Post() @RequirePermissions('AUDIT:EDIT')
    ver(@CurrentUser() user: any, @Body() dto: BeyanVerDto) { return this.beyanlar.ver(user, dto); }

    @Get(':id') @RequirePermissions('AUDIT:VIEW')
    oku(@Param('id') id: string, @CurrentUser() user: any) { return this.beyanlar.oku(id, user); }

    @Get(':id/belge') @RequirePermissions('AUDIT:VIEW')
    async belge(@Param('id') id: string, @CurrentUser() user: any, @Res() res: Response) { belgeyiGonder(res, await this.beyanlar.belge(id, user)); }

    @Post(':id/karar') @RequirePermissions('AUDIT:INDEPENDENCE_REVIEW')
    karar(@Param('id') id: string, @CurrentUser() user: any, @Body() dto: BeyanKarariDto) { return this.beyanlar.karar(id, user, dto); }
}
