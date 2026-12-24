import { Injectable, NotFoundException, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import * as fs from 'fs';
import * as path from 'path';
import { AuditLogService } from '../common/logs/audit-log.service';
import { randomUUID } from 'crypto';
import { donemRaporu, type DonemRaporu } from './donem-raporu';

import { REPORT_TYPES } from '../common/report-types';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

/** "2026-Q3" → "2026 yılı 3. çeyrek" */
const donemAdi = (d: string) => { const c = /^(\d{4})-Q([1-4])$/.exec(d); return c ? `${c[1]} Yılı ${c[2]}. Çeyrek` : /^\d{4}$/.test(d) ? `${d} Yılı` : d; };

@Injectable()
export class ReportGeneratorService {

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
    ) { }

    private readonly logger = new Logger(ReportGeneratorService.name);

    // ============================================================
    // PUBLIC API
    // ============================================================

    async getTemplates(params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { isActive: true };
        const [items, total] = await Promise.all([
            this.prisma.reportTemplate.findMany({
                where,
                skip,
                take,
                orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'desc' }
            }),
            this.prisma.reportTemplate.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    private parseReportMeta(parameters?: string | null): Record<string, any> {
        if (!parameters) return {};
        try {
            const parsed = JSON.parse(parameters);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }

    private toSafeWindowsFileName(name: string): string {
        return name
            .replace(/[\\/:*?"<>|]+/g, ' - ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    private resolveReportPrefix(type: string): string | null {
        const keyMap: Record<string, keyof typeof REPORT_TYPES> = {
            'it-audit': 'BILGI_SISTEMLERI',
            'audit_docx': 'SUREC_DENETIM',
            'annual-activity': 'FAALIYET',
            'activity': 'FAALIYET',
            'board': 'YONETIM_KURULU',
            'finding-summary': 'BULGU_OZETI',
            'finding-aging': 'BULGU_YASLANDIRMA',
            'risk-matrix': 'RISK_DEGERLENDIRME',
            'risk-assessment': 'RISK_DEGERLENDIRME',
            'plan-progress': 'PLAN_ILERLEME',
            'plan-compliance': 'PLAN_ILERLEME',
        };
        const mappedKey = keyMap[type];
        if (mappedKey && REPORT_TYPES[mappedKey]) {
            return REPORT_TYPES[mappedKey].prefix || null;
        }
        const byMatch = Object.values(REPORT_TYPES).find(rt => rt.label === type || rt.shortLabel === type);
        return byMatch?.prefix || null;
    }

    async getGeneratedReports(params?: PaginationParams & { includeDeleted?: boolean }) {
        const includeDeleted = Boolean(params?.includeDeleted);
        const allReports = await this.prisma.generatedReport.findMany({
            orderBy: { generatedAt: 'desc' },
            include: { template: true }
        });

        const enriched = allReports
            .map((r) => {
                const meta = this.parseReportMeta(r.parameters);
                const isDeleted = meta.isDeleted === true;
                const fullPath = path.join(process.cwd(), 'uploads', 'reports', r.filePath);
                let fileSize = typeof meta.fileSize === 'number' ? meta.fileSize : 0;
                if (!fileSize && fs.existsSync(fullPath)) {
                    try {
                        fileSize = fs.statSync(fullPath).size;
                    } catch { /* ignore */ }
                }
                const ext = path.extname(r.filePath) || '.pdf';
                const localizedType = this.getReportTitle(r.type);
                const cleanTitle = this.toSafeWindowsFileName(
                    r.title && !r.title.includes(r.type)
                        ? r.title
                        : `${localizedType}${r.period ? ` - ${r.period}` : ''}`
                );
                const downloadFileName = `${cleanTitle}${ext}`;
                return {
                    ...r,
                    title: cleanTitle,
                    type: localizedType,
                    fileSize,
                    status: isDeleted ? 'Silindi' : (meta.status || 'Oluşturuldu'),
                    isDeleted,
                    deletedAt: meta.deletedAt || null,
                    downloadFileName,
                };
            })
            .filter((r) => (includeDeleted ? true : !r.isDeleted));

        const { page, pageSize, skip, take } = parsePaginationParams(params);
        const paged = enriched.slice(skip, skip + take);
        return buildPaginatedResponse(paged, enriched.length, page, pageSize);
    }

    /** Rapor türünün içeriği; tanımlı olmayan tür denetim raporu olarak yazılır. */
    private raporIcerigi(type: string): DonemRaporu {
        const ad = this.getReportTitle(type);
        const T = REPORT_TYPES;
        if (type === 'annual-activity' || ad === T.FAALIYET?.label) return 'FAALIYET';
        if (ad === T.YONETIM_KURULU?.label || ad === T.DENETIM_KOMITESI?.label) return 'KURUL';
        if (ad === T.BULGU_OZETI?.label) return 'BULGU';
        if (ad === T.BULGU_YASLANDIRMA?.label) return 'YASLANDIRMA';
        if (type === 'risk-assessment' || ad === T.RISK_DEGERLENDIRME?.label) return 'RISK';
        if (type === 'plan-compliance' || ad === T.PLAN_ILERLEME?.label) return 'PLAN';
        return 'DENETIM';
    }

    async generateReport(type: string, period: string, templateId?: string, user?: any, includeWatermark: boolean = true) {
        const localizedTitle = this.getReportTitle(type);
        const prefix = this.resolveReportPrefix(type);
        const yearStr = (period || '').replace(/[^0-9]/g, '').slice(0, 4) || String(new Date().getFullYear());
        let reportCode: string | null = null;
        if (prefix) {
            const existingSameYear = await this.prisma.generatedReport.count({
                where: { type: { in: [type, localizedTitle] }, period: { contains: yearStr } }
            });
            reportCode = `${prefix}-${yearStr}-${String(existingSameYear + 1).padStart(2, '0')}`;
        }

        this.logger.log(`${localizedTitle} raporu üretiliyor. Dönem: ${period}`);
        try {
            const uploadDir = path.join(process.cwd(), 'uploads', 'reports');
            if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

            const displayTitle = reportCode ? `${reportCode} - ${localizedTitle} (${period})` : `${localizedTitle} - ${period}`;
            const downloadFileName = `${this.toSafeWindowsFileName(displayTitle)}.pdf`;
            const filename = `${randomUUID()}.pdf`;
            const filePath = path.join(uploadDir, filename);
            const userName = user?.displayName || user?.username || 'Sistem';

            const { startDate, endDate } = this.parsePeriod(period);
            const pdf = await donemRaporu(this.prisma, {
                tur: this.raporIcerigi(type), baslik: localizedTitle, donem: donemAdi(period), bas: startDate, son: endDate, no: reportCode,
                hazirlayan: userName, filigran: includeWatermark, bilgiSistemleri: type === 'it-audit',
            });
            await fs.promises.writeFile(filePath, pdf);
            const fileSize = pdf.length;
            this.logger.log(`Rapor kaydedildi: ${filePath} (${fileSize} byte)`);

            try {
                await this.auditLogService.createLog({
                    user: userName,
                    action: 'Rapor Oluşturuldu',
                    details: `${displayTitle} başarıyla oluşturuldu.`,
                    targetType: 'Report',
                    targetId: filename
                });
            } catch (logErr) {
                this.logger.warn('Denetim izi kaydı başarısız (kritik değil):', logErr);
            }

            const reportData: any = {
                title: displayTitle,
                type: localizedTitle,
                period,
                filePath: filename,
                generatedBy: userName,
                parameters: JSON.stringify({
                    fileSize,
                    status: 'Oluşturuldu',
                    isDeleted: false,
                    reportCode,
                    downloadFileName,
                    includeWatermark,
                })
            };
            if (templateId) {
                reportData.templateId = templateId;
            }
            const created = await this.prisma.generatedReport.create({ data: reportData });
            return { ...created, fileSize, status: 'Oluşturuldu', isDeleted: false, downloadFileName };
        } catch (error) {
            this.logger.error('Rapor üretimi başarısız:', error);
            throw new HttpException({
                status: HttpStatus.INTERNAL_SERVER_ERROR,
                message: 'Rapor üretimi sırasında beklenmeyen bir hata oluştu.',
            }, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async downloadReport(id: string, user?: any) {
        const report = await this.prisma.generatedReport.findUnique({ where: { id } });
        if (!report) throw new NotFoundException('Rapor bulunamadı');

        const filePath = path.join(process.cwd(), 'uploads', 'reports', report.filePath);
        const ext = path.extname(report.filePath) || '.pdf';
        // Verilmiş rapor sonradan yeniden üretilmez; içeriği o günkü haliyle kalır.
        if (!fs.existsSync(filePath)) throw new NotFoundException('Rapor dosyası sunucuda bulunamadı.');

        const localizedType = this.getReportTitle(report.type);
        const cleanTitle = this.toSafeWindowsFileName(
            report.title && !report.title.includes(report.type)
                ? report.title
                : `${localizedType}${report.period ? ` - ${report.period}` : ''}`
        );
        const downloadFileName = `${cleanTitle}${ext}`;

        try {
            await this.auditLogService.createLog({
                user: user?.displayName || user?.username || 'Sistem',
                action: 'RAPOR_İNDİRİLDİ',
                details: `${report.title} isimli rapor indirildi.`,
                targetType: 'Report',
                targetId: report.filePath
            });
        } catch (logErr) {
            this.logger.warn('Rapor indirme logu kaydı başarısız:', logErr);
        }

        return { filePath, downloadFileName };
    }

    async deleteGeneratedReport(id: string, user?: any) {
        const report = await this.prisma.generatedReport.findUnique({ where: { id } });
        if (!report) throw new NotFoundException('Rapor bulunamadı');

        const meta = this.parseReportMeta(report.parameters);
        meta.isDeleted = true;
        meta.deletedAt = new Date().toISOString();
        meta.deletedBy = user?.displayName || user?.username || 'Sistem';

        const updated = await this.prisma.generatedReport.update({
            where: { id },
            data: { parameters: JSON.stringify(meta) }
        });

        await this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'Sistem',
            action: 'Rapor Arşivlendi (Soft Delete)',
            details: `${report.title} silindi (geri yüklenebilir).`,
            targetType: 'Report',
            targetId: report.id
        }).catch(() => {});

        return updated;
    }

    async restoreGeneratedReport(id: string, user?: any) {
        const report = await this.prisma.generatedReport.findUnique({ where: { id } });
        if (!report) throw new NotFoundException('Rapor bulunamadı');

        const meta = this.parseReportMeta(report.parameters);
        meta.isDeleted = false;
        meta.deletedAt = null;
        meta.restoredAt = new Date().toISOString();
        meta.restoredBy = user?.displayName || user?.username || 'Sistem';

        const updated = await this.prisma.generatedReport.update({
            where: { id },
            data: { parameters: JSON.stringify(meta) }
        });

        await this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'Sistem',
            action: 'Rapor Geri Yüklendi',
            details: `${report.title} çöp kutusundan geri yüklendi.`,
            targetType: 'Report',
            targetId: report.id
        }).catch(() => {});

        return updated;
    }

    // ============================================================
    // WORD REPORT (DOCX)
    // ============================================================

    /** Parse period string into start/end dates */
    private parsePeriod(period: string): { startDate: Date; endDate: Date } {
        let startDate = new Date();
        let endDate = new Date();
        if (period.length === 4) {
            const yr = parseInt(period, 10);
            if (!isNaN(yr)) {
                startDate = new Date(Date.UTC(yr, 0, 1, 0, 0, 0, 0));
                endDate = new Date(Date.UTC(yr, 11, 31, 23, 59, 59, 999));
            }
        } else if (period.includes('Q')) {
            const [yearStr, q] = period.split('-');
            const yr = parseInt(yearStr, 10);
            const quarter = parseInt(q.replace('Q', ''), 10);
            if (!isNaN(yr) && quarter >= 1 && quarter <= 4) {
                startDate = new Date(Date.UTC(yr, (quarter - 1) * 3, 1, 0, 0, 0, 0));
                endDate = new Date(Date.UTC(yr, quarter * 3, 0, 23, 59, 59, 999));
            }
        }
        return { startDate, endDate };
    }

    /** Get localized report title */
    private getReportTitle(type: string): string {
        // REPORT_TYPES'tan otomatik mapping
        const typeMap: Record<string, string> = {};
        for (const [, cfg] of Object.entries(REPORT_TYPES)) {
            typeMap[cfg.label] = cfg.label;
            typeMap[cfg.shortLabel] = cfg.label;
        }
        // Ek eski ve resmi raporlama modülü uyumluluk mapping'leri
        typeMap['activity'] = REPORT_TYPES.FAALIYET.label;
        typeMap['annual-activity'] = 'Yıllık Faaliyet Raporu';
        typeMap['board'] = REPORT_TYPES.YONETIM_KURULU.label;
        typeMap['finding-summary'] = REPORT_TYPES.BULGU_OZETI.label;
        typeMap['finding-aging'] = REPORT_TYPES.BULGU_YASLANDIRMA.label;
        typeMap['risk-matrix'] = REPORT_TYPES.RISK_DEGERLENDIRME.label;
        typeMap['risk-assessment'] = 'Risk Değerlendirme Raporu';
        typeMap['plan-progress'] = REPORT_TYPES.PLAN_ILERLEME.label;
        typeMap['plan-compliance'] = 'Denetim Planı Uyum Raporu';
        typeMap['it-audit'] = REPORT_TYPES.BILGI_SISTEMLERI.label;
        typeMap['quality-assurance'] = 'Kalite Güvence Raporu';
        typeMap['audit_docx'] = REPORT_TYPES.SUREC_DENETIM.label;

        return typeMap[type] || type;
    }
}
