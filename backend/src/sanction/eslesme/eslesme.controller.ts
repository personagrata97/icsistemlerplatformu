import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { CurrentUser } from '../../common/current-user.decorator';
import { GoruntulemeKaydi } from '../../common/interceptors/access-log.interceptor';
import { EslesmeIslemDto, EslesmeKarariDto, EslesmeListesiDto } from './eslesme.dto';
import { EslesmeService } from './eslesme.service';

@Controller('sanction/matches')
export class EslesmeController {
    constructor(private readonly eslesmeler: EslesmeService) { }

    @Get() @RequirePermissions('SANCTION:VIEW')
    liste(@Query() f: EslesmeListesiDto) { return this.eslesmeler.listele(f); }

    @Get(':id') @RequirePermissions('SANCTION:VIEW') @GoruntulemeKaydi('SanctionMatch')
    getir(@Param('id') id: string, @CurrentUser() user: any) { return this.eslesmeler.getir(id, user); }

    @Post(':id/decision') @RequirePermissions('SANCTION:MATCH_DECIDE')
    karar(@Param('id') id: string, @Body() dto: EslesmeKarariDto, @CurrentUser() user: any) { return this.eslesmeler.karar(id, dto, user); }

    /** Hangi işlemi kimin yapabileceği eslesme-akisi.ts içindedir. */
    @Post(':id/workflow') @RequirePermissions('SANCTION:VIEW')
    islem(@Param('id') id: string, @Body() dto: EslesmeIslemDto, @CurrentUser() user: any) { return this.eslesmeler.islem(id, dto, user); }
}
