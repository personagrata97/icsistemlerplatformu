import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { OturumYeterli } from './decorators/permissions.decorator';
import { Public } from './decorators/public.decorator';
import { BirimeAcik } from './decorators/unit-access.decorator';
import { LoginDto } from './dto/login.dto';
import { cerezdekiAnahtar, OTURUM_CEREZI, SessionService } from './session.service';
import { OTURUM } from './session-policy';
import { OturumKullanicisi } from './session-user';

/** Çerezi sayfadaki betikler okuyamaz. Şifresiz (http) bağlantıda gönderilmesi yalnızca COOKIE_SECURE=false ile açılır. */
const cerezAyari = () => ({ httpOnly: true, secure: process.env.COOKIE_SECURE !== 'false', sameSite: 'lax' as const, path: '/' });
const ekranIcin = (user: OturumKullanicisi) => ({
    id: user.id, username: user.username, displayName: user.displayName, email: user.email, department: user.department, photoUrl: user.photoUrl,
    roles: user.roles, roleNames: user.roleNames, permissions: user.permissions, bostaKalmaDakika: OTURUM.bostaKalmaDakika,
});

@BirimeAcik()
@Controller('auth')
export class AuthController {
    constructor(private authService: AuthService, private oturumlar: SessionService) { }

    @Public()
    @HttpCode(HttpStatus.OK)
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @Post('login')
    async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const user = await this.authService.girisYap(dto);
        const eski = cerezdekiAnahtar(req);
        if (eski) await this.oturumlar.anahtarlaKapat(eski);
        res.cookie(OTURUM_CEREZI, await this.oturumlar.ac(user.id, req.ip, req.headers['user-agent']), cerezAyari());
        return ekranIcin(user);
    }

    @Post('logout')
    @OturumYeterli()
    @HttpCode(HttpStatus.OK)
    async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
        await this.oturumlar.kapat(req.user.oturumId);
        await this.authService.cikisYap(req.user);
        res.clearCookie(OTURUM_CEREZI, cerezAyari());
        return { message: 'Çıkış yapıldı.' };
    }

    @Get('me')
    @OturumYeterli()
    me(@Req() req: any) {
        return ekranIcin(req.user);
    }
}
