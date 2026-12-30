import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, Query, Request } from '@nestjs/common';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { yetkiliMi } from '../auth/permission.util';
import { GerekceDto } from './ozluk.dto';
import { EgitimAtamasiDto, EgitimCakismasiDto, EgitimYiliDto, EkipDurumuDto, EkipTakvimiDto, EkipUyesiDto, KatilanlarDto, YeniEkipUyesiDto, YETKINLIKLER, YetkinlikDegerlendirmesiDto, YetkinlikModulu } from './ekip.dto';
import { EgitimService } from './egitim.service';
import { ekipModulu, EkipService } from './ekip.service';
import { IZIN_YONETICISI } from './izin.dto';

const GORENLER = ['AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:VIEW'] as const;
const YONETICILER = [IZIN_YONETICISI.AUDIT, IZIN_YONETICISI.CONTROL, IZIN_YONETICISI.RISK, IZIN_YONETICISI.SANCTION] as const;

/** Yetkinlik ve takvim, alanları tanımlı modüllerde vardır. */
const yetkinlikli = (user: any, ham: string, yonetim = false): YetkinlikModulu => {
    const modul = ekipModulu(user, ham, yonetim);
    if (!(modul in YETKINLIKLER)) throw new NotFoundException('Bu modülde yetkinlik değerlendirmesi yok.');
    return modul as YetkinlikModulu;
};

/** Dört iç sistem modülünün ekipleri. Adresteki modülü görme ya da yönetme yetkisini ekipModulu denetler. */
@Controller('ekip/:modul')
@BeyanAranmaz()
export class EkipController {
    constructor(private readonly ekip: EkipService, private readonly egitimler: EgitimService) { }

    @Get() @RequirePermissions(...GORENLER)
    liste(@Param('modul') m: string, @Request() { user }: any) { const modul = ekipModulu(user, m); return this.ekip.liste(modul, yetkiliMi(user, IZIN_YONETICISI[modul])); }

    /** Etik bildirimi atayan kişi, Teftiş modülünü görmese de görevlendirilecek müfettişi seçebilir. */
    @Get('kisiler') @RequirePermissions(...GORENLER, 'ETHICS:ASSIGN')
    kisiler(@Param('modul') m: string, @Request() { user }: any) { return this.ekip.kisiler(m === 'audit' && yetkiliMi(user, 'ETHICS:ASSIGN') ? 'AUDIT' : ekipModulu(user, m)); }

    @Get('roller') @RequirePermissions(...YONETICILER)
    roller(@Param('modul') m: string, @Request() { user }: any) { return this.ekip.roller(ekipModulu(user, m, true)); }

    @Post() @RequirePermissions(...YONETICILER)
    ekle(@Param('modul') m: string, @Body() dto: YeniEkipUyesiDto, @Request() { user }: any) { return this.ekip.ekle(ekipModulu(user, m, true), dto, user.id); }

    @Get('takvim') @RequirePermissions(...GORENLER)
    takvim(@Param('modul') m: string, @Query() donem: EkipTakvimiDto, @Request() { user }: any) { return this.ekip.takvim(yetkinlikli(user, m), donem, user); }

    @Get('yetkinlikler') @RequirePermissions(...GORENLER)
    yetkinlikler(@Param('modul') m: string, @Request() { user }: any) { return this.ekip.yetkinlikler(yetkinlikli(user, m), user); }

    @Get('egitimler') @RequirePermissions(...GORENLER)
    egitim(@Param('modul') m: string, @Query() { yil }: EgitimYiliDto, @Request() { user }: any) { return this.egitimler.oku(ekipModulu(user, m), yil, user); }

    @Post('egitimler') @RequirePermissions(...YONETICILER)
    egitimAta(@Param('modul') m: string, @Body() dto: EgitimAtamasiDto, @Request() { user }: any) { return this.egitimler.ata(ekipModulu(user, m, true), dto, user); }

    /** Seçilen kişilerin o günlerdeki izinleri ve işleri. Yalnızca okur, kişi listesi uzun olabildiği için gövdeyle gelir. */
    @Post('egitimler/cakismalar') @HttpCode(200) @RequirePermissions(...YONETICILER)
    egitimCakismasi(@Param('modul') m: string, @Body() dto: EgitimCakismasiDto, @Request() { user }: any) { return this.egitimler.cakismalar(ekipModulu(user, m, true), dto.katilimcilar, dto.startDate, dto.endDate, user, dto.haric); }

    @Put('egitimler/:id/katilim') @RequirePermissions(...YONETICILER)
    egitimKatilimi(@Param('modul') m: string, @Param('id') id: string, @Body() dto: KatilanlarDto, @Request() { user }: any) { return this.egitimler.katilimYaz(ekipModulu(user, m, true), id, dto.katilanlar ?? [], user); }

    @Put('egitimler/:id') @RequirePermissions(...YONETICILER)
    egitimDuzenle(@Param('modul') m: string, @Param('id') id: string, @Body() dto: EgitimAtamasiDto, @Request() { user }: any) { return this.egitimler.duzenle(ekipModulu(user, m, true), id, dto, user); }

    @Delete('egitimler/:id') @RequirePermissions(...YONETICILER)
    egitimIptal(@Param('modul') m: string, @Param('id') id: string, @Body() { gerekce }: GerekceDto, @Request() { user }: any) { return this.egitimler.iptal(ekipModulu(user, m, true), id, gerekce, user); }

    @Put(':id') @RequirePermissions(...YONETICILER)
    guncelle(@Param('modul') m: string, @Param('id') id: string, @Body() dto: EkipUyesiDto, @Request() { user }: any) { return this.ekip.guncelle(ekipModulu(user, m, true), id, dto, user.id); }

    @Put(':id/durum') @RequirePermissions(...YONETICILER)
    durum(@Param('modul') m: string, @Param('id') id: string, @Body() dto: EkipDurumuDto, @Request() { user }: any) { return this.ekip.durumDegistir(ekipModulu(user, m, true), id, dto, user.id); }

    @Get(':id/yetkinlikler') @RequirePermissions(...GORENLER)
    gecmis(@Param('modul') m: string, @Param('id') id: string, @Request() { user }: any) { return this.ekip.yetkinlikGecmisi(yetkinlikli(user, m), id, user); }

    @Put(':id/yetkinlikler') @RequirePermissions(...YONETICILER)
    degerlendir(@Param('modul') m: string, @Param('id') id: string, @Body() dto: YetkinlikDegerlendirmesiDto, @Request() { user }: any) { return this.ekip.yetkinlikDegerlendir(yetkinlikli(user, m, true), id, dto, user); }
}
