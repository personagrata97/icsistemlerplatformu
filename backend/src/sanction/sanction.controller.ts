import { GoruntulemeKaydi } from '../common/interceptors/access-log.interceptor';
import { Controller, Get, Post, Body, Query, Param, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SanctionService } from './sanction.service';
import { MasakService } from './masak.service';
import { EslesmeKarariDto, GerekceDto, KurumIciKayitDto, ParametreDto, YaptirimSorgusuDto } from './sanction.dto';
import { LISTE_BOYUTU, YaptirimListesiService } from './yaptirim-listesi.service';
import { YaptirimTaramaService } from './yaptirim-tarama.service';
import { ReputationSignalService } from './reputation-signal.service';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

const LISTE_DOSYASI = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: LISTE_BOYUTU } }));

@Controller('sanction')
export class SanctionController {
    constructor(
        private readonly sanctionService: SanctionService,
        private readonly masakService: MasakService,
        private readonly tarama: YaptirimTaramaService,
        private readonly liste: YaptirimListesiService,
        private readonly signalService: ReputationSignalService
    ) { }

    @Get('dashboard')
    @RequirePermissions('SANCTION:VIEW')
    async getDashboardStats() {
        return this.sanctionService.getDashboardStats();
    }

    @Get('matches')
    @RequirePermissions('SANCTION:VIEW')
    getMatches(@Query() sorgu: Record<string, string>) {
        return this.sanctionService.getMatches(sorgu);
    }

    /** Ad ya da kimlik numarasıyla liste sorgusu */
    @Post('query')
    @RequirePermissions('SANCTION:SCREEN')
    sorgula(@Body() dto: YaptirimSorgusuDto, @Req() req: any) {
        return this.tarama.sorgula(dto.aranan, dto.dogumTarihi ? new Date(dto.dogumTarihi) : null, req.user.displayName);
    }

    @Post('screening/customer/:id')
    @RequirePermissions('SANCTION:SCREEN')
    musteriTara(@Param('id') id: string, @Req() req: any) {
        return this.tarama.musteriTara(id, req.user.displayName);
    }

    @Post('screening/portfolio')
    @RequirePermissions('SANCTION:SCREEN')
    portfoyTara(@Req() req: any) {
        return this.tarama.tara(req.user.displayName, 'MANUEL');
    }

    @Post('matches/:id/decide')
    @RequirePermissions('SANCTION:MATCH_DECIDE')
    async decideMatch(@Param('id') id: string, @Body() body: EslesmeKarariDto, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.decideMatch(id, body.decision, body.reason, username);
    }

    /** Yanlış bulunan eşleşmeyi kararı veren değil, onay yetkisi olan geri açar. */
    @Post('matches/:id/reopen')
    @RequirePermissions('SANCTION:MATCH_APPROVE')
    yenidenIncele(@Param('id') id: string, @Body() dto: GerekceDto, @Req() req: any) {
        return this.sanctionService.yenidenIncele(id, dto.gerekce, req.user.displayName);
    }

    @Post('matches/:id/finding')
    @RequirePermissions('SANCTION:MATCH_DECIDE')
    async createFindingFromMatch(@Param('id') id: string, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem';
        return this.sanctionService.createFindingFromMatch(id, username);
    }

    @Get('lists')
    @RequirePermissions('SANCTION:VIEW')
    listeler() {
        return this.liste.listeler();
    }

    /** Dosyayı yazmadan inceler: eklenen, çıkan ve değişen kayıtlar */
    @Post('lists/check')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    @LISTE_DOSYASI()
    listeIncele(@UploadedFile() file: Express.Multer.File) {
        return this.liste.incele(file);
    }

    @Post('lists/import')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    @LISTE_DOSYASI()
    listeYukle(@UploadedFile() file: Express.Multer.File, @Req() req: any, @Query('onay') onay?: string, @Query('jobId') jobId?: string) {
        return this.liste.yukle(file, onay === 'true', req.user, jobId);
    }

    @Post('lists/custom/entities')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    kurumIciEkle(@Body() dto: KurumIciKayitDto, @Req() req: any) {
        return this.liste.kurumIciEkle(dto, req.user.displayName);
    }

    @Post('lists/custom/entities/:id/remove')
    @RequirePermissions('SANCTION:LIST_UPDATE')
    kurumIciCikar(@Param('id') id: string, @Body() dto: GerekceDto, @Req() req: any) {
        return this.liste.kurumIciCikar(id, dto.gerekce, req.user.displayName);
    }

    @Get('lists/:kod/updates')
    @RequirePermissions('SANCTION:VIEW')
    listeGecmisi(@Param('kod') kod: string) {
        return this.liste.gecmis(kod);
    }

    @Get('lists/:kod/entities')
    @RequirePermissions('SANCTION:VIEW')
    listeKayitlari(@Param('kod') kod: string, @Query() sorgu: Record<string, string>) {
        return this.liste.kayitlariGetir(kod, sorgu);
    }

    @Get('history')
    @RequirePermissions('SANCTION:VIEW')
    getHistory(@Query() sorgu: Record<string, string>) {
        return this.sanctionService.getHistory(sorgu);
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
    async updateParameter(@Param('id') id: string, @Body() body: ParametreDto, @Req() req: any) {
        const username = req.user?.displayName || req.user?.username || 'Sistem Yöneticisi';
        return this.sanctionService.updateParameter(id, body.deger, username);
    }

    @Get('masak/scan')
    @GoruntulemeKaydi('SuspiciousTransaction')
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
    @GoruntulemeKaydi('SuspiciousTransaction')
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
    @GoruntulemeKaydi('EnhancedDueDiligence')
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
