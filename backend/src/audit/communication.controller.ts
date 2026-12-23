import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Request } from '@nestjs/common';
import { CommunicationService } from './communication.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('audit/:auditId')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CommunicationController {
    constructor(private readonly commService: CommunicationService) { }

    @Get('communications')
    @RequirePermissions('AUDIT:VIEW')
    getCommunications(@Param('auditId') auditId: string) {
        return this.commService.getCommunications(auditId);
    }

    @Get('communications/:id')
    @RequirePermissions('AUDIT:VIEW')
    getCommunicationById(@Param('id') id: string) {
        return this.commService.getCommunicationById(id);
    }

    @Post('communications')
    @RequirePermissions('AUDIT:EDIT')
    createCommunication(@Param('auditId') auditId: string, @Request() req, @Body() data: any) {
        return this.commService.createCommunication(auditId, req.user?.id || req.user?.sub, data);
    }

    @Put('communications/:id')
    @RequirePermissions('AUDIT:EDIT')
    updateCommunication(@Param('id') id: string, @Request() req, @Body() data: any) {
        return this.commService.updateCommunication(id, req.user?.id || req.user?.sub, data);
    }

    @Delete('communications/:id')
    @RequirePermissions('AUDIT:EDIT')
    deleteCommunication(@Param('id') id: string) {
        return this.commService.deleteCommunication(id);
    }

    // MEETINGS ROUTE

    @Get('meetings')
    @RequirePermissions('AUDIT:VIEW')
    getMeetings(@Param('auditId') auditId: string) {
        return this.commService.getMeetings(auditId);
    }

    @Post('meetings')
    @RequirePermissions('AUDIT:EDIT')
    createMeeting(@Param('auditId') auditId: string, @Body() data: any) {
        return this.commService.createMeeting(auditId, data);
    }

    @Put('meetings/:id')
    @RequirePermissions('AUDIT:EDIT')
    updateMeeting(@Param('id') id: string, @Body() data: any) {
        return this.commService.updateMeeting(id, data);
    }

    @Delete('meetings/:id')
    @RequirePermissions('AUDIT:EDIT')
    deleteMeeting(@Param('id') id: string) {
        return this.commService.deleteMeeting(id);
    }
}
