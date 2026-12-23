import { Body, Controller, Post, HttpCode, HttpStatus, UseGuards, Request, Get } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { BirimeAcik } from './decorators/unit-access.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { Public } from './decorators/public.decorator';
import { OturumYeterli } from './decorators/permissions.decorator';

@BirimeAcik()
@Controller('auth')
export class AuthController {
    constructor(private authService: AuthService) { }

    // Login: Dakikada maksimum 5 deneme (brute-force koruması)
    @Public()
    @HttpCode(HttpStatus.OK)
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @Post('login')
    login(@Body() loginDto: LoginDto) {
        return this.authService.login(loginDto);
    }

    // Refresh: Dakikada maksimum 10 istek
    @Public()
    @HttpCode(HttpStatus.OK)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('refresh')
    refresh(@Body() refreshTokenDto: RefreshTokenDto) {
        return this.authService.refreshToken(refreshTokenDto.refresh_token);
    }

    @UseGuards(JwtAuthGuard)
    @Post('logout')
    @OturumYeterli()
    @HttpCode(HttpStatus.OK)
    async logout(@Request() req: any, @Body() body: { refresh_token?: string }) {
        await this.authService.logout(req.user.id, body.refresh_token);
        return { message: 'Çıkış yapıldı.' };
    }

    @UseGuards(JwtAuthGuard)
    @Get('me')
    @OturumYeterli()
    getProfile(@Request() req: any) {
        return {
            id: req.user.id,
            username: req.user.username,
            displayName: req.user.displayName,
            email: req.user.email ?? null,
            department: req.user.department ?? null,
            roles: req.user.roles,
            roleNames: req.user.roleNames,
            permissions: req.user.permissions,
        };
    }
}
