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
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async getDashboardStats() {
        return this.sanctionService.getDashboardStats();
    }

    @Get('matches')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async runScan(@Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        if (body?.mode === 'PORTFOLIO') {
            return this.sanctionService.screenAllPortfolios(username, 'MANUEL');
        }
        return this.sanctionService.runInstantScan(body?.query || '', body?.mode || 'ANLIK', username);
    }

    @Post('screening/customer/:id')
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async screenCustomer(@Param('id') id: string) {
        return this.sanctionService.screenCustomer(id);
    }

    @Post('screening/portfolio')
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async screenPortfolio(@Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem Uyum Görevlisi';
        return this.sanctionService.screenAllPortfolios(username);
    }

    @Post('matches/:id/decide')
    @RequirePermissions({ module: 'SANCTION', action: 'APPROVE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'APPROVE' })
    async decideMatch(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.decideMatch(id, body.decision || body.status, body.reason, username);
    }

    @Post('matches/:id/finding')
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async createFindingFromMatch(@Param('id') id: string, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.createFindingFromMatch(id, username);
    }

    @Get('lists')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async getLists() {
        return this.sanctionService.getLists();
    }

    @Get('lists/:kod/entities')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'CREATE' })
    async createCustomEntity(@Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.createCustomEntity(body, username);
    }

    @Post('sync/:kod')
    @RequirePermissions({ module: 'SANCTION', action: 'EDIT' }, { module: 'SANCTION', action: 'APPROVE' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async syncList(@Param('kod') kod: string) {
        return this.importService.syncList(kod);
    }

    @Post('cron/run')
    @RequirePermissions({ module: 'SANCTION', action: 'APPROVE' }, { module: 'COMPLIANCE', action: 'APPROVE' }, { module: 'ADMIN', action: 'EDIT' })
    async runCron() {
        return this.cronService.handleDailySanctionCron();
    }

    @Get('history')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async getReports() {
        return this.sanctionService.getReports();
    }

    @Get('parameters')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async getParameters() {
        return this.sanctionService.getParameters();
    }

    @Post('parameters/:id')
    @RequirePermissions({ module: 'SANCTION', action: 'EDIT' }, { module: 'SANCTION', action: 'APPROVE' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async updateParameter(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem Yöneticisi';
        return this.sanctionService.updateParameter(id, body.deger, username);
    }

    @Get('logs')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async createLog(@Body() data: any, @Req() req?: any) {
        const actor = req?.user?.displayName || req?.user?.username || data?.user || 'Sistem';
        return this.sanctionService.createLog({
            ...data,
            user: actor,
        });
    }

    @Get('masak/scan')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async scanMasak() {
        return this.masakService.scanForSuspiciousTransactions();
    }

    @Post('masak/scan')
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async runPersistentMasakScan(@Req() req: any) {
        const actor = req.user?.displayName || req.user?.username || 'Uyum Görevlisi';
        return this.masakService.scanForSuspiciousTransactions({ persist: true, actor });
    }

    @Get('masak/cases')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
    @RequirePermissions({ module: 'SANCTION', action: 'EDIT' }, { module: 'SANCTION', action: 'APPROVE' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async updateMasakCaseStatus(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const actor = req.user?.displayName || req.user?.username || 'Uyum Görevlisi';
        return this.masakService.updateCaseStatus(id, body?.status, body?.reason, actor);
    }

    @Get('whitelist')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
    @RequirePermissions({ module: 'SANCTION', action: 'APPROVE' }, { module: 'COMPLIANCE', action: 'APPROVE' })
    async reopenWhitelist(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const actor = req.user?.displayName || req.user?.username || 'Uyum Yöneticisi';
        return this.sanctionService.reopenWhitelistEntry(id, body?.reason, actor);
    }

    @Get('kyc/risk-scores')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async getKycRiskScores() {
        return this.sanctionService.calculateCustomerKycRisks({ persistAutoEdd: false });
    }

    @Post('kyc/evaluate-all')
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async evaluateAllKyc() {
        return this.sanctionService.calculateCustomerKycRisks({ persistAutoEdd: true });
    }

    // ============================================================
    // İTİBAR RİSKİ VE EDD (GENİŞLETİLMİŞ DURUM TESPİTİ) ENDPOINTLERİ
    // ============================================================

    @Post('reputation/evaluate/:id')
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'EDIT' })
    async evaluateReputation(@Param('id') id: string) {
        return this.signalService.evaluateSignalsForCustomer(id);
    }

    @Get('reputation/signals')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
    @RequirePermissions({ module: 'SANCTION', action: 'CREATE' }, { module: 'SANCTION', action: 'EDIT' }, { module: 'COMPLIANCE', action: 'CREATE' })
    async createEDDRecord(@Body() body: any, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Uyum Görevlisi';
        return this.signalService.createEDDRecord({ ...body, user: username });
    }

    @Post('edd/:id/approve')
    @RequirePermissions({ module: 'SANCTION', action: 'APPROVE' }, { module: 'COMPLIANCE', action: 'APPROVE' })
    async approveEDDRecord(@Param('id') id: string, @Body() body: any, @Req() req: any) {
        const approver = req.user?.displayName || req.user?.username || 'Uyum Yöneticisi';
        return this.signalService.approveEDDRecord(id, body?.decision, approver, body?.note);
    }

    @Get('edd')
    @RequirePermissions({ module: 'SANCTION', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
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
