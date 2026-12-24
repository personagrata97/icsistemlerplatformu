import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Request } from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { DeneyimDto, EgitimDto, OgrenimDto, OzlukSilmeDto, SertifikaDto } from './ozluk.dto';
import { OZLUK_TURLERI, OzlukService, type OzlukTuru } from './ozluk.service';

/** Kişi "ben" ya da ekipteki personelin kimliğidir; kimin kaydına erişildiğine servis karar verir. */
@Controller('ozluk/:kisi')
@RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:VIEW')
export class OzlukController {
    constructor(private readonly ozluk: OzlukService) { }

    @Get()
    oku(@Param('kisi') kisi: string, @Request() req: any) { return this.ozluk.oku(kisi, req.user); }

    @Post('egitimler')
    ekleEgitim(@Param('kisi') kisi: string, @Body() dto: EgitimDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'egitimler', dto, req.user); }
    @Put('egitimler/:id')
    duzenleEgitim(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: EgitimDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'egitimler', id, dto, req.user); }

    @Post('sertifikalar')
    ekleSertifika(@Param('kisi') kisi: string, @Body() dto: SertifikaDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'sertifikalar', dto, req.user); }
    @Put('sertifikalar/:id')
    duzenleSertifika(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: SertifikaDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'sertifikalar', id, dto, req.user); }

    @Post('deneyimler')
    ekleDeneyim(@Param('kisi') kisi: string, @Body() dto: DeneyimDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'deneyimler', dto, req.user); }
    @Put('deneyimler/:id')
    duzenleDeneyim(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: DeneyimDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'deneyimler', id, dto, req.user); }

    @Post('ogrenimler')
    ekleOgrenim(@Param('kisi') kisi: string, @Body() dto: OgrenimDto, @Request() req: any) { return this.ozluk.ekle(kisi, 'ogrenimler', dto, req.user); }
    @Put('ogrenimler/:id')
    duzenleOgrenim(@Param('kisi') kisi: string, @Param('id') id: string, @Body() dto: OgrenimDto, @Request() req: any) { return this.ozluk.duzenle(kisi, 'ogrenimler', id, dto, req.user); }

    @Delete(':tur/:id')
    sil(@Param('kisi') kisi: string, @Param('tur') tur: OzlukTuru, @Param('id') id: string, @Body() { gerekce }: OzlukSilmeDto, @Request() req: any) {
        if (!OZLUK_TURLERI.includes(tur)) throw new BadRequestException('Kayıt türü geçersiz.');
        return this.ozluk.sil(kisi, tur, id, gerekce, req.user);
    }
}
