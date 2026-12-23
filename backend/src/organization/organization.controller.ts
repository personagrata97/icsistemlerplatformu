import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { OrganizationService } from './organization.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { OturumYeterli, RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('organization')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrganizationController {
    constructor(private readonly organizationService: OrganizationService) { }

    @Get('tree')
    @OturumYeterli()
    getTree() {
        return this.organizationService.getTree();
    }

    @Get('units')
    @OturumYeterli()
    getUnits() {
        return this.organizationService.getUnits();
    }

    @Post()
    @RequirePermissions('ADMIN:ORG_MANAGE')
    createNode(@Body() data: any) {
        return this.organizationService.createNode(data);
    }

    @Put(':id')
    @RequirePermissions('ADMIN:ORG_MANAGE')
    updateNode(@Param('id') id: string, @Body() data: any) {
        return this.organizationService.updateNode(id, data);
    }

    @Delete(':id')
    @RequirePermissions('ADMIN:ORG_MANAGE')
    deleteNode(@Param('id') id: string) {
        return this.organizationService.deleteNode(id);
    }

    // --- JobTitles API ---
    @Get('titles')
    @OturumYeterli()
    getJobTitles(@Query('module') module?: string) {
        return this.organizationService.getJobTitles(module);
    }

    @Post('titles')
    @RequirePermissions('ADMIN:ORG_MANAGE')
    createJobTitle(@Body() data: any) {
        return this.organizationService.createJobTitle(data);
    }

    @Put('titles/:id')
    @RequirePermissions('ADMIN:ORG_MANAGE')
    updateJobTitle(@Param('id') id: string, @Body() data: any) {
        return this.organizationService.updateJobTitle(id, data);
    }

    @Delete('titles/:id')
    @RequirePermissions('ADMIN:ORG_MANAGE')
    deleteJobTitle(@Param('id') id: string) {
        return this.organizationService.deleteJobTitle(id);
    }
}
