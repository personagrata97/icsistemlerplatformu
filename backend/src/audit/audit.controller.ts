import { Controller, Get, Post, Body, Param, Put, Delete, UseGuards, Request, UseInterceptors, UploadedFile, Res, NotFoundException, Req, Logger, ParseFilePipeBuilder, HttpStatus, Query } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { AuditService } from './audit.service';
import { AuditStaffService } from './audit-staff.service';
import { ReportGeneratorService } from './report-generator.service';
import { FindingService } from './finding.service';
import { AuditTrashService } from './audit-trash.service';
import { AuditLogService } from './audit-log.service';
import { BeyanAranmaz } from '../auth/decorators/independence-exempt.decorator';
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { IndependenceGuard } from '../auth/guards/independence.guard';
import { OturumYeterli, RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Throttle } from '@nestjs/throttler';
import { CreateAuditDto, UpdateAuditDto } from './dto/audit.dto';
import { CreateFindingDto, UpdateFindingDto } from './dto/finding.dto';
import { CreateAuditExtensionDto, HandleAuditExtensionDto } from './dto/audit-extension.dto';

import { PartialReportService } from './partial-report.service';
import { buildContentDisposition } from '../common/file-disposition.util';
import * as path from 'path';

@Controller('audit')
@UseGuards(JwtAuthGuard, PermissionsGuard, IndependenceGuard)
export class AuditController {
    constructor(private readonly auditStaffService: AuditStaffService, 
        private readonly auditService: AuditService,
        private readonly reportService: ReportGeneratorService,
        private readonly findingService: FindingService,
        private readonly trashService: AuditTrashService,
        private readonly auditLogService: AuditLogService,
        private readonly partialReportService: PartialReportService
    ) { }

    private readonly logger = new Logger(AuditController.name);

    @Get('risky-units')
    @RequirePermissions('AUDIT:VIEW')
    async getRiskyUnits() {
        return this.auditService.getRiskyUnits();
    }

    @BirimeAcik()
    @Get('audits')
    @RequirePermissions('AUDIT:VIEW', 'AUDIT:UNIT_RESPOND')
    async getAudits(
        @Request() req: any,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('limit') limit?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('search') search?: string,
        @Query('status') status?: string,
    ) {
        this.logger.log(`Denetim listesi istendi. Kullanıcı: ${req.user?.username}`);
        const effectiveSize = pageSize || limit;
        return this.auditService.getAllAudits(req.user, {
            page: page ? parseInt(page, 10) : undefined,
            pageSize: effectiveSize ? parseInt(effectiveSize, 10) : undefined,
            sortBy,
            sortDir,
            search,
            status,
        });
    }

    // REPORTS & EXECUTIVE SUMMARY
    @Get('executive/stats')
    @RequirePermissions('AUDIT:VIEW')
    async getExecutiveStats(@Request() req: any, @Query('year') year?: string) {
        return this.auditService.getExecutiveStats(req.user, year);
    }

    // IIA 2024 STANDARD 9.5 — SALT-OKUNUR BİRLEŞİK GÜVENCE (2. HAT SİNYALLERİ)
    @Get('combined-assurance/signals')
    @RequirePermissions('AUDIT:VIEW')
    async getCombinedAssuranceSignals(@Request() req: any) {
        return this.auditService.getCombinedAssuranceSignals(req.user);
    }

    @Post('combined-assurance/import-to-audit')
    @RequirePermissions('AUDIT:CREATE')
    async importCombinedSignalToAudit(
        @Body() body: { sourceType: 'CONTROL_DEFICIENCY' | 'RISK_ALERT' | 'SANCTION_MATCH' | 'MASAK_STR'; sourceId: string; targetAuditId: string },
        @Request() req: any,
    ) {
        return this.auditService.importCombinedSignalToAudit(body, req.user);
    }

    @Post('reports/generate')
    @RequirePermissions('AUDIT:EXPORT')
    async generateReport(@Body() data: { type: string, period: string, templateId?: string, includeWatermark?: boolean }, @Request() req: any) {
        return this.reportService.generateReport(data.type, data.period, data.templateId, req.user, data.includeWatermark ?? true);
    }

    @Post('reports/generate-word')
    @RequirePermissions('AUDIT:EXPORT')
    async generateWordReport(@Body() data: { auditId: string }, @Request() req: any) {
        return this.reportService.generateWordReport(data.auditId, req.user);
    }

    @Get('reports/history')
    @RequirePermissions('AUDIT:VIEW')
    async getReportHistory(@Query('includeDeleted') includeDeleted?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
        return this.reportService.getGeneratedReports({
            includeDeleted: includeDeleted === 'true',
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
        });
    }

    @Get('reports/download/:id')
    @RequirePermissions('AUDIT:EXPORT')
    async downloadReport(@Param('id') id: string, @Request() req: any, @Res() res: Response) {
        const { filePath, downloadFileName } = await this.reportService.downloadReport(id, req.user);
        const isDocx = filePath.toLowerCase().endsWith('.docx');
        res.setHeader(
            'Content-Type',
            isDocx
                ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                : 'application/pdf',
        );
        res.setHeader('Content-Disposition', buildContentDisposition(downloadFileName, 'attachment'));
        res.sendFile(filePath);
    }

    @Delete('reports/:id')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async deleteReport(@Param('id') id: string, @Request() req: any) {
        return this.reportService.deleteGeneratedReport(id, req.user);
    }

