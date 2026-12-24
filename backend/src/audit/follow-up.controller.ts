import { Body, Controller, Get, Param, Put, Query, Request, UseGuards } from '@nestjs/common';
import { IndependenceGuard } from '../auth/guards/independence.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { AksiyonDurumuDto, AksiyonListesiDto } from '../common/aksiyon.dto';
import { FollowUpService } from './follow-up.service';

/** Bulgu aksiyonlarının takibi. Aksiyonu ve belgesini birim, portaldan bildirir. */
@Controller('audit/follow-up')
@UseGuards(IndependenceGuard)
export class FollowUpController {
    constructor(private readonly followUpService: FollowUpService) {}

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    list(@Query() filtre: AksiyonListesiDto, @Request() req: any) {
        return this.followUpService.list(filtre, req.user);
    }

    @Put(':id/status')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT')
    durumDegistir(@Param('id') id: string, @Body() dto: AksiyonDurumuDto, @Request() req: any) {
        return this.followUpService.durumDegistir(id, dto, req.user);
    }
}
