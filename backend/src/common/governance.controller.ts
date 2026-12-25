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
import * as fs from 'fs';
import * as path from 'path';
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

    @Post('upload-logo')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    @UseInterceptors(
        FileInterceptor('file', {
            limits: { fileSize: 5 * 1024 * 1024 },
            fileFilter: (_req: any, file: any, cb: any) => {
                if (!file.originalname.match(/\.(png|jpg|jpeg)$/i)) {
                    return cb(new BadRequestException('Logo PNG ya da JPG dosyası olabilir.'), false);
                }
                cb(null, true);
            },
        }),
    )
    async uploadLogo(@UploadedFile() file: Express.Multer.File, @Request() req: any) {
        if (!file || !file.buffer || file.buffer.length < 4) {
            throw new BadRequestException('Logo dosyasını seçin.');
        }

        // Magic-bytes doğrulaması (PNG: 89 50 4E 47, JPEG: FF D8 FF)
        const buf = file.buffer;
        const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
        const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
        if (!isPng && !isJpeg) {
            throw new BadRequestException('Dosya PNG ya da JPG görseli değil.');
        }

        const assetsDir = path.join(process.cwd(), 'uploads', 'assets');
        await fs.promises.mkdir(assetsDir, { recursive: true });
        const ext = isPng ? '.png' : '.jpg';
        const fileName = `logo${ext}`;
        const targetPath = path.join(assetsDir, fileName);
        await fs.promises.writeFile(targetPath, file.buffer);
        // Belgeler logoyu logo.png adıyla okur
        if (ext !== '.png') {
            await fs.promises.writeFile(path.join(assetsDir, 'logo.png'), file.buffer);
        }

        const relPath = `/uploads/assets/${fileName}`;
        await this.governanceService.logoDegisti(relPath, req.user);
        return { success: true, logoFilePath: relPath };
    }

    /** Kaydedilmemiş yazı tipi seçimini gösteren örnek PDF */
    @Post('ornek-belge')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    async ornekBelge(@Body() dto: OrnekBelgeDto, @Res() res: Response) {
        belgeyiGonder(res, { icerik: await ornekBelge({ yazi: dto.fontFamily, punto: dto.bodyFontSizePt, ikiYana: dto.textAlign === 'justify' }), ad: 'Örnek Rapor', bicim: 'pdf' });
    }
}
