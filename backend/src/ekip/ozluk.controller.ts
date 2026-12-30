import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Request, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { buildContentDisposition } from '../common/file-disposition.util';
import { KanitService } from '../common/kanit/kanit.service';
import { EgitimService } from './egitim.service';
import { EgitimKarariDto, KatilimDto } from './ekip.dto';
import { DeneyimDto, EgitimDto, GerekceDto, GorevDto, OgrenimDto, OzgecmisDto, SertifikaDto } from './ozluk.dto';
import { belgeyiGonder } from '../common/belge/gonder';
import { OzgecmisService } from './ozgecmis.service';
import { OZLUK_TURLERI, OzlukService, type OzlukTuru } from './ozluk.service';

const BELGE = { limits: { fileSize: 10 * 1024 * 1024 } };

/** Kişi "ben" ya da ekipteki personelin kimliğidir; kimin kaydına erişildiğine servis karar verir. */
@Controller('ozluk/:kisi')
@BeyanAranmaz()
@RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:VIEW')
export class OzlukController {
    constructor(private readonly ozluk: OzlukService, private readonly ozgecmis: OzgecmisService, private readonly egitimler: EgitimService, private readonly kanitlar: KanitService) { }

    @Get()
    oku(@Param('kisi') kisi: string, @Request() req: any) { return this.ozluk.oku(kisi, req.user); }

    @Post('egitimler')
    @UseInterceptors(FileInterceptor('file', BELGE))
    ekleEgitim(@Param('kisi') kisi: string, @Body() dto: EgitimDto, @UploadedFile() dosya: Express.Multer.File, @Request() req: any) { return this.egitimler.ekle(kisi, dto, dosya, req.user); }
    @Get('egitimler/:id')
    egitim(@Param('kisi') kisi: string, @Param('id') id: string, @Request() req: any) { return this.egitimler.ayrinti(kisi, id, req.user); }
    @Put('egitimler/:id') @UseInterceptors(FileInterceptor('file', BELGE))
    duzenleEgitim(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: EgitimDto, @UploadedFile() dosya: Express.Multer.File, @Request() req: any) { return this.egitimler.kisiselDuzenle(kisi, id, dto, dosya, req.user); }
    /** Katılımı yalnızca eğitimin sahibi bildirir. */
    @Post('egitimler/:id/katilim') @UseInterceptors(FileInterceptor('file', BELGE))
    egitimKatilimi(@Param('id') id: string, @Body() dto: KatilimDto, @UploadedFile() dosya: Express.Multer.File, @Request() req: any) { return this.egitimler.katilimBildir(id, dto, dosya, req.user); }
    @Post('egitimler/:id/karar')
    egitimKarari(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: EgitimKarariDto, @Request() req: any) { return this.egitimler.karar(kisi, id, dto, req.user); }

    @Get('belgeler/:id')
    async belge(@Param('id') id: string, @Request() req: any, @Res() res: Response) {
        const { yol, ad } = await this.kanitlar.dosya(id, req.user);
        res.setHeader('Content-Disposition', buildContentDisposition(ad, 'attachment'));
        res.sendFile(yol);
    }
    @Post('sertifikalar/:id/belge') @UseInterceptors(FileInterceptor('file', BELGE))
    sertifikaBelgesi(@Param('kisi') kisi: string, @Param('id') id: string, @UploadedFile() dosya: Express.Multer.File, @Request() req: any) { return this.egitimler.sertifikaBelgesi(kisi, id, dosya, req.user); }

    @Post('sertifikalar')
    ekleSertifika(@Param('kisi') kisi: string, @Body() dto: SertifikaDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'sertifikalar', dto, req.user); }
    @Put('sertifikalar/:id')
    duzenleSertifika(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: SertifikaDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'sertifikalar', id, dto, req.user); }

    @Post('deneyimler')
    ekleDeneyim(@Param('kisi') kisi: string, @Body() dto: DeneyimDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'deneyimler', dto, req.user); }
    @Put('deneyimler/:id')
    duzenleDeneyim(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: DeneyimDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'deneyimler', id, dto, req.user); }

    @Post('ogrenimler')
    ekleOgrenim(@Param('kisi') kisi: string, @Body() dto: OgrenimDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'ogrenimler', dto, req.user); }
    @Put('ogrenimler/:id')
    duzenleOgrenim(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: OgrenimDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'ogrenimler', id, dto, req.user); }

    @Post('gorevler')
    ekleGorev(@Param('kisi') kisi: string, @Body() dto: GorevDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'gorevler', dto, req.user); }
    @Put('gorevler/:id')
    duzenleGorev(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: GorevDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'gorevler', id, dto, req.user); }

    @Post('ozgecmis') @HttpCode(200)
    async ozgecmisAl(@Param('kisi') kisi: string, @Body() dto: OzgecmisDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.ozgecmis.belge(kisi, dto, req.user)); }

    @Post('fotograf') @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
    fotograf(@Param('kisi') kisi: string, @UploadedFile() dosya: Express.Multer.File, @Request() req: any) { return this.ozgecmis.fotografYukle(kisi, dosya, req.user); }
    @Delete('fotograf')
    fotografSil(@Param('kisi') kisi: string, @Request() req: any) { return this.ozgecmis.fotografKaldir(kisi, req.user); }

    @Delete(':tur/:id')
    sil(@Param('kisi') kisi: string, @Param('tur') tur: OzlukTuru, @Param('id') id: string, @Body() { gerekce }: GerekceDto, @Request() req: any) {
        if (!OZLUK_TURLERI.includes(tur)) throw new BadRequestException('Kayıt türü geçersiz.');
        if (tur === 'egitimler') return this.egitimler.sil(kisi, id, gerekce, req.user);
        return this.ozluk.sil(kisi, tur, id, gerekce, req.user);
    }
}
