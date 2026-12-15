import { Controller, Get, Post, Put, Param, Query, Body, UseGuards, Request, ForbiddenException } from '@nestjs/common';
import { AlertService } from './alert.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('alerts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AlertController {
    constructor(private alertService: AlertService) { }

    private isUnitOnlyUser(user: any): boolean {
        const roles: string[] = Array.isArray(user?.roles)
            ? user.roles.map((r: any) => (typeof r === 'string' ? r : r?.code || r?.role?.code || ''))
            : (user?.role ? [String(user.role)] : []);
        const privileged = ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN', 'RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'RISK_VIEWER', 'RISK_YONETICISI', 'RISK_UZMANI'];
        if (roles.some((r) => privileged.includes(r))) return false;
        const unitRoles = ['BIRIM_KULLANICISI', 'AUDIT_UNIT', 'AUDIT_VIEWER', 'AUDITEE', 'UNIT_USER'];
        return roles.some((r) => unitRoles.includes(r));
    }

    @Get()
    @RequirePermissions({ module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' })
    async getAlerts(
        @Query('durum') durum?: string,
        @Query('risk_seviyesi') riskSeviyesi?: string,
        @Query('birimId') birimId?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Request() req?: any
    ) {
        let dept = birimId;
        if (this.isUnitOnlyUser(req?.user)) {
            if (!req?.user?.department) {
                throw new ForbiddenException('Birim bilginiz tanımlı olmadığı için uyarılara erişemezsiniz.');
            }
            dept = req.user.department;
        }

        return this.alertService.getAllAlerts(
            { durum, risk_seviyesi: riskSeviyesi, birimId: dept },
            { page: page ? parseInt(page) : undefined, pageSize: pageSize ? parseInt(pageSize) : undefined, sortBy, sortDir }
        );
    }

    @Get('open')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' })
    async getOpenAlerts(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Request() req?: any
    ) {
        if (this.isUnitOnlyUser(req?.user)) {
            if (!req?.user?.department) {
                throw new ForbiddenException('Birim bilginiz tanımlı olmadığı için açık uyarılara erişemezsiniz.');
            }
            return this.alertService.getAllAlerts(
                { durum: 'OPEN', birimId: req.user.department },
                { page: page ? parseInt(page) : undefined, pageSize: pageSize ? parseInt(pageSize) : undefined, sortBy, sortDir }
            );
        }
        return this.alertService.getOpenAlerts({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Post(':id/assign')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'APPROVE' })
    async assignAlert(
        @Param('id') id: string,
        @Body() body: { birimId: string; atananId?: string },
        @Request() req?: any
    ) {
        return this.alertService.assignAlert(id, body.birimId, body.atananId, req?.user?.id || req?.user?.sub);
    }

    @Post(':id/unit-response')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' })
    async submitUnitResponse(
        @Param('id') id: string,
        @Body() body: { birimYaniti: string; yanitGerekcesi?: string },
        @Request() req?: any
    ) {
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        return this.alertService.submitUnitResponse(
            id,
            body.birimYaniti,
            body.yanitGerekcesi,
            req?.user?.id || req?.user?.sub,
            unitOnly ? req.user.department : undefined
        );
    }

    @Post(':id/actions')
    @RequirePermissions({ module: 'RISK', action: 'CREATE' }, { module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'VIEW' })
    async createAction(
        @Param('id') alertId: string,
        @Body() body: { aksiyonTanimi: string; sorumluId?: string; sorumluBirimId?: string; terminTarihi?: string },
        @Request() req?: any
    ) {
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        const termin = body.terminTarihi ? new Date(body.terminTarihi) : undefined;
        return this.alertService.createAction(
            alertId,
            body.aksiyonTanimi,
            body.sorumluId,
            unitOnly ? req.user.department : body.sorumluBirimId,
            termin,
            req?.user?.id || req?.user?.sub,
            unitOnly ? req.user.department : undefined
        );
    }

    @Get('actions')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' })
    async getActions(
        @Query('alertId') alertId?: string,
        @Query('durum') durum?: string,
        @Query('sorumluBirimId') sorumluBirimId?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Request() req?: any
    ) {
        let dept = sorumluBirimId;
        if (this.isUnitOnlyUser(req?.user)) {
            if (!req?.user?.department) {
                throw new ForbiddenException('Birim bilginiz tanımlı olmadığı için aksiyonlara erişemezsiniz.');
            }
            dept = req.user.department;
        }
        return this.alertService.getActions(
            { alertId, durum, sorumluBirimId: dept },
            { page: page ? parseInt(page) : undefined, pageSize: pageSize ? parseInt(pageSize) : undefined }
        );
    }

    @Put('actions/:id/status')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' })
    async updateActionStatus(
        @Param('id') actionId: string,
        @Body() body: { durum: string; tamamlanmaTarihi?: string },
        @Request() req?: any
    ) {
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        const tDate = body.tamamlanmaTarihi ? new Date(body.tamamlanmaTarihi) : undefined;
        return this.alertService.updateActionStatus(
            actionId,
            body.durum,
            tDate,
            req?.user?.id || req?.user?.sub,
            unitOnly ? req.user.department : undefined
        );
    }

    @Post('actions/:id/evidence')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' })
    async uploadActionEvidence(
        @Param('id') actionId: string,
        @Body() body: { dosyaId: string; aciklama: string },
        @Request() req?: any
    ) {
        const userId = req?.user?.id || req?.user?.sub;
        if (!userId) throw new ForbiddenException('Kimlik doğrulanamadı.');
        const unitOnly = this.isUnitOnlyUser(req?.user);
        if (unitOnly && !req?.user?.department) {
            throw new ForbiddenException('Birim bilginiz tanımlı değil.');
        }
        return this.alertService.uploadActionEvidence(
            actionId,
            body.dosyaId,
            body.aciklama,
            userId,
            unitOnly ? req.user.department : undefined
        );
    }

    @Put('evidences/:id/approval')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async approveActionEvidence(
        @Param('id') evidenceId: string,
        @Body() body: { onayDurumu: 'ONAYLANDI' | 'REDDEDILDI'; rejectionReason?: string },
        @Request() req?: any
    ) {
        const userId = req?.user?.id || req?.user?.sub;
        if (!userId) throw new ForbiddenException('Kimlik doğrulanamadı.');
        return this.alertService.approveActionEvidence(evidenceId, body.onayDurumu, body.rejectionReason, userId);
    }

    @Post(':id/close-with-evidence')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async closeAlertWithEvidence(
        @Param('id') alertId: string,
        @Body() body: { kapanisGerekcesi: string },
        @Request() req?: any
    ) {
        return this.alertService.closeAlertWithEvidence(alertId, body.kapanisGerekcesi, req?.user?.id || req?.user?.sub);
    }

    @Post(':id/close')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' })
    async closeAlert(@Param('id') id: string, @Body() body?: { kapanisGerekcesi?: string }, @Request() req?: any) {
        return this.alertService.closeAlert(id, body?.kapanisGerekcesi, req?.user?.id || req?.user?.sub);
    }
}
