import { Body, Controller, Get, Param, Post, Put, Query, Request } from '@nestjs/common';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { BeyanGuncelleDto, BeyanInceleDto, BeyanOlusturDto, BeyanYiliDto } from './dto/independence.dto';
import { IndependenceService } from './independence.service';

@Controller('audit/independence')
@BeyanAranmaz()
export class IndependenceController {
    constructor(private readonly beyanlar: IndependenceService) { }

    @Get() @RequirePermissions('AUDIT:INDEPENDENCE_REVIEW')
    yilin(@Query() { yil }: BeyanYiliDto) { return this.beyanlar.yilin(yil); }

    /** Oturum sahibinin yıllık beyan durumu */
    @Get('my/status') @RequirePermissions('AUDIT:VIEW')
    yillikDurum(@Request() req: any) { return this.beyanlar.yillikDurum(req.user); }

    @Post() @RequirePermissions('AUDIT:EDIT')
    create(@Request() req: any, @Body() dto: BeyanOlusturDto) { return this.beyanlar.create(req.user, dto); }

    @Put(':id') @RequirePermissions('AUDIT:EDIT')
    update(@Request() req: any, @Param('id') id: string, @Body() dto: BeyanGuncelleDto) { return this.beyanlar.update(id, req.user, dto); }

    @Put(':id/review') @RequirePermissions('AUDIT:INDEPENDENCE_REVIEW')
    review(@Request() req: any, @Param('id') id: string, @Body() dto: BeyanInceleDto) { return this.beyanlar.review(id, req.user, dto); }
}
