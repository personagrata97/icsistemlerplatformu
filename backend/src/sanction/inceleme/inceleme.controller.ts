import { Body, Controller, Get, Param, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { CurrentUser } from '../../common/current-user.decorator';
import { GoruntulemeKaydi } from '../../common/interceptors/access-log.interceptor';
import { KanitBilgisiDto } from '../../common/kanit/kanit.dto';
import { KANIT_YUKLEME } from '../../common/kanit/kanit.service';
import { IncelemeAcDto, IncelemeDto, IncelemeIslemDto, IncelemeListesiDto, IncelemeSonucuDto, MusteriRiskiListesiDto } from './inceleme.dto';
import { IncelemeService } from './inceleme.service';
import { MusteriRiskiService } from './musteri-riski.service';

@Controller('sanction')
export class IncelemeController {
    constructor(private readonly incelemeler: IncelemeService, private readonly riskler: MusteriRiskiService) { }

    @Get('customer-risks') @RequirePermissions('SANCTION:VIEW')
    riskListesi(@Query() f: MusteriRiskiListesiDto) { return this.riskler.listele(f); }

    @Post('customer-risks/refresh') @RequirePermissions('SANCTION:SCREEN')
    puanlariYenile() { return this.incelemeler.puanlariYenile(); }

    @Get('reviews') @RequirePermissions('SANCTION:VIEW')
    liste(@Query() f: IncelemeListesiDto) { return this.incelemeler.listele(f); }

    @Post('reviews') @RequirePermissions('SANCTION:MATCH_DECIDE')
    ac(@Body() dto: IncelemeAcDto, @CurrentUser() user: any) { return this.incelemeler.ac(dto, user); }

    @Get('reviews/:id') @RequirePermissions('SANCTION:VIEW') @GoruntulemeKaydi('MusteriIncelemesi')
    getir(@Param('id') id: string, @CurrentUser() user: any) { return this.incelemeler.getir(id, user); }

    @Put('reviews/:id') @RequirePermissions('SANCTION:MATCH_DECIDE')
    kaydet(@Param('id') id: string, @Body() dto: IncelemeDto, @CurrentUser() user: any) { return this.incelemeler.kaydet(id, dto, user); }

    @Post('reviews/:id/result') @RequirePermissions('SANCTION:MATCH_DECIDE')
    oner(@Param('id') id: string, @Body() dto: IncelemeSonucuDto, @CurrentUser() user: any) { return this.incelemeler.oner(id, dto, user); }

    /** Hangi işlemi kimin yapabileceği inceleme-akisi.ts içindedir. */
    @Post('reviews/:id/workflow') @RequirePermissions('SANCTION:VIEW')
    islem(@Param('id') id: string, @Body() dto: IncelemeIslemDto, @CurrentUser() user: any) { return this.incelemeler.islem(id, dto, user); }

    @Post('reviews/:id/evidence') @RequirePermissions('SANCTION:MATCH_DECIDE') @UseInterceptors(FileInterceptor('file', KANIT_YUKLEME))
    belge(@Param('id') id: string, @UploadedFile() dosya: Express.Multer.File, @Body() bilgi: KanitBilgisiDto, @CurrentUser() user: any) { return this.incelemeler.belgeEkle(id, dosya, bilgi, user); }
}
