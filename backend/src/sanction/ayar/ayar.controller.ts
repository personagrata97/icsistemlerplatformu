import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { CurrentUser } from '../../common/current-user.decorator';
import { GerekceDto } from '../../common/gerekce.dto';
import { AyarDegeriDto, AyarDegisikligiDto } from './ayar.dto';
import { AyarService } from './ayar.service';

@Controller('sanction/parameters')
@RequirePermissions('SANCTION:PARAM_EDIT')
export class AyarController {
    constructor(private readonly ayarlar: AyarService) { }

    @Get()
    listele(@CurrentUser() user: any) { return this.ayarlar.listele(user); }

    @Post(':kod/preview') @HttpCode(200)
    etki(@Param('kod') kod: string, @Body() dto: AyarDegeriDto) { return this.ayarlar.etki(kod, dto.deger); }

    @Post(':kod')
    degistir(@Param('kod') kod: string, @Body() dto: AyarDegisikligiDto, @CurrentUser() user: any) { return this.ayarlar.degistir(kod, dto, user); }

    @Post(':kod/approve')
    onayla(@Param('kod') kod: string, @CurrentUser() user: any) { return this.ayarlar.sonuclandir(kod, 'ONAYLA', user); }

    @Post(':kod/reject')
    geriCevir(@Param('kod') kod: string, @Body() dto: GerekceDto, @CurrentUser() user: any) { return this.ayarlar.sonuclandir(kod, 'GERI_CEVIR', user, dto.gerekce); }

    @Post(':kod/withdraw')
    geriCek(@Param('kod') kod: string, @CurrentUser() user: any) { return this.ayarlar.sonuclandir(kod, 'GERI_CEK', user); }
}
