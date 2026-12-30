import { Body, Controller, Get, Headers, Param, Post, Put, Query, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { GoruntulemeKaydi } from '../common/interceptors/access-log.interceptor';
import { secenekler } from '../common/listeler/listeler';
import {
    ElleEtikBildirimDto, EtikAtamaDto, EtikBeyanDto, EtikBildirimDto, EtikBilgisiDto, EtikGizlemeDto, EtikIslemDto, EtikKapatmaDto, EtikListesiDto, EtikMesajiDto, EtikMetniDto, EtikSonucuDto, IncelemedenKapatDto,
} from './dto/ethics.dto';
import { EN_BUYUK_EK, EN_COK_EK } from './etik-ekleri';
import { EtikIncelemeService } from './etik-inceleme.service';
import { EthicsService } from './ethics.service';

type Dosya = Express.Multer.File;
const sinir = (istek: number) => Throttle({ default: { limit: istek, ttl: 60000 } });
const Gorenler = () => RequirePermissions('ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED');
const Kaydedenler = () => RequirePermissions('ETHICS:VIEW_ALL', 'ETHICS:INVESTIGATE');
const Calisanlar = () => RequirePermissions('ETHICS:INVESTIGATE', 'ETHICS:ASSIGN');
const TekDosya = (fileSize: number) => UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize, files: 1 } }));
/** Girişsiz sayfadan yüklenen dosya */
const DISARIDAN_EN_BUYUK = 10 * 1024 * 1024;

/** Takip kodu adreste taşınmaz (sunucu ve vekil günlüklerine düşmesin diye), X-Takip-Kodu başlığında gelir. */
@Controller('audit/ethics')
export class EthicsController {
    constructor(private readonly bildirimler: EthicsService, private readonly inceleme: EtikIncelemeService) { }

    // ---- Etik Hat sayfası (girişsiz) ----

    @Post() @Public() @sinir(5)
    bildir(@Body() dto: EtikBildirimDto) { return this.bildirimler.createReport(dto); }

    @Get('konular') @Public()
    konular() { return secenekler('ETIK_KONU').filter(k => k.aktif).map(k => k.ad); }

    @Get('query') @Public() @sinir(15)
    sorgula(@Headers('x-takip-kodu') kod: string) { return this.bildirimler.queryReportByCode(kod); }

    @Post('query/message') @Public() @sinir(10)
    sahibininMesaji(@Headers('x-takip-kodu') kod: string, @Body() dto: EtikMesajiDto) { return this.bildirimler.sahibininMesaji(kod, dto.metin); }

    @Post('query/evidence') @Public() @sinir(10) @TekDosya(DISARIDAN_EN_BUYUK)
    sahibininEki(@Headers('x-takip-kodu') kod: string, @UploadedFile() dosya: Dosya) { return this.bildirimler.sahibininEki(kod, dosya); }

    // ---- Elle kayıt ----

    @Post('manual') @Kaydedenler()
    @UseInterceptors(FileFieldsInterceptor([{ name: 'eposta', maxCount: 1 }, { name: 'ekler', maxCount: EN_COK_EK }], { storage: memoryStorage(), limits: { fileSize: EN_BUYUK_EK } }))
    elleKaydet(@Body() dto: ElleEtikBildirimDto, @UploadedFiles() dosyalar: { eposta?: Dosya[]; ekler?: Dosya[] }, @CurrentUser() user: any) {
        return this.bildirimler.elleKaydet(dto, { eposta: dosyalar?.eposta?.[0], ekler: dosyalar?.ekler }, user);
    }

    @Post('manual/eposta') @Kaydedenler() @TekDosya(EN_BUYUK_EK)
    epostayiOku(@UploadedFile() dosya: Dosya) { return this.bildirimler.epostayiOku(dosya); }

    // ---- İnceleme ----