    @Post('reports/:id/restore')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async restoreReport(@Param('id') id: string, @Request() req: any) {
        return this.reportService.restoreGeneratedReport(id, req.user);
    }


    @Get('logs')
    @RequirePermissions('AUDIT:LOG_VIEW')
    async getLogs() {
        return this.auditService.getLogs();
    }

    @Get('audits/:id')
    @RequirePermissions('AUDIT:VIEW')
    async getAudit(@Param('id') id: string, @Request() req: any) {
        return this.auditService.getAudit(id, req.user);
    }

    // EKİP YÖNETİMİ ENDPOINT'LERİ
    @Get('audits/:auditId/team')
    @RequirePermissions('AUDIT:VIEW')
    async getTeamWorkload(@Param('auditId') auditId: string) {
        return this.auditService.getTeamWorkload(auditId);
    }

    @Post('audits/:auditId/team')
    @RequirePermissions('AUDIT:EDIT')
    async assignTeamMember(
        @Param('auditId') auditId: string,
        @Body() body: { userId: string, rol: string, planlananGun?: number },
        @Request() req: any
    ) {
        return this.auditService.assignTeamMember(auditId, body, req.user);
    }

    @Put('audits/:auditId/team/:memberId')
    @RequirePermissions('AUDIT:EDIT')
    async updateTeamMemberRole(
        @Param('auditId') auditId: string,
        @Param('memberId') memberId: string,
        @Body() body: { rol?: string, planlananGun?: number, gerceklesenGun?: number, aktif?: boolean },
        @Request() req: any
    ) {
        return this.auditService.updateTeamMemberRole(auditId, memberId, body, req.user);
    }

    @Delete('audits/:auditId/team/:memberId')
    @RequirePermissions('AUDIT:EDIT')
    async removeTeamMember(
        @Param('auditId') auditId: string,
        @Param('memberId') memberId: string,
        @Request() req: any
    ) {
        return this.auditService.removeTeamMember(auditId, memberId, req.user);
    }

    // DENETİM PROGRAMI ENDPOINT'LERİ
    @Get('audits/:auditId/program')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditProgram(@Param('auditId') auditId: string) {
        return this.auditService.getAuditProgram(auditId);
    }

    @Post('audits/:auditId/program')
    @RequirePermissions('AUDIT:EDIT')
    async createProgram(
        @Param('auditId') auditId: string,
        @Body() body: { baslik: string, aciklama?: string, sorumluId?: string, planlananGun?: number, sira?: number },
        @Request() req: any
    ) {
        return this.auditService.createProgram(auditId, body, req.user);
    }

    @Post('program/:programId/step')
    @RequirePermissions('AUDIT:EDIT')
    async addProgramStep(
        @Param('programId') programId: string,
        @Body() body: { testAdimi: string, yontem?: string, beklenenKanit?: string, sorumluId?: string, sira?: number },
        @Request() req: any
    ) {
        return this.auditService.addProgramStep(programId, body, req.user);
    }

    @Put('program-step/:stepId')
    @RequirePermissions('AUDIT:EDIT')
    async updateStepResult(
        @Param('stepId') stepId: string,
        @Body() body: { durum?: string, sonuc?: string, notlar?: string, sorumluId?: string },
        @Request() req: any
    ) {
        return this.auditService.updateStepResult(stepId, body, req.user);
    }

    @Post('program/:programId/submit-control')
    @RequirePermissions('AUDIT:EDIT')
    async submitProgramForControl(@Param('programId') programId: string, @Request() req: any) {
        return this.auditService.submitProgramForControl(programId, req.user);
    }

    @Post('program/:programId/supervisor-approve')
    @RequirePermissions('AUDIT:PROGRAM_SUPERVISE', 'AUDIT:EDIT')
    async supervisorApproveProgram(@Param('programId') programId: string, @Body() body: { note?: string }, @Request() req: any) {
        return this.auditService.supervisorApproveProgram(programId, req.user, body?.note);
    }

    @Post('program/:programId/manager-approve')
    @RequirePermissions('AUDIT:PROGRAM_APPROVE')
    async managerApproveProgram(@Param('programId') programId: string, @Body() body: { note?: string }, @Request() req: any) {
        return this.auditService.managerApproveProgram(programId, req.user, body?.note);
    }

    @Post('program/:programId/return-revision')
    @RequirePermissions('AUDIT:PROGRAM_SUPERVISE', 'AUDIT:PROGRAM_APPROVE', 'AUDIT:EDIT')
    async returnProgramForRevision(@Param('programId') programId: string, @Body() body: { note: string }, @Request() req: any) {
        return this.auditService.returnProgramForRevision(programId, req.user, body?.note);
    }

    @Get('audits/:id/history')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditHistory(@Param('id') id: string) {
        return this.auditLogService.getAuditHistory(id);
    }

    @Post('audits')
    @RequirePermissions('AUDIT:CREATE')
    async createAudit(@Body() data: CreateAuditDto, @Request() req: any) {
        return this.auditService.createAudit(data, req.user);
    }

    @Put('audits/:id')
    @RequirePermissions('AUDIT:EDIT')
    async updateAudit(@Param('id') id: string, @Body() data: UpdateAuditDto, @Request() req: any) {
        return this.auditService.updateAudit(id, data, req.user);
    }

