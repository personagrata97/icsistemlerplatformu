import { Body, Controller, Get, Param, Patch, Post, Request } from '@nestjs/common';
import { BeyanOlusturDto } from '../audit/dto/independence.dto';
import { OturumYeterli } from '../auth/decorators/permissions.decorator';
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import type { IsModulu } from './islerim.service';
import { KutlamaService } from './kutlama.service';
import { KutlamaDto, ProfilimDto } from './profile.dto';
import { ProfileService } from './profile.service';

/** Kişinin kendi bilgileri. Kimlik oturumdan alınır; adreste kullanıcı kimliği bulunmaz. */
@BirimeAcik()
@Controller('profile/me')
export class ProfileController {
    constructor(private readonly profil: ProfileService, private readonly kutlamalar: KutlamaService) { }

    @Get() @OturumYeterli()
    bilgilerim(@Request() req: any) { return this.profil.bilgilerim(req.user); }

    @Patch() @OturumYeterli()
    guncelle(@Request() req: any, @Body() dto: ProfilimDto) { return this.profil.guncelle(req.user, dto); }

    @Get('workspace/:modul') @OturumYeterli()
    calismaAlani(@Request() req: any, @Param('modul') modul: IsModulu) { return this.profil.calismaAlani(req.user, modul); }

    @Get('kutlamalar') @OturumYeterli()
    kutlamalarim(@Request() req: any) { return this.kutlamalar.oku(req.user); }

    @Post('kutlamalar/goruldu') @OturumYeterli()
    kutlamaGoruldu(@Request() req: any, @Body() dto: KutlamaDto) { return this.kutlamalar.goruldu(req.user, dto.anahtar); }

    @Post('kutlamalar/tebrik') @OturumYeterli()
    tebrikEt(@Request() req: any, @Body() dto: KutlamaDto) { return this.kutlamalar.tebrikEt(req.user, dto.anahtar, dto.modul); }

    @Post('independence') @OturumYeterli()
    beyanVer(@Request() req: any, @Body() dto: BeyanOlusturDto) { return this.profil.beyanVer(req.user, dto); }
}
