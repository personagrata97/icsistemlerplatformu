import { Body, Controller, Get, Param, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../common/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { AksiyonDurumuDto, AksiyonDuzeltDto, AksiyonListesiDto } from '../common/aksiyon.dto';
import { KanitBilgisiDto } from '../common/kanit/kanit.dto';
import { KANIT_YUKLEME } from '../common/kanit/kanit.service';
import { DegerlendirmeService } from './degerlendirme.service';
import { EksiklikService } from './eksiklik.service';
import {
    DegerlendirmeBaslatDto, DegerlendirmeIslemDto, DegerlendirmeListesiDto, EksiklikDto, EksiklikGonderDto, EksiklikIslemDto, EksiklikListesiDto, KontrolAksiyonuDto, KontrolDto, KontrolGuncelleDto,
    KontrolIslemDto, KontrolListesiDto, KutuphaneDto, SureDto, TestDto, TestIslemDto, TestListesiDto, UstYonetimKarariDto, YeniEksiklikDto, YeniTestDto,
} from './kontrol.dto';
import { KontrolService } from './kontrol.service';
import { KontrolTestiService } from './test.service';

@Controller('control')
export class ControlController {
    constructor(private kontroller: KontrolService, private testler: KontrolTestiService, private eksiklikler: EksiklikService, private degerlendirmeler: DegerlendirmeService) { }

    // ------------------------------------------------------------ Kontrol envanteri
    @Get('inventory') @RequirePermissions('CONTROL:VIEW')
    kontrolListesi(@Query() f: KontrolListesiDto) { return this.kontroller.listele(f); }

    @Get('inventory/form') @RequirePermissions('CONTROL:CREATE', 'CONTROL:EDIT')
    formBilgileri() { return this.kontroller.formBilgileri(); }

    @Get('inventory/library') @RequirePermissions('CONTROL:CREATE')
    kutuphane() { return this.kontroller.kutuphane(); }

    @Get('inventory/components') @RequirePermissions('CONTROL:VIEW')
    bilesenler() { return this.kontroller.bilesenler(); }

    @Get('inventory/risk-map') @RequirePermissions('CONTROL:VIEW')
    riskHaritasi() { return this.kontroller.riskHaritasi(); }

    @Get('inventory/:id') @RequirePermissions('CONTROL:VIEW')
    kontrol(@Param('id') id: string, @CurrentUser() user: any) { return this.kontroller.getir(id, user); }

    @Post('inventory') @RequirePermissions('CONTROL:CREATE')
    kontrolEkle(@Body() dto: KontrolDto, @CurrentUser() user: any) { return this.kontroller.olustur(dto, user); }

    @Post('inventory/library') @RequirePermissions('CONTROL:CREATE')
    kutuphanedenEkle(@Body() dto: KutuphaneDto, @CurrentUser() user: any) { return this.kontroller.kutuphanedenEkle(dto, user); }

    @Put('inventory/:id') @RequirePermissions('CONTROL:EDIT')
    kontrolGuncelle(@Param('id') id: string, @Body() dto: KontrolGuncelleDto, @CurrentUser() user: any) { return this.kontroller.guncelle(id, dto, user); }

    @Post('inventory/:id/workflow') @RequirePermissions('CONTROL:EDIT', 'CONTROL:DELETE')
    kontrolIslemi(@Param('id') id: string, @Body() dto: KontrolIslemDto, @CurrentUser() user: any) { return this.kontroller.islem(id, dto, user); }

    // ------------------------------------------------------------ Testler
    @Get('tests') @RequirePermissions('CONTROL:VIEW')
    testListesi(@Query() f: TestListesiDto) { return this.testler.listele(f); }

    @Get('tests/:id') @RequirePermissions('CONTROL:VIEW')
    test(@Param('id') id: string, @CurrentUser() user: any) { return this.testler.getir(id, user); }

    @Post('tests') @RequirePermissions('CONTROL:TEST_EXECUTE')
    testEkle(@Body() dto: YeniTestDto, @CurrentUser() user: any) { return this.testler.olustur(dto, user); }

    @Put('tests/:id') @RequirePermissions('CONTROL:TEST_EXECUTE')
    testGuncelle(@Param('id') id: string, @Body() dto: TestDto, @CurrentUser() user: any) { return this.testler.guncelle(id, dto, user); }

    @Post('tests/:id/workflow') @RequirePermissions('CONTROL:TEST_EXECUTE', 'CONTROL:TEST_APPROVE')
    testIslemi(@Param('id') id: string, @Body() dto: TestIslemDto, @CurrentUser() user: any) { return this.testler.islem(id, dto, user); }

    @Post('tests/:id/evidence') @RequirePermissions('CONTROL:TEST_EXECUTE') @UseInterceptors(FileInterceptor('file', KANIT_YUKLEME))
    testKaniti(@Param('id') id: string, @UploadedFile() dosya: Express.Multer.File, @Body() bilgi: KanitBilgisiDto, @CurrentUser() user: any) { return this.testler.kanitEkle(id, dosya, bilgi, user); }

    // ------------------------------------------------------------ Eksiklikler ve aksiyonlar
    @Get('deficiencies') @RequirePermissions('CONTROL:VIEW')
    eksiklikListesi(@Query() f: EksiklikListesiDto) { return this.eksiklikler.listele(f); }

    @Get('units') @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    yanitBirimleri() { return this.kontroller.yanitBirimleri(); }

    @Get('actions') @RequirePermissions('CONTROL:VIEW')
    aksiyonlar(@Query() f: AksiyonListesiDto) { return this.eksiklikler.aksiyonlar(f); }

    @Put('actions/:id/status') @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    aksiyonDurumu(@Param('id') id: string, @Body() dto: AksiyonDurumuDto, @CurrentUser() user: any) { return this.eksiklikler.aksiyonDurumu(id, dto, user); }

    @Put('actions/:id') @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    aksiyonDuzelt(@Param('id') id: string, @Body() dto: AksiyonDuzeltDto) { return this.eksiklikler.aksiyonDuzelt(id, dto); }

    @Get('deficiencies/:id') @RequirePermissions('CONTROL:VIEW')
    eksiklik(@Param('id') id: string, @CurrentUser() user: any) { return this.eksiklikler.getir(id, user); }

    @Post('deficiencies') @RequirePermissions('CONTROL:CREATE')
    eksiklikAc(@Body() dto: YeniEksiklikDto, @CurrentUser() user: any) { return this.eksiklikler.olustur(dto, user); }

    @Put('deficiencies/:id') @RequirePermissions('CONTROL:CREATE', 'CONTROL:EDIT')
    eksiklikGuncelle(@Param('id') id: string, @Body() dto: EksiklikDto, @CurrentUser() user: any) { return this.eksiklikler.guncelle(id, dto, user); }

    @Post('deficiencies/:id/workflow') @RequirePermissions('CONTROL:DEFICIENCY_DECIDE', 'CONTROL:CREATE')
    eksiklikIslemi(@Param('id') id: string, @Body() dto: EksiklikIslemDto, @CurrentUser() user: any) { return this.eksiklikler.islem(id, dto, user); }

    @Post('deficiencies/:id/send') @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    birimeGonder(@Param('id') id: string, @Body() dto: EksiklikGonderDto, @CurrentUser() user: any) { return this.eksiklikler.gonder(id, dto, user); }

    @Post('deficiencies/:id/decision') @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    ustYonetimKarari(@Param('id') id: string, @Body() dto: UstYonetimKarariDto, @CurrentUser() user: any) { return this.eksiklikler.karar(id, dto, user); }

    @Post('deficiencies/:id/deadline') @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    yanitSuresi(@Param('id') id: string, @Body() dto: SureDto, @CurrentUser() user: any) { return this.eksiklikler.sureDegistir(id, dto, user); }

    @Post('deficiencies/:id/actions') @RequirePermissions('CONTROL:EDIT')
    aksiyonEkle(@Param('id') id: string, @Body() dto: KontrolAksiyonuDto, @CurrentUser() user: any) { return this.eksiklikler.aksiyonEkle(id, dto, user); }

    // ------------------------------------------------------------ Öz değerlendirme
    @Get('assessments') @RequirePermissions('CONTROL:VIEW')
    degerlendirmeListesi(@Query() f: DegerlendirmeListesiDto) { return this.degerlendirmeler.listele(f); }

    @Get('assessments/units') @RequirePermissions('CONTROL:ASSESSMENT_REVIEW')
    degerlendirmeBirimleri() { return this.degerlendirmeler.birimler(); }

    @Get('assessments/:id') @RequirePermissions('CONTROL:VIEW')
    degerlendirme(@Param('id') id: string, @CurrentUser() user: any) { return this.degerlendirmeler.getir(id, user); }

    @Post('assessments') @RequirePermissions('CONTROL:ASSESSMENT_REVIEW')
    degerlendirmeBaslat(@Body() dto: DegerlendirmeBaslatDto, @CurrentUser() user: any) { return this.degerlendirmeler.baslat(dto, user); }

    @Post('assessments/:id/deadline') @RequirePermissions('CONTROL:ASSESSMENT_REVIEW')
    degerlendirmeSuresi(@Param('id') id: string, @Body() dto: SureDto, @CurrentUser() user: any) { return this.degerlendirmeler.sureDegistir(id, dto, user); }

    @Post('assessments/:id/workflow') @RequirePermissions('CONTROL:ASSESSMENT_REVIEW')
    degerlendirmeIslemi(@Param('id') id: string, @Body() dto: DegerlendirmeIslemDto, @CurrentUser() user: any) { return this.degerlendirmeler.islem(id, dto, user); }
}
