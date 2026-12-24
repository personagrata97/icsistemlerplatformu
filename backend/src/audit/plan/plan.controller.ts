import { Body, Controller, Delete, Get, Param, Post, Put, Request, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { buildContentDisposition } from '../../common/file-disposition.util';
import { PlanGuncelleDto, PlanIslemDto, PlanOlusturDto, PlanSatiriGuncelleDto, PlanSatirlariEkleDto } from '../dto/plan.dto';
import { PlanService } from './plan.service';

@Controller('audit/plans')
export class PlanController {
    constructor(private readonly planService: PlanService) { }

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    listele(@Request() req: any) { return this.planService.listele(req.user); }

    @Post()
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    olustur(@Body() dto: PlanOlusturDto, @Request() req: any) { return this.planService.olustur(dto, req.user); }

    @Get(':id')
    @RequirePermissions('AUDIT:VIEW')
    getir(@Param('id') id: string, @Request() req: any) { return this.planService.getir(id, req.user); }

    @Put(':id')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    guncelle(@Param('id') id: string, @Body() dto: PlanGuncelleDto, @Request() req: any) { return this.planService.guncelle(id, dto, req.user); }

    @Get(':id/suggestions')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    oneriler(@Param('id') id: string, @Request() req: any) { return this.planService.oneriler(id, req.user); }

    @Get(':id/comparison')
    @RequirePermissions('AUDIT:VIEW')
    karsilastir(@Param('id') id: string, @Request() req: any) { return this.planService.karsilastir(id, req.user); }

    @Post(':id/items')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    satirEkle(@Param('id') id: string, @Body() dto: PlanSatirlariEkleDto, @Request() req: any) { return this.planService.satirEkle(id, dto.satirlar, req.user); }

    @Put(':id/items/:itemId')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    satirGuncelle(@Param('id') id: string, @Param('itemId') itemId: string, @Body() dto: PlanSatiriGuncelleDto, @Request() req: any) {
        return this.planService.satirGuncelle(id, itemId, dto, req.user);
    }

    @Delete(':id/items/:itemId')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    satirCikar(@Param('id') id: string, @Param('itemId') itemId: string, @Request() req: any) { return this.planService.satirCikar(id, itemId, req.user); }

    /** Hangi işlemi kimin yapabileceği plan-akisi.ts içindedir. */
    @Post(':id/workflow')
    @RequirePermissions('AUDIT:PLAN_MANAGE', 'AUDIT:PLAN_APPROVE')
    islem(@Param('id') id: string, @Body() dto: PlanIslemDto, @Request() req: any) { return this.planService.islem(id, dto, req.user); }

    @Post(':id/document')
    @RequirePermissions('AUDIT:PLAN_MANAGE', 'AUDIT:PLAN_APPROVE')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
    belgeYukle(@Param('id') id: string, @UploadedFile() file: Express.Multer.File, @Request() req: any) { return this.planService.belgeYukle(id, file, req.user); }

    @Get(':id/document')
    @RequirePermissions('AUDIT:VIEW')
    async belge(@Param('id') id: string, @Request() req: any, @Res() res: Response) {
        const { yol, ad } = await this.planService.belge(id, req.user);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', buildContentDisposition(ad, 'attachment'));
        res.sendFile(yol);
    }
}
