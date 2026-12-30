import { Body, Controller, Get, Param, ParseEnumPipe, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { belgeyiGonder } from '../common/belge/gonder';
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import type { RiskKabuluKaynagi } from './risk-kabulu-akisi';
import { RiskKabuluIslemDto, RiskKabuluTalebiDto } from './risk-kabulu.dto';
import { RiskKabuluService } from './risk-kabulu.service';

/** Risk Yönetimi bütün talepleri, Teftiş Kurulu ve İç Kontrol kendi kayıtlarının taleplerini görür. Hangi işlemi kimin yapacağı risk-kabulu-akisi.ts içindedir. */
@Controller('risk-acceptances')
export class RiskKabuluController {
    constructor(private readonly kabuller: RiskKabuluService) { }

    @Get() @RequirePermissions('RISK:VIEW')
    listele() { return this.kabuller.listele(); }

    @Get('record/:kaynak/:kayitId') @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW')
    kaydin(@Param('kaynak', new ParseEnumPipe({ TEFTIS: 'TEFTIS', KONTROL: 'KONTROL' })) kaynak: RiskKabuluKaynagi, @Param('kayitId') kayitId: string, @CurrentUser() user: any) { return this.kabuller.kaydinTalepleri(kaynak, kayitId, user); }

    @Get(':id') @RequirePermissions('RISK:VIEW')
    getir(@Param('id') id: string, @CurrentUser() user: any) { return this.kabuller.getir(id, user); }

    @Get(':id/form') @RequirePermissions('RISK:VIEW', 'AUDIT:VIEW', 'CONTROL:VIEW')
    async form(@Param('id') id: string, @CurrentUser() user: any, @Res() res: Response) { belgeyiGonder(res, await this.kabuller.form(id, user)); }

    @Post(':id/workflow') @RequirePermissions('RISK:VIEW', 'AUDIT:FINDING_APPROVE', 'CONTROL:DEFICIENCY_DECIDE')
    islem(@Param('id') id: string, @Body() dto: RiskKabuluIslemDto, @CurrentUser() user: any) { return this.kabuller.islem(id, dto.islem, dto.not, user, dto.sifre); }
}

/** Birimin talepleri ve yöneticinin onayları. Talep, bulgunun ya da eksikliğin birim ekranındaki sayfasından açılır. */
@BirimeAcik()
@Controller('portal/risk-acceptances')
@RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND')
export class PortalRiskKabuluController {
    constructor(private readonly kabuller: RiskKabuluService) { }

    @Get() listele(@CurrentUser() user: any) { return this.kabuller.biriminTalepleri(user); }
    @Get(':id') getir(@Param('id') id: string, @CurrentUser() user: any) { return this.kabuller.portaldaGetir(id, user); }
    @Get(':id/form') async form(@Param('id') id: string, @CurrentUser() user: any, @Res() res: Response) { belgeyiGonder(res, await this.kabuller.form(id, user, true)); }
    @Put(':id') duzelt(@Param('id') id: string, @Body() dto: RiskKabuluTalebiDto, @CurrentUser() user: any) { return this.kabuller.duzelt(id, dto, user); }
    @Post(':id/workflow') async islem(@Param('id') id: string, @Body() dto: RiskKabuluIslemDto, @CurrentUser() user: any) {
        await this.kabuller.portaldaGetir(id, user);
        return this.kabuller.islem(id, dto.islem, dto.not, user, dto.sifre);
    }
}
