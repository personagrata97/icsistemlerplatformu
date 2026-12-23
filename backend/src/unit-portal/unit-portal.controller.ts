import {
    BadRequestException, Body, Controller, ForbiddenException, Get, Param, ParseEnumPipe, Post, Request, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { createReadStream } from 'fs';
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { yetkiliMi } from '../auth/permission.util';
import { buildContentDisposition } from '../common/file-disposition.util';
import { validateUploadedFileSecurity } from '../common/file-security.validator';
import { AksiyonDto, KanitDto, SureUzatmaDto, TamamlaDto, YanitDto } from './dto/unit-portal.dto';
import { UnitPortalService } from './unit-portal.service';
import { Kaynak, KAYNAK_YETKISI, KAYNAKLAR } from './unit-portal.types';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

const BELGE_UZANTILARI = ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.png', '.jpg', '.jpeg', '.txt', '.csv', '.zip'];
const kaynakPipe = new ParseEnumPipe(Object.fromEntries(KAYNAKLAR.map(k => [k, k])));

/** Birim kullanıcısının kendi birimine iletilen kayıtlar. Yetki, birim rolü ve kullanıcının birimiyle sınırlıdır. */
@BirimeAcik()
@Controller('portal')
@UseGuards(JwtAuthGuard)
export class UnitPortalController {
    constructor(private readonly portal: UnitPortalService) { }

    private birim(req: any) {
        if (!req.user.department) throw new ForbiddenException('Hesabınıza birim tanımlanmamış. Sistem yöneticinize başvurun.');
        return { id: req.user.id, ad: req.user.displayName || req.user.username, birim: req.user.department, kaynaklar: KAYNAKLAR.filter(k => yetkiliMi(req.user, KAYNAK_YETKISI[k])) };
    }

    @Get('items')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    list(@Request() req: any) {
        return this.portal.list(this.birim(req));
    }

    @Get('items/:kaynak/:id')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    detail(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Request() req: any) {
        return this.portal.detail(kaynak, id, this.birim(req));
    }

    @Post('items/:kaynak/:id/response')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    respond(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Body() dto: YanitDto, @Request() req: any) {
        return this.portal.respond(kaynak, id, dto, this.birim(req));
    }

    @Post('items/:kaynak/:id/actions')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    addAction(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Body() dto: AksiyonDto, @Request() req: any) {
        return this.portal.addAction(kaynak, id, dto, this.birim(req));
    }

    @Post('items/:kaynak/:id/evidence')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
    addEvidence(
        @Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string,
        @UploadedFile() file: Express.Multer.File, @Body() dto: KanitDto, @Request() req: any,
    ) {
        const birim = this.birim(req);
        if (!file) throw new BadRequestException('Belge seçin.');
        validateUploadedFileSecurity(file, BELGE_UZANTILARI);
        return this.portal.addEvidence(kaynak, id, file, dto, birim);
    }

    @Get('items/:kaynak/:id/evidence/:kanitId')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    async evidence(
        @Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Param('kanitId') kanitId: string,
        @Request() req: any, @Res({ passthrough: true }) res: Response,
    ) {
        const { yol, ad } = await this.portal.evidenceFile(kaynak, id, kanitId, this.birim(req));
        res.set({
            'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
            'Content-Disposition': buildContentDisposition(ad, 'attachment'),
        });
        return new StreamableFile(createReadStream(yol));
    }

    @Post('findings/:id/complete')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    complete(@Param('id') id: string, @Body() dto: TamamlaDto, @Request() req: any) {
        return this.portal.complete(id, dto, this.birim(req));
    }

    @Post('findings/:id/extension')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    requestExtension(@Param('id') id: string, @Body() dto: SureUzatmaDto, @Request() req: any) {
        return this.portal.requestExtension(id, dto, this.birim(req));
    }
}
