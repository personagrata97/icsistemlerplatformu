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

    @Post()
    @RequirePermissions('DOCUMENT:MANAGE')
    async createDocument(@Body() body: any, @Request() req: any) {
        return this.documentService.createDocument(body);
    }

    @Post('upload')
    @RequirePermissions('DOCUMENT:MANAGE')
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
        if (!file) throw new BadRequestException('Lütfen yüklenecek prosedür/mevzuat dosyasını seçiniz.');
        return this.documentService.uploadDocumentAndAnalyze(file, body, req.user);
    }

    @Post(':id/upload-version')
    @RequirePermissions('DOCUMENT:MANAGE')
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
        if (!file) throw new BadRequestException('Yeni versiyon dosyası seçilmedi.');
        return this.documentService.uploadNewVersion(id, file, body, req.user);
    }

    @Get(':id/download')
    @RequirePermissions('DOCUMENT:VIEW')
    async downloadDocument(@Param('id') id: string, @Res() res: Response) {
        const fileInfo = await this.documentService.getDownloadFilePath(id);
        const stream = fs.createReadStream(fileInfo.fullPath);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', fileInfo.mimeType || 'application/octet-stream');
        res.setHeader('Content-Disposition', buildContentDisposition(fileInfo.originalFileName, 'attachment'));
        stream.pipe(res);
    }

    @Post(':id/version')
    @RequirePermissions('DOCUMENT:MANAGE')
    async updateVersion(@Param('id') id: string, @Body() body: any, @Request() req: any) {
        return this.documentService.updateVersion(id, body);
    }

    @Post('link')
    @RequirePermissions('AUDIT:EDIT')
    async linkToFinding(@Body() body: any) {
        return this.documentService.linkToFinding(body);
    }

    @Get('expiring')
    @RequirePermissions('DOCUMENT:VIEW')
    async getExpiringDocuments() {
        return this.documentService.getExpiringDocuments();
    }

    @Get('by-unit')
    @RequirePermissions('DOCUMENT:VIEW')
    async getDocumentsByUnit(@Query('sorumluBirimId') sorumluBirimId?: string) {
        return this.documentService.getDocumentsByUnit(sorumluBirimId);
    }

    @Get('references')
    @RequirePermissions('DOCUMENT:VIEW')
    async getReferencesByEntity(
        @Query('kaynakTuru') kaynakTuru: string,
        @Query('kaynakId') kaynakId: string
    ) {
        return this.documentService.getReferencesByEntity(kaynakTuru, kaynakId);
    }

    @Get()
    @RequirePermissions('DOCUMENT:VIEW')
    async getDocuments(
        @Query('tur') tur?: string,
        @Query('durum') durum?: string,
        @Query('search') search?: string
    ) {
        return this.documentService.getDocuments({ tur, durum, search });
    }

    @Get(':id')
    @RequirePermissions('DOCUMENT:VIEW')
    async getDocumentById(@Param('id') id: string) {
        return this.documentService.getDocumentById(id);
    }
}