    @Get() @Gorenler() @GoruntulemeKaydi('ETHICS')
    liste(@Query() f: EtikListesiDto, @CurrentUser() user: any) { return this.inceleme.listele(f, user); }

    @Get(':id') @Gorenler() @GoruntulemeKaydi('ETHICS')
    getir(@Param('id') id: string, @CurrentUser() user: any) { return this.inceleme.getir(id, user); }

    @Get(':id/adaylar') @RequirePermissions('ETHICS:ASSIGN')
    adaylar(@Param('id') id: string, @CurrentUser() user: any) { return this.inceleme.adaylar(id, user); }

    @Get(':id/yetkililer') @RequirePermissions('ETHICS:ASSIGN')
    yetkililer(@Param('id') id: string, @CurrentUser() user: any) { return this.inceleme.yetkililer(id, user); }

    @Get(':id/baglanabilir') @RequirePermissions('ETHICS:INVESTIGATE')
    baglanabilir(@Param('id') id: string, @CurrentUser() user: any) { return this.inceleme.baglanabilir(id, user); }

    /** Kimin hangi işlemi yapabileceğini iş akışı denetler. */
    @Post(':id/islem') @Gorenler()
    islem(@Param('id') id: string, @Body() dto: EtikIslemDto, @CurrentUser() user: any) { return this.inceleme.islem(id, dto, user); }

    @Post(':id/ata') @RequirePermissions('ETHICS:ASSIGN')
    ata(@Param('id') id: string, @Body() dto: EtikAtamaDto, @CurrentUser() user: any) { return this.inceleme.ata(id, dto, user); }

    @Post(':id/beyan') @RequirePermissions('ETHICS:INVESTIGATE')
    beyan(@Param('id') id: string, @Body() dto: EtikBeyanDto, @CurrentUser() user: any) { return this.inceleme.beyan(id, dto, user); }

    @Post(':id/sonuc') @RequirePermissions('ETHICS:INVESTIGATE')
    sonuc(@Param('id') id: string, @Body() dto: EtikSonucuDto, @CurrentUser() user: any) { return this.inceleme.sonucSun(id, dto, user); }

    @Post(':id/incelemeden-kapat') @RequirePermissions('ETHICS:ASSIGN')
    incelemedenKapat(@Param('id') id: string, @Body() dto: IncelemedenKapatDto, @CurrentUser() user: any) { return this.inceleme.incelemedenKapat(id, dto, user); }

    @Post(':id/kapat') @RequirePermissions('ETHICS:CLOSE')
    kapat(@Param('id') id: string, @Body() dto: EtikKapatmaDto, @CurrentUser() user: any) { return this.inceleme.kapat(id, dto, user); }

    @Put(':id') @RequirePermissions('ETHICS:ASSIGN')
    bilgi(@Param('id') id: string, @Body() dto: EtikBilgisiDto, @CurrentUser() user: any) { return this.inceleme.bilgiDuzenle(id, dto, user); }

    @Put(':id/gizlenenler') @RequirePermissions('ETHICS:ASSIGN')
    gizlenenler(@Param('id') id: string, @Body() dto: EtikGizlemeDto, @CurrentUser() user: any) { return this.inceleme.gizlemeyiDuzenle(id, dto, user); }

    @Post(':id/mesaj') @Calisanlar()
    mesaj(@Param('id') id: string, @Body() dto: EtikMesajiDto, @CurrentUser() user: any) { return this.inceleme.mesaj(id, dto.metin, user); }

    @Post(':id/not') @Calisanlar()
    not(@Param('id') id: string, @Body() dto: EtikMetniDto, @CurrentUser() user: any) { return this.inceleme.not(id, dto.metin, user); }

    @Post(':id/belge') @Calisanlar() @TekDosya(EN_BUYUK_EK)
    belge(@Param('id') id: string, @UploadedFile() dosya: Dosya, @CurrentUser() user: any) { return this.inceleme.belge(id, dosya, user); }
}
