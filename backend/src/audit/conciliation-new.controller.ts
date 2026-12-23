import {
    Controller,
    Get,
    Post,
    Put,
    Body,
    Param,
    Query,
    UseGuards,
    Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { ConciliationService } from './conciliation-new.service';

@Controller('audit/conciliation')
@UseGuards(JwtAuthGuard, PermissionsGuard)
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

    // Yeni itiraz oluştur
    @Post()
    @RequirePermissions('AUDIT:EDIT') // Birim kullanıcısı da itiraz edebilir
    createObjection(@Body() body: any, @Request() req: any) {
        return this.conciliationService.createObjection({
            findingId: body.findingId,
            itirazEdenId: req.user?.id || req.user?.sub,
            itirazGerekce: body.itirazGerekce,
        });
    }

    // Müfettiş görüşü ekle
    @Put(':objectionId/opinion')
    @RequirePermissions('AUDIT:EDIT')
    addAuditorOpinion(
        @Param('objectionId') objectionId: string,
        @Body('mufettisGorusu') mufettisGorusu: string,
        @Request() req: any,
    ) {
        const userId = req.user?.id || req.user?.sub;
        return this.conciliationService.addAuditorOpinion(objectionId, mufettisGorusu, userId);
    }

    // İtiraz kararı (yalnızca gözetim sorumlusu / kurul yönetimi)
    @Put(':objectionId/decide')
    @RequirePermissions('AUDIT:FINDING_APPROVE')
    decideObjection(
        @Param('objectionId') objectionId: string,
        @Body() body: any,
        @Request() req: any,
    ) {
        return this.conciliationService.decideObjection(objectionId, {
            durum: body.durum,
            kararVerenId: req.user?.id || req.user?.sub,
            kararGerekce: body.kararGerekce,
        });
    }
}
