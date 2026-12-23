import { Controller, Get, Post, Delete, Put, Body, Param, Request, UseGuards, Query } from '@nestjs/common';
import { TimesheetService } from './timesheet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('audit/timesheets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TimesheetController {
    constructor(private timesheetService: TimesheetService) { }

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    async getMyTimesheets(
        @Request() req,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('week') week?: string,
    ) {
        return this.timesheetService.getTimesheets(req.user.userId, week, {
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Get('stats')
    @RequirePermissions('AUDIT:VIEW')
    async getStats(@Request() req) {
        return this.timesheetService.getStats(req.user.userId);
    }

    @Get('staff-summary')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async getStaffTimesheetSummary() {
        return this.timesheetService.getStaffTimesheetSummary();
    }

    // Yönetici: Onay bekleyen tüm girişler
    @Get('pending-approvals')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async getPendingApprovals(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.timesheetService.getPendingApprovals({
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    // IIA Std 2030: Denetim bazlı efor özeti
    @Get('audit/:auditId/summary')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditTimesheetSummary(@Param('auditId') auditId: string) {
        return this.timesheetService.getAuditTimesheetSummary(auditId);
    }

    // Denetim bazlı ham efor listesi
    @Get('audit/:auditId')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditTimesheets(
        @Param('auditId') auditId: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.timesheetService.getAuditTimesheets(auditId, {
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Post()
    @RequirePermissions('AUDIT:EDIT')
    async logTime(@Body() data: any, @Request() req) {
        return this.timesheetService.logTime(req.user.userId, data, req.user);
    }

    // Denetçi: Haftalık girişleri onaya gönder
    @Post('submit-for-approval')
    @RequirePermissions('AUDIT:EDIT')
    async submitForApproval(@Body() body: { weekStart: string }, @Request() req) {
        return this.timesheetService.submitForApproval(req.user.userId, body.weekStart, req.user);
    }

    // Yönetici: Seçilen girişleri toplu onayla
    @Post('approve')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async approveTimesheets(@Body() body: { entryIds: string[] }, @Request() req) {
        return this.timesheetService.approveTimesheets(body.entryIds, req.user.userId, req.user);
    }

    // Yönetici: Girişi reddet ve geri gönder
    @Post('reject/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async rejectTimesheet(@Param('id') id: string, @Body() body: { reason: string }, @Request() req) {
        return this.timesheetService.rejectTimesheet(id, req.user.userId, body.reason, req.user);
    }

    @Delete(':id')
    @RequirePermissions('AUDIT:EDIT')
    async deleteEntry(@Param('id') id: string, @Request() req) {
        return this.timesheetService.deleteTimeEntry(id, req.user.userId, req.user);
    }

    @Put(':id')
    @RequirePermissions('AUDIT:EDIT')
    async updateEntry(@Param('id') id: string, @Body() data: any, @Request() req) {
        return this.timesheetService.updateTimeEntry(id, req.user.userId, data, req.user);
    }
}
