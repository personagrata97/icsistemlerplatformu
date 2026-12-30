import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { IndependenceGuard } from '../../auth/guards/independence.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { buildContentDisposition } from '../../common/file-disposition.util';
import { GerekceDto } from '../../common/gerekce.dto';
import { KANIT_YUKLEME } from '../../common/kanit/kanit.service';
import { BelgeTalebiService } from './belge-talebi.service';
import { DenetimEpostasiService } from './denetim-epostasi.service';
import { DenetimKlasoruService } from './denetim-klasoru.service';
import { BelgeIadeDto, BelgeKabulDto, BelgeKanitiDto, BelgeTalebiDto, BelgeTalebiDuzenleDto, EpostaKanitiDto, KlasorDto } from './yazisma.dto';

/** Dışarıdan gelen içerik tarayıcıda açılmaz, yalnızca iner. */
function ver(res: Response, { ad, icerik }: { ad: string; icerik: Buffer }) {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Type': 'application/octet-stream', 'Content-Disposition': buildContentDisposition(ad, 'attachment') }).send(icerik);
}

@Controller('audit/:auditId/epostalar')
@UseGuards(IndependenceGuard)
export class DenetimEpostasiController {
    constructor(private readonly epostalar: DenetimEpostasiService) { }

    @Get() @RequirePermissions('AUDIT:VIEW')
    liste(@Param('auditId') auditId: string, @CurrentUser() user: any) { return this.epostalar.liste(auditId, user); }

    @Post() @RequirePermissions('AUDIT:EDIT') @UseInterceptors(FileInterceptor('file', KANIT_YUKLEME))
    ekle(@Param('auditId') auditId: string, @UploadedFile() dosya: Express.Multer.File, @CurrentUser() user: any) { return this.epostalar.ekle(auditId, dosya, user); }

    @Get(':id') @RequirePermissions('AUDIT:VIEW')
    ayrinti(@Param('auditId') auditId: string, @Param('id') id: string, @CurrentUser() user: any) { return this.epostalar.ayrinti(auditId, id, user); }

    @Get(':id/dosya') @RequirePermissions('AUDIT:VIEW')
    async dosya(@Param('auditId') auditId: string, @Param('id') id: string, @CurrentUser() user: any, @Res() res: Response) { ver(res, await this.epostalar.dosya(auditId, id, user)); }

    @Get(':id/ekler/:sira') @RequirePermissions('AUDIT:VIEW')
    async ek(@Param('auditId') auditId: string, @Param('id') id: string, @Param('sira', ParseIntPipe) sira: number, @CurrentUser() user: any, @Res() res: Response) { ver(res, await this.epostalar.ek(auditId, id, sira, user)); }

    @Post(':id/kanit') @RequirePermissions('AUDIT:EDIT')
    kanitYap(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: EpostaKanitiDto, @CurrentUser() user: any) { return this.epostalar.kanitYap(auditId, id, dto, user); }

    @Delete(':id') @RequirePermissions('AUDIT:EDIT')
    sil(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: GerekceDto, @CurrentUser() user: any) { return this.epostalar.sil(auditId, id, dto.gerekce, user); }
}

@Controller('audit/:auditId/klasorler')
@UseGuards(IndependenceGuard)
export class DenetimKlasoruController {
    constructor(private readonly klasorler: DenetimKlasoruService) { }

    @Get() @RequirePermissions('AUDIT:VIEW')
    liste(@Param('auditId') auditId: string, @CurrentUser() user: any) { return this.klasorler.liste(auditId, user); }

    @Post() @RequirePermissions('AUDIT:EDIT')
    ekle(@Param('auditId') auditId: string, @Body() dto: KlasorDto, @CurrentUser() user: any) { return this.klasorler.ekle(auditId, dto, user); }

    @Put(':id') @RequirePermissions('AUDIT:EDIT')
    duzenle(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: KlasorDto, @CurrentUser() user: any) { return this.klasorler.duzenle(auditId, id, dto, user); }

    @Delete(':id') @RequirePermissions('AUDIT:EDIT')
    sil(@Param('auditId') auditId: string, @Param('id') id: string, @CurrentUser() user: any) { return this.klasorler.sil(auditId, id, user); }
}

/** Birimin gönderdiği dosyalar ortak kanıt adresinden iner (kanit/:id/file). */
@Controller('audit/:auditId/belge-talepleri')
@UseGuards(IndependenceGuard)
export class BelgeTalebiController {
    constructor(private readonly talepler: BelgeTalebiService) { }

    @Get() @RequirePermissions('AUDIT:VIEW')
    liste(@Param('auditId') auditId: string, @CurrentUser() user: any) { return this.talepler.liste(auditId, user); }

    @Get('secenekler') @RequirePermissions('AUDIT:EDIT')
    secenekler(@Param('auditId') auditId: string, @CurrentUser() user: any) { return this.talepler.secenekler(auditId, user); }

    @Post() @RequirePermissions('AUDIT:EDIT')
    iste(@Param('auditId') auditId: string, @Body() dto: BelgeTalebiDto, @CurrentUser() user: any) { return this.talepler.iste(auditId, dto, user); }

    @Put(':id') @RequirePermissions('AUDIT:EDIT')
    duzenle(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: BelgeTalebiDuzenleDto, @CurrentUser() user: any) { return this.talepler.duzenle(auditId, id, dto, user); }

    @Post(':id/kabul') @RequirePermissions('AUDIT:EDIT')
    kabul(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: BelgeKabulDto, @CurrentUser() user: any) { return this.talepler.kabul(auditId, id, dto.not, user); }

    @Post(':id/iade') @RequirePermissions('AUDIT:EDIT')
    iade(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: BelgeIadeDto, @CurrentUser() user: any) { return this.talepler.iade(auditId, id, dto, user); }

    @Post(':id/geri-cek') @RequirePermissions('AUDIT:EDIT')
    geriCek(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: GerekceDto, @CurrentUser() user: any) { return this.talepler.geriCek(auditId, id, dto.gerekce, user); }

    @Post(':id/kanit') @RequirePermissions('AUDIT:EDIT')
    kanitYap(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: BelgeKanitiDto, @CurrentUser() user: any) { return this.talepler.kanitYap(auditId, id, dto, user); }
}
