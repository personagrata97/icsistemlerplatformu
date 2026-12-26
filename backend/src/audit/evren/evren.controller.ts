import { Body, Controller, Delete, Get, Param, ParseEnumPipe, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { CurrentUser } from '../../common/current-user.decorator';
import { BirimlerEkleDto, DegerlendirmeDto, DegerlendirmeOnizlemeDto, EvrenDuzenleDto, EvrenIslemDto, KonuDto, KontrolleriAlDto, SurecDto, SurecKontroluDto, SurecRiskiDto } from './evren.dto';
import { EvrenService, type Oge, OGELER } from './evren.service';

const Tur = () => Param('tur', new ParseEnumPipe(Object.fromEntries(OGELER.map(o => [o, o]))));

@Controller('audit/evren')
export class EvrenController {
    constructor(private evren: EvrenService) { }

    @Get() @RequirePermissions('AUDIT:VIEW')
    listele() { return this.evren.listele(); }

    @Get('secim') @RequirePermissions('AUDIT:VIEW')
    secim() { return this.evren.secim(); }

    @Get('eklenebilir') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    eklenebilir() { return this.evren.eklenebilir(); }

    @Get('kontroller') @RequirePermissions('AUDIT:VIEW')
    kontroller(@Query('birimId') birimId?: string) { return this.evren.kontroller(birimId ? String(birimId) : undefined); }

    @Post('birimler') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    birimleriEkle(@Body() dto: BirimlerEkleDto) { return this.evren.birimleriEkle(dto); }

    @Post('konular') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    konuEkle(@Body() dto: KonuDto) { return this.evren.konuEkle(dto); }

    // ------------------------------------------------------------ Süreç, risk ve kontrol
    @Put('surecler/:id') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    surecGuncelle(@Param('id') id: string, @Body() dto: SurecDto) { return this.evren.surecKaydet(id, null, dto); }

    @Post('surecler/:id/riskler') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    riskEkle(@Param('id') id: string, @Body() dto: SurecRiskiDto) { return this.evren.riskKaydet(null, id, dto); }

    @Put('riskler/:id') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    riskGuncelle(@Param('id') id: string, @Body() dto: SurecRiskiDto) { return this.evren.riskKaydet(id, null, dto); }

    @Post('riskler/:id/kontroller') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    kontrolEkle(@Param('id') id: string, @Body() dto: SurecKontroluDto) { return this.evren.kontrolKaydet(null, id, dto); }

    @Put('kontroller/:id') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    kontrolGuncelle(@Param('id') id: string, @Body() dto: SurecKontroluDto) { return this.evren.kontrolKaydet(id, null, dto); }

    @Delete('oge/:tur/:id') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    ogeKaldir(@Tur() tur: Oge, @Param('id') id: string) { return this.evren.ogeKaldir(tur, id); }

    @Post('oge/:tur/:id/geri-al') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    ogeGeriAl(@Tur() tur: Oge, @Param('id') id: string) { return this.evren.ogeGeriAl(tur, id); }

    // ------------------------------------------------------------ Tek kayıt
    @Get(':id') @RequirePermissions('AUDIT:VIEW')
    getir(@Param('id') id: string, @CurrentUser() user: any) { return this.evren.getir(id, user); }

    @Put(':id') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    guncelle(@Param('id') id: string, @Body() dto: EvrenDuzenleDto, @CurrentUser() user: any) { return this.evren.guncelle(id, dto, user); }

    @Post(':id/onizle') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    onizle(@Param('id') id: string, @Body() dto: DegerlendirmeOnizlemeDto) { return this.evren.onizle(id, dto); }

    @Post(':id/degerlendir') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    degerlendir(@Param('id') id: string, @Body() dto: DegerlendirmeDto, @CurrentUser() user: any) { return this.evren.degerlendir(id, dto, user); }

    @Post(':id/islem') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    islem(@Param('id') id: string, @Body() dto: EvrenIslemDto, @CurrentUser() user: any) { return this.evren.islem(id, dto, user); }

    @Get(':id/surecler') @RequirePermissions('AUDIT:VIEW')
    surecler(@Param('id') id: string) { return this.evren.surecler(id); }

    @Post(':id/surecler') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    surecEkle(@Param('id') id: string, @Body() dto: SurecDto) { return this.evren.surecKaydet(null, id, dto); }

    @Get(':id/alinabilir') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    alinabilir(@Param('id') id: string) { return this.evren.alinabilir(id); }

    @Post(':id/kontroller-al') @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    kontrolleriAl(@Param('id') id: string, @Body() dto: KontrolleriAlDto) { return this.evren.kontrolleriAl(id, dto); }
}
