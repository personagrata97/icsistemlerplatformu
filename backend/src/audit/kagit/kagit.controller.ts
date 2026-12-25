import { Body, Controller, Delete, Get, Param, Post, Put, Query, Request, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { IndependenceGuard } from '../../auth/guards/independence.guard';
import { BeyanAranmaz } from '../../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { buildContentDisposition } from '../../common/file-disposition.util';
import { KagitIslemDto, SablonDto, SablondanKagitDto, YeniKagitDto, YeniSurumDto } from './kagit.dto';
import { KagitService } from './kagit.service';
import { SablonService } from './sablon.service';

const DOSYA = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }));
function dosyayiVer(res: Response, { yol, ad }: { yol: string; ad: string }, ac = false) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', buildContentDisposition(ad, ac ? 'inline' : 'attachment'));
    res.sendFile(yol);
}

/** Çalışma kâğıdı şablonları denetime bağlı değildir. */
@Controller('audit/kagit-sablonlari')
@UseGuards(IndependenceGuard)
@BeyanAranmaz()
export class SablonController {
    constructor(private readonly sablonlar: SablonService) { }

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    liste() { return this.sablonlar.liste(); }

    @Get(':id/dosya')
    @RequirePermissions('AUDIT:VIEW')
    async dosya(@Param('id') id: string, @Res() res: Response) { dosyayiVer(res, await this.sablonlar.dosya(id)); }

    @Post()
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH')
    @DOSYA()
    ekle(@UploadedFile() file: Express.Multer.File, @Body() dto: SablonDto) { return this.sablonlar.ekle(file, dto); }

    @Put(':id')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH')
    @DOSYA()
    duzenle(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined, @Body() dto: SablonDto) { return this.sablonlar.duzenle(id, file, dto); }

    @Delete(':id')
    @RequirePermissions('AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH')
    sil(@Param('id') id: string) { return this.sablonlar.sil(id); }
}

@Controller('audit/workpapers')
@UseGuards(IndependenceGuard)
export class KagitController {
    constructor(private readonly kagitlar: KagitService) { }

    @Get(':auditId')
    @RequirePermissions('AUDIT:VIEW')
    liste(@Param('auditId') auditId: string, @Query('ek') ek: string | undefined, @Request() req: any) { return this.kagitlar.liste(auditId, ek === '1', req.user); }

    @Post(':auditId')
    @RequirePermissions('AUDIT:EDIT')
    @DOSYA()
    ekle(@Param('auditId') auditId: string, @UploadedFile() file: Express.Multer.File, @Body() dto: YeniKagitDto, @Request() req: any) { return this.kagitlar.ekle(auditId, file, dto, req.user); }

    @Post(':auditId/sablon/:sablonId')
    @RequirePermissions('AUDIT:EDIT')
    sablondan(@Param('auditId') auditId: string, @Param('sablonId') sablonId: string, @Body() dto: SablondanKagitDto, @Request() req: any) {
        return this.kagitlar.sablondanEkle(auditId, sablonId, dto.baslik, req.user);
    }

    @Get(':id/dosya')
    @RequirePermissions('AUDIT:VIEW')
    async dosya(@Param('id') id: string, @Query('surum') surum: string | undefined, @Query('ac') ac: string | undefined, @Request() req: any, @Res() res: Response) {
        dosyayiVer(res, await this.kagitlar.dosya(id, surum ? Number(surum) : undefined, req.user), ac === '1');
    }

    @Put(':id/dosya')
    @RequirePermissions('AUDIT:EDIT')
    @DOSYA()
    yeniSurum(@Param('id') id: string, @UploadedFile() file: Express.Multer.File, @Body() dto: YeniSurumDto, @Request() req: any) { return this.kagitlar.yeniSurum(id, file, dto.not, req.user); }

    /** Kimin hangi işlemi yapabileceği akış tablosundadır. */
    @Post(':id/islem')
    @RequirePermissions('AUDIT:EDIT', 'AUDIT:FINDING_SUPERVISE')
    islem(@Param('id') id: string, @Body() dto: KagitIslemDto, @Request() req: any) { return this.kagitlar.islem(id, dto, req.user); }
}
