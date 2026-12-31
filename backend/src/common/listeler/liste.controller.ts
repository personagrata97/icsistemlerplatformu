import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { OturumYeterli, RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { LISTE_SAHIPLERI } from '../ayar-sahibi';
import { CurrentUser } from '../current-user.decorator';
import { SecenekBaglaDto, SecenekDto, SecenekDurumDto, SecenekSiraDto } from './liste.dto';
import { ListeService } from './liste.service';

/** Hangi listeyi kimin düzenleyeceğini servis denetler. */
@Controller('listeler')
@RequirePermissions(...LISTE_SAHIPLERI)
export class ListeController {
    constructor(private readonly servis: ListeService) { }

    @Get('secenekler') @OturumYeterli() secenekler() { return this.servis.hepsi(); }
    @Get() listeler(@CurrentUser() user: any) { return this.servis.listeler(user); }
    @Get(':kod') liste(@Param('kod') kod: string, @CurrentUser() user: any) { return this.servis.liste(kod, user); }
    @Post('bagla') bagla(@Body() dto: SecenekBaglaDto, @CurrentUser() user: any) { return this.servis.bagla(dto.ad, dto.secenekId, user); }
    @Post(':kod') ekle(@Param('kod') kod: string, @Body() dto: SecenekDto, @CurrentUser() user: any) { return this.servis.ekle(kod, dto, user); }
    @Put('secenek/:id') guncelle(@Param('id') id: string, @Body() dto: SecenekDto, @CurrentUser() user: any) { return this.servis.guncelle(id, dto, user); }
    @Post('secenek/:id/durum') durum(@Param('id') id: string, @Body() dto: SecenekDurumDto, @CurrentUser() user: any) { return this.servis.durum(id, dto.aktif, user); }
    @Post('secenek/:id/sira') sirala(@Param('id') id: string, @Body() dto: SecenekSiraDto, @CurrentUser() user: any) { return this.servis.sirala(id, dto.yon, user); }
    @Delete('secenek/:id') sil(@Param('id') id: string, @CurrentUser() user: any) { return this.servis.sil(id, user); }
}
