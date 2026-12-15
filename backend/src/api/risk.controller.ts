import { Controller, Get, Post, Put, Delete, Param, Query, UploadedFile, UseInterceptors, Body, UseGuards, Request, BadRequestException, NotFoundException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ScenarioEngineService } from '../scenario-engine/scenario-engine.service';
import { AlertService } from '../alert-system/alert.service';
import * as xlsx from 'xlsx';
import { PrismaService } from '../common/prisma.service';
import { BddkExportService } from '../risk-engine/bddk-export.service';
import { DataIngestionService } from '../risk-engine/data-ingestion.service';
import { AuditLogService } from '../audit/audit-log.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { parsePaginationParams, buildPaginatedResponse } from '../common/pagination.util';

const ALLOWED_LIMIT_SORT_FIELDS = new Set(['kpi_kodu', 'seviye', 'esik_deger', 'karsilastirma', 'created_at']);

@Controller('risk')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RiskController {
    constructor(
        private scenarioEngine: ScenarioEngineService,
        private alertService: AlertService,
        private prisma: PrismaService,
        private bddkService: BddkExportService,
        private dataIngestionService: DataIngestionService,
        private auditLogService: AuditLogService,
    ) { }

    /**
     * GET /risk/summary?senaryo=BAZ
     * Belirli bir senaryo için risk özetini döner
     */
    @Get('summary')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskSummary(@Query('senaryo') senaryo: string = 'BAZ') {
        const ozet = await this.scenarioEngine.getScenarioSummary(senaryo);
        return {
            senaryo_kodu: senaryo,
            ozet,
        };
    }

    /**
     * GET /risk/run
     * Tüm senaryoları çalıştırır ve sonuçları kaydeder
     */
    @Get('run')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'CREATE' })
    async runAllScenarios() {
        const result = await this.scenarioEngine.runAllScenarios();

        // Her senaryo için uyarıları kontrol et
        const senaryolar = await this.scenarioEngine['prisma'].senaryo.findMany();

        for (const senaryo of senaryolar) {
            const ozetler = await this.scenarioEngine.getScenarioSummary(senaryo.senaryo_kodu);

            for (const ozet of ozetler) {
                await this.alertService.checkLimitsAndCreateAlerts(
                    ozet.kpi_kodu,
                    Number(ozet.deger),
                    senaryo.senaryo_kodu,
                    ozet.risk_seviyesi,
                );
            }
        }

        return result;
    }

    /**
     * POST /risk/upload-excel
     * Akıllı Excel Yükleme ve Validasyon Endpoint'i
     */
    @Post('upload-excel')
    @RequirePermissions({ module: 'RISK', action: 'CREATE' }, { module: 'RISK', action: 'EDIT' })
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 50 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(xlsx|xls|csv)$/i;
            if (!file.originalname.match(allowed)) {
                return callback(new Error('Sadece Excel (XLSX, XLS) veya CSV verileri yüklenebilir!'), false);
            }
            callback(null, true);
        }
    }))
    async uploadExcelData(@UploadedFile() file: Express.Multer.File, @Query('confirm') confirm: string) {
        if (!file) {
            return { basari: false, mesaj: 'Dosya bulunamadı' };
        }

        try {
            // Adım 1: Ön İnceleme (Pre-flight Check)
            const { report, mappedData } = await this.dataIngestionService.validateExcelData(file.buffer);

            // Eğer "confirm=true" parametresi gelmediyse (Sadece Rapor İsteği)
            if (confirm !== 'true') {
                return {
                    basari: report.is_valid,
                    mesaj: report.is_valid ? 'Dosya doğrulaması başarılı. Kaydetmek için onay verin.' : 'Dosya doğrulama hataları içeriyor.',
                    report: report
                };
            }

            // Adım 2: Kullanıcı Onayladıysa Kaydet
            if (!report.is_valid) {
                return {
                    basari: false,
                    mesaj: 'Veri kalitesi doğrulamasını geçemeyen dosya yüklenemez.',
                    report: report
                };
            }

            const basariliKayit = await this.dataIngestionService.processAndLoadData(mappedData);

            // Hesaplamaları otomatik olarak tetikleyelim ki arayüzde veriler güncellensin
            try {
                await this.scenarioEngine.runAllScenarios();
            } catch (calcError) {
                // Hata olsa dahi kayıtların yüklendiğini bildirmeliyiz
                return {
                    basari: true,
                    mesaj: `${basariliKayit} adet kayıt yüklendi fakat hesaplamalar tetiklenirken hata oluştu: ${calcError.message}`,
                    report: report
                };
            }

            return {
                basari: true,
                mesaj: `${basariliKayit} adet kayıt başarıyla Risk Motoruna yüklendi ve tüm risk göstergeleri yeniden hesaplandı.`,
                report: report
            };

        } catch (error) {
            return {
                basari: false,
                mesaj: 'Excel işlenirken beklenmeyen hata oluştu',
                hata: error.message
            };
        }
    }

    /**
     * GET /risk/bddk-export/lyo
     * BDDK Haftalık LYO Cetveli
     */
    @Get('bddk-export/lyo')
    @RequirePermissions({ module: 'RISK', action: 'EXPORT' }, { module: 'RISK', action: 'VIEW' })
    async getBddkLyoExport() {
        return this.bddkService.generateWeeklyLiquidityReport();
    }

    /**
     * GET /risk/bddk-export/npl
     * BDDK Aylık NPL Cetveli
     */
    @Get('bddk-export/npl')
    @RequirePermissions({ module: 'RISK', action: 'EXPORT' }, { module: 'RISK', action: 'VIEW' })
    async getBddkNplExport() {
        return this.bddkService.generateMonthlyNplReport();
    }
    /**
     * GET /risk/limits
     * Risk limit listesini döner
     */
    @Get('limits')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getLimits(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        const { page: p, pageSize: ps, skip, take } = parsePaginationParams({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });

        const safeSortBy = sortBy && ALLOWED_LIMIT_SORT_FIELDS.has(sortBy) ? sortBy : undefined;
        const safeSortDir = sortDir === 'desc' ? 'desc' : 'asc';
        const total = await this.prisma.riskLimit.count();
        const items = await this.prisma.riskLimit.findMany({
            include: { kpi: true },
            orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { kpi_kodu: 'asc' },
            skip,
            take,
        });

        return buildPaginatedResponse(items, total, p, ps);
    }

    /**
     * POST /risk/limits
     * Belirli limit eşik değerlerini günceller (girdi doğrulama + WORM AuditLog)
     */
    @Post('limits')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'APPROVE' })
    async updateLimit(@Body() body: { id: string; esik_deger: number }, @Request() req?: any) {
        const { id, esik_deger } = body || {};
        if (!id || typeof id !== 'string') {
            throw new BadRequestException('Limit ID zorunludur.');
        }
        const numericVal = Number(esik_deger);
        if (!Number.isFinite(numericVal) || numericVal < 0) {
            throw new BadRequestException('Geçerli ve sıfırdan küçük olmayan bir eşik değeri giriniz.');
        }
        const existing = await this.prisma.riskLimit.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Risk limiti bulunamadı.');

        const updated = await this.prisma.riskLimit.update({
            where: { id },
            data: { esik_deger: numericVal },
            include: { kpi: true }
        });

        const actor = req?.user?.displayName || req?.user?.username || req?.user?.id || 'Risk Yöneticisi';
        await this.auditLogService.createLog({
            user: actor,
            action: 'RISK_LIMIT_GUNCELLENDI',
            details: `${updated.kpi_kodu} (${updated.seviye}) eşik değeri ${Number(existing.esik_deger)} → ${numericVal} olarak güncellendi.`,
            targetType: 'RiskLimit',
            targetId: id,
        });

        return updated;
    }

    // ─── RİSK YÖNETİMİ KADROSU (TEFTİŞ MODÜLÜNDEN BAĞIMSIZ) ──────────
    @Get('staff')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskStaff() {
        const users = await this.prisma.user.findMany({
            where: {
                isDeleted: false,
                OR: [
                    { department: { contains: 'Risk' } },
                    {
                        roles: {
                            some: {
                                role: {
                                    code: { in: ['RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'RISK_VIEWER', 'RISK_YONETICISI', 'RISK_UZMANI'] }
                                }
                            }
                        }
                    }
                ]
            },
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                department: true,
                title: true,
                phoneNumber: true,
                registerNumber: true,
                jobStartDate: true,
                isActive: true,
                certifications: true,
                trainings: { where: { isDeleted: false }, select: { hours: true } },
            },
            orderBy: { displayName: 'asc' }
        });

        return users.map((u) => ({
            id: u.id,
            username: u.username,
            displayName: u.displayName,
            name: u.displayName,
            email: u.email,
            department: u.department || 'Risk Yönetimi Müdürlüğü',
            title: u.title || 'Risk Yönetimi Uzmanı',
            phoneNumber: u.phoneNumber || '',
            registerNumber: u.registerNumber || '',
            jobStartDate: u.jobStartDate || '',
            isActive: u.isActive,
            status: u.isActive ? 'Aktif' : 'Pasif',
            certifications: u.certifications,
            cpeHours: (u.trainings || []).reduce((acc, t) => acc + Number(t.hours || 0), 0),
        }));
    }

    @Post('staff')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async createRiskStaff(@Body() body: any, @Request() req?: any) {
        const displayName = (body.displayName || body.name || '').trim();
        if (!displayName) throw new BadRequestException('Ad Soyad zorunludur.');
        const trMap: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u' };
        const baseUsername = (body.username || displayName)
            .split('')
            .map((c: string) => trMap[c] || c)
            .join('')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '.')
            .replace(/^\.+|\.+$/g, '') || `risk_${Date.now()}`;
        const dup = await this.prisma.user.findUnique({ where: { username: baseUsername } });
        const username = dup ? `${baseUsername}.${Date.now().toString().slice(-4)}` : baseUsername;

        const created = await this.prisma.user.create({
            data: {
                username,
                displayName,
                email: body.email || `${username}@emlakkatilimtfs.com.tr`,
                department: body.department || 'Risk Yönetimi Müdürlüğü',
                title: body.title || 'Risk Yönetimi Uzmanı',
                phoneNumber: body.phoneNumber || null,
                registerNumber: body.registerNumber || null,
                jobStartDate: body.jobStartDate || new Date().toISOString().split('T')[0],
                certifications: typeof body.certifications === 'string' ? body.certifications : (Array.isArray(body.certifications) ? JSON.stringify(body.certifications) : null),
                isActive: true,
            }
        });

        const role = await this.prisma.role.findFirst({ where: { code: { in: [body.roleCode || 'RISK_ANALYST', 'RISK_ANALYST', 'RISK_MANAGER'] } } });
        if (role) {
            await this.prisma.userRole.create({ data: { userId: created.id, roleId: role.id } }).catch(() => {});
        }

        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_PERSONELI_EKLENDI',
            details: `Risk Yönetimi Müdürlüğü kadrosuna yeni personel eklendi: ${created.displayName}`,
            targetType: 'RiskStaff',
            targetId: created.id,
        });
        return created;
    }

    @Put('staff/:id')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async updateRiskStaff(@Param('id') id: string, @Body() body: any, @Request() req?: any) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user || user.isDeleted) throw new NotFoundException('Personel bulunamadı.');
        const data: any = {};
        if (body.displayName || body.name) data.displayName = body.displayName || body.name;
        if (body.title !== undefined) data.title = body.title;
        if (body.department !== undefined) data.department = body.department;
        if (body.email !== undefined) data.email = body.email;
        if (body.phoneNumber !== undefined) data.phoneNumber = body.phoneNumber;
        if (body.registerNumber !== undefined) data.registerNumber = body.registerNumber;
        if (body.jobStartDate !== undefined) data.jobStartDate = body.jobStartDate;
        if (body.certifications !== undefined) {
            data.certifications = typeof body.certifications === 'string' ? body.certifications : JSON.stringify(body.certifications);
        }
        if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);

        const updated = await this.prisma.user.update({ where: { id }, data });
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_PERSONELI_GUNCELLENDI',
            details: `Risk personeli güncellendi: ${updated.displayName}`,
            targetType: 'RiskStaff',
            targetId: id,
        });
        return updated;
    }

    // ─── RİSK İŞLEM LOGLARI (TEFTİŞ /audit/logs BAĞIMSIZ) ────────────
    @Get('logs')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskLogs(@Query('limit') limit?: string) {
        const take = Math.min(Math.max(parseInt(limit || '100', 10) || 100, 1), 500);
        const items = await this.prisma.auditLog.findMany({
            where: {
                OR: [
                    { targetType: { startsWith: 'Risk' } },
                    { action: { startsWith: 'RISK_' } },
                    { action: { contains: 'SENARYO' } },
                ]
            },
            orderBy: { date: 'desc' },
            take,
        });
        return { data: items, total: items.length };
    }

    @Post('logs')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'CREATE' }, { module: 'RISK', action: 'VIEW' })
    async createRiskLog(@Body() body: { action: string; details: string; targetType?: string; targetId?: string }, @Request() req?: any) {
        const actor = req?.user?.displayName || req?.user?.username || req?.user?.id || 'Risk Kullanıcısı';
        return this.auditLogService.createLog({
            user: actor,
            action: body.action || 'RISK_ISLEM',
            details: body.details || '',
            targetType: body.targetType || 'RiskScenario',
            targetId: body.targetId,
        });
    }

    // ─── RİSK ÇÖP KUTUSU (GERÇEK ARŞİV / KAPALI KAYITLAR) ─────────────
    @Get('trash')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskTrash() {
        const archivedAlerts = await this.prisma.uyari.findMany({
            where: { durum: 'ARCHIVED' },
            orderBy: { tarih: 'desc' },
            take: 100,
        });
        return archivedAlerts.map((a) => ({
            id: a.uyari_id,
            entityType: 'alert',
            type: 'Risk Uyarısı',
            code: a.kpi_kodu,
            title: a.mesaj,
            deletedBy: 'Risk Yöneticisi',
            deletedAt: a.tarih,
            reason: a.kapanisGerekcesi || 'Arşivlendi',
        }));
    }

    @Post('trash/:entityType/:id/restore')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async restoreRiskTrash(@Param('entityType') entityType: string, @Param('id') id: string, @Request() req?: any) {
        if (entityType === 'alert') {
            await this.prisma.uyari.update({ where: { uyari_id: id }, data: { durum: 'OPEN' } });
        } else {
            throw new BadRequestException('Geçersiz kayıt türü.');
        }
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_KAYIT_GERI_YUKLENDI',
            details: `Risk çöp kutusundan geri yüklendi (${entityType}:${id})`,
            targetType: 'RiskTrash',
            targetId: id,
        });
        return { restored: true };
    }

    @Delete('trash/empty')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'DELETE' })
    async emptyRiskTrash(@Request() req?: any) {
        const res = await this.prisma.uyari.deleteMany({ where: { durum: 'ARCHIVED' } });
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_COP_KUTUSU_BOSALTILDI',
            details: `Risk çöp kutusu boşaltıldı (${res.count} kayıt).`,
            targetType: 'RiskTrash',
            targetId: 'EMPTY',
        });
        return { totalDeleted: res.count };
    }

    @Delete('trash/:entityType/:id/permanent')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'DELETE' })
    async permanentDeleteRiskTrash(@Param('entityType') entityType: string, @Param('id') id: string, @Request() req?: any) {
        if (entityType === 'alert') {
            const rec = await this.prisma.uyari.findFirst({ where: { uyari_id: id, durum: 'ARCHIVED' } });
            if (!rec) throw new NotFoundException('Arşivlenmiş uyarı bulunamadı.');
            await this.prisma.uyari.delete({ where: { uyari_id: id } });
        } else {
            throw new BadRequestException('Geçersiz kayıt türü.');
        }
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_KAYIT_KALICI_SILINDI',
            details: `Risk çöp kutusundan kalıcı silindi (${entityType}:${id})`,
            targetType: 'RiskTrash',
            targetId: id,
        });
        return { deleted: true };
    }
}
