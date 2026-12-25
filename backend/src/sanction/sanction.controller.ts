import { Controller, Get, Post, Body, Query, Param, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SanctionService } from './sanction.service';
import { GerekceDto } from '../common/gerekce.dto';
import { KurumIciKayitDto, YaptirimSorgusuDto } from './sanction.dto';
import { LISTE_BOYUTU, YaptirimListesiService } from './yaptirim-listesi.service';
import { YaptirimTaramaService } from './yaptirim-tarama.service';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

const LISTE_DOSYASI = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: LISTE_BOYUTU } }));

@Controller('sanction')
export class SanctionController {
    constructor(
        private readonly sanctionService: SanctionService,
        private readonly tarama: YaptirimTaramaService,
        private readonly liste: YaptirimListesiService,
    ) { }

    @Get('dashboard')
    @RequirePermissions('SANCTION:VIEW')
    async getDashboardStats() {
        return this.sanctionService.getDashboardStats();
    }

    /** Ad ya da kimlik numarasıyla liste sorgusu */
    @Post('query')
    @RequirePermissions('SANCTION:SCREEN')
    sorgula(@Body() dto: YaptirimSorgusuDto, @Req() req: any) {
        return this.tarama.sorgula(dto.aranan, dto.dogumTarihi ? new Date(dto.dogumTarihi) : null, req.user.displayName);
    }

    @Post('screening/customer/:id')
    @RequirePermissions('SANCTION:SCREEN')
    musteriTara(@Param('id') id: string, @Req() req: any) {
        return this.tarama.musteriTara(id, req.user.displayName);
    }

    @Post('screening/portfolio')
    @RequirePermissions('SANCTION:SCREEN')
    portfoyTara(@Req() req: any) {
        return this.tarama.tara(req.user.displayName, 'MANUEL');
    }

    @Get('lists')
    @RequirePermissions('SANCTION:VIEW')
    listeler() {
        return this.liste.listeler();
    }

    /** Dosyayı yazmadan inceler: eklenen, çıkan ve değişen kayıtlar */
    @Post('lists/check')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    @LISTE_DOSYASI()
    listeIncele(@UploadedFile() file: Express.Multer.File) {
        return this.liste.incele(file);
    }

    @Post('lists/import')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    @LISTE_DOSYASI()
    listeYukle(@UploadedFile() file: Express.Multer.File, @Req() req: any, @Query('onay') onay?: string, @Query('jobId') jobId?: string) {
        return this.liste.yukle(file, onay === 'true', req.user, jobId);
    }

    @Post('lists/custom/entities')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    kurumIciEkle(@Body() dto: KurumIciKayitDto, @Req() req: any) {
        return this.liste.kurumIciEkle(dto, req.user.displayName);
    }

    @Post('lists/custom/entities/:id/remove')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    kurumIciCikar(@Param('id') id: string, @Body() dto: GerekceDto, @Req() req: any) {
        return this.liste.kurumIciCikar(id, dto.gerekce, req.user.displayName);
    }

    @Get('lists/:kod/updates')
    @RequirePermissions('SANCTION:VIEW')
    listeGecmisi(@Param('kod') kod: string) {
        return this.liste.gecmis(kod);
    }

    @Get('lists/:kod/entities')
    @RequirePermissions('SANCTION:VIEW')
    listeKayitlari(@Param('kod') kod: string, @Query() sorgu: Record<string, string>) {
        return this.liste.kayitlariGetir(kod, sorgu);
    }

    @Get('history')
    @RequirePermissions('SANCTION:VIEW')
    getHistory(@Query() sorgu: Record<string, string>) {
        return this.sanctionService.getHistory(sorgu);
    }

}
