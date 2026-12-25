import { Body, Controller, Delete, Get, Param, Post, Put, Query, Request, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { GerekceDto } from '../common/gerekce.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { buildContentDisposition } from '../common/file-disposition.util';
import { BddkExportService } from './bddk-export.service';
import { FinansalVeriService } from './finansal-veri.service';
import { BilancoDto, DosyaEslesmesiDto, LimitlerDto, PozisyonDto, SenaryoDto } from './gosterge.dto';
import { GostergeService } from './gosterge.service';
import { VeriYuklemeService } from './veri-yukleme.service';

const DOSYA = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024 } }));

/** Risk göstergeleri, limitleri, senaryoları ve dayandıkları finansal veriler */
@Controller('risk')
export class GostergeController {
    constructor(private readonly gostergeler: GostergeService, private readonly veriler: FinansalVeriService, private readonly raporlar: BddkExportService, private readonly yukleme: VeriYuklemeService) { }

    @Get('indicators')
    @RequirePermissions('RISK:VIEW')
    liste() { return this.gostergeler.liste(); }

    @Post('indicators/calculate')
    @RequirePermissions('RISK:CALCULATE')
    hesapla() { return this.gostergeler.hesapla(); }

    @Get('indicators/:kod')
    @RequirePermissions('RISK:VIEW')
    getir(@Param('kod') kod: string) { return this.gostergeler.getir(kod); }

    @Put('indicators/:kod/limits')
    @RequirePermissions('RISK:LIMIT_EDIT')
    limitler(@Param('kod') kod: string, @Body() dto: LimitlerDto) { return this.gostergeler.limitleriGuncelle(kod, dto); }

    @Get('scenarios')
    @RequirePermissions('RISK:VIEW')
    senaryolar() { return this.gostergeler.karsilastirma(); }

    @Post('scenarios')
    @RequirePermissions('RISK:LIMIT_EDIT')
    senaryoEkle(@Body() dto: SenaryoDto) { return this.gostergeler.senaryoKaydet(dto); }

    @Put('scenarios/:kod')
    @RequirePermissions('RISK:LIMIT_EDIT')
    senaryoDuzenle(@Param('kod') kod: string, @Body() dto: SenaryoDto) { return this.gostergeler.senaryoKaydet(dto, kod); }

    @Delete('scenarios/:kod')
    @RequirePermissions('RISK:LIMIT_EDIT')
    senaryoSil(@Param('kod') kod: string) { return this.gostergeler.senaryoSil(kod); }

    @Get('data-status')
    @RequirePermissions('RISK:VIEW')
    veriDurumu() { return this.veriler.veriDurumu(); }

    @Get('liquidity')
    @RequirePermissions('RISK:VIEW')
    likidite() { return this.veriler.likidite(); }

    @Post('liquidity')
    @RequirePermissions('RISK:DATA_UPLOAD')
    pozisyon(@Body() dto: PozisyonDto) { return this.veriler.pozisyonKaydet(dto); }

    @Delete('liquidity/:id')
    @RequirePermissions('RISK:DELETE')
    pozisyonSil(@Param('id') id: string, @Body() dto: GerekceDto) { return this.veriler.pozisyonSil(id, dto.gerekce); }

    @Get('balance-sheets')
    @RequirePermissions('RISK:VIEW')
    bilancolar() { return this.veriler.bilancolar(); }

    @Post('balance-sheets')
    @RequirePermissions('RISK:DATA_UPLOAD')
    bilanco(@Body() dto: BilancoDto, @Request() req: any) { return this.veriler.bilancoKaydet(dto, req.user.id); }

    @Delete('balance-sheets/:id')
    @RequirePermissions('RISK:DELETE')
    bilancoSil(@Param('id') id: string, @Body() dto: GerekceDto) { return this.veriler.bilancoSil(id, dto.gerekce); }

    @Get('import')
    @RequirePermissions('RISK:DATA_UPLOAD')
    veriSetleri() { return this.yukleme.setler(); }

    @Get('import/template/:tur')
    @RequirePermissions('RISK:DATA_UPLOAD')
    sablon(@Param('tur') tur: string, @Res() res: Response) {
        const { ad, icerik } = this.yukleme.sablon(tur);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', buildContentDisposition(ad));
        res.send(icerik);
    }

    /** Dosyayı yazmadan inceler */
    @Post('import/check')
    @RequirePermissions('RISK:DATA_UPLOAD')
    @DOSYA()
    incele(@UploadedFile() file: Express.Multer.File, @Body() secim: DosyaEslesmesiDto) { return this.yukleme.incele(file, secim); }

    @Post('import')
    @RequirePermissions('RISK:DATA_UPLOAD')
    @DOSYA()
    yukle(@UploadedFile() file: Express.Multer.File, @Body() secim: DosyaEslesmesiDto, @Request() req: any, @Query('jobId') jobId?: string) {
        return this.yukleme.yukle(file, secim, req.user, jobId);
    }

    @Get('reports/lyo')
    @RequirePermissions('RISK:EXPORT')
    lyoRaporu() { return this.raporlar.haftalikLyo(); }

    @Get('reports/npl')
    @RequirePermissions('RISK:EXPORT')
    takipRaporu() { return this.raporlar.aylikTakip(); }
}
