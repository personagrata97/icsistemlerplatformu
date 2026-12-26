import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { METIN_SAHIPLERI } from '../common/ayar-sahibi';
import { CurrentUser } from '../common/current-user.decorator';
import { DenemeDto, GidenListesiDto, MetinDto } from './eposta.dto';
import { EpostaService } from './eposta.service';

@Controller('eposta')
@RequirePermissions(...METIN_SAHIPLERI)
export class EpostaController {
    constructor(private readonly servis: EpostaService) { }

    @Get('metinler') metinler(@CurrentUser() user: any) { return this.servis.metinler(user); }
    @Get('metinler/:kod') metin(@Param('kod') kod: string, @CurrentUser() user: any) { return this.servis.metin(kod, user); }
    @Put('metinler/:kod') kaydet(@Param('kod') kod: string, @Body() dto: MetinDto, @CurrentUser() user: any) { return this.servis.metniKaydet(kod, dto, user); }
    @Post('metinler/:kod/onizle') onizle(@Param('kod') kod: string, @Body() dto: MetinDto, @CurrentUser() user: any) { return this.servis.onizle(kod, dto, user); }

    @Get('giden') giden(@Query() f: GidenListesiDto, @CurrentUser() user: any) { return this.servis.giden(f, user); }
    @Post('giden/:id/yeniden') yeniden(@Param('id') id: string, @CurrentUser() user: any) { return this.servis.yenidenGonder(id, user); }

    @Get('baglanti') @RequirePermissions('ADMIN:PARAM_EDIT') baglanti() { return this.servis.baglanti(); }
    @Post('dene') @RequirePermissions('ADMIN:PARAM_EDIT') dene(@Body() dto: DenemeDto) { return this.servis.dene(dto.kime); }
}