    @Delete('audits/:id')
    @RequirePermissions('AUDIT:DELETE')
    async deleteAudit(@Param('id') id: string, @Body() body: { reason?: string, comment?: string }, @Request() req: any) {
        return this.auditService.deleteAudit(id, req.user, body?.reason, body?.comment);
    }

    @Post('audits/:id/approve-delete')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async approveDeleteAudit(@Param('id') id: string, @Request() req: any) {
        return this.auditService.approveDeleteAudit(id, req.user);
    }

    @Post('audits/:id/reject-delete')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async rejectDeleteAudit(@Param('id') id: string, @Request() req: any) {
        return this.auditService.rejectDeleteAudit(id, req.user);
    }



    // FINDINGS
    @Get('findings')
    @RequirePermissions('AUDIT:VIEW')
    async getFindings(
        @Request() req: any,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('limit') limit?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('search') search?: string,
        @Query('status') status?: string,
        @Query('risk') risk?: string,
    ) {
        const effectiveSize = pageSize || limit;
        return this.findingService.getAllFindings(req.user, {
            page: page ? parseInt(page, 10) : undefined,
            pageSize: effectiveSize ? parseInt(effectiveSize, 10) : undefined,
            sortBy,
            sortDir,
            search,
            status,
            risk,
        });
    }

    @Get('findings/check-repeat')
    @RequirePermissions('AUDIT:VIEW')
    async checkRepeatFindings(
        @Query('department') department?: string,
        @Query('title') title?: string,
        @Query('category') category?: string,
        @Query('excludeAuditId') excludeAuditId?: string,
    ) {
        return this.findingService.findPotentialRepeatFindings({ department, title, category, excludeAuditId });
    }

    @Post('findings/check-recurring')
    @RequirePermissions('AUDIT:VIEW')
    async checkRecurringFindings(@Body() data: { unitId?: string, department?: string, category?: string, title?: string }) {
        return this.findingService.checkRecurringFindings(data.unitId, data.department, data.category, data.title);
    }

    @Get('findings/:id')
    @RequirePermissions('AUDIT:VIEW')
    async getFinding(@Param('id') id: string, @Request() req: any) {
        return this.findingService.getFinding(id, req.user);
    }

    @Post('findings')
    @RequirePermissions('AUDIT:CREATE')
    async createFinding(@Body() data: CreateFindingDto, @Request() req: any) {
        return this.findingService.createFinding(data, req.user);
    }

    @Put('findings/:id')
    @RequirePermissions('AUDIT:EDIT')
    async updateFinding(@Param('id') id: string, @Body() data: UpdateFindingDto, @Request() req: any) {
        return this.findingService.updateFinding(id, data, req.user);
    }

    @Delete('findings/:id')
    @RequirePermissions('AUDIT:DELETE')
    async deleteFinding(@Param('id') id: string, @Body() body: { reason?: string, comment?: string }, @Request() req: any) {
        return this.findingService.deleteFinding(id, req.user, body?.reason, body?.comment);
    }

    @Post('findings/:id/approve-delete')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async approveDeleteFinding(@Param('id') id: string, @Request() req: any) {
        return this.findingService.approveDeleteFinding(id, req.user);
    }

    @Post('findings/:id/reject-delete')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async rejectDeleteFinding(@Param('id') id: string, @Request() req: any) {
        return this.findingService.rejectDeleteFinding(id, req.user);
    }

    @Post('findings/:id/notify')
    @RequirePermissions('AUDIT:EDIT')
    async notifyFinding(
        @Param('id') id: string,
        @Body() body: { email: string },
        @Request() req: any
    ) {
        return this.findingService.notifyFinding(id, body.email, req.user);
    }

    @Post('findings/:id/submit-to-supervisor')
    @RequirePermissions('AUDIT:EDIT')
    async submitToSupervisor(@Param('id') id: string, @Request() req: any) {
        return this.findingService.submitToSupervisor(id, req.user);
    }

    @Post('findings/:id/supervisor-approve')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT')
    async supervisorApprove(@Param('id') id: string, @Body() body: { note?: string }, @Request() req: any) {
        return this.findingService.supervisorApprove(id, req.user, body?.note);
    }

    @Post('findings/:id/supervisor-return')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT')
    async supervisorReturn(@Param('id') id: string, @Body() body: { note: string }, @Request() req: any) {
        return this.findingService.supervisorReturn(id, req.user, body?.note);
    }

    @Post('findings/:id/submit-to-manager')
    @RequirePermissions('AUDIT:EDIT')
    async submitToManager(@Param('id') id: string, @Request() req: any) {
        return this.findingService.submitToManager(id, req.user);
    }

    @Post('findings/:id/manager-approve')
    @RequirePermissions('AUDIT:FINDING_APPROVE')
    async managerApprove(@Param('id') id: string, @Body() body: { note?: string }, @Request() req: any) {
        return this.findingService.managerApprove(id, req.user, body?.note);
    }

    @Post('findings/:id/manager-return')
    @RequirePermissions('AUDIT:FINDING_APPROVE')
    async managerReturn(@Param('id') id: string, @Body() body: { note: string }, @Request() req: any) {
        return this.findingService.managerReturn(id, req.user, body?.note);
    }

