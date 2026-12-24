import { Body, Controller, Delete, Get, Param, Post, Put, Request, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { KanitBilgisiDto } from '../../common/kanit/kanit.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { IndependenceGuard } from '../../auth/guards/independence.guard';
import { AdimGuncelleDto, AdimIslemDto, AdimlarEkleDto, AdimSonucuDto, ProgramDto, ProgramGuncelleDto, ProgramIslemDto } from '../dto/program.dto';
import { KANIT_YUKLEME } from '../../common/kanit/kanit.service';
import { ProgramService } from './program.service';

/** İşlemin gerektirdiği yetki ve dört göz denetimi akış tablosundadır (program-akisi.ts). */
@Controller('audit')
@UseGuards(IndependenceGuard)
export class ProgramController {
    constructor(private readonly programlar: ProgramService) { }

    @Get('audits/:auditId/program')
    @RequirePermissions('AUDIT:VIEW')
    listele(@Param('auditId') auditId: string, @Request() req: any) { return this.programlar.listele(auditId, req.user); }

    @Post('audits/:auditId/program')
    @RequirePermissions('AUDIT:EDIT')
    olustur(@Param('auditId') auditId: string, @Body() dto: ProgramDto, @Request() req: any) { return this.programlar.olustur(auditId, dto, req.user); }

    @Put('programs/:programId')
    @RequirePermissions('AUDIT:EDIT')
    guncelle(@Param('programId') id: string, @Body() dto: ProgramGuncelleDto, @Request() req: any) { return this.programlar.guncelle(id, dto, req.user); }

    @Post('programs/:programId/workflow')
    @RequirePermissions('AUDIT:VIEW')
    islem(@Param('programId') id: string, @Body() dto: ProgramIslemDto, @Request() req: any) { return this.programlar.islem(id, dto.islem, dto.not, req.user); }

    @Post('programs/:programId/steps')
    @RequirePermissions('AUDIT:EDIT')
    adimEkle(@Param('programId') id: string, @Body() dto: AdimlarEkleDto, @Request() req: any) { return this.programlar.adimEkle(id, dto.adimlar, req.user); }

    @Put('program-steps/:stepId')
    @RequirePermissions('AUDIT:EDIT')
    adimGuncelle(@Param('stepId') id: string, @Body() dto: AdimGuncelleDto, @Request() req: any) { return this.programlar.adimGuncelle(id, dto, req.user); }

    @Delete('program-steps/:stepId')
    @RequirePermissions('AUDIT:EDIT')
    adimSil(@Param('stepId') id: string, @Request() req: any) { return this.programlar.adimSil(id, req.user); }

    @Put('program-steps/:stepId/result')
    @RequirePermissions('AUDIT:EDIT')
    sonucKaydet(@Param('stepId') id: string, @Body() dto: AdimSonucuDto, @Request() req: any) { return this.programlar.sonucKaydet(id, dto, req.user); }

    @Post('program-steps/:stepId/workflow')
    @RequirePermissions('AUDIT:VIEW')
    adimIslemi(@Param('stepId') id: string, @Body() dto: AdimIslemDto, @Request() req: any) { return this.programlar.adimIslemi(id, dto.islem, dto.not, req.user); }

    @Get('program-steps/:stepId/evidence')
    @RequirePermissions('AUDIT:VIEW')
    kanitlar(@Param('stepId') id: string, @Request() req: any) { return this.programlar.kanitlar(id, req.user); }

    @Post('program-steps/:stepId/evidence')
    @RequirePermissions('AUDIT:EDIT')
    @UseInterceptors(FileInterceptor('file', KANIT_YUKLEME))
    kanitEkle(@Param('stepId') id: string, @UploadedFile() dosya: Express.Multer.File, @Body() dto: KanitBilgisiDto, @Request() req: any) {
        return this.programlar.kanitEkle(id, dosya, dto, req.user);
    }
}
