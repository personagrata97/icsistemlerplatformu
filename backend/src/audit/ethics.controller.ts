import { Controller, Get, Post, Body, Param, Headers, Request, Query, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { ElleEtikBildirimDto, EtikBildirimDto } from './dto/ethics.dto';
import { secenekler } from '../common/listeler/listeler';
import { GerekceDto } from '../common/gerekce.dto';
import { EthicsService } from './ethics.service';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Throttle } from '@nestjs/throttler';

@Controller('audit/ethics')
export class EthicsController {
    constructor(private readonly ethicsService: EthicsService) { }

    @Public()
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @Post()
    async createReport(@Body() body: EtikBildirimDto) {
        const { trackingCode, status } = await this.ethicsService.createReport(body);
        return { trackingCode, status };
    }

    /** Girişsiz bildirim formunun konu listesi */
    @Public()
    @Get('konular')
    konular() { return secenekler('ETIK_KONU').filter(k => k.aktif).map(k => k.ad); }

    /** Telefonla, dilekçeyle ya da yüz yüze gelen bildirimin kaydı; kaynağı yalnızca buradan seçilebilir. */
    @Post('manual')
    @RequirePermissions('ETHICS:VIEW_ALL', 'ETHICS:INVESTIGATE')
    async elleKaydet(@Body() body: ElleEtikBildirimDto, @Request() req: any) {
        const { trackingCode, status } = await this.ethicsService.elleKaydet(body, req.user);
        return { trackingCode, status };
    }

    // Takip kodu adreste taşınmaz (sunucu ve vekil günlüklerine düşmesin diye), X-Takip-Kodu başlığında gelir.
    @Public()
    @Throttle({ default: { limit: 15, ttl: 60000 } })
    @Get('query')
    async queryByCode(@Headers('x-takip-kodu') code: string) {
        return this.ethicsService.queryReportByCode(code);
    }

    @Public()
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('query/message')
    async reporterMessage(@Headers('x-takip-kodu') code: string, @Body('content') content: string) {
        if (!content || !content.trim()) {
            throw new BadRequestException('Mesaj içeriği boş olamaz.');
        }
        if (content.length > 2000) {
            throw new BadRequestException('Mesaj içeriği maksimum 2000 karakter olabilir.');
        }
        return this.ethicsService.addMessage(await this.ethicsService.findIdByCode(code), content.trim(), null, true);
    }

    @Public()
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('query/evidence')
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: './private_uploads/ethics', // Secure storage
            filename: (req, file, cb) => {
                const randomName = Array(32).fill(null).map(() => (Math.round(Math.random() * 16)).toString(16)).join('');
                cb(null, `${randomName}${extname(file.originalname)}`);
            }
        }),
        limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB Maksimum
        fileFilter: (req, file, cb) => {
            const allowed = [
                'application/pdf',
                'image/jpeg',
                'image/png',
                'application/msword',
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'application/vnd.ms-excel',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            ];
            if (allowed.includes(file.mimetype)) {
                cb(null, true);
            } else {
                cb(new BadRequestException('Yalnızca PDF, Word, Excel, JPG ve PNG dosyaları yüklenebilir.'), false);
            }
        }
    }))
    async uploadPublicEvidence(@Headers('x-takip-kodu') code: string, @UploadedFile() file: any) {
        if (!file) throw new BadRequestException('Dosya seçin.');
        const { fileName, fileSize } = await this.ethicsService.addEvidence(await this.ethicsService.findIdByCode(code), file);
        return { fileName, fileSize };
    }

    @Get()
    @RequirePermissions('ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED')
    async getReports(@Query() query: any, @Request() req: any) {
        return this.ethicsService.getReports(query, req.user);
    }

    @Get('stats')
    @RequirePermissions('ETHICS:VIEW_ALL')
    async getStats() {
        return this.ethicsService.getReportStats();
    }

    @Post(':id/assign')
    @RequirePermissions('ETHICS:ASSIGN')
    async assignReport(
        @Param('id') id: string,
        @Body('assigneeId') assigneeId: string,
        @Body('conflictDeclared') conflictDeclared: boolean,
        @Request() req: any
    ) {
        return this.ethicsService.assignReport(id, assigneeId, conflictDeclared ?? false, req.user.id);
    }

    @Post(':id/declare-conflict')
    @RequirePermissions('ETHICS:INVESTIGATE')
    async declareConflict(@Param('id') id: string, @Request() req: any) {
        return this.ethicsService.declareConflict(id, req.user.id);
    }

    @Post(':id/status')
    @RequirePermissions('ETHICS:INVESTIGATE')
    async updateStatus(@Param('id') id: string, @Body('status') status: string, @Request() req: any) {
        return this.ethicsService.updateStatus(id, status, req.user);
    }

    @Post(':id/notes')
    @RequirePermissions('ETHICS:INVESTIGATE')
    async updateNotes(@Param('id') id: string, @Body('notes') notes: string, @Request() req: any) {
        return this.ethicsService.updateInternalNotes(id, notes, req.user);
    }

    @Post(':id/close')
    @RequirePermissions('ETHICS:CLOSE')
    async closeReport(
        @Param('id') id: string,
        @Body() body: {
            investigationOutcome: string;
            closingSummary: string;
            disciplinaryAction: boolean;
            disciplinaryActionDetails?: string;
            linkedAuditIds?: string[];
        },
        @Request() req: any
    ) {
        return this.ethicsService.closeReport(id, body, req.user);
    }

    @Post(':id/yeniden-ac')
    @RequirePermissions('ETHICS:CLOSE')
    yenidenAc(@Param('id') id: string, @Body() dto: GerekceDto, @Request() req: any) {
        return this.ethicsService.yenidenAc(id, dto.gerekce, req.user);
    }

    @Post(':id/message')
    @RequirePermissions('ETHICS:INVESTIGATE')
    async addMessage(@Param('id') id: string, @Body('content') content: string, @Request() req: any) {
        return this.ethicsService.addMessage(id, content, req.user, false);
    }

    @Get(':id/history')
    @RequirePermissions('ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED')
    async getHistory(@Param('id') id: string, @Request() req: any) {
        return this.ethicsService.getReportWithHistory(id, req.user);
    }
}
