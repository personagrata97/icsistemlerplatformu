import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { OrganizationService } from './organization.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('organization')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrganizationController {
    constructor(private readonly organizationService: OrganizationService) { }

    @Get('tree')
    getTree() {
        return this.organizationService.getTree();
    }

    @Get('units')
    getUnits() {
        return this.organizationService.getUnits();
    }

    @Post()
    @RequirePermissions({ module: 'ADMIN', action: 'CREATE' }, { module: 'ADMIN', action: 'EDIT' })
    createNode(@Body() data: any) {
        return this.organizationService.createNode(data);
    }

    @Put(':id')
    @RequirePermissions({ module: 'ADMIN', action: 'EDIT' })
    updateNode(@Param('id') id: string, @Body() data: any) {
        return this.organizationService.updateNode(id, data);
    }

    @Delete(':id')
    @RequirePermissions({ module: 'ADMIN', action: 'DELETE' })
    deleteNode(@Param('id') id: string) {
        return this.organizationService.deleteNode(id);
    }

    // --- JobTitles API ---
    @Get('titles')
    getJobTitles(@Query('module') module?: string) {
        return this.organizationService.getJobTitles(module);
    }

    @Post('titles')
    @RequirePermissions({ module: 'ADMIN', action: 'CREATE' }, { module: 'ADMIN', action: 'EDIT' })
    createJobTitle(@Body() data: any) {
        return this.organizationService.createJobTitle(data);
    }

    @Put('titles/:id')
    @RequirePermissions({ module: 'ADMIN', action: 'EDIT' })
    updateJobTitle(@Param('id') id: string, @Body() data: any) {
        return this.organizationService.updateJobTitle(id, data);
    }

    @Delete('titles/:id')
    @RequirePermissions({ module: 'ADMIN', action: 'DELETE' })
    deleteJobTitle(@Param('id') id: string) {
        return this.organizationService.deleteJobTitle(id);
    }
}
