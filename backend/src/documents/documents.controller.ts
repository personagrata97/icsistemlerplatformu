import { Controller, Get, Post, Put, Delete, Body, Param, Query, HttpCode, HttpStatus, UseInterceptors, UploadedFile, UseGuards, Req, HttpException, Res, Logger } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DocumentsService, CreateDocumentDto, DocumentCategory } from './documents.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { buildContentDisposition } from '../common/file-disposition.util';

@Controller('documents')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DocumentsController {
    private readonly logger = new Logger(DocumentsController.name);
    constructor(private readonly documentsService: DocumentsService) { }

    @Get()
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
        { module: 'SANCTION', action: 'VIEW' },
    )
    findAll(@Query('category') category: DocumentCategory | undefined, @Req() req: any) {
        return this.documentsService.findAll(category, req?.user);
    }

    @Get('stats')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
        { module: 'SANCTION', action: 'VIEW' },
    )
    getStats() {
        return this.documentsService.getStats();
    }

    @Get('categories')
    getCategories() {
        return [
            { id: 'TEFTIS_KURULU', label: 'Teftiş Kurulu Müdürlüğü' },
            { id: 'IC_KONTROL', label: 'İç Kontrol ve Uyum Müdürlüğü' },
            { id: 'RISK_YONETIMI', label: 'Risk Yönetimi Müdürlüğü' },
            { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler' },
            { id: 'MEVZUAT', label: 'Mevzuat' },
            { id: 'TEMPLATES', label: 'Denetim Şablonları' },
            { id: 'IC_KONTROL_SABLON', label: 'Kontrol Şablonları' },
            { id: 'RISK_SABLON', label: 'Risk Şablonları' },
            { id: 'AUDITRON', label: 'Auditron AI Dokümanları' },
        ];
    }

    @Get('search')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
        { module: 'SANCTION', action: 'VIEW' },
    )
    search(@Query('q') query: string, @Query('category') category: DocumentCategory | undefined, @Req() req: any) {
        return this.documentsService.search(query, category, req?.user);
    }

    @Get('ai-search')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
    )
    aiSearch(@Query('q') query: string) {
        return this.documentsService.aiSearch(query);
    }

    @Get('preview/:id')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
        { module: 'SANCTION', action: 'VIEW' },
    )
    async previewFile(@Param('id') id: string, @Req() req: any) {
        return this.documentsService.previewFile(id, req.user);
    }

    @Get('download/:id')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
        { module: 'SANCTION', action: 'VIEW' },
    )
    async downloadFile(@Param('id') id: string, @Req() req: any, @Res() res: any) {
        const fileInfo = await this.documentsService.serveFile(id, 'download', req.user);
        res.set({
            'X-Content-Type-Options': 'nosniff',
            'Content-Type': fileInfo.mimeType,
            'Content-Disposition': buildContentDisposition(fileInfo.fileName, 'attachment'),
        });
        fileInfo.stream.pipe(res);
    }

    @Get('view/:id')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
        { module: 'SANCTION', action: 'VIEW' },
    )
    async viewFile(@Param('id') id: string, @Req() req: any, @Res() res: any) {
        const fileInfo = await this.documentsService.serveFile(id, 'view', req.user);
        res.set({
            'X-Content-Type-Options': 'nosniff',
            'Content-Type': fileInfo.mimeType,
            'Content-Disposition': buildContentDisposition(fileInfo.fileName, 'inline'),
        });
        fileInfo.stream.pipe(res);
    }

    @Get(':id')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
        { module: 'SANCTION', action: 'VIEW' },
    )
    findOne(@Param('id') id: string, @Req() req: any) {
        return this.documentsService.findOne(id, req?.user);
    }

    @Post('upload')
    @RequirePermissions(
        { module: 'AUDIT', action: 'CREATE' },
        { module: 'AUDIT', action: 'EDIT' },
        { module: 'CONTROL', action: 'CREATE' },
        { module: 'CONTROL', action: 'EDIT' },
        { module: 'COMPLIANCE', action: 'CREATE' },
        { module: 'COMPLIANCE', action: 'EDIT' },
        { module: 'RISK', action: 'CREATE' },
        { module: 'RISK', action: 'EDIT' },
        { module: 'ADMIN', action: 'EDIT' },
    )
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 50 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|xlsx|xls|png|jpg|jpeg|txt|csv|zip)$/i;
            if (!file.originalname.match(allowed)) {
                return callback(new HttpException('Güvenlik İhlali: İzin verilmeyen dosya uzantısı!', HttpStatus.BAD_REQUEST), false);
            }
            callback(null, true);
        }
    }))
    @HttpCode(HttpStatus.CREATED)
    async uploadFile(@UploadedFile('file') file: any, @Body() body: { category: string; title: string }, @Req() req: any) {
        if (!file) {
            this.logger.error('Dosya yüklenmedi!');
            throw new HttpException('Dosya yüklenmedi! Lütfen bir dosya seçin.', HttpStatus.BAD_REQUEST);
        }
        this.logger.log(`Dosya yükleniyor: ${file.originalname}, Kategori: ${body.category}`);
        try {
            return await this.documentsService.upload(file, body.category, body.title, req.user);
        } catch (error) {
            this.logger.error('Dosya yükleme hatası:', error);
            throw new HttpException({
                status: HttpStatus.INTERNAL_SERVER_ERROR,
                message: 'Dosya yükleme sırasında sunucu hatası oluştu.',
                error: error instanceof Error ? error.message : String(error)
            }, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    @Post()
    @RequirePermissions(
        { module: 'AUDIT', action: 'CREATE' },
        { module: 'CONTROL', action: 'CREATE' },
        { module: 'COMPLIANCE', action: 'CREATE' },
        { module: 'RISK', action: 'CREATE' },
        { module: 'ADMIN', action: 'EDIT' },
    )
    @HttpCode(HttpStatus.CREATED)
    create(@Body() dto: CreateDocumentDto, @Req() req: any) {
        return this.documentsService.create(dto, req?.user);
    }

    @Put(':id')
    @RequirePermissions(
        { module: 'AUDIT', action: 'EDIT' },
        { module: 'CONTROL', action: 'EDIT' },
        { module: 'COMPLIANCE', action: 'EDIT' },
        { module: 'RISK', action: 'EDIT' },
        { module: 'ADMIN', action: 'EDIT' },
    )
    updateMetadata(
        @Param('id') id: string,
        @Body() body: { title?: string; category?: DocumentCategory; content?: string },
        @Req() req: any,
    ) {
        return this.documentsService.updateMetadata(id, body, req.user);
    }

    @Delete(':id')
    @RequirePermissions(
        { module: 'AUDIT', action: 'DELETE' },
        { module: 'CONTROL', action: 'DELETE' },
        { module: 'COMPLIANCE', action: 'DELETE' },
        { module: 'RISK', action: 'DELETE' },
        { module: 'ADMIN', action: 'DELETE' },
    )
    remove(@Param('id') id: string, @Req() req: any) {
        return this.documentsService.remove(id, req.user);
    }

    @Post(':id/update')
    @RequirePermissions(
        { module: 'AUDIT', action: 'EDIT' },
        { module: 'CONTROL', action: 'EDIT' },
        { module: 'COMPLIANCE', action: 'EDIT' },
        { module: 'RISK', action: 'EDIT' },
        { module: 'ADMIN', action: 'EDIT' },
    )
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 50 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|xlsx|xls|png|jpg|jpeg|txt|csv|zip)$/i;
            if (!file.originalname.match(allowed)) {
                return callback(new HttpException('Güvenlik İhlali: İzin verilmeyen dosya uzantısı!', HttpStatus.BAD_REQUEST), false);
            }
            callback(null, true);
        }
    }))
    updateDocument(
        @Param('id') id: string,
        @UploadedFile() file: any,
        @Body() body: { category: DocumentCategory; title: string },
        @Req() req: any
    ) {
        return this.documentsService.updateDocument(id, file, body.category, body.title, req.user);
    }

    @Get(':id/history')
    @RequirePermissions(
        { module: 'AUDIT', action: 'VIEW' },
        { module: 'CONTROL', action: 'VIEW' },
        { module: 'COMPLIANCE', action: 'VIEW' },
        { module: 'RISK', action: 'VIEW' },
    )
    getDocumentHistory(@Param('id') id: string, @Req() req: any) {
        return this.documentsService.getDocumentHistory(id, req?.user);
    }

    @Post(':id/restore/:versionId')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' }, { module: 'ADMIN', action: 'EDIT' })
    restoreVersion(@Param('id') id: string, @Param('versionId') versionId: string, @Req() req: any) {
        return this.documentsService.restoreVersion(id, versionId, req.user);
    }
}
