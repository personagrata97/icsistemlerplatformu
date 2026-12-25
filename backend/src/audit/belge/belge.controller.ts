import { Body, Controller, Get, Param, Post, Query, Request, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { BirimeAcik } from '../../auth/decorators/unit-access.decorator';
import { IndependenceGuard } from '../../auth/guards/independence.guard';
import { belgeyiGonder } from '../../common/belge/gonder';
import { CalismaKagidiBelgesiDto, DenetimBelgesiDto, OrneklemBelgesiDto, YaziBelgesiDto } from './belge.dto';
import { OrneklemListesiDto } from '../sampling/orneklem.dto';
import { DenetimBelgeleriService } from './denetim-belgeleri.service';

@Controller('audit/belgeler')
@UseGuards(IndependenceGuard)
export class DenetimBelgeleriController {
    constructor(private readonly belgeler: DenetimBelgeleriService) { }

    @Get('denetim/:id')
    @RequirePermissions('AUDIT:EXPORT')
    async denetim(@Param('id') id: string, @Query() secim: DenetimBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.denetimBelgesi(id, req.user, secim)); }

    @Get('denetim/:id/birimler')
    @RequirePermissions('AUDIT:EXPORT')
    birimler(@Param('id') id: string, @Request() req: any) { return this.belgeler.birimler(id, req.user); }

    @Get('denetim/:id/imza')
    @RequirePermissions('AUDIT:VIEW')
    imzaDurumu(@Param('id') id: string, @Request() req: any) { return this.belgeler.imzaDurumu(id, req.user); }

    @Post('denetim/:id/imza')
    @RequirePermissions('AUDIT:AUDIT_APPROVE')
    imzayaAc(@Param('id') id: string, @Request() req: any) { return this.belgeler.imzayaAc(id, req.user); }

    @BirimeAcik()
    @Get('denetim/:id/ozet')
    @RequirePermissions('AUDIT:VIEW', 'AUDIT:UNIT_RESPOND')
    async ozet(@Param('id') id: string, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.denetimOzeti(id, req.user)); }

    @Get('denetim/:id/sorusturma')
    @RequirePermissions('AUDIT:EXPORT')
    async sorusturma(@Param('id') id: string, @Query() secim: DenetimBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.sorusturmaRaporu(id, req.user, secim.bicim)); }

    @Post('denetim/:id/yazi')
    @RequirePermissions('AUDIT:EDIT')
    async yazi(@Param('id') id: string, @Body() dto: YaziBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.yazi(id, dto, req.user)); }

    @BirimeAcik()
    @Get('bulgu/:id/mutabakat')
    @RequirePermissions('AUDIT:VIEW', 'AUDIT:UNIT_RESPOND')
    async mutabakat(@Param('id') id: string, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.mutabakatFormu(id, req.user)); }

    @Get('denetim/:id/calisma-kagitlari')
    @RequirePermissions('AUDIT:EXPORT')
    async calismaKagitlari(@Param('id') id: string, @Query() secim: CalismaKagidiBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.calismaKagitlari(id, req.user, secim.bicim)); }

    @Get('test-adimi/:id')
    @RequirePermissions('AUDIT:EXPORT')
    async testAdimi(@Param('id') id: string, @Query() secim: CalismaKagidiBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.testAdimi(id, req.user, secim.bicim)); }

    @Get('calisma-kagidi/:id/onay-sayfasi')
    @RequirePermissions('AUDIT:EXPORT')
    async onaySayfasi(@Param('id') id: string, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.onaySayfasi(id, req.user)); }

    @Get('plan/:id')
    @RequirePermissions('AUDIT:VIEW')
    async plan(@Param('id') id: string, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.plan(id, req.user)); }

    @Get('orneklem')
    @RequirePermissions('AUDIT:EXPORT')
    async orneklemListesi(@Query() suzgec: OrneklemListesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.orneklemListesi(suzgec, req.user)); }

    /** Kolon listesi uzun olabildiği için gövdede gelir. */
    @Post('orneklem/:id')
    @RequirePermissions('AUDIT:EXPORT')
    async orneklem(@Param('id') id: string, @Body() dto: OrneklemBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.orneklem(id, dto.sutunlar ?? [], req.user)); }
}
