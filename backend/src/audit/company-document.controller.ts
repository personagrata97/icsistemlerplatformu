import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Query,
    UseGuards,
    UseInterceptors,
    UploadedFile,
    Request,
    Res,
    BadRequestException,
    ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import * as fs from 'fs';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CompanyDocumentService } from './company-document.service';
import { buildContentDisposition } from '../common/file-disposition.util';

@Controller('audit/company-documents')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CompanyDocumentController {
    constructor(private readonly documentService: CompanyDocumentService) {}

    private ensureDocumentAdmin(user: any) {
        const codes: string[] = (user?.roles || []).map((r: any) =>
            typeof r === 'string' ? r : r.code || r.role?.code || '',
        );
        const allowed = ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN', 'AUDIT_MANAGER', 'AUDIT_ADMIN', 'AUDIT_EXECUTIVE', 'KURUL_BASKANI', 'TEFTIS_KURULU_BASKANI'];
        if (!codes.some(c => allowed.includes(c))) {
            throw new ForbiddenException('Mevzuat dokümanı ekleme/güncelleme yetkisi yalnızca Teftiş Kurulu Müdürü veya Sistem Yöneticisine aittir.');
        }
    }

    @Post()
    async createDocument(@Body() body: any, @Request() req: any) {
        this.ensureDocumentAdmin(req.user);
        return this.documentService.createDocument(body);
    }

    @Post('upload')
    @UseInterceptors(
        FileInterceptor('file', {
            limits: { fileSize: 25 * 1024 * 1024 },
            fileFilter: (_req: any, file: any, cb: any) => {
                if (!file.originalname.match(/\.(docx|pdf|txt|md)$/i)) {
                    return cb(new BadRequestException('Yalnızca .docx, .pdf, .txt veya .md formatında prosedür dokümanları yüklenebilir.'), false);
                }
                cb(null, true);
            },
        }),
    )
    async uploadDocumentAndAnalyze(
        @UploadedFile() file: Express.Multer.File,
        @Body() body: any,
        @Request() req: any,
    ) {
        this.ensureDocumentAdmin(req.user);
        if (!file) throw new BadRequestException('Lütfen yüklenecek prosedür/mevzuat dosyasını seçiniz.');
        return this.documentService.uploadDocumentAndAnalyze(file, body, req.user);
    }

    @Post(':id/upload-version')
    @UseInterceptors(
        FileInterceptor('file', {
            limits: { fileSize: 25 * 1024 * 1024 },
            fileFilter: (_req: any, file: any, cb: any) => {
                if (!file.originalname.match(/\.(docx|pdf|txt|md)$/i)) {
                    return cb(new BadRequestException('Yalnızca .docx, .pdf, .txt veya .md formatında doküman yüklenebilir.'), false);
                }
                cb(null, true);
            },
        }),
    )
    async uploadNewVersion(
        @Param('id') id: string,
        @UploadedFile() file: Express.Multer.File,
        @Body() body: any,
        @Request() req: any,
    ) {
        this.ensureDocumentAdmin(req.user);
        if (!file) throw new BadRequestException('Yeni versiyon dosyası seçilmedi.');
        return this.documentService.uploadNewVersion(id, file, body, req.user);
    }

    @Get(':id/download')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' }, { module: 'RISK', action: 'VIEW' })
    async downloadDocument(@Param('id') id: string, @Res() res: Response) {
        const fileInfo = await this.documentService.getDownloadFilePath(id);
        const stream = fs.createReadStream(fileInfo.fullPath);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', fileInfo.mimeType || 'application/octet-stream');
        res.setHeader('Content-Disposition', buildContentDisposition(fileInfo.originalFileName, 'attachment'));
        stream.pipe(res);
    }

    @Post(':id/version')
    async updateVersion(@Param('id') id: string, @Body() body: any, @Request() req: any) {
        this.ensureDocumentAdmin(req.user);
        return this.documentService.updateVersion(id, body);
    }

    @Post('link')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' }, { module: 'AUDIT', action: 'CREATE' })
    async linkToFinding(@Body() body: any) {
        return this.documentService.linkToFinding(body);
    }

    @Get('expiring')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' }, { module: 'RISK', action: 'VIEW' })
    async getExpiringDocuments() {
        return this.documentService.getExpiringDocuments();
    }

    @Get('by-unit')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' }, { module: 'RISK', action: 'VIEW' })
    async getDocumentsByUnit(@Query('sorumluBirimId') sorumluBirimId?: string) {
        return this.documentService.getDocumentsByUnit(sorumluBirimId);
    }

    @Get('references')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' }, { module: 'RISK', action: 'VIEW' })
    async getReferencesByEntity(
        @Query('kaynakTuru') kaynakTuru: string,
        @Query('kaynakId') kaynakId: string
    ) {
        return this.documentService.getReferencesByEntity(kaynakTuru, kaynakId);
    }

    @Get()
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' }, { module: 'RISK', action: 'VIEW' })
    async getDocuments(
        @Query('tur') tur?: string,
        @Query('durum') durum?: string,
        @Query('search') search?: string
    ) {
        return this.documentService.getDocuments({ tur, durum, search });
    }

    @Get(':id')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' }, { module: 'RISK', action: 'VIEW' })
    async getDocumentById(@Param('id') id: string) {
        return this.documentService.getDocumentById(id);
    }
}
