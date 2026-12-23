import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { WorkpaperTemplateService } from './workpaper-template.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('audit/workpaper-templates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WorkpaperTemplateController {
    constructor(private readonly templateService: WorkpaperTemplateService) { }

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    findAll(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.templateService.findAll({
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Get(':id')
    @RequirePermissions('AUDIT:VIEW')
    findOne(@Param('id') id: string) {
        return this.templateService.findOne(id);
    }

    @Post()
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    create(@Body() data: any) {
        return this.templateService.create(data);
    }

    @Put(':id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    update(@Param('id') id: string, @Body() data: any) {
        return this.templateService.update(id, data);
    }

    @Delete(':id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    remove(@Param('id') id: string) {
        return this.templateService.delete(id);
    }

    @Post('seed')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    seed() {
        return this.templateService.seedTemplates();
    }
}
