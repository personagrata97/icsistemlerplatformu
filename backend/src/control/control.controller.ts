import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    Request,
    ForbiddenException,
} from '@nestjs/common';
import { ControlService } from './control.service';
import { yalnizBirimMi, yetkiliMi } from '../auth/permission.util';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('control')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ControlController {
    constructor(private readonly controlService: ControlService) {}

    private isUnitOnlyUser(user: any): boolean {
        return yalnizBirimMi(user);
    }

    // İstatistikler
    @Get('stats')
    @RequirePermissions('CONTROL:VIEW')
    async getStats() {
        return this.controlService.getControlStats();
    }

    // Kontrol Envanteri Listeleme
    @Get('inventory')
    @RequirePermissions('CONTROL:VIEW')
    async getInventory(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('limit') limit?: string,
        @Query('search') search?: string,
        @Query('status') status?: string,
        @Query('department') department?: string,
    ) {
        return this.controlService.getControlInventory({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : (limit ? parseInt(limit) : undefined),
            sortBy,
            sortDir,
            search,
            status,
            department,
        });
    }

    // Yeni Kontrol Tanımı Oluştur
    @Post('inventory')
    @RequirePermissions('CONTROL:CREATE')
    async createControlItem(@Body() body: any, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.createControlItem(body, userId);
    }

    // Kontrol Testleri Listeleme
    @Get('tests')
    @RequirePermissions('CONTROL:VIEW')
    async getControlTests(
        @Query('controlId') controlId?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        return this.controlService.getControlTests(controlId, {
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });
    }

    // Kontrol Testi Kaydetme (Sonuç Etkin Değilse Otomatik Eksiklik Oluşur)
    @Post('tests')
    @RequirePermissions('CONTROL:TEST_EXECUTE')
    async createControlTest(@Body() body: any, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.createControlTest(body, userId);
    }

    // Kontrol Eksiklikleri Listeleme
    @Get('deficiencies')
    @RequirePermissions('CONTROL:VIEW')
    async getControlDeficiencies(
        @Query('status') status?: string,
        @Query('severity') severity?: string,
        @Query('department') department?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Request() req?: any,
    ) {
        let dept = department;
        if (this.isUnitOnlyUser(req?.user)) {
            if (!req?.user?.department) {
                throw new ForbiddenException('Birim bilginiz tanımlı olmadığı için kayıtlara erişemezsiniz.');
            }
            dept = req.user.department;
        }
        return this.controlService.getControlDeficiencies(
            { status, severity, department: dept },
            {
                page: page ? parseInt(page) : undefined,
                pageSize: pageSize ? parseInt(pageSize) : undefined,
                sortBy,
                sortDir,
            }
        );
    }

    // Kontrol Eksikliği Durum Güncelleme
    @Put('deficiencies/:id/status')
    @RequirePermissions('CONTROL:EDIT')
    async updateDeficiencyStatus(
        @Param('id') id: string,
        @Body('status') status: string,
        @Body('actionPlan') actionPlan?: string,
        @Request() req?: any,
    ) {
        if (status === 'Kapalı' && !yetkiliMi(req.user, 'CONTROL:DEFICIENCY_DECIDE')) {
            throw new ForbiddenException('Eksikliği yalnızca karar yetkisi olan kişi kapatabilir.');
        }
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.updateDeficiencyStatus(id, status, userId, actionPlan);
    }

    // Mutabakata Gönder
    @Post('deficiencies/:id/send-to-conciliation')
    @RequirePermissions('CONTROL:EDIT')
    async sendToConciliation(@Param('id') id: string, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.sendToConciliation(id, userId);
    }

    // Birim Mutabakat Yanıtı Gir (Birim kullanıcısı yalnızca kendi biriminin eksikliğine yanıt verebilir)
    @Post('deficiencies/:id/unit-response')
    @RequirePermissions('CONTROL:EDIT')
    async submitUnitResponse(
        @Param('id') id: string,
        @Body('response') response: 'KATILIYOR' | 'KISMEN_KATILIYOR' | 'KATILMIYOR',
        @Body('reason') reason: string,
        @Request() req: any,
    ) {
        const userId = req.user?.id || req.user?.sub;
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        return this.controlService.submitUnitResponse(id, response, reason, userId, unitOnly ? req.user.department : undefined);
    }

    // Birim Aksiyon Planı Gir (Birim kullanıcısı kendi biriminin eksikliğine aksiyon planı girebilir)
    @Post('deficiencies/:id/action-plan')
    @RequirePermissions('CONTROL:EDIT')
    async submitUnitActionPlan(
        @Param('id') id: string,
        @Body('actionPlan') actionPlan: string,
        @Body('dueDate') dueDate: string | undefined,
        @Request() req: any,
    ) {
        const userId = req.user?.id || req.user?.sub;
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        return this.controlService.submitUnitActionPlan(id, actionPlan, dueDate, userId, unitOnly ? req.user.department : undefined);
    }

    // Mutabakat Değerlendirme Kararı (İç Kontrol Yöneticisi)
    @Post('deficiencies/:id/decide-conciliation')
    @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    async decideConciliation(
        @Param('id') id: string,
        @Body('decision') decision: 'UZLASILDI' | 'UST_YONETIM',
        @Body('reason') reason: string,
        @Request() req: any,
    ) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.decideConciliation(id, decision, reason, userId);
    }

    // Resmi Tebliğ Et
    @Post('deficiencies/:id/notify')
    @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    async officiallyNotify(@Param('id') id: string, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.officiallyNotify(id, userId);
    }

    // Kanıt Yükle (Birim kullanıcısı yalnızca kendi biriminin eksikliğine kanıt yükleyebilir)
    @Post('deficiencies/:id/evidences')
    @RequirePermissions('CONTROL:EDIT')
    async uploadEvidence(
        @Param('id') id: string,
        @Body('fileName') fileName: string,
        @Body('description') description: string,
        @Body('filePath') filePath: string,
        @Request() req: any,
    ) {
        const userId = req.user?.id || req.user?.sub;
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        return this.controlService.uploadEvidence(id, fileName, description, userId, filePath, unitOnly ? req.user.department : undefined);
    }

    // Kanıt Değerlendir (Onayla / Reddet)
    @Put('evidences/:id/approval')
    @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    async approveEvidence(
        @Param('id') id: string,
        @Body('approvalStatus') approvalStatus: 'ONAYLANDI' | 'REDDEDILDI',
        @Body('rejectionReason') rejectionReason: string,
        @Request() req: any,
    ) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.approveEvidence(id, approvalStatus, rejectionReason, userId);
    }

    // Birim Öz Değerlendirme Listeleme
    @Get('self-assessment')
    @RequirePermissions('CONTROL:VIEW')
    async getSelfAssessments(
        @Query('department') department?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Request() req?: any,
    ) {
        let dept = department;
        if (this.isUnitOnlyUser(req?.user)) {
            if (!req?.user?.department) {
                throw new ForbiddenException('Birim bilginiz tanımlı olmadığı için kayıtlara erişemezsiniz.');
            }
            dept = req.user.department;
        }
        return this.controlService.getSelfAssessments(dept, {
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });
    }

    // Birim Öz Değerlendirme Girişi
    @Post('self-assessment')
    @RequirePermissions('CONTROL:CREATE')
    async createSelfAssessment(@Body() body: any, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        const payload = unitOnly
            ? { ...body, department: req.user.department }
            : body;
        return this.controlService.createSelfAssessment(payload, userId);
    }

    // Birim Öz Değerlendirme Doğrulama (Kontrol Yöneticisi)
    @Put('self-assessment/:id/verify')
    @RequirePermissions('CONTROL:ASSESSMENT_REVIEW')
    async verifySelfAssessment(
        @Param('id') id: string,
        @Body('result') result: 'Onaylandı' | 'Revize İste' | 'Reddedildi',
        @Request() req: any,
    ) {
        const userId = req.user?.id || req.user?.sub;
        const userName = req.user?.displayName || req.user?.username || 'Kontrol Yöneticisi';
        return this.controlService.verifySelfAssessment(id, result, userId, userName);
    }

    // ─── İÇ KONTROL KADRO, EĞİTİM, EFOR & ÇÖP KUTUSU ─────────────────
    @Get('staff')
    @RequirePermissions('CONTROL:VIEW')
    async getControlStaff() {
        return this.controlService.getControlStaff();
    }

    @Post('staff')
    @RequirePermissions('CONTROL:STAFF_MANAGE')
    async createControlStaff(@Body() body: any, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.createControlStaff(body, userId);
    }

    @Put('staff/:id')
    @RequirePermissions('CONTROL:STAFF_MANAGE')
    async updateControlStaff(@Param('id') id: string, @Body() body: any, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.updateControlStaff(id, body, userId);
    }

    @Post('staff/:id/trainings')
    @RequirePermissions('CONTROL:STAFF_MANAGE')
    async addControlStaffTraining(@Param('id') id: string, @Body() body: any, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.addControlStaffTraining(id, body, userId);
    }

    @Get('timesheets')
    @RequirePermissions('CONTROL:VIEW')
    async getControlTimesheets() {
        return this.controlService.getControlTimesheets();
    }

    @Get('trash')
    @RequirePermissions('CONTROL:DELETE')
    async getControlTrash() {
        return this.controlService.getControlTrash();
    }

    @Post('trash/:entityType/:id/restore')
    @RequirePermissions('CONTROL:DELETE')
    async restoreControlTrashItem(@Param('entityType') entityType: string, @Param('id') id: string, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.restoreControlTrashItem(entityType, id, userId);
    }

    @Delete('trash/empty')
    @RequirePermissions('CONTROL:DELETE')
    async emptyControlTrash(@Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.emptyControlTrash(userId);
    }

    @Delete('trash/:entityType/:id/permanent')
    @RequirePermissions('CONTROL:DELETE')
    async permanentDeleteControlTrashItem(@Param('entityType') entityType: string, @Param('id') id: string, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub;
        return this.controlService.permanentDeleteControlTrashItem(entityType, id, userId);
    }

    // ─── COSO 2013 / KCI / 5×5 RCSA & 6361 SK TFŞ KÜTÜPHANESİ ─────────
    @Post('seed-tfs-library')
    @RequirePermissions('CONTROL:CREATE')
    async seedTfsLibrary(@Request() req: any) {
        const userId = req.user?.id || req.user?.sub || 'Sistem';
        return this.controlService.seedTfsControlLibrary(userId);
    }

    @Get('coso-rcsa')
    @RequirePermissions('CONTROL:VIEW')
    async getCosoRcsaMatrix() {
        return this.controlService.getCosoRcsaMatrix();
    }

    @Put('inventory/:id/coso-kci')
    @RequirePermissions('CONTROL:EDIT')
    async updateControlCosoKci(@Param('id') id: string, @Body() body: any, @Request() req: any) {
        const userId = req.user?.id || req.user?.sub || 'Sistem';
        return this.controlService.updateControlCosoKci(id, body, userId);
    }
}
