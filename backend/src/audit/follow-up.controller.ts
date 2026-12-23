import { Body, Controller, Get, Param, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { AksiyonDurumuDto, AksiyonListesiDto } from './dto/follow-up.dto';
import { FollowUpService } from './follow-up.service';

/** Bulgu aksiyonlarının takibi. Aksiyonu ve belgesini birim, portaldan bildirir. */
@Controller('audit/follow-up')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FollowUpController {
    constructor(private readonly followUpService: FollowUpService) {}

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    list(@Query() filtre: AksiyonListesiDto, @Request() req: any) {
        return this.followUpService.list(filtre, req.user);
    }

    @Put(':id/status')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE')
    durumDegistir(@Param('id') id: string, @Body() dto: AksiyonDurumuDto, @Request() req: any) {
        return this.followUpService.durumDegistir(id, dto, req.user);
    }
}
