import { Controller, Get, Post, Body, Query, Param, Req, UseGuards } from '@nestjs/common';
import { SanctionService } from './sanction.service';
import { MasakService } from './masak.service';
import { SanctionImportService } from './sanction-import.service';
import { SanctionCronService } from './sanction-cron.service';
import { ReputationSignalService } from './reputation-signal.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('sanction')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SanctionController {
    constructor(
        private readonly sanctionService: SanctionService,
        private readonly masakService: MasakService,
        private readonly importService: SanctionImportService,
        private readonly cronService: SanctionCronService,
        private readonly signalService: ReputationSignalService
    ) { }

    @Get('dashboard')
    @RequirePermissions('SANCTION:VIEW')
    async getDashboardStats() {
        return this.sanctionService.getDashboardStats();
    }

    @Get('matches')
    @RequirePermissions('SANCTION:VIEW')
    async getMatches(
        @Query('search') search?: string,
        @Query('status') status?: string,
        @Query('list') list?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.sanctionService.getMatches(
            { search, status, list },
            { page: page ? parseInt(page) : undefined, pageSize: pageSize ? parseInt(pageSize) : undefined, sortBy, sortDir }
        );
    }

    @Post('scan')
    @RequirePermissions('SANCTION:SCREEN')
    async runScan(@Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        if (body?.mode === 'PORTFOLIO') {
            return this.sanctionService.screenAllPortfolios(username, 'MANUEL');
        }
        return this.sanctionService.runInstantScan(body?.query || '', body?.mode || 'ANLIK', username);
    }

    @Post('screening/customer/:id')
    @RequirePermissions('SANCTION:SCREEN')
    async screenCustomer(@Param('id') id: string) {
        return this.sanctionService.screenCustomer(id);
    }

    @Post('screening/portfolio')
    @RequirePermissions('SANCTION:SCREEN')
    async screenPortfolio(@Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem Uyum Görevlisi';
        return this.sanctionService.screenAllPortfolios(username);
    }

    @Post('matches/:id/decide')
    @RequirePermissions('SANCTION:MATCH_DECIDE')
    async decideMatch(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.decideMatch(id, body.decision || body.status, body.reason, username);
    }

    @Post('matches/:id/finding')
    @RequirePermissions('SANCTION:MATCH_DECIDE')
    async createFindingFromMatch(@Param('id') id: string, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.createFindingFromMatch(id, username);
    }

    @Get('lists')
    @RequirePermissions('SANCTION:VIEW')
    async getLists() {
        return this.sanctionService.getLists();
    }

    @Get('lists/:kod/entities')
    @RequirePermissions('SANCTION:VIEW')
    async getListEntities(
        @Param('kod') kod: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.sanctionService.getListEntities(
            kod,
            search,
            { page: page ? parseInt(page) : undefined, pageSize: pageSize ? parseInt(pageSize) : undefined, sortBy, sortDir }
        );
    }

    @Post('lists/custom/entities')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    async createCustomEntity(@Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.createCustomEntity(body, username);
    }

    @Post('sync/:kod')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    async syncList(@Param('kod') kod: string) {
        return this.importService.syncList(kod);
    }

    @Post('cron/run')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    async runCron() {
        return this.cronService.handleDailySanctionCron();
    }

    @Get('history')
    @RequirePermissions('SANCTION:VIEW')
    async getHistory(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('search') search?: string,
        @Query('trigger') trigger?: string,
    ) {
        return this.sanctionService.getHistory(
            {
                page: page ? parseInt(page) : undefined,
                pageSize: pageSize ? parseInt(pageSize) : undefined,
                sortBy,
                sortDir,
            },
            { search, trigger }
        );
    }

    @Get('reports')
    @RequirePermissions('SANCTION:VIEW')
    async getReports() {
        return this.sanctionService.getReports();
    }

    @Get('parameters')
    @RequirePermissions('SANCTION:VIEW')
    async getParameters() {
        return this.sanctionService.getParameters();
    }

    @Post('parameters/:id')
    @RequirePermissions('SANCTION:PARAM_EDIT')
    async updateParameter(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem Yöneticisi';
        return this.sanctionService.updateParameter(id, body.deger, username);
    }

    @Get('logs')
    @RequirePermissions('SANCTION:LOG_VIEW')
    async getLogs(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.sanctionService.getLogs({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Post('logs')
    @RequirePermissions('SANCTION:VIEW')
    async createLog(@Body() data: any, @Req() req?: any) {
        const actor = req?.user?.displayName || req?.user?.username || data?.user || 'Sistem';
        return this.sanctionService.createLog({
            ...data,
            user: actor,
        });
    }

    @Get('masak/scan')
    @RequirePermissions('SANCTION:VIEW')
    async scanMasak() {
        return this.masakService.scanForSuspiciousTransactions();
    }

    @Post('masak/scan')
    @RequirePermissions('SANCTION:SCREEN')
    async runPersistentMasakScan(@Req() req: any) {
        const actor = req.user?.displayName || req.user?.username || 'Uyum Görevlisi';
        return this.masakService.scanForSuspiciousTransactions({ persist: true, actor });
    }

    @Get('masak/cases')
    @RequirePermissions('SANCTION:VIEW')
    async getMasakCases(
        @Query('status') status?: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.masakService.getCases(
            { status, search },
            { page: page ? parseInt(page) : undefined, pageSize: pageSize ? parseInt(pageSize) : undefined, sortBy, sortDir }
        );
    }

    @Post('masak/cases/:id/status')
    @RequirePermissions('SANCTION:MATCH_DECIDE')
    async updateMasakCaseStatus(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const actor = req.user?.displayName || req.user?.username || 'Uyum Görevlisi';
        return this.masakService.updateCaseStatus(id, body?.status, body?.reason, actor);
    }

    @Get('whitelist')
    @RequirePermissions('SANCTION:VIEW')
    async getWhitelist(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
    ) {
        return this.sanctionService.getWhitelist({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
        });
    }

    @Post('whitelist/:id/reopen')
    @RequirePermissions('SANCTION:MATCH_APPROVE')
    async reopenWhitelist(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const actor = req.user?.displayName || req.user?.username || 'Uyum Yöneticisi';
        return this.sanctionService.reopenWhitelistEntry(id, body?.reason, actor);
    }

    @Get('kyc/risk-scores')
    @RequirePermissions('SANCTION:VIEW')
    async getKycRiskScores() {
        return this.sanctionService.calculateCustomerKycRisks({ persistAutoEdd: false });
    }

    @Post('kyc/evaluate-all')
    @RequirePermissions('SANCTION:SCREEN')
    async evaluateAllKyc() {
        return this.sanctionService.calculateCustomerKycRisks({ persistAutoEdd: true });
    }

    // ============================================================
    // İTİBAR RİSKİ VE EDD (GENİŞLETİLMİŞ DURUM TESPİTİ) ENDPOINTLERİ
    // ============================================================

    @Post('reputation/evaluate/:id')
    @RequirePermissions('SANCTION:SCREEN')
    async evaluateReputation(@Param('id') id: string) {
        return this.signalService.evaluateSignalsForCustomer(id);
    }

    @Get('reputation/signals')
    @RequirePermissions('SANCTION:VIEW')
    async getSignals(
        @Query('musteriId') musteriId?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.signalService.getSignals(
            musteriId,
            { page: page ? parseInt(page) : undefined, pageSize: pageSize ? parseInt(pageSize) : undefined, sortBy, sortDir }
        );
    }

    @Post('edd')
    @RequirePermissions('SANCTION:MATCH_DECIDE')
    async createEDDRecord(@Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Uyum Görevlisi';
        return this.signalService.createEDDRecord({ ...body, user: username });
    }

    @Post('edd/:id/approve')
    @RequirePermissions('SANCTION:MATCH_APPROVE')
    async approveEDDRecord(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const approver = req.user?.displayName || req.user?.username || 'Uyum Yöneticisi';
        return this.signalService.approveEDDRecord(id, body?.decision, approver, body?.note);
    }

    @Get('edd')
    @RequirePermissions('SANCTION:VIEW')
    async getEDDRecords(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.signalService.getEDDRecords({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });
    }
}
