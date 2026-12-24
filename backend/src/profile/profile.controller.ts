import { Body, Controller, Get, Param, Patch, Post, Request } from '@nestjs/common';
import { BeyanOlusturDto } from '../audit/dto/independence.dto';
import { OturumYeterli } from '../auth/decorators/permissions.decorator';
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import type { IsModulu } from './islerim.service';
import { ProfilimDto } from './profile.dto';
import { ProfileService } from './profile.service';

/** Kişinin kendi bilgileri. Kimlik oturumdan alınır; adreste kullanıcı kimliği bulunmaz. */
@BirimeAcik()
@Controller('profile/me')
export class ProfileController {
    constructor(private readonly profil: ProfileService) { }

    @Get() @OturumYeterli()
    bilgilerim(@Request() req: any) { return this.profil.bilgilerim(req.user); }

    @Patch() @OturumYeterli()
    guncelle(@Request() req: any, @Body() dto: ProfilimDto) { return this.profil.guncelle(req.user, dto); }

    @Get('workspace/:modul') @OturumYeterli()
    calismaAlani(@Request() req: any, @Param('modul') modul: IsModulu) { return this.profil.calismaAlani(req.user, modul); }

    @Post('independence') @OturumYeterli()
    beyanVer(@Request() req: any, @Body() dto: BeyanOlusturDto) { return this.profil.beyanVer(req.user, dto); }
}
