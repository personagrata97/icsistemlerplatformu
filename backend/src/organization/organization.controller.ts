import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { OturumYeterli, RequirePermissions } from '../auth/decorators/permissions.decorator';
import { BirimBaglaDto, BirimDto, BirimPasifDto, SiraDto, KadroBaglaDto, KadroDto, KadroDurumDto } from './organizasyon.dto';
import { OrganizationService } from './organization.service';
import { KadroService } from './kadro.service';

@Controller('organization')
@RequirePermissions('ADMIN:ORG_MANAGE')
export class OrganizationController {
    constructor(private readonly birimler: OrganizationService, private readonly kadro: KadroService) { }

    @Get('units') @OturumYeterli() liste() { return this.birimler.birimler(); }
    @Get('yonetim') yonetim() { return this.birimler.yonetim(); }
    @Get('kisiler') kisiler() { return this.birimler.kisiler(); }

    @Get('titles') @OturumYeterli() kadroListesi(@Query('module') modul?: string) { return this.kadro.secilebilir(modul); }
    @Get('titles/yonetim') kadroYonetim() { return this.kadro.yonetim(); }
    @Post('titles') kadroEkle(@Body() dto: KadroDto) { return this.kadro.ekle(dto); }
    @Post('titles/bagla') kadroBagla(@Body() dto: KadroBaglaDto) { return this.kadro.bagla(dto.ad, dto.kadroId); }
    @Post('titles/ornek') kadroOrnek() { return this.kadro.ornek(); }
    @Put('titles/:id') kadroGuncelle(@Param('id') id: string, @Body() dto: KadroDto) { return this.kadro.guncelle(id, dto); }
    @Post('titles/:id/sira') kadroSirala(@Param('id') id: string, @Body() dto: SiraDto) { return this.kadro.sirala(id, dto.yon); }
    @Post('titles/:id/durum') kadroDurum(@Param('id') id: string, @Body() dto: KadroDurumDto) { return this.kadro.durum(id, dto.aktif); }
    @Delete('titles/:id') kadroSil(@Param('id') id: string) { return this.kadro.sil(id); }

    @Post() ekle(@Body() dto: BirimDto) { return this.birimler.ekle(dto); }
    @Post('bagla') bagla(@Body() dto: BirimBaglaDto) { return this.birimler.bagla(dto.ad, dto.birimId); }
    @Post('ornek') ornek() { return this.birimler.ornek(); }
    @Put(':id') guncelle(@Param('id') id: string, @Body() dto: BirimDto) { return this.birimler.guncelle(id, dto); }
    @Post(':id/pasif') pasifeAl(@Param('id') id: string, @Body() dto: BirimPasifDto) { return this.birimler.pasifeAl(id, dto); }
    @Post(':id/etkin') etkinlestir(@Param('id') id: string) { return this.birimler.etkinlestir(id); }
    @Post(':id/sira') sirala(@Param('id') id: string, @Body() dto: SiraDto) { return this.birimler.sirala(id, dto.yon); }
    @Delete(':id') sil(@Param('id') id: string) { return this.birimler.sil(id); }
}
