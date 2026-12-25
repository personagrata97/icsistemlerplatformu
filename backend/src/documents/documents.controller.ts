import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { buildContentDisposition } from '../common/file-disposition.util';
import { DayanakAramaDto } from './dayanak.dto';
import { DayanakService } from './dayanak.service';
import { BelgeAdiDto, BelgeDosyasiDto, BelgeListesiDto, BelgeSilDto, BelgeSurumuDto, YeniBelgeDto } from './documents.dto';
import { DocumentsService } from './documents.service';

const DOSYA = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }));

@Controller('documents')
export class DocumentsController {
    constructor(private readonly belgeler: DocumentsService, private readonly dayanak: DayanakService) { }

    @Get()
    @RequirePermissions('DOCUMENT:VIEW')
    liste(@Query() { bolum }: BelgeListesiDto, @CurrentUser() user: any) { return this.belgeler.liste(bolum, user); }

    /** Aranan metin bulgu taslağı olduğu için adrese yazılmaz, gövdeyle gelir. */
    @Post('dayanak') @HttpCode(HttpStatus.OK)
    @RequirePermissions('DOCUMENT:VIEW')
    dayanakAra(@Body() dto: DayanakAramaDto, @CurrentUser() user: any) { return this.dayanak.ara(dto.metin, user); }

    @Get(':id/surumler')
    @RequirePermissions('DOCUMENT:VIEW')
    surumler(@Param('id') id: string, @CurrentUser() user: any) { return this.belgeler.surumler(id, user); }

    @Get(':id/dosya')
    @RequirePermissions('DOCUMENT:VIEW')
    async dosya(@Param('id') id: string, @Query() { surum, ac }: BelgeDosyasiDto, @CurrentUser() user: any, @Res() res: Response) {
        const { yol, tur, ad } = await this.belgeler.dosya(id, surum, ac === '1', user);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', tur);
        res.setHeader('Content-Disposition', buildContentDisposition(ad, ac === '1' ? 'inline' : 'attachment'));
        res.sendFile(yol);
    }

    @Post()
    @RequirePermissions('DOCUMENT:MANAGE')
    @DOSYA()
    ekle(@UploadedFile() file: Express.Multer.File, @Body() dto: YeniBelgeDto, @CurrentUser() user: any) { return this.belgeler.ekle(file, dto, user); }

    @Patch(':id')
    @RequirePermissions('DOCUMENT:MANAGE')
    adiniDegistir(@Param('id') id: string, @Body() dto: BelgeAdiDto, @CurrentUser() user: any) { return this.belgeler.adiniDegistir(id, dto.ad, user); }

    @Post(':id/surumler')
    @RequirePermissions('DOCUMENT:MANAGE')
    @DOSYA()
    yeniSurum(@Param('id') id: string, @UploadedFile() file: Express.Multer.File, @Body() dto: BelgeSurumuDto, @CurrentUser() user: any) { return this.belgeler.yeniSurum(id, file, dto.not, user); }

    @Delete(':id')
    @RequirePermissions('DOCUMENT:DELETE')
    sil(@Param('id') id: string, @Body() dto: BelgeSilDto, @CurrentUser() user: any) { return this.belgeler.sil(id, dto.gerekce, user); }
}
