import { BadRequestException, Body, Controller, Get, Param, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { IndependenceGuard } from '../auth/guards/independence.guard';
import { CurrentUser } from '../common/current-user.decorator';
import { validateUploadedFileSecurity } from '../common/file-security.validator';
import { GoruntulemeKaydi } from '../common/interceptors/access-log.interceptor';
import { SamplingService } from './sampling.service';
import { BuyuklukDto, EvrenDto, IncelemeDto, OrneklemDto, OrneklemIslemDto, OrneklemListesiDto, OrneklemSonucuDto } from './sampling/orneklem.dto';

const evrenDosyasi = () => FileInterceptor('file', { limits: { fieldSize: 1024 * 1024, fileSize: 50 * 1024 * 1024 } });
const denetle = (dosya?: Express.Multer.File) => { if (dosya) validateUploadedFileSecurity(dosya, ['.xlsx', '.xls', '.csv']); return dosya; };

@Controller('audit/sampling')
@UseGuards(IndependenceGuard)
export class SamplingController {
    constructor(private readonly orneklemler: SamplingService) { }

    @Get() @RequirePermissions('AUDIT:VIEW')
    liste(@Query() f: OrneklemListesiDto, @CurrentUser() user: any) { return this.orneklemler.listele(f, user); }

    @Get('hazirlik') @RequirePermissions('AUDIT:EDIT')
    hazirlik(@CurrentUser() user: any) { return this.orneklemler.hazirlik(user); }

    @Get('kurallar') @RequirePermissions('AUDIT:VIEW')
    kurallar() { return this.orneklemler.mevzuatKurallari(); }

    @Post('buyukluk') @RequirePermissions('AUDIT:VIEW')
    buyukluk(@Body() dto: BuyuklukDto) { return this.orneklemler.buyukluk(dto); }

    @Post('onizle') @RequirePermissions('AUDIT:EDIT') @UseInterceptors(evrenDosyasi())
    onizle(@Body() dto: EvrenDto, @UploadedFile() dosya: Express.Multer.File) { return this.orneklemler.onizle(dto, denetle(dosya)); }

    @Post() @RequirePermissions('AUDIT:EDIT') @UseInterceptors(evrenDosyasi())
    olustur(@Body() dto: OrneklemDto, @UploadedFile() dosya: Express.Multer.File, @CurrentUser() user: any) { return this.orneklemler.olustur(dto, denetle(dosya), user); }

    @Get(':id') @RequirePermissions('AUDIT:VIEW') @GoruntulemeKaydi('AuditSample')
    getir(@Param('id') id: string, @CurrentUser() user: any) { return this.orneklemler.getById(id, user); }

    @Post(':id/inceleme') @RequirePermissions('AUDIT:EDIT')
    incele(@Param('id') id: string, @Body() dto: IncelemeDto, @CurrentUser() user: any) { return this.orneklemler.incele(id, dto, user); }

    @Post(':id/sonuc') @RequirePermissions('AUDIT:EDIT')
    sonuc(@Param('id') id: string, @Body() dto: OrneklemSonucuDto, @CurrentUser() user: any) { return this.orneklemler.sonucKaydet(id, dto, user); }

    /** Hangi işlemi kimin yapabileceği orneklem-akisi.ts içindedir. */
    @Post(':id/workflow') @RequirePermissions('AUDIT:VIEW')
    islem(@Param('id') id: string, @Body() dto: OrneklemIslemDto, @CurrentUser() user: any) { return this.orneklemler.islem(id, dto, user); }

    @Post(':id/dogrula') @RequirePermissions('AUDIT:VIEW') @UseInterceptors(evrenDosyasi())
    dogrula(@Param('id') id: string, @UploadedFile() dosya: Express.Multer.File, @CurrentUser() user: any) {
        if (!denetle(dosya)) throw new BadRequestException('Dosya seçin.');
        return this.orneklemler.dogrula(id, dosya, user);
    }
}
