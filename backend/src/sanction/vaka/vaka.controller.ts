import { applyDecorators, Body, Controller, Get, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { OturumYeterli, RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { BirimeAcik } from '../../auth/decorators/unit-access.decorator';
import { belgeyiGonder } from '../../common/belge/gonder';
import { CurrentUser } from '../../common/current-user.decorator';
import { buildContentDisposition } from '../../common/file-disposition.util';
import { GoruntulemeKaydi } from '../../common/interceptors/access-log.interceptor';
import { KanitBilgisiDto } from '../../common/kanit/kanit.dto';
import { KANIT_YUKLEME } from '../../common/kanit/kanit.service';
import { MasakService } from '../masak.service';
import { FORM_TANIMI } from './bildirim-formu';
import { BildirimDto, BildirimDuzeltmeDto, DosyaDto, OneriDto, SupheDto, VakaBilgisiDto, VakaIslemDto, VakaKarariDto, VakaListesiDto, VakaNotuDto } from './vaka.dto';
import { VakaService } from './vaka.service';

/** Vakanın her ucu bu yetkilerden birini ister; MASAK Uyum ekranını görebilmek yetmez. */
const Vaka = () => applyDecorators(RequirePermissions('SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE'));
const Dosya = () => UseInterceptors(FileInterceptor('file', KANIT_YUKLEME));

@Controller('sanction')
export class VakaController {
    constructor(private readonly vakalar: VakaService, private readonly tarama: MasakService) { }

    /** Her çalışan şüphelendiği işlemi bildirebilir. Yanıt yalnızca alındığını söyler. */
    @Post('ic-bildirim') @OturumYeterli() @BirimeAcik()
    async icBildirim(@Body() dto: SupheDto, @CurrentUser() user: any) {
        await this.vakalar.supheEkle(dto, 'IC_BILDIRIM', user);
        return { success: true };
    }

    @Get('cases') @Vaka() @GoruntulemeKaydi('MasakVaka')
    liste(@Query() f: VakaListesiDto) { return this.vakalar.listele(f); }

    @Get('cases/form') @Vaka()
    form() { return FORM_TANIMI; }

    @Get('cases/scenarios') @Vaka()
    senaryolar() { return this.vakalar.senaryoSonuclari(); }

    @Post('cases') @RequirePermissions('SANCTION:CASE_WORK')
    async ac(@Body() dto: SupheDto, @CurrentUser() user: any) { return { id: await this.vakalar.supheEkle(dto, 'ELLE', user) }; }

    @Post('cases/scan') @RequirePermissions('SANCTION:CASE_WORK')
    tara(@CurrentUser() user: any) { return this.tarama.tara({ baslatanId: user.id }); }

    @Get('cases/:id') @Vaka() @GoruntulemeKaydi('MasakVaka')
    getir(@Param('id') id: string, @CurrentUser() user: any) { return this.vakalar.getir(id, user); }

    @Put('cases/:id') @RequirePermissions('SANCTION:CASE_WORK')
    bilgi(@Param('id') id: string, @Body() dto: VakaBilgisiDto, @CurrentUser() user: any) { return this.vakalar.bilgiDuzenle(id, dto, user); }

    @Post('cases/:id/workflow') @Vaka()
    islem(@Param('id') id: string, @Body() dto: VakaIslemDto, @CurrentUser() user: any) { return this.vakalar.islem(id, dto, user); }

    @Post('cases/:id/proposal') @RequirePermissions('SANCTION:CASE_WORK')
    oner(@Param('id') id: string, @Body() dto: OneriDto, @CurrentUser() user: any) { return this.vakalar.oner(id, dto, user); }

    @Post('cases/:id/decision') @RequirePermissions('SANCTION:CASE_DECIDE')
    karar(@Param('id') id: string, @Body() dto: VakaKarariDto, @CurrentUser() user: any) { return this.vakalar.karar(id, dto, user); }

    @Post('cases/:id/notes') @Vaka()
    not(@Param('id') id: string, @Body() dto: VakaNotuDto, @CurrentUser() user: any) { return this.vakalar.notEkle(id, dto.metin, user); }

    @Post('cases/:id/evidence') @RequirePermissions('SANCTION:CASE_WORK') @Dosya()
    belge(@Param('id') id: string, @UploadedFile() dosya: Express.Multer.File, @Body() bilgi: KanitBilgisiDto, @CurrentUser() user: any) { return this.vakalar.belgeEkle(id, dosya, bilgi, user); }

    @Put('cases/:id/dossier') @RequirePermissions('SANCTION:CASE_WORK')
    dosya(@Param('id') id: string, @Body() dto: DosyaDto, @CurrentUser() user: any) { return this.vakalar.dosyaKaydet(id, dto, user); }

    @Post('cases/:id/report') @RequirePermissions('SANCTION:CASE_DECIDE') @Dosya()
    bildirim(@Param('id') id: string, @UploadedFile() alindi: Express.Multer.File, @Body() dto: BildirimDto, @CurrentUser() user: any) { return this.vakalar.bildirimKaydet(id, dto, alindi, user); }

    @Put('cases/:id/report') @RequirePermissions('SANCTION:CASE_DECIDE') @Dosya()
    bildirimDuzelt(@Param('id') id: string, @UploadedFile() alindi: Express.Multer.File, @Body() dto: BildirimDuzeltmeDto, @CurrentUser() user: any) { return this.vakalar.bildirimDuzelt(id, dto, alindi, user); }

    @Get('cases/:id/receipt') @Vaka()
    async alindi(@Param('id') id: string, @Res() res: Response) { dosyaGonder(res, await this.vakalar.alindiDosyasi(id)); }

    @Get('cases/:id/pdf') @Vaka()
    async pdf(@Param('id') id: string, @Res() res: Response) {
        const b = await this.vakalar.bildirimPdf(id);
        if ('yol' in b) dosyaGonder(res, b); else belgeyiGonder(res, b);
    }
}

function dosyaGonder(res: Response, { yol, ad }: { yol: string; ad: string }) {
    res.setHeader('Content-Disposition', buildContentDisposition(ad, 'attachment'));
    res.sendFile(yol);
}
