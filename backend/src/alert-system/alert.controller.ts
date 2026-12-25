import { Body, Controller, Get, Param, Post, Put, Query, Request, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { AksiyonDurumuDto, AksiyonDuzeltDto, AksiyonListesiDto } from '../common/aksiyon.dto';
import { KanitBilgisiDto } from '../common/kanit/kanit.dto';
import { KANIT_YUKLEME } from '../common/kanit/kanit.service';
import { RiskAksiyonuDto, UyariAtaDto, UyariIslemDto, UyariListesiDto } from './alert.dto';
import { AlertService } from './alert.service';

/** Risk Yönetiminin uyarı ve aksiyon uçları. Birim, kendisine iletilen uyarıyı Birim Portalı'ndan yanıtlar. */
@Controller('alerts')
export class AlertController {
    constructor(private readonly alertService: AlertService) { }

    @Get()
    @RequirePermissions('RISK:VIEW')
    listele(@Query() filtre: UyariListesiDto) { return this.alertService.listele(filtre); }

    @Get('actions')
    @RequirePermissions('RISK:VIEW')
    aksiyonlar(@Query() filtre: AksiyonListesiDto) { return this.alertService.aksiyonlar(filtre); }

    /** Uyarı atanabilecek birimler ve yanıt verebilecek kişileri */
    @Get('units')
    @RequirePermissions('RISK:EDIT')
    birimler() { return this.alertService.birimler(); }

    @Get(':id')
    @RequirePermissions('RISK:VIEW')
    getir(@Param('id') id: string, @Request() req: any) { return this.alertService.getir(id, req.user); }

    /** Hangi işlemi kimin yapabileceği uyari-akisi.ts içindedir. */
    @Post(':id/workflow')
    @RequirePermissions('RISK:EDIT', 'RISK:ALERT_CLOSE')
    islem(@Param('id') id: string, @Body() dto: UyariIslemDto, @Request() req: any) { return this.alertService.islem(id, dto, req.user); }

    @Post(':id/assign')
    @RequirePermissions('RISK:EDIT')
    ata(@Param('id') id: string, @Body() dto: UyariAtaDto, @Request() req: any) { return this.alertService.ata(id, dto, req.user); }

    @Post(':id/actions')
    @RequirePermissions('RISK:EDIT')
    aksiyonEkle(@Param('id') id: string, @Body() dto: RiskAksiyonuDto, @Request() req: any) { return this.alertService.aksiyonEkle(id, dto, req.user); }

    @Put('actions/:id/status')
    @RequirePermissions('RISK:ALERT_CLOSE')
    aksiyonDurumu(@Param('id') id: string, @Body() dto: AksiyonDurumuDto, @Request() req: any) { return this.alertService.aksiyonDurumu(id, dto, req.user); }

    @Put('actions/:id')
    @RequirePermissions('RISK:ALERT_CLOSE')
    aksiyonDuzelt(@Param('id') id: string, @Body() dto: AksiyonDuzeltDto) { return this.alertService.aksiyonDuzelt(id, dto); }

    @Post('actions/:id/evidence')
    @RequirePermissions('RISK:EDIT')
    @UseInterceptors(FileInterceptor('file', KANIT_YUKLEME))
    kanitEkle(@Param('id') id: string, @UploadedFile() dosya: Express.Multer.File, @Body() dto: KanitBilgisiDto, @Request() req: any) {
        return this.alertService.kanitEkle(id, dosya, dto, req.user);
    }
}
