import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Request, Res } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { MultiYearPlanService } from './multi-year-plan.service';
import { buildContentDisposition } from '../common/file-disposition.util';
import { Response } from 'express';
import * as path from 'path';
import * as fs from 'fs';

@Controller('audit/multi-year-plans')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MultiYearPlanController {
    constructor(private readonly multiYearPlanService: MultiYearPlanService) { }

    @Get()
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    findAll(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.multiYearPlanService.findAll({
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Get(':id')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    findOne(@Param('id') id: string) {
        return this.multiYearPlanService.findOne(id);
    }

    @Post()
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' })
    create(@Body() data: any) {
        return this.multiYearPlanService.create(data);
    }

    @Put(':id')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' })
    update(@Param('id') id: string, @Body() data: any, @Request() req: any) {
        return this.multiYearPlanService.update(id, data, req.user);
    }

    @Delete(':id')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' })
    remove(@Param('id') id: string) {
        return this.multiYearPlanService.delete(id);
    }

    @Post(':id/items')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' })
    addItem(@Param('id') id: string, @Body() data: any) {
        return this.multiYearPlanService.addItem(id, data);
    }

    @Put('items/:itemId')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' })
    updateItem(@Param('itemId') itemId: string, @Body() data: any) {
        return this.multiYearPlanService.updateItem(itemId, data);
    }

    @Delete('items/:itemId')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' })
    removeItem(@Param('itemId') itemId: string) {
        return this.multiYearPlanService.deleteItem(itemId);
    }

    @Post(':id/approve')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' })
    approve(@Param('id') id: string, @Request() req: any) {
        return this.multiYearPlanService.approve(id, req.user);
    }

    @Post(':id/export')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    async export(@Param('id') id: string) {
        const filename = await this.multiYearPlanService.exportToExcel(id);
        return { filename };
    }

    @Get('download/:filename')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    download(@Param('filename') filename: string, @Res() res: Response) {
        const safeName = path.basename(filename || '');
        const plansDir = path.resolve(process.cwd(), 'uploads', 'plans');
        const filePath = path.resolve(plansDir, safeName);
        if (!safeName || !filePath.startsWith(plansDir + path.sep)) {
            return res.status(400).send('Geçersiz dosya yolu');
        }
        if (!fs.existsSync(filePath)) return res.status(404).send('Dosya bulunamadı');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', buildContentDisposition('Çok Yıllık Denetim Planı.xlsx', 'attachment'));
        res.sendFile(filePath);
    }
}
