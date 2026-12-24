import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Request,
    ForbiddenException,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
    Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { belgeyiGonder } from './belge/gonder';
import { ornekBelge } from './belge/ornek-belge';
import { OrnekBelgeDto } from './governance.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import * as fs from 'fs';
import * as path from 'path';
import { GovernanceConfigService } from './governance-config.service';
import { OturumYeterli, RequirePermissions } from '../auth/decorators/permissions.decorator';
import { yetkiliMi } from '../auth/permission.util';

@Controller('governance')
export class GovernanceController {
    constructor(private readonly governanceService: GovernanceConfigService) {}

    @Get('config')
    @OturumYeterli()
    async getActiveConfig() {
        return this.governanceService.getActiveConfigWithMeta();
    }

    @Get('versions')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    async getVersions(@Request() req: any) {
        return this.governanceService.getVersions();
    }

    @Get('versions/:id')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    async getVersionDetail(@Param('id') id: string, @Request() req: any) {
        return this.governanceService.getVersionDetail(id);
    }

    @Post('config')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    async saveOrPublishConfig(@Body() body: any, @Request() req: any) {
        // Kurum bilgilerini sistem yöneticisi, denetim kurallarını yalnızca teftiş yönetimi değiştirir.
        const bolumler = Object.keys(body?.config ?? {});
        if (!yetkiliMi(req.user, 'AUDIT:GOVERNANCE_PUBLISH')) {
            const yalnizKimlik = bolumler.length > 0 && bolumler.every(b => b === 'identity');
            if (yetkiliMi(req.user, 'ADMIN:PARAM_EDIT') && yalnizKimlik) return this.governanceService.saveOrPublishConfig(body, req.user);
            if (!yetkiliMi(req.user, 'AUDIT:GOVERNANCE_EDIT')) {
                throw new ForbiddenException('Sistem yöneticisi yalnızca kurum bilgilerini değiştirebilir. Denetim kuralları Teftiş Kurulu yönetimine aittir.');
            }
            if (body.publish !== false) throw new ForbiddenException('Kuralları taslak olarak kaydedebilirsiniz; yayımlama yetkiniz bulunmuyor.');
        }
        return this.governanceService.saveOrPublishConfig(body, req.user);
    }

    @Post('versions/:id/publish')
    @RequirePermissions('AUDIT:GOVERNANCE_PUBLISH')
    async publishDraft(@Param('id') id: string, @Request() req: any) {
        return this.governanceService.publishDraftOrRollback(id, req.user, false);
    }

    @Post('versions/:id/rollback')
    @RequirePermissions('AUDIT:GOVERNANCE_PUBLISH')
    async rollbackVersion(@Param('id') id: string, @Request() req: any) {
        return this.governanceService.publishDraftOrRollback(id, req.user, true);
    }

    @Get('export')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    async exportBundle(@Request() req: any) {
        return this.governanceService.exportConfigBundle();
    }

    @Post('import')
    @RequirePermissions('AUDIT:GOVERNANCE_PUBLISH')
    async importBundle(@Body() body: any, @Request() req: any) {
        return this.governanceService.importConfigBundle(body, req.user);
    }

    @Post('upload-logo')
    @RequirePermissions('ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH')
    @UseInterceptors(
        FileInterceptor('file', {
            limits: { fileSize: 5 * 1024 * 1024 },
            fileFilter: (_req: any, file: any, cb: any) => {
                if (!file.originalname.match(/\.(png|jpg|jpeg)$/i)) {
                    return cb(new BadRequestException('Logo yalnızca PNG veya JPG formatında olabilir.'), false);
                }
                cb(null, true);
            },
        }),
    )
    async uploadLogo(@UploadedFile() file: Express.Multer.File, @Request() req: any) {
        if (!file || !file.buffer || file.buffer.length < 4) {
            throw new BadRequestException('Logo dosyası seçilmedi veya boş.');
        }

        // Magic-bytes doğrulaması (PNG: 89 50 4E 47, JPEG: FF D8 FF)
        const buf = file.buffer;
        const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
        const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
        if (!isPng && !isJpeg) {
            throw new BadRequestException('Geçersiz görsel dosyası: Yalnızca gerçek PNG veya JPEG dosyaları kabul edilir.');
        }

        const assetsDir = path.join(process.cwd(), 'uploads', 'assets');
        await fs.promises.mkdir(assetsDir, { recursive: true });
        const ext = isPng ? '.png' : '.jpg';
        const fileName = `logo${ext}`;
        const targetPath = path.join(assetsDir, fileName);
        await fs.promises.writeFile(targetPath, file.buffer);
        // PdfReportService uyumluluğu için logo.png olarak da kopyala (PNG ise zaten hedef aynı)
        if (ext !== '.png') {
            await fs.promises.writeFile(path.join(assetsDir, 'logo.png'), file.buffer);
        }

        const relPath = `/uploads/assets/${fileName}`;
        await this.governanceService.saveOrPublishConfig(
            {
                config: { identity: { logoFilePath: relPath } as any },
                title: 'Kurumsal Logo Güncellemesi',
                changeSummary: `Kurumsal rapor logosu (${file.originalname}) yerel sunucuya yüklendi.`,
                publish: true,
            },
            req.user,
        );

        return { success: true, logoFilePath: relPath };
    }

    /** Kaydedilmemiş yazı tipi seçimini gösteren örnek PDF */
    @Post('ornek-belge')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'ADMIN:PARAM_EDIT')
    async ornekBelge(@Body() dto: OrnekBelgeDto, @Res() res: Response) {
        belgeyiGonder(res, { icerik: await ornekBelge({ yazi: dto.fontFamily, punto: dto.bodyFontSizePt, ikiYana: dto.textAlign === 'justify' }), ad: 'Örnek Rapor', bicim: 'pdf' });
    }

    @Get('diagnostics')
    @RequirePermissions('ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH')
    async runDiagnostics(@Request() req: any) {
        return this.governanceService.runSystemIntegrityAuditAndRepair(true, req.user);
    }

    @Post('self-heal')
    @RequirePermissions('ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH')
    async runSelfHeal(@Request() req: any) {
        return this.governanceService.runSystemIntegrityAuditAndRepair(false, req.user);
    }
}
