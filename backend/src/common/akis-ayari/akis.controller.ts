import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentUser } from '../current-user.decorator';
import { OturumYeterli, RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { GerekceDto } from '../gerekce.dto';
import { AkisKaydetDto, AkisOnizleDto, EkOnayVerDto } from './akis.dto';
import { EkOnayService } from './ek-onay.service';
import { AKIS_YONETENLER, IsAkisiService } from './is-akisi.service';

@Controller('is-akislari')
export class AkisController {
    constructor(private readonly akislar: IsAkisiService, private readonly onaylar: EkOnayService) { }

    @Get() @RequirePermissions(...AKIS_YONETENLER)
    liste(@CurrentUser() user: any) { return this.akislar.liste(user); }

    /** Hangi akışı kimin değiştirebileceğini servis denetler. */
    @Get(':kod') @RequirePermissions(...AKIS_YONETENLER)
    getir(@Param('kod') kod: string, @CurrentUser() user: any) { return this.akislar.getir(kod, user); }

    @Post(':kod/onizle') @RequirePermissions(...AKIS_YONETENLER)
    onizle(@Param('kod') kod: string, @Body() dto: AkisOnizleDto, @CurrentUser() user: any) { return this.akislar.onizle(kod, dto, user); }

    @Post(':kod') @RequirePermissions(...AKIS_YONETENLER)
    kaydet(@Param('kod') kod: string, @Body() dto: AkisKaydetDto, @CurrentUser() user: any) { return this.akislar.kaydet(kod, dto, user); }

    @Post('surumler/:id/onayla') @RequirePermissions(...AKIS_YONETENLER)
    onayla(@Param('id') id: string, @CurrentUser() user: any) { return this.akislar.onayla(id, user); }

    @Post('surumler/:id/geri-cevir') @RequirePermissions(...AKIS_YONETENLER)
    geriCevir(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.akislar.geriCevir(id, gerekce, user); }

    /** Onayı kimin vereceğini iş akışındaki rol belirler; kaydı göremeyen kişi onay da veremez. */
    @Post(':kod/:id/ek-onay') @OturumYeterli()
    ekOnay(@Param('kod') kod: string, @Param('id') id: string, @Body() dto: EkOnayVerDto, @CurrentUser() user: any) { return this.onaylar.ver(kod, id, dto, user); }
}
