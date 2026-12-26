import {
    Body, Controller, ForbiddenException, Get, Param, ParseEnumPipe, Post, Put, Request, Res, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { createReadStream } from 'fs';
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import { yetkiliMi } from '../auth/permission.util';
import { buildContentDisposition } from '../common/file-disposition.util';
import { KANIT_YUKLEME } from '../common/kanit/kanit.service';
import { AksiyonDto, KanitDto, SureUzatmaDto, TamamlaDto, YanitDto } from './dto/unit-portal.dto';
import { DegerlendirmeService } from '../control/degerlendirme.service';
import { DegerlendirmeYanitiDto } from '../control/kontrol.dto';
import { type PortalKisisi, UnitPortalService } from './unit-portal.service';
import { Kaynak, KAYNAK_YETKISI, KAYNAKLAR } from './unit-portal.types';
import { RiskKabuluTalebiDto } from '../risk-kabulu/risk-kabulu.dto';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

const kaynakPipe = new ParseEnumPipe(Object.fromEntries(KAYNAKLAR.map(k => [k, k])));

/** Birim kullanıcısının kendi birimine iletilen kayıtlar. Yetki, birim rolü ve kullanıcının birimiyle sınırlıdır. */
@BirimeAcik()
@Controller('portal')
export class UnitPortalController {
    constructor(private readonly portal: UnitPortalService, private readonly degerlendirmeler: DegerlendirmeService) { }

    private kisi(req: any): PortalKisisi {
        if (!req.user.birimler.length) throw new ForbiddenException('Hesabınıza birim tanımlanmamış. Sistem yöneticinize başvurun.');
        return { id: req.user.id, ad: req.user.displayName || req.user.username, birimler: req.user.birimler, kaynaklar: KAYNAKLAR.filter(k => yetkiliMi(req.user, KAYNAK_YETKISI[k])) };
    }

    @Get('assessments')
    @RequirePermissions('CONTROL:UNIT_RESPOND')
    assessments(@Request() req: any) {
        return this.degerlendirmeler.biriminListesi(this.kisi(req).birimler);
    }

    @Get('assessments/:id')
    @RequirePermissions('CONTROL:UNIT_RESPOND')
    assessment(@Param('id') id: string, @Request() req: any) {
        return this.degerlendirmeler.biriminDetayi(id, this.kisi(req).birimler);
    }

    @Put('assessments/:id')
    @RequirePermissions('CONTROL:UNIT_RESPOND')
    answerAssessment(@Param('id') id: string, @Body() dto: DegerlendirmeYanitiDto, @Request() req: any) {
        return this.degerlendirmeler.yanitla(id, dto, this.kisi(req).birimler, req.user.id);
    }

    @Get('items')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    list(@Request() req: any) {
        return this.portal.list(this.kisi(req));
    }

    @Get('items/:kaynak/:id')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    detail(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Request() req: any) {
        return this.portal.detail(kaynak, id, this.kisi(req));
    }

    @Post('items/:kaynak/:id/response')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    respond(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Body() dto: YanitDto, @Request() req: any) {
        return this.portal.respond(kaynak, id, dto, this.kisi(req));
    }

    @Get('items/:kaynak/:id/risk-acceptance')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND')
    acceptanceInfo(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Request() req: any) {
        return this.portal.kabulHazirligi(kaynak, id, this.kisi(req));
    }

    @Post('items/:kaynak/:id/risk-acceptance')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND')
    requestAcceptance(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Body() dto: RiskKabuluTalebiDto, @Request() req: any) {
        return this.portal.kabulIste(kaynak, id, dto, this.kisi(req), req.user);
    }

    @Post('items/:kaynak/:id/actions')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    addAction(@Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Body() dto: AksiyonDto, @Request() req: any) {
        return this.portal.addAction(kaynak, id, dto, this.kisi(req));
    }

    @Post('items/:kaynak/:id/evidence')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    @UseInterceptors(FileInterceptor('file', KANIT_YUKLEME))
    addEvidence(
        @Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string,
        @UploadedFile() file: Express.Multer.File, @Body() dto: KanitDto, @Request() req: any,
    ) {
        return this.portal.addEvidence(kaynak, id, file, dto, this.kisi(req));
    }

    @Get('items/:kaynak/:id/evidence/:kanitId')
    @RequirePermissions('AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND')
    async evidence(
        @Param('kaynak', kaynakPipe) kaynak: Kaynak, @Param('id') id: string, @Param('kanitId') kanitId: string,
        @Request() req: any, @Res({ passthrough: true }) res: Response,
    ) {
        const { yol, ad } = await this.portal.evidenceFile(kaynak, id, kanitId, this.kisi(req));
        res.set({
            'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
            'Content-Disposition': buildContentDisposition(ad, 'attachment'),
        });
        return new StreamableFile(createReadStream(yol));
    }

    @Post('findings/:id/complete')
    @RequirePermissions('AUDIT:UNIT_RESPOND')
    complete(@Param('id') id: string, @Body() dto: TamamlaDto, @Request() req: any) {
        return this.portal.complete(id, dto, this.kisi(req));
    }

    @Post('findings/:id/extension')
    @RequirePermissions('AUDIT:UNIT_RESPOND')
    @UseInterceptors(FileInterceptor('file', KANIT_YUKLEME))
    requestExtension(@Param('id') id: string, @Body() dto: SureUzatmaDto, @UploadedFile() dosya: Express.Multer.File | undefined, @Request() req: any) {
        return this.portal.requestExtension(id, dto, dosya, this.kisi(req));
    }

    @Post('findings/:id/extension/:talepId/geri-cek')
    @RequirePermissions('AUDIT:UNIT_RESPOND')
    withdrawExtension(@Param('id') id: string, @Param('talepId') talepId: string, @Request() req: any) {
        return this.portal.withdrawExtension(id, talepId, this.kisi(req));
    }
}
