import { Body, Controller, Delete, Get, Param, Post, Request, Res } from '@nestjs/common';
import { Response } from 'express';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { buildContentDisposition } from '../file-disposition.util';
import { KanitGecersizDto } from './kanit.dto';
import { KanitService } from './kanit.service';

/** Bütün modüllerin kanıtları. Buradaki yetkiler kapıdır; kaydın kendisine erişimi ve karar yetkisini KanitService kaydın modülüne göre denetler. */
@Controller('kanit')
export class KanitController {
    constructor(private readonly kanitlar: KanitService) { }

    @Get(':id/file')
    @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW', 'RISK:VIEW', 'SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE')
    async file(@Param('id') id: string, @Request() req: any, @Res() res: Response) {
        const { yol, ad } = await this.kanitlar.dosya(id, req.user);
        res.setHeader('Content-Disposition', buildContentDisposition(ad, 'attachment'));
        res.sendFile(yol);
    }

    @Post(':id/verify')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT', 'CONTROL:DEFICIENCY_DECIDE', 'RISK:ALERT_CLOSE')
    verify(@Param('id') id: string, @Request() req: any) {
        return this.kanitlar.dogrula(id, req.user);
    }

    @Post(':id/invalidate')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT', 'CONTROL:DEFICIENCY_DECIDE', 'RISK:ALERT_CLOSE')
    invalidate(@Param('id') id: string, @Body() dto: KanitGecersizDto, @Request() req: any) {
        return this.kanitlar.gecersizKil(id, dto.gerekce, req.user);
    }

    @Delete(':id')
    @RequirePermissions('AUDIT:EDIT', 'CONTROL:EDIT', 'RISK:EDIT', 'SANCTION:CASE_WORK')
    remove(@Param('id') id: string, @Request() req: any) {
        return this.kanitlar.sil(id, req.user);
    }
}
