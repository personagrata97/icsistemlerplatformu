import { Body, Controller, Delete, Get, Param, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { IndependenceGuard } from '../auth/guards/independence.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { GerekceDto } from '../common/gerekce.dto';
import { CommunicationService } from './communication.service';
import { ToplantiDto, ToplantiGuncelleDto, YaziDto, YaziGuncelleDto, YaziTaslagiDto } from './dto/iletisim.dto';

@Controller('audit/:auditId')
@UseGuards(IndependenceGuard)
export class CommunicationController {
    constructor(private readonly servis: CommunicationService) { }

    @Get('communications')
    @RequirePermissions('AUDIT:VIEW')
    yazilar(@Param('auditId') auditId: string, @Request() req: any) {
        return this.servis.yazilar(auditId, req.user);
    }

    /** Seçilen türün denetimin bilgileriyle doldurulmuş metni ve gideceği adresler */
    @Get('yazi-taslagi')
    @RequirePermissions('AUDIT:EDIT')
    yaziTaslagi(@Param('auditId') auditId: string, @Query() { tur }: YaziTaslagiDto, @Request() req: any) {
        return this.servis.yaziTaslagi(auditId, tur, req.user);
    }

    @Post('communications')
    @RequirePermissions('AUDIT:EDIT')
    yaziEkle(@Param('auditId') auditId: string, @Body() dto: YaziDto, @Request() req: any) {
        return this.servis.yaziEkle(auditId, dto, req.user);
    }

    @Put('communications/:id')
    @RequirePermissions('AUDIT:EDIT')
    yaziGuncelle(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: YaziGuncelleDto, @Request() req: any) {
        return this.servis.yaziGuncelle(auditId, id, dto, req.user);
    }

    @Post('communications/:id/geri-cek')
    @RequirePermissions('AUDIT:EDIT')
    yaziGeriCek(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: GerekceDto, @Request() req: any) {
        return this.servis.yaziGeriCek(auditId, id, dto.gerekce, req.user);
    }

    @Delete('communications/:id')
    @RequirePermissions('AUDIT:EDIT')
    yaziSil(@Param('auditId') auditId: string, @Param('id') id: string, @Request() req: any) {
        return this.servis.yaziSil(auditId, id, req.user);
    }

    @Get('meetings')
    @RequirePermissions('AUDIT:VIEW')
    toplantilar(@Param('auditId') auditId: string, @Request() req: any) {
        return this.servis.toplantilar(auditId, req.user);
    }

    @Post('meetings')
    @RequirePermissions('AUDIT:EDIT')
    toplantiEkle(@Param('auditId') auditId: string, @Body() dto: ToplantiDto, @Request() req: any) {
        return this.servis.toplantiEkle(auditId, dto, req.user);
    }

    @Put('meetings/:id')
    @RequirePermissions('AUDIT:EDIT')
    toplantiGuncelle(@Param('auditId') auditId: string, @Param('id') id: string, @Body() dto: ToplantiGuncelleDto, @Request() req: any) {
        return this.servis.toplantiGuncelle(auditId, id, dto, req.user);
    }

    @Delete('meetings/:id')
    @RequirePermissions('AUDIT:EDIT')
    toplantiSil(@Param('auditId') auditId: string, @Param('id') id: string, @Request() req: any) {
        return this.servis.toplantiSil(auditId, id, req.user);
    }
}
