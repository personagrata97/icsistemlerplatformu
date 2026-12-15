import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    UseGuards,
    Request,
    ForbiddenException,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as fs from 'fs';
import * as path from 'path';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GovernanceConfigService } from './governance-config.service';

@Controller('governance')
@UseGuards(JwtAuthGuard)
export class GovernanceController {
    constructor(private readonly governanceService: GovernanceConfigService) {}

    private ensureGovernanceAdmin(user: any) {
        const codes: string[] = (user?.roles || []).map((r: any) =>
            typeof r === 'string' ? r : r.code || r.role?.code || '',
        );
        const allowed = ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN', 'AUDIT_MANAGER', 'AUDIT_ADMIN', 'AUDIT_EXECUTIVE', 'KURUL_BASKANI', 'TEFTIS_KURULU_BASKANI'];
        if (!codes.some(c => allowed.includes(c))) {
            throw new ForbiddenException('Kurumsal parametreleri ve mevzuat kurallarını yalnızca Teftiş Kurulu Müdürü veya Sistem Yöneticisi değiştirebilir.');
        }
    }

    @Get('config')
    async getActiveConfig() {
        return this.governanceService.getActiveConfigWithMeta();
    }

    @Get('versions')
    async getVersions(@Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.getVersions();
    }

    @Get('versions/:id')
    async getVersionDetail(@Param('id') id: string, @Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.getVersionDetail(id);
    }

    @Post('config')
    async saveOrPublishConfig(@Body() body: any, @Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.saveOrPublishConfig(body, req.user);
    }

    @Post('versions/:id/publish')
    async publishDraft(@Param('id') id: string, @Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.publishDraftOrRollback(id, req.user, false);
    }

    @Post('versions/:id/rollback')
    async rollbackVersion(@Param('id') id: string, @Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.publishDraftOrRollback(id, req.user, true);
    }

    @Get('export')
    async exportBundle(@Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.exportConfigBundle();
    }

    @Post('import')
    async importBundle(@Body() body: any, @Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.importConfigBundle(body, req.user);
    }

    @Post('upload-logo')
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
        this.ensureGovernanceAdmin(req.user);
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

    @Get('diagnostics')
    async runDiagnostics(@Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.runSystemIntegrityAuditAndRepair(true, req.user);
    }

    @Post('self-heal')
    async runSelfHeal(@Request() req: any) {
        this.ensureGovernanceAdmin(req.user);
        return this.governanceService.runSystemIntegrityAuditAndRepair(false, req.user);
    }
}
