import { Body, Controller, Delete, Get, Param, Post, Query, Request, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { belgeyiGonder } from '../../common/belge/gonder';
import { BilgiNotuDto, DonemRaporuDto, RaporBicimiDto } from './rapor.dto';
import { RaporlarService } from './raporlar.service';

@Controller('audit/raporlar')
export class RaporlarController {
    constructor(private readonly raporlar: RaporlarService) { }

    @Get()
    @RequirePermissions('AUDIT:EXPORT')
    liste(@Request() req: any) { return this.raporlar.liste(req.user); }

    @Get('secenekler')
    @RequirePermissions('AUDIT:PERIOD_REPORT')
    secenekler() { return this.raporlar.secenekler(); }

    @Post()
    @RequirePermissions('AUDIT:PERIOD_REPORT')
    hazirla(@Body() dto: DonemRaporuDto, @Request() req: any) { return this.raporlar.hazirla(dto, req.user); }

    @Post('bilgi-notu')
    @RequirePermissions('AUDIT:EXPORT')
    bilgiNotu(@Body() dto: BilgiNotuDto, @Request() req: any) { return this.raporlar.bilgiNotu(dto, req.user); }

    @Get(':id/dosya')
    @RequirePermissions('AUDIT:EXPORT')
    async indir(@Param('id') id: string, @Query() { bicim }: RaporBicimiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.raporlar.indir(id, bicim, req.user)); }

    @Delete(':id')
    @RequirePermissions('AUDIT:EXPORT')
    sil(@Param('id') id: string, @Request() req: any) { return this.raporlar.sil(id, req.user); }

    @Post(':id/geri-yukle')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    geriYukle(@Param('id') id: string, @Request() req: any) { return this.raporlar.geriYukle(id, req.user); }
}
