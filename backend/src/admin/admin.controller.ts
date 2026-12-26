import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { GerekceDto } from '../common/gerekce.dto';
import {
    KullaniciAdiDto, KullaniciDto, KullaniciListesiDto, KullaniciOnizlemeDto, KullaniciRolleriDto, RolDto, RolOnizlemeDto, RolYetkileriDto, TalepListesiDto, TalepSonucuDto, YeniKullaniciDto, YeniRolDto,
} from './admin.dto';
import { KullaniciService } from './kullanici.service';
import { RolService } from './rol.service';
import { YetkiTalebiService } from './yetki-talebi.service';

@Controller('admin/users')
@RequirePermissions('ADMIN:USER_MANAGE')
export class KullaniciController {
    constructor(private kullanicilar: KullaniciService, private talepler: YetkiTalebiService) { }

    @Get() liste(@Query() q: KullaniciListesiDto) { return this.kullanicilar.liste(q); }
    @Get('secenekler') secenekler() { return this.kullanicilar.secenekler(); }
    @Get(':id') getir(@Param('id') id: string, @CurrentUser() user: any) { return this.kullanicilar.getir(id, user); }
    @Post() ekle(@Body() dto: YeniKullaniciDto, @CurrentUser() user: any) { return this.kullanicilar.ekle(dto, user); }
    @Put(':id') guncelle(@Param('id') id: string, @Body() dto: KullaniciDto) { return this.kullanicilar.guncelle(id, dto); }
    @Delete(':id') sil(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.kullanicilar.sil(id, gerekce, user); }

    /** Kaydetmeden önce: hangi yetkiler veriliyor, kim onaylayacak */
    @Post(':id/onizle') onizle(@Param('id') id: string, @Body() { tur, roller }: KullaniciOnizlemeDto, @CurrentUser() user: any) {
        return this.talepler.onizle(tur, { kullaniciId: id }, tur === 'ROL' ? roller ?? [] : null, user.id);
    }
    @Patch(':id/roller') roller(@Param('id') id: string, @Body() dto: KullaniciRolleriDto, @CurrentUser() user: any) { return this.kullanicilar.rolleriDegistir(id, dto, user); }
    /** Birim sorumlusu ya da vekili olan kişi, birimine gelen kayıtları yanıtlayabilsin */
    @Post(':id/yanit-yetkisi') yanitYetkisi(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.kullanicilar.yanitYetkisiVer(id, gerekce, user); }
    @Patch(':id/kullanici-adi') kullaniciAdi(@Param('id') id: string, @Body() dto: KullaniciAdiDto, @CurrentUser() user: any) { return this.kullanicilar.kullaniciAdiDegistir(id, dto, user); }
    @Post(':id/sifre') sifre(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.kullanicilar.sifreSifirla(id, gerekce, user); }
    @Post(':id/sirket-hesabi') sirketHesabi(@Param('id') id: string) { return this.kullanicilar.sirketeBagla(id); }
    @Post(':id/kilit-ac') kilitAc(@Param('id') id: string) { return this.kullanicilar.kilitAc(id); }
    @Post(':id/oturum-kapat') oturumKapat(@Param('id') id: string, @CurrentUser() user: any) { return this.kullanicilar.oturumKapat(id, user); }
    @Post(':id/pasif') pasif(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.kullanicilar.durumDegistir(id, false, gerekce, user); }
    @Post(':id/etkin') etkin(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.kullanicilar.durumDegistir(id, true, gerekce, user); }
}

@Controller('admin/roles')
@RequirePermissions('ADMIN:ROLE_MANAGE')
export class RolController {
    constructor(private roller: RolService, private talepler: YetkiTalebiService) { }

    @Get() liste() { return this.roller.liste(); }
    @Get(':id') getir(@Param('id') id: string, @CurrentUser() user: any) { return this.roller.getir(id, user); }
    @Post() ekle(@Body() dto: YeniRolDto) { return this.roller.ekle(dto); }
    @Put(':id') guncelle(@Param('id') id: string, @Body() dto: RolDto) { return this.roller.guncelle(id, dto); }
    @Delete(':id') sil(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.roller.sil(id, gerekce, user); }
    @Post(':id/onizle') onizle(@Param('id') id: string, @Body() { yetkiler }: RolOnizlemeDto, @CurrentUser() user: any) { return this.talepler.onizle('YETKI', { rolId: id }, yetkiler ?? [], user.id); }
    @Patch(':id/yetkiler') yetkiler(@Param('id') id: string, @Body() dto: RolYetkileriDto, @CurrentUser() user: any) { return this.roller.yetkileriDegistir(id, dto, user); }
    @Post(':id/pasif') pasif(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.roller.durumDegistir(id, false, gerekce, user); }
    @Post(':id/etkin') etkin(@Param('id') id: string, @Body() { gerekce }: GerekceDto, @CurrentUser() user: any) { return this.roller.durumDegistir(id, true, gerekce, user); }
}

@Controller('admin/yetki-talepleri')
@RequirePermissions('ADMIN:USER_MANAGE', 'ADMIN:ROLE_MANAGE', 'ADMIN:ROLE_APPROVE', 'AUDIT:ROLE_APPROVE', 'CONTROL:ROLE_APPROVE', 'RISK:ROLE_APPROVE', 'SANCTION:ROLE_APPROVE', 'ETHICS:ROLE_APPROVE')
export class YetkiTalebiController {
    constructor(private talepler: YetkiTalebiService) { }

    @Get() liste(@Query() q: TalepListesiDto, @CurrentUser() user: any) { return this.talepler.liste(q, user); }
    @Get(':id') getir(@Param('id') id: string, @CurrentUser() user: any) { return this.talepler.getir(id, user); }
    @Post(':id') sonuclandir(@Param('id') id: string, @Body() { islem, not }: TalepSonucuDto, @CurrentUser() user: any) { return this.talepler.sonuclandir(id, islem, not, user); }
}
