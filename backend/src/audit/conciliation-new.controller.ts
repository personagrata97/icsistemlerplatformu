import {
    Controller,
    Get,
    Put,
    Body,
    UseGuards,
    Param,
    Query,
    Request,
} from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { IndependenceGuard } from '../auth/guards/independence.guard';
import { Metin, Secenek, UZUN_METIN } from '../common/alanlar';
import { ConciliationService } from './conciliation-new.service';

export class ItirazGorusuDto {
    @Metin('Görüş', { zorunlu: true, enFazla: UZUN_METIN }) mufettisGorusu: string;
}

export class ItirazKarariDto {
    @Secenek('Karar', ['KABUL_EDILDI', 'REDDEDILDI'], { zorunlu: true }) durum: 'KABUL_EDILDI' | 'REDDEDILDI';
    @Metin('Karar gerekçesi', { zorunlu: true, enFazla: UZUN_METIN }) kararGerekce: string;
}

@Controller('audit/conciliation')
@UseGuards(IndependenceGuard)
export class ConciliationNewController {
    constructor(private readonly conciliationService: ConciliationService) {}

    // Tüm itirazlar (dashboard)
    @Get()
    @RequirePermissions('AUDIT:VIEW')
    getAllObjections(
        @Request() req: any,
        @Query('durum') durum?: string,
        @Query('findingId') findingId?: string,
    ) {
        return this.conciliationService.getAllObjections({ durum, findingId }, req.user);
    }

    // Bir bulguya ait itirazlar
    @Get('finding/:findingId')
    @RequirePermissions('AUDIT:VIEW')
    getObjectionsByFinding(@Param('findingId') findingId: string) {
        return this.conciliationService.getObjectionsByFinding(findingId);
    }

    // Müfettiş görüşü ekle
    @Put(':objectionId/opinion')
    @RequirePermissions('AUDIT:EDIT')
    addAuditorOpinion(
        @Param('objectionId') objectionId: string,
        @Body() { mufettisGorusu }: ItirazGorusuDto,
        @Request() req: any,
    ) {
        return this.conciliationService.addAuditorOpinion(objectionId, mufettisGorusu, req.user);
    }

    // İtiraz kararı (yalnızca gözetim sorumlusu / kurul yönetimi)
    @Put(':objectionId/decide')
    @RequirePermissions('AUDIT:FINDING_APPROVE')
    decideObjection(
        @Param('objectionId') objectionId: string,
        @Body() body: ItirazKarariDto,
        @Request() req: any,
    ) {
        return this.conciliationService.decideObjection(objectionId, {
            durum: body.durum,
            karar: req.user,
            kararGerekce: body.kararGerekce,
        });
    }
}
