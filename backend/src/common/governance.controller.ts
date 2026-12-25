import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Query,
    Request,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
    Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { belgeyiGonder } from './belge/gonder';
import { ornekBelge } from './belge/ornek-belge';
import { OrnekBelgeDto, ParametreGerekcesiDto, ParametreKaydiDto, ParametreOnizlemeDto } from './governance.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { GovernanceConfigService } from './governance-config.service';
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import { OturumYeterli, RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('governance')
export class GovernanceController {
    constructor(private readonly governanceService: GovernanceConfigService) {}

    @Get('config')
    @OturumYeterli()
    @BirimeAcik()
    yururlukte(@Request() req: any) { return this.governanceService.yururlukte(req.user); }

    /** Kaydedilmeden önce değişecek değerlerin listesi */
    @Post('config/onizle')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    onizle(@Body() dto: ParametreOnizlemeDto, @Request() req: any) { return this.governanceService.onizle(dto.config, req.user); }

    /** Kimin neyi değiştirebileceğini ve onayın gerekip gerekmediğini servis belirler. */
    @Post('config')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    kaydet(@Body() dto: ParametreKaydiDto, @Request() req: any) { return this.governanceService.kaydet(dto, req.user); }

    @Get('versions')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    surumler(@Query('kapsam') kapsam: string, @Request() req: any) { return this.governanceService.surumler(kapsam === 'KURUM' ? 'KURUM' : 'DENETIM', req.user); }

    @Get('versions/:id')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    surum(@Param('id') id: string, @Request() req: any) { return this.governanceService.surum(id, req.user); }

    @Post('versions/:id/onayla')
    @RequirePermissions('AUDIT:GOVERNANCE_PUBLISH')
    onayla(@Param('id') id: string, @Request() req: any) { return this.governanceService.onayla(id, req.user); }

    @Post('versions/:id/geri-cevir')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH')
    geriCevir(@Param('id') id: string, @Body() dto: ParametreGerekcesiDto, @Request() req: any) { return this.governanceService.geriCevir(id, dto.gerekce, req.user); }

    @Post('versions/:id/geri-don')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    geriDon(@Param('id') id: string, @Body() dto: ParametreGerekcesiDto, @Request() req: any) { return this.governanceService.geriDon(id, dto.gerekce, req.user); }

    /** Seçilen logo ya da simge; değişiklik kaydedilince yürürlüğe girer. */
    @Post('gorsel/:tur')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
    gorsel(@Param('tur') tur: string, @UploadedFile() file: Express.Multer.File) {
        if (tur !== 'logo' && tur !== 'simge') throw new BadRequestException('Görsel türü geçersiz.');
        return this.governanceService.gorselYukle(tur, file);
    }

    /** Kaydedilmemiş yazı tipi seçimini gösteren örnek PDF */
    @Post('ornek-belge')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    async ornekBelge(@Body() dto: OrnekBelgeDto, @Res() res: Response) {
        belgeyiGonder(res, { icerik: await ornekBelge({ yazi: dto.fontFamily, punto: dto.bodyFontSizePt, ikiYana: dto.textAlign === 'justify' }), ad: 'Örnek Rapor', bicim: 'pdf' });
    }
}