    @Post('findings/:id/accept-risk')
    @RequirePermissions('AUDIT:FINDING_APPROVE')
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 25 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|xlsx|xls|png|jpg|jpeg|txt|csv|zip)$/i;
            if (!file.originalname.match(allowed)) {
                return callback(new Error('Güvenlik İhlali: İzin verilmeyen dosya biçimi!'), false);
            }
            callback(null, true);
        }
    }))
    async acceptRisk(
        @Param('id') id: string,
        @Body() body: { justification: string },
        @UploadedFile(new ParseFilePipeBuilder().addMaxSizeValidator({ maxSize: 10 * 1024 * 1024 }).build({ errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY })) file: any,
        @Request() req: any
    ) {
        return this.findingService.acceptRisk(id, body.justification, file, req.user);
    }

    @Get('extension-requests')
    @RequirePermissions('AUDIT:VIEW')
    async getExtensionRequests() {
        return this.findingService.getExtensionRequests();
    }

    @Post('extension-requests')
    @RequirePermissions('AUDIT:EDIT')
    async createExtensionRequest(@Body() data: any, @Request() req: any) {
        return this.findingService.createExtensionRequest(data, req.user);
    }

    @Put('extension-requests/:id/status')
    @RequirePermissions('AUDIT:FINDING_APPROVE')
    async handleExtensionRequest(@Param('id') id: string, @Body() data: { status: string, notes: string }, @Request() req: any) {
        return this.findingService.handleExtensionRequest(id, data.status, data.notes, req.user);
    }

    // LOGS


    @Post('logs')
    @RequirePermissions('AUDIT:EDIT')
    async createLog(@Body() data: any, @Req() req: any) {
        // WORM Spoofing engeli: aktör kimliği ve IP her zaman sunucu oturumundan alınır
        const actorName = req.user?.displayName || req.user?.username || req.user?.id || 'Bilinmeyen';
        return this.auditLogService.createLog({
            ...data,
            user: actorName,
            ipAddress: req.ip,
        });
    }

    @Get('logs/verify-integrity')
    @RequirePermissions('AUDIT:LOG_VIEW', 'CONTROL:LOG_VIEW', 'RISK:LOG_VIEW', 'SANCTION:LOG_VIEW', 'ADMIN:LOG_VIEW')
    async verifyLogIntegrity() {
        return this.auditLogService.verifyLogIntegrity();
    }

    @Post('logs/repair-chain')
    @RequirePermissions('ADMIN:LOG_VIEW')
    async repairLogChain(@Req() req: any) {
        const actorName = req.user?.displayName || req.user?.username || req.user?.id || 'Sistem Yöneticisi';
        return this.auditLogService.repairLogChain(actorName);
    }

    // STAFF
    @BeyanAranmaz()
    @Get('staff')
    @RequirePermissions('AUDIT:VIEW', 'ETHICS:ASSIGN')
    async getStaff() {
        return this.auditStaffService.getStaff();
    }

    @BeyanAranmaz()
    @Post('staff')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async createStaff(@Body() data: any, @Request() req: any) {
        return this.auditStaffService.createStaff(data, req.user);
    }

    @BeyanAranmaz()
    @Put('staff/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async updateStaff(@Param('id') id: string, @Body() data: any, @Request() req: any) {
        return this.auditStaffService.updateStaff(id, data, req.user);
    }

    @BeyanAranmaz()
    @Delete('staff/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async deleteStaff(@Param('id') id: string, @Req() req: any) {
        return this.auditStaffService.deleteStaff(id, req.user);
    }

    @BeyanAranmaz()
    @Post('staff/upload-photo')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 10 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(png|jpg|jpeg|webp)$/i;
            if (!file.originalname.match(allowed)) {
                return callback(new Error('Yalnızca fotoğraf/görsel dosyaları (PNG, JPG, WEBP) yüklenebilir!'), false);
            }
            callback(null, true);
        }
    }))
    async uploadStaffPhoto(@UploadedFile(new ParseFilePipeBuilder().addMaxSizeValidator({ maxSize: 10 * 1024 * 1024 }).build({ errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY })) file: any) {
        return this.auditStaffService.uploadStaffPhoto(file);
    }

    @BeyanAranmaz()
    @Post('staff/:id/promotion')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async addStaffPromotion(@Param('id') id: string, @Body() data: any, @Request() req: any) {
        return this.auditStaffService.addStaffPromotion(id, data, req.user);
    }

    @BeyanAranmaz()
    @Put('staff/promotion/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async updateStaffPromotion(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        return this.auditStaffService.updateStaffPromotion(id, data, req.user);
    }

    @BeyanAranmaz()
    @Delete('staff/promotion/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async deleteStaffPromotion(@Param('id') id: string, @Req() req: any) {
        const reason = req.body?.reason || req.query?.reason || 'Kayıt silindi';
        return this.auditStaffService.deleteStaffPromotion(id, req.user, reason);
    }

    // AUDIT PLAN
    @Get('plans')
    @RequirePermissions('AUDIT:VIEW')
    async getPlans() { return this.auditService.getPlans(); }
    @Get('plans/:id')
    @RequirePermissions('AUDIT:VIEW')
    async getPlan(@Param('id') id: string) { return this.auditService.getPlan(id); }
    @Post('plans')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    async createPlan(@Body() data: any) { return this.auditService.createPlan(data); }
    @Put('plans/:id')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    async updatePlan(@Param('id') id: string, @Body() data: any, @Request() req: any) { return this.auditService.updatePlan(id, data, req.user); }
    @Delete('plans/:id')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    async deletePlan(@Param('id') id: string, @Request() req: any) { return this.auditService.deletePlan(id, req.user); }

    @Post('plans/:id/document')
    @RequirePermissions('AUDIT:PLAN_MANAGE')
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 25 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|xlsx|xls|png|jpg|jpeg|txt|csv|zip)$/i;
            if (!file.originalname.match(allowed)) return callback(new Error('İzin verilmeyen dosya biçimi!'), false);
            callback(null, true);
        }
    }))
    async uploadPlanDocument(@Param('id') id: string, @UploadedFile(new ParseFilePipeBuilder().addMaxSizeValidator({ maxSize: 10 * 1024 * 1024 }).build({ errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY })) file: any, @Request() req: any) {
        return this.auditService.uploadPlanDocument(id, file, req.user);
    }

    @Get('plans/:id/document/:filename')
    @RequirePermissions('AUDIT:VIEW')
    async getPlanDocument(@Param('id') id: string, @Param('filename') filename: string, @Res() res: Response) {
        const filePath = await this.auditService.getPlanDocumentPath(id, filename);
        res.setHeader('Content-Disposition', buildContentDisposition(path.basename(filePath), 'attachment'));
        res.sendFile(filePath);
    }

    // AUDITABLE UNITS (UNIVERSE)
    @Get('units')
    @RequirePermissions('AUDIT:VIEW')
    async getUnits(@Query('summary') summary?: string) {
        // frontend'den /audit/units çağrılırsa default olarak payload bloat'u önlemek için summary=true gibi davranacak
        const isSummary = summary !== 'false';
        return this.auditService.getUnits(isSummary);
    }
    @Post('units')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async createUnit(@Body() data: any) { return this.auditService.createUnit(data); }
    @Put('units/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async updateUnit(@Param('id') id: string, @Body() data: any) { return this.auditService.updateUnit(id, data); }
    @Delete('units/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async deleteUnit(@Param('id') id: string) { return this.auditService.deleteUnit(id); }

    // EDUCATION
    @BeyanAranmaz()
    @Get('educations')
    @RequirePermissions('AUDIT:VIEW')
    async getEducations() { return this.auditService.getEducations(); }
    @BeyanAranmaz()
    @Post('educations')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async createEducation(@Body() data: any, @Request() req: any) { return this.auditService.createEducation(data, req.user); }
    @BeyanAranmaz()
    @Put('educations/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async updateEducation(@Param('id') id: string, @Body() data: any, @Request() req: any) { return this.auditService.updateEducation(id, data, req.user); }
    @BeyanAranmaz()
    @Delete('educations/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async deleteEducation(@Param('id') id: string, @Request() req: any) { return this.auditService.deleteEducation(id, req.user); }

    // FOLLOW UP
    @Get('follow-ups')
    @RequirePermissions('AUDIT:VIEW')
    async getFollowUps(@Request() req: any) {
        return this.auditService.getFollowUps(req.user);
    }
    @Post('follow-ups')
    @RequirePermissions('AUDIT:EDIT')
    async createFollowUp(@Body() data: any) { return this.auditService.createFollowUp(data); }
    @Put('follow-ups/:id')
    @RequirePermissions('AUDIT:EDIT')
    async updateFollowUp(@Param('id') id: string, @Body() data: any) { return this.auditService.updateFollowUp(id, data); }

    // CONCILIATION
    @Get('conciliations')
    @RequirePermissions('AUDIT:VIEW')
    async getConciliations(@Request() req: any) {
        return this.auditService.getConciliations(req.user);
    }
    @Post('conciliations')
    @RequirePermissions('AUDIT:EDIT')
    async createConciliation(@Body() data: any) { return this.auditService.createConciliation(data); }

    @Put('conciliations/:id')
    @RequirePermissions('AUDIT:EDIT')
    async updateConciliation(@Param('id') id: string, @Body() data: any) { return this.auditService.updateConciliation(id, data); }

    @Delete('conciliations/:id')
    @RequirePermissions('AUDIT:EDIT')
    async deleteConciliation(@Param('id') id: string) { return this.auditService.deleteConciliation(id); }

    // WORKPAPERS (File Upload)
    @Post('audits/:id/workpapers')
    @RequirePermissions('AUDIT:EDIT')
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 25 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|xlsx|xls|png|jpg|jpeg|txt|csv|zip)$/i;
            if (!file.originalname.match(allowed)) return callback(new Error('İzin verilmeyen dosya biçimi!'), false);
            callback(null, true);
        }
    }))
    async uploadWorkpaper(
        @Param('id') id: string,
        @UploadedFile(new ParseFilePipeBuilder().addMaxSizeValidator({ maxSize: 10 * 1024 * 1024 }).build({ errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY })) file: any,
        @Body() body: any,
        @Request() req: any
    ) {
        const category = body?.category || 'Genel';
        return this.auditService.uploadWorkpaper(id, file, category, req.user);
    }

    @Delete('workpapers/:id')
    @RequirePermissions('AUDIT:EDIT')
    async deleteWorkpaper(@Param('id') id: string, @Request() req: any) {
        return this.auditService.deleteWorkpaper(id, req.user);
    }

    @Get('audits/:id/workpapers/:filename')
    @RequirePermissions('AUDIT:VIEW')
    async getWorkpaper(@Param('id') id: string, @Param('filename') filename: string, @Res() res: Response) {
        const filePath = await this.auditService.getWorkpaperPath(id, filename);
        res.setHeader('Content-Disposition', buildContentDisposition(path.basename(filePath), 'attachment'));
        res.sendFile(filePath);
    }

    // FINDING EVIDENCE (File Upload)
    @Post('findings/:id/evidence')
    @RequirePermissions('AUDIT:EDIT')
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 25 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|xlsx|xls|png|jpg|jpeg|txt|csv|zip)$/i;
            if (!file.originalname.match(allowed)) return callback(new Error('İzin verilmeyen dosya biçimi!'), false);
            callback(null, true);
        }
    }))
    async uploadFindingEvidence(@Param('id') id: string, @UploadedFile(new ParseFilePipeBuilder().addMaxSizeValidator({ maxSize: 10 * 1024 * 1024 }).build({ errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY })) file: any, @Request() req: any) {
        return this.auditService.uploadFindingEvidence(id, file, req.user);
    }

    @Get('findings/:id/evidence/:filename')
    @RequirePermissions('AUDIT:VIEW')
    async getFindingEvidence(@Param('id') id: string, @Param('filename') filename: string, @Res() res: Response) {
        const filePath = await this.auditService.getFindingEvidencePath(id, filename);
        res.setHeader('Content-Disposition', buildContentDisposition(path.basename(filePath), 'attachment'));
        res.sendFile(filePath);
    }

    @Post('findings/:id/conciliation-evidence')
    @RequirePermissions('AUDIT:EDIT')
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 25 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|xlsx|xls|png|jpg|jpeg|txt|csv|zip)$/i;
            if (!file.originalname.match(allowed)) return callback(new Error('İzin verilmeyen dosya biçimi!'), false);
            callback(null, true);
        }
    }))
    async uploadConciliationEvidence(@Param('id') id: string, @UploadedFile(new ParseFilePipeBuilder().addMaxSizeValidator({ maxSize: 10 * 1024 * 1024 }).build({ errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY })) file: any, @Request() req: any) {
        return this.auditService.uploadConciliationEvidence(id, file, req.user);
    }

    // TRASH (Çöp Kutusu)
    @Get('trash/audits')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async getDeletedAudits() {
        return this.trashService.getDeletedAudits();
    }

    @Get('trash/findings')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async getDeletedFindings() {
        return this.trashService.getDeletedFindings();
    }

    @Post('trash/audits/:id/restore')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async restoreAudit(@Param('id') id: string) {
        return this.trashService.restoreAudit(id);
    }

    @Post('trash/findings/:id/restore')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async restoreFinding(@Param('id') id: string) {
        return this.trashService.restoreFinding(id);
    }

    @Delete('trash/audits/:id/permanent')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async permanentDeleteAudit(@Param('id') id: string, @Request() req: any) {
        return this.trashService.permanentDeleteAudit(id, req.user);
    }

    @Delete('trash/findings/:id/permanent')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async permanentDeleteFinding(@Param('id') id: string, @Request() req: any) {
        return this.trashService.permanentDeleteFinding(id, req.user);
    }

    @Delete('trash/empty')
    @RequirePermissions('AUDIT:DELETE_APPROVE')
    async emptyTrash(@Request() req: any) {
        return this.trashService.emptyTrash(req.user);
    }

    // ==========================================
    // RCM ENDPOINTS
    // ==========================================

    @Get('units/:unitId/processes')
    @RequirePermissions('AUDIT:VIEW')
    async getProcesses(@Param('unitId') unitId: string) { return this.auditService.getProcesses(unitId); }
    @Post('processes')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async createProcess(@Body() data: any) { return this.auditService.createProcess(data); }
    @Put('processes/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async updateProcess(@Param('id') id: string, @Body() data: any) { return this.auditService.updateProcess(id, data); }
    @Delete('processes/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async deleteProcess(@Param('id') id: string) { return this.auditService.deleteProcess(id); }

    @Get('processes/:processId/risks')
    @RequirePermissions('AUDIT:VIEW')
    async getRisks(@Param('processId') processId: string) { return this.auditService.getRisks(processId); }
    @Post('risks')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async createRisk(@Body() data: any) { return this.auditService.createRisk(data); }
    @Put('risks/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async updateRisk(@Param('id') id: string, @Body() data: any) { return this.auditService.updateRisk(id, data); }
    @Delete('risks/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async deleteRisk(@Param('id') id: string) { return this.auditService.deleteRisk(id); }

    @Get('controls')
    @RequirePermissions('AUDIT:VIEW')
    async getAllControls() { return this.auditService.getAllControls(); }

    @Get('risks/:riskId/controls')
    @RequirePermissions('AUDIT:VIEW')
    async getControls(@Param('riskId') riskId: string) { return this.auditService.getControls(riskId); }
    @Post('controls')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async createControl(@Body() data: any) { return this.auditService.createControl(data); }
    @Put('controls/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async updateControl(@Param('id') id: string, @Body() data: any) { return this.auditService.updateControl(id, data); }
    @Delete('controls/:id')
    @RequirePermissions('AUDIT:UNIVERSE_MANAGE')
    async deleteControl(@Param('id') id: string) { return this.auditService.deleteControl(id); }

    @Get('audits/:auditId/tests')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditTests(@Param('auditId') auditId: string) { return this.auditService.getAuditTests(auditId); }
    @Post('tests')
    @RequirePermissions('AUDIT:EDIT')
    async createAuditTest(@Body() data: any) { return this.auditService.createAuditTest(data); }
    @Put('tests/:id')
    @RequirePermissions('AUDIT:EDIT')
    async updateAuditTest(@Param('id') id: string, @Body() data: any) { return this.auditService.updateAuditTest(id, data); }
    @Delete('tests/:id')
    @RequirePermissions('AUDIT:EDIT')
    async deleteAuditTest(@Param('id') id: string, @Request() req: any) { return this.auditService.deleteAuditTest(id, req.user); }

    // Staff Career & Education
    @BeyanAranmaz()
    @BirimeAcik()
    @Get('staff/:id/profile')
    @OturumYeterli()
    async getStaffProfile(@Param('id') id: string, @Req() req: any) { return this.auditStaffService.getStaffProfile(id, req.user); }

    @BeyanAranmaz()
    @Get('staff/cpe-stats')
    @RequirePermissions('AUDIT:VIEW')
    async getCpeStats(@Query('year') year: string, @Req() req: any) {
        const targetYear = year ? parseInt(year) : new Date().getFullYear();
        return this.auditStaffService.getCpeStats(targetYear, req.user);
    }

    // --- Mesleki Eğitim Endpoints ---

    @BeyanAranmaz()
    @Post('staff/:userId/training')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async addStaffTraining(@Param('userId') userId: string, @Body() data: any, @Request() req: any) {
        return this.auditStaffService.addStaffTraining(userId, data, req.user);
    }

    @BeyanAranmaz()
    @Put('staff/training/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async updateStaffTraining(@Param('id') id: string, @Body() data: any, @Request() req: any) {
        return this.auditStaffService.updateStaffTraining(id, data, req.user);
    }

    @BeyanAranmaz()
    @Delete('staff/training/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async deleteStaffTraining(@Param('id') id: string, @Req() req: any) {
        const reason = req.body?.reason || req.query?.reason || 'Eğitim kaydı silindi';
        return this.auditStaffService.deleteStaffTraining(id, req.user, reason);
    }

    @BeyanAranmaz()
    @Post('staff/trainings/bulk')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async createTrainingBatch(@Body() data: any) {
        return this.auditService.createTrainingBatch(data);
    }

    @BeyanAranmaz()
    @Post('staff/trainings/batch/:batchId/cancel')
    @RequirePermissions('AUDIT:STAFF_MANAGE')
    async cancelTrainingBatch(@Param('batchId') batchId: string, @Body() body: { notes: string }) {
        return this.auditService.cancelTrainingBatch(batchId, body.notes);
    }

    @BeyanAranmaz()
    @Post('staff/:userId/experience')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async addStaffExperience(@Param('userId') userId: string, @Body() data: any, @Req() req: any) {
        return this.auditStaffService.addStaffExperience(userId, data, req.user);
    }

    // --- LEAVE ENDPOINTS ---
    @BeyanAranmaz()
    @Post('staff/:userId/leave')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async addStaffLeave(@Param('userId') userId: string, @Body() data: any, @Req() req: any) {
        return this.auditStaffService.addStaffLeave(userId, data, req.user);
    }
    @BeyanAranmaz()
    @Put('staff/leave/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async updateStaffLeave(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        return this.auditStaffService.updateStaffLeave(id, data, req.user);
    }
    @BeyanAranmaz()
    @Delete('staff/leave/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async deleteStaffLeave(@Param('id') id: string, @Req() req: any) {
        const reason = req.body?.reason || req.query?.reason || 'İzin kaydı silindi';
        return this.auditStaffService.deleteStaffLeave(id, req.user, reason);
    }
    // -----------------------
    @BeyanAranmaz()
    @Put('staff/experience/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async updateStaffExperience(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        return this.auditStaffService.updateStaffExperience(id, data, req.user);
    }
    @BeyanAranmaz()
    @Delete('staff/experience/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async deleteStaffExperience(@Param('id') id: string, @Req() req: any) {
        const reason = req.body?.reason || req.query?.reason || 'Deneyim kaydı silindi';
        return this.auditStaffService.deleteStaffExperience(id, req.user, reason);
    }

    @BeyanAranmaz()
    @Post('staff/:userId/education')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async addStaffEducation(@Param('userId') userId: string, @Body() data: any, @Req() req: any) {
        return this.auditStaffService.addStaffEducation(userId, data, req.user);
    }
    @BeyanAranmaz()
    @Put('staff/education/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async updateStaffEducation(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        return this.auditStaffService.updateStaffEducation(id, data, req.user);
    }
    @BeyanAranmaz()
    @Delete('staff/education/:id')
    @RequirePermissions('AUDIT:STAFF_MANAGE', 'AUDIT:EDIT')
    async deleteStaffEducation(@Param('id') id: string, @Req() req: any) {
        const reason = req.body?.reason || req.query?.reason || 'Eğitim geçmişi silindi';
        return this.auditStaffService.deleteStaffEducation(id, req.user, reason);
    }

    // ITERATIVE CONCILIATION
    @Get('findings/:findingId/conciliation-messages')
    @RequirePermissions('AUDIT:VIEW')
    async getConciliationMessages(@Param('findingId') findingId: string) {
        return this.findingService.getConciliationMessages(findingId);
    }

    @Post('findings/:findingId/conciliation-messages')
    @RequirePermissions('AUDIT:EDIT')
    async addConciliationMessage(@Param('findingId') findingId: string, @Body() data: any, @Req() req: any) {
        return this.findingService.addConciliationMessage(findingId, data, req.user);
    }

    // ==========================================
    // DENETİM TOPLANTILARI (AUDIT MEETINGS)
    // ==========================================
    @Get(':id/meetings')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditMeetings(@Param('id') id: string) {
        return this.auditService.getAuditMeetings(id);
    }

    @Post(':id/meetings')
    @RequirePermissions('AUDIT:EDIT')
    async createAuditMeeting(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        return this.auditService.createAuditMeeting(id, data, req.user);
    }

    @Put('meetings/:meetingId')
    @RequirePermissions('AUDIT:EDIT')
    async updateAuditMeeting(@Param('meetingId') meetingId: string, @Body() data: any, @Req() req: any) {
        return this.auditService.updateAuditMeeting(meetingId, data, req.user);
    }

    @Delete('meetings/:meetingId')
    @RequirePermissions('AUDIT:EDIT')
    async deleteAuditMeeting(@Param('meetingId') meetingId: string, @Req() req: any) {
        return this.auditService.deleteAuditMeeting(meetingId, req.user);
    }

    // ==========================================
    // DENETİM SÜRESİ UZATMA TALEPLERİ
    // ==========================================
    @Get('audit-extensions')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditExtensions(@Request() req: any) {
        return this.auditService.getAuditExtensions(req.user);
    }

    @Post('audit-extensions')
    @RequirePermissions('AUDIT:EDIT')
    async requestAuditExtension(@Body() data: CreateAuditExtensionDto, @Request() req: any) {
        return this.auditService.requestAuditExtension(data, req.user);
    }

    @Put('audit-extensions/:id')
    @RequirePermissions('AUDIT:PLAN_APPROVE')
    async handleAuditExtension(@Param('id') id: string, @Body() data: HandleAuditExtensionDto, @Request() req: any) {
        return this.auditService.handleAuditExtension(id, data, req.user);
    }

    // ==========================================
    // REVIEW NOTES (HISTORY)
    // ==========================================
    @Post('notes')
    @RequirePermissions('AUDIT:EDIT')
    async addReviewNote(@Body() data: { targetId: string, type: 'BULGU' | 'TEST' | 'CALISMA_KAGIDI', text: string }, @Request() req: any) {
        return this.findingService.addReviewNote(data.targetId, data.type, data.text, req.user);
    }

    @Get('notes/:type/:targetId')
    @RequirePermissions('AUDIT:VIEW')
    async getReviewNotes(@Param('type') type: 'BULGU' | 'TEST' | 'CALISMA_KAGIDI', @Param('targetId') targetId: string) {
        return this.findingService.getReviewNotes(targetId, type);
    }

    // ==========================================
    // FAST-TRACK PUBLIC COMPLIANCE PORTAL
    // ==========================================

    @Get('findings/:id/fast-track-details')
    @Public()
    @Throttle({ default: { limit: 20, ttl: 60000 } })
    async getFastTrackDetails(
        @Param('id') id: string,
        @Query('token') token: string
    ) {
        return this.findingService.getFastTrackDetails(id, token);
    }

    @Post('findings/:id/fast-track-authenticate')
    @Public()
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    async fastTrackAuthenticate(
        @Param('id') id: string,
        @Body() body: { username: string; password?: string }
    ) {
        return this.findingService.fastTrackAuthenticate(body.username, body.password || '');
    }

    @Post('findings/:id/fast-track-approve')
    @Public()
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    async fastTrackApprove(
        @Param('id') id: string,
        @Body() body: any,
        @Req() req: any
    ) {
        const clientIp = req.ip;
        return this.findingService.fastTrackApprove(id, body, clientIp);
    }

    @Get('findings/:id/fast-track-download/:filename')
    @Public()
    @Throttle({ default: { limit: 15, ttl: 60000 } })
    async getFastTrackEvidence(
        @Param('id') id: string,
        @Param('filename') filename: string,
        @Query('token') token: string,
        @Res() res: Response
    ) {
        // Validate magic token first to prevent unauthorized resource access
        const details = await this.findingService.getFastTrackDetails(id, token);
        if (!details) {
            throw new NotFoundException('Geçersiz token veya yetkisiz erişim.');
        }

        const filePath = await this.auditService.getFindingEvidencePath(id, filename);
        res.setHeader('Content-Disposition', buildContentDisposition(path.basename(filePath), 'attachment'));
        res.sendFile(filePath);
    }

    @Post('reports/partial-copy')
    @RequirePermissions('AUDIT:EXPORT')
    async generatePartialCopy(@Body() body: any, @Req() req: any, @Res() res: Response) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        const requestedFormat: 'pdf' | 'docx' = body.format === 'docx' ? 'docx' : 'pdf';
        const result = await this.partialReportService.createPartialCopy({
            reportId: body.reportId || 'IS.1.2026',
            mode: body.mode || 'TOPLU',
            format: requestedFormat,
            targetUnitId: body.targetUnitId,
            targetUnitName: body.targetUnitName,
            sectionIds: body.sectionIds,
            requestedBy: username,
        });

        const partialFileName = `Kısmi Rapor Nüshası - ${String(result.turevNo || 'Nüsha').replace(/[\\/]/g, '-')}.${result.extension}`;
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', buildContentDisposition(partialFileName, 'attachment'));
        res.send(result.fileBuffer);
    }
}
