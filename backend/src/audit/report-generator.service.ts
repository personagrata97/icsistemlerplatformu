import { Injectable, NotFoundException, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import * as fs from 'fs';
import * as path from 'path';
import { AuditLogService } from './audit-log.service';
import { ORG } from '../common/org-config';
import { BRAND_COLORS } from '../common/brand-colors';
const PDFDocument = require('pdfkit');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

// ============================================================
// CORPORATE DESIGN TOKENS — Merkezi brand-colors.ts'den alınır
// ============================================================
const COLORS = BRAND_COLORS;

import { PdfReportService } from './pdf-report.service';
import { REPORT_TYPES, generateReportNumber } from '../common/report-types';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

@Injectable()
export class ReportGeneratorService {
    private readonly assetsDir = path.join(process.cwd(), 'uploads', 'assets');
    private readonly fontRegular = path.join(this.assetsDir, 'LiberationSans-Regular.ttf');
    private readonly fontBold = path.join(this.assetsDir, 'LiberationSans-Bold.ttf');
    private readonly logoPath = path.join(this.assetsDir, 'logo.png');

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private pdfReportService: PdfReportService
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
                const localizedType = this.getReportTitle(r.type);
                const cleanTitle = this.toSafeWindowsFileName(
                    r.title && !r.title.includes(r.type)
                        ? r.title
                        : `${localizedType}${r.period ? ` - ${r.period}` : ''}`
                );
                const downloadFileName = `${cleanTitle}.pdf`;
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
            // 1. Parse Period → Date Range
            const { startDate, endDate } = this.parsePeriod(period);
            this.logger.debug(`Tarih aralığı: ${startDate.toISOString()} - ${endDate.toISOString()}`);

            // 2. Fetch Data
            const audits = await this.prisma.audit.findMany({
                where: { created_at: { gte: startDate, lte: endDate }, isDeleted: false },
                include: {
                    findings: { where: { isDeleted: false } },
                    AuditableUnit: true,
                    AuditTest: { where: { isDeleted: false } }
                }
            });
            this.logger.debug(`${audits.length} denetim bulundu`);

            // 3. Create PDF
            const uploadDir = path.join(process.cwd(), 'uploads', 'reports');
            if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

            const displayTitle = reportCode ? `${reportCode} - ${localizedTitle} (${period})` : `${localizedTitle} - ${period}`;
            const downloadFileName = `${this.toSafeWindowsFileName(displayTitle)}.pdf`;
            const diskSafeBase = this.toSafeWindowsFileName(displayTitle).replace(/[^a-zA-Z0-9_-]+/g, '_');
            const filename = `${diskSafeBase}_${Date.now()}.pdf`;
            const filePath = path.join(uploadDir, filename);

            const doc = this.pdfReportService.createDocument({
                margins: { top: 82, bottom: 64, left: 60, right: 60 },
                info: {
                    Title: displayTitle,
                    Author: user?.displayName || ORG.departmentName,
                    Subject: 'İç Denetim Raporu',
                    Creator: `${ORG.platformName} (AMS)`,
                    Producer: 'PDFKit',
                }
            });
            const stream = fs.createWriteStream(filePath);
            doc.pipe(stream);

            // Register Corporate Fonts
            const { fontR, fontB } = this.pdfReportService.registerCorporateFonts(doc);

            // --- COVER PAGE ---
            this.drawCoverPage(doc, type, period, user, fontR, fontB, includeWatermark, reportCode);

            // --- TABLE OF CONTENTS (placeholder page) ---
            doc.addPage();
            const tocPageIndex = doc.bufferedPageRange().count - 1;

            // --- CONTENT PAGES ---
            const sections: { title: string; page: number }[] = [];

            if (type === 'activity' || type === 'annual-activity' || type === 'Faaliyet Raporu' || localizedTitle.includes('Faaliyet')) {
                await this.generateActivityContent(doc, startDate, endDate, audits, fontR, fontB, sections);
            } else {
                await this.generateStandardContent(doc, audits, fontR, fontB, sections, startDate, endDate);
            }

            // --- SIGNATURE PAGE ---
            this.drawSignaturePage(doc, user, fontR, fontB);

            // --- FILL TABLE OF CONTENTS ---
            doc.switchToPage(tocPageIndex);
            this.drawTableOfContents(doc, sections, fontR, fontB);

            // --- APPLY PAGE TEMPLATE TO ALL PAGES ---
            const pages = doc.bufferedPageRange();
            for (let i = 0; i < pages.count; i++) {
                doc.switchToPage(i);
                if (i === 0) {
                    this.drawCoverPageBorder(doc);
                } else {
                    this.drawPageTemplate(doc, i + 1, pages.count, type, fontR, fontB, includeWatermark);
                }
            }

            doc.end();

            await new Promise<void>((resolve, reject) => {
                stream.on('finish', () => resolve());
                stream.on('error', (err) => reject(err));
            });
            const fileSize = fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
            this.logger.log(`Rapor kaydedildi: ${filePath} (${fileSize} byte)`);

            // Audit Trail
            try {
                await this.auditLogService.createLog({
                    user: user?.displayName || user?.username || 'Sistem',
                    action: 'Rapor Oluşturuldu',
                    details: `${displayTitle} başarıyla oluşturuldu.`,
                    targetType: 'Report',
                    targetId: filename
                });
            } catch (logErr) {
                this.logger.warn('Denetim izi kaydı başarısız (kritik değil):', logErr);
            }

            // Save Record
            const reportData: any = {
                title: displayTitle,
                type: localizedTitle,
                period,
                filePath: filename,
                generatedBy: user?.displayName || user?.username || 'Sistem',
                parameters: JSON.stringify({
                    auditCount: audits.length,
                    fileSize,
                    status: 'Oluşturuldu',
                    isDeleted: false,
                    reportCode,
                    downloadFileName,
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
        if (!fs.existsSync(filePath)) throw new NotFoundException('Dosya sunucuda bulunamadı');

        const ext = path.extname(report.filePath) || '.pdf';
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

    async generateWordReport(auditId: string, user?: any) {
        this.logger.log(`Word raporu üretiliyor. Denetim ID: ${auditId}`);
        try {
            const audit = await this.prisma.audit.findUnique({
                where: { id: auditId },
                include: {
                    AuditableUnit: true,
                    findings: {
                        where: { isDeleted: false },
                        include: {
                            conciliation: true,
                            followUps: true
                        }
                    }
                }
            });

            if (!audit) throw new NotFoundException('Denetim kaydı bulunamadı');

            const templateDir = path.join(process.cwd(), 'uploads', 'templates');
            const templatePath = path.join(templateDir, 'tasarruf_finans_rapor_sablonu.docx');

            if (!fs.existsSync(templatePath)) {
                if (!fs.existsSync(templateDir)) fs.mkdirSync(templateDir, { recursive: true });
                throw new HttpException(
                    'Rapor şablonu (tasarruf_finans_rapor_sablonu.docx) bulunamadı. Lütfen uploads/templates dizinine şablonu ekleyin.',
                    HttpStatus.NOT_FOUND
                );
            }

            const content = fs.readFileSync(templatePath, 'binary');
            const zip = new PizZip(content);
            const docx = new Docxtemplater(zip, {
                paragraphLoop: true,
                linebreaks: true,
            });

            const findingsData = (audit.findings || []).map((f: any, index: number) => {
                const conciliation = f.conciliation;
                return {
                    sira_no: index + 1,
                    bulgu_kodu: f.code || '-',
                    bulgu_baslik: f.title || 'Belirtilmemiş',
                    risk_seviyesi: f.risk || 'Belirtilmemiş',
                    kategori: f.category || 'Diğer',
                    icerik: f.description || '',
                    kok_neden: f.rootCause || 'Kök neden analizi eksik',
                    kriter: f.criteria || '',
                    etki: f.financialImpact ? `${Number(f.financialImpact).toLocaleString('tr-TR')} TL` : 'Etki analizi eksik',
                    oneri: f.recommendation || 'Öneri belirtilmemiş',
                    aksiyon_plani: f.actionPlan || '',
                    birim_cevabi: conciliation ? conciliation.response || 'Birim cevabı girilmemiş.' : 'Birim cevabı henüz oluşturulmadı.',
                    birim_aksiyon_plani: conciliation ? conciliation.actionPlan || 'Aksiyon planı eklenmemiş.' : 'Aksiyon planı henüz oluşturulmadı.',
                    is_mutabik: conciliation ? (conciliation.isAgreed ? 'Mutabık Kalındı' : 'Birim Cevabı Yeterli Bulunmadı (Mutabık Kalınamadı)') : 'Mutabakatsız',
                    mutabik_kalinamama_nedeni: conciliation && !conciliation.isAgreed ? conciliation.disagreementReason : '',
                    aksiyon_sayisi: f.followUps?.length || 0,
                    durum: f.status || '-'
                };
            });

            const templateData = {
                denetim_baslik: audit.title || '-',
                denetim_kodu: audit.auditCode || '-',
                denetim_kapsami: audit.scope || '-',
                denetim_amaci: audit.objective || '-',
                denetim_metodolojisi: audit.methodology || '-',
                denetim_kriterleri: audit.criteria || '-',
                denetim_donemi: audit.period || '-',
                denetilen_birim: audit.AuditableUnit ? audit.AuditableUnit.name : 'Genel',
                rapor_tarihi: new Date().toLocaleDateString('tr-TR'),
                denetim_gorusu: audit.opinion || 'Görüş Belirtilmemiş',
                bulgular: findingsData,
                bulgu_sayisi: findingsData.length,
                kritik_bulgu: findingsData.filter(f => f.risk_seviyesi === 'Kritik').length,
                yuksek_bulgu: findingsData.filter(f => f.risk_seviyesi === 'Yüksek').length,
                orta_bulgu: findingsData.filter(f => f.risk_seviyesi === 'Orta').length,
                dusuk_bulgu: findingsData.filter(f => f.risk_seviyesi === 'Düşük').length,
                hazirlayan: user?.displayName || user?.username || 'Sistem',
                baslangic_tarihi: audit.startDate || '-',
                bitis_tarihi: audit.endDate || '-',
            };

            docx.render(templateData);

            const buf = docx.getZip().generate({
                type: 'nodebuffer',
                compression: 'DEFLATE',
            });

            const uploadDir = path.join(process.cwd(), 'uploads', 'reports');
            if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

            const filename = `RAPOR_${audit.auditCode || 'DOCX'}_${Date.now()}.docx`;
            const reportFilePath = path.join(uploadDir, filename);

            fs.writeFileSync(reportFilePath, buf);

            const savedReport = await this.prisma.generatedReport.create({
                data: {
                    title: `${audit.title || 'Denetim'} - Word Raporu`,
                    type: 'audit_docx',
                    period: new Date().getFullYear().toString(),
                    filePath: filename,
                    generatedBy: user?.displayName || user?.username || 'Sistem',
                    parameters: JSON.stringify({ auditId })
                }
            });

            return savedReport;

        } catch (error: any) {
            this.logger.error('Word raporu üretimi hatası:', error);

            if (error.properties && error.properties.errors instanceof Array) {
                const errorMessages = error.properties.errors.map((e: any) => e.message).join(', ');
                throw new HttpException(`Şablon etiket hatası: ${errorMessages}`, HttpStatus.BAD_REQUEST);
            }

            if (error instanceof HttpException) throw error;
            throw new HttpException(error.message || 'Word raporu oluşturulamadı', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    // ============================================================
    // PDF DRAWING HELPERS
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

    /** Get risk color for PDFKit */
    private getRiskColor(risk: string): string {
        const r = risk?.toLocaleLowerCase('tr-TR') || '';
        if (r.includes('kritik')) return COLORS.riskKritik;
        if (r.includes('yüksek') || r.includes('yuksek')) return COLORS.riskYuksek;
        if (r.includes('orta')) return COLORS.riskOrta;
        if (r.includes('düşük') || r.includes('dusuk')) return COLORS.riskDusuk;
        return COLORS.textMuted;
    }

    /** Font helper: returns correct font name */
    private f(fontR: string, fontB: string, bold: boolean = false): string {
        return bold ? fontB : fontR;
    }

    // ============================================================
    // COVER PAGE — Premium Corporate Design
    // ============================================================

    private drawCoverPage(doc: any, type: string, period: string, user: any, fontR: string, fontB: string, includeWatermark: boolean = true, reportCode: string | null = null) {
        const W = doc.page.width;
        const H = doc.page.height;
        const prevTop = doc.page.margins.top;
        const prevBottom = doc.page.margins.bottom;
        doc.page.margins.top = 0;
        doc.page.margins.bottom = 0;

        // === LOGO ===
        let y = 78;
        if (fs.existsSync(this.logoPath)) {
            const logoW = 135;
            const logoH = 56;
            const logoX = (W / 2) - (logoW / 2);
            doc.image(this.logoPath, logoX, y, { fit: [logoW, logoH], align: 'center', valign: 'center' });
            y += logoH + 34;
        } else {
            y += 55;
        }

        // === INSTITUTION NAME ===
        doc.font(fontB).fontSize(15).fillColor(COLORS.primaryDark);
        doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), 40, y, { align: 'center', width: W - 80 });
        y += 26;
        doc.font(fontR).fontSize(12).fillColor(COLORS.textSecondary);
        doc.text(ORG.departmentName.toLocaleUpperCase('tr-TR'), 40, y, { align: 'center', width: W - 80 });

        // === DECORATIVE LINE ===
        y += 32;
        const lineW = 60;
        doc.moveTo((W - lineW) / 2, y).lineTo((W + lineW) / 2, y).lineWidth(1.5).strokeColor(COLORS.primary).stroke();

        // === REPORT TITLE ===
        y += 36;
        doc.font(fontB).fontSize(24).fillColor(COLORS.primary);
        doc.text(this.getReportTitle(type).toLocaleUpperCase('tr-TR'), 40, y, { align: 'center', width: W - 80, lineGap: 6 });

        // === METADATA BOX ===
        y += 80;
        const boxX = 100;
        const boxW = W - 200;
        const boxH = 130;
        // Box background
        doc.roundedRect(boxX, y, boxW, boxH, 6).fillAndStroke(COLORS.bgAccent, COLORS.border);

        // Box content
        const labelX = boxX + 25;
        const valueX = boxX + 160;
        let lineY = y + 20;
        const lineSpacing = 26;

        const metaItems = [
            { label: 'Rapor Dönemi', value: period },
            { label: 'Oluşturma Tarihi', value: new Date().toLocaleDateString('tr-TR') },
            { label: 'Hazırlayan', value: user?.displayName || user?.username || 'Sistem' },
            { label: 'Gizlilik Derecesi', value: ORG.confidentiality },
        ];

        metaItems.forEach(item => {
            doc.font(fontB).fontSize(10).fillColor(COLORS.textSecondary);
            doc.text(item.label + ':', labelX, lineY, { width: 130 });
            doc.font(fontR).fontSize(10).fillColor(COLORS.text);
            doc.text(item.value, valueX, lineY, { width: boxW - 170 });
            lineY += lineSpacing;
        });

        // === DOCUMENT REFERENCE NUMBER (Yalnızca numaralı raporlarda gerçek 3 harfli kod) ===
        if (reportCode) {
            doc.font(fontB).fontSize(8.5).fillColor(COLORS.textSecondary);
            doc.text(`Rapor No: ${reportCode}`, W - 240, 34, { width: 205, align: 'right', lineBreak: false });
        }

        // === BOTTOM CONFIDENTIALITY NOTICE ===
        const noticeY = H - 120;
        doc.font(fontR).fontSize(8).fillColor(COLORS.textMuted);
        doc.text(
            ORG.footerNotice,
            0, noticeY, { align: 'center', width: W }
        );
        doc.text(
            'İzinsiz kopyalanamaz, çoğaltılamaz ve üçüncü taraflarla paylaşılamaz.',
            0, noticeY + 14, { align: 'center', width: W }
        );

        // === CLASSIFICATION STAMP ===
        const stampY = noticeY + 35;
        if (includeWatermark && ORG.confidentiality) {
            const stampW = 145;
            const stampH = 26;
            const stampX = (W - stampW) / 2;
            doc.roundedRect(stampX, stampY, stampW, stampH, 3)
                .lineWidth(1).strokeColor(COLORS.danger).stroke();
            doc.font(fontB).fontSize(9.5).fillColor(COLORS.danger);
            doc.text(ORG.confidentiality.toLocaleUpperCase('tr-TR'), stampX, stampY + 7, { width: stampW, align: 'center' });
        }

        doc.save();
        doc.font(fontR).fontSize(7.5).fillColor(COLORS.textMuted);
        const bottomMeta = reportCode
            ? `${ORG.companyFullName} — ${ORG.departmentName} | ${reportCode}`
            : `${ORG.companyFullName} — ${ORG.departmentName}`;
        doc.text(bottomMeta, 30, H - 36, { align: 'center', width: W - 60, lineBreak: false });
        doc.restore();

        doc.page.margins.top = prevTop;
        doc.page.margins.bottom = prevBottom;
    }

    /** Kapak sayfası dış çerçevesi (tek ince siyah çizgi) */
    private drawCoverPageBorder(doc: any) {
        if (getActiveGovernanceConfig().identity?.pageBorderEnabled === false) return;
        const W = doc.page.width;
        const H = doc.page.height;
        doc.save();
        doc.rect(20, 20, W - 40, H - 40).lineWidth(0.5).strokeColor('#111827').stroke();
        doc.restore();
    }

    // ============================================================
    // PAGE TEMPLATE — Applied to every content page
    // ============================================================

    private drawPageTemplate(doc: any, pageNum: number, totalPages: number, type: string, fontR: string, fontB: string, includeWatermark: boolean = true) {
        const W = doc.page.width;
        const H = doc.page.height;
        const prevTop = doc.page.margins.top;
        const prevBottom = doc.page.margins.bottom;
        doc.page.margins.top = 0;
        doc.page.margins.bottom = 0;

        // === OUTER CORPORATE PAGE FRAME (Tek ince siyah çizgi) ===
        if (getActiveGovernanceConfig().identity?.pageBorderEnabled !== false) {
            doc.save();
            doc.rect(20, 20, W - 40, H - 40).lineWidth(0.5).strokeColor('#111827').stroke();
            doc.restore();
        }

        // === TOP HEADER (Beyaz zemin üzerinde orantılı logo + sağa yaslı kurumsal unvan & rapor başlığı) ===
        doc.save();
        if (fs.existsSync(this.logoPath)) {
            try {
                doc.image(this.logoPath, 32, 26, { fit: [100, 26], align: 'left', valign: 'center' });
            } catch (e) { /* logo render hatası kritik değil */ }
        }

        doc.font(fontB).fontSize(8).fillColor('#111827');
        doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), 145, 27, { width: W - 177, align: 'right', lineBreak: false });

        doc.font(fontR).fontSize(7.5).fillColor('#4B5563');
        doc.text(`${ORG.departmentName.toLocaleUpperCase('tr-TR')}  |  ${this.getReportTitle(type)}`, 145, 39, { width: W - 177, align: 'right', lineBreak: false });

        doc.moveTo(32, 57).lineTo(W - 32, 57).lineWidth(0.5).strokeColor('#CBD5E1').stroke();
        doc.restore();

        // === CONFIDENTIAL WATERMARK ===
        if (includeWatermark && ORG.confidentiality) {
            doc.save();
            doc.rotate(-45, { origin: [W / 2, H / 2] });
            doc.font(fontR).fontSize(42).fillColor('#000000', 0.04);
            doc.text(ORG.confidentiality.toLocaleUpperCase('tr-TR'), W / 2 - 300, H / 2 - 20, { width: 600, align: 'center', lineBreak: false });
            doc.restore();
        }

        // === FOOTER (Inside Frame) ===
        const footerY = H - 44;
        doc.moveTo(32, footerY).lineTo(W - 32, footerY).lineWidth(0.5).strokeColor('#CBD5E1').stroke();

        // Footer text
        doc.font(fontR).fontSize(7.5).fillColor(COLORS.textMuted);
        doc.text(ORG.confidentiality, 32, footerY + 7, { width: 140, lineBreak: false });
        doc.text(`${ORG.companyFullName} — ${ORG.departmentName}`, 175, footerY + 7, { width: W - 295, align: 'center', lineBreak: false });
        doc.font(fontB).fontSize(7.5).fillColor(COLORS.textSecondary);
        doc.text(`Sayfa ${pageNum} / ${totalPages}`, W - 115, footerY + 7, { width: 83, align: 'right', lineBreak: false });

        doc.page.margins.top = prevTop;
        doc.page.margins.bottom = prevBottom;
    }

    // ============================================================
    // TABLE OF CONTENTS
    // ============================================================

    private drawTableOfContents(doc: any, sections: { title: string; page: number }[], fontR: string, fontB: string) {
        const W = doc.page.width;
        let y = 82;

        // Title
        this.drawSectionHeader(doc, 'İÇİNDEKİLER', '', fontB, y);
        y = doc.y + 12;

        sections.forEach((section, index) => {
            doc.font(fontR).fontSize(10.5).fillColor(COLORS.text);
            const label = `${index + 1}. ${section.title}`;
            doc.text(label, 60, y, { width: W - 180, continued: false });

            // Dotted line to page number
            const textWidth = doc.widthOfString(label);
            const dotsStart = 60 + Math.min(textWidth, W - 200) + 6;
            const dotsEnd = W - 96;
            let dotX = dotsStart;
            doc.fontSize(8).fillColor(COLORS.textMuted);
            while (dotX < dotsEnd) {
                doc.text('.', dotX, y + 2, { width: 5 });
                dotX += 5;
            }

            // Page number
            doc.font(fontB).fontSize(10.5).fillColor(COLORS.primary);
            doc.text(String(section.page), W - 90, y, { width: 30, align: 'right' });

            y += 24;
        });
    }

    // ============================================================
    // SECTION HEADER HELPER
    // ============================================================

    private drawSectionHeader(doc: any, title: string, subtitle: string, fontB: string, y?: number) {
        const W = doc.page.width;
        const startY = y !== undefined ? Math.max(y, 82) : Math.max(doc.y, 82);

        // Blue accent bar
        doc.rect(60, startY, 4, 24).fill(COLORS.primary);

        // Title
        doc.font(fontB).fontSize(16).fillColor(COLORS.primary);
        doc.text(title, 72, startY + 2, { width: W - 140 });

        if (subtitle) {
            doc.font(fontB).fontSize(10).fillColor(COLORS.textSecondary);
            doc.text(subtitle, 72, startY + 24, { width: W - 140 });
        }

        // Underline
        const lineY = startY + (subtitle ? 40 : 28);
        doc.moveTo(60, lineY).lineTo(W - 60, lineY).lineWidth(0.5).strokeColor(COLORS.borderLight).stroke();

        doc.y = lineY + 10;
    }

    // ============================================================
    // INFO BOX HELPER
    // ============================================================

    private drawInfoBox(doc: any, title: string, items: { label: string; value: string }[], fontR: string, fontB: string) {
        const W = doc.page.width;
        const boxX = 60;
        const boxW = W - 120;
        const labelW = 135;
        const valueW = boxW - 165;

        // Her satırın yüksekliğini Arial 10pt üzerinden dinamik hesapla
        doc.font(fontR).fontSize(10);
        const rowHeights = items.map(item => {
            const valStr = String(item.value || '-');
            const h = doc.heightOfString(valStr, { width: valueW, lineGap: 2 });
            return Math.max(22, h + 10);
        });
        const headerH = 26;
        const boxH = headerH + rowHeights.reduce((sum, h) => sum + h, 0) + 6;
        const startY = doc.y + 6;

        // Check page overflow (sayfanın en başındayken sonsuz özyinelemeyi önlemek için startY > 95 şartı)
        if (startY + boxH > doc.page.height - 65 && startY > 95) {
            doc.addPage();
            doc.y = 82;
            return this.drawInfoBox(doc, title, items, fontR, fontB);
        }

        // Box background & frame
        doc.roundedRect(boxX, startY, boxW, boxH, 4).fillAndStroke(COLORS.bgLight, COLORS.border);

        // Title bar inside box
        doc.roundedRect(boxX, startY, boxW, headerH, 4).fill(COLORS.primaryLight);
        doc.rect(boxX, startY + headerH - 4, boxW, 4).fill(COLORS.primaryLight);
        doc.moveTo(boxX, startY + headerH).lineTo(boxX + boxW, startY + headerH).lineWidth(0.6).strokeColor(COLORS.border).stroke();
        doc.font(fontB).fontSize(10).fillColor(COLORS.primary);
        doc.text(title, boxX + 12, startY + 7, { width: boxW - 24, lineBreak: false });

        // Items (Arial 10pt)
        let y = startY + headerH + 6;
        items.forEach((item, idx) => {
            const rH = rowHeights[idx];
            if (idx > 0) {
                doc.moveTo(boxX + 8, y - 4).lineTo(boxX + boxW - 8, y - 4).lineWidth(0.3).strokeColor(COLORS.borderLight).stroke();
            }
            doc.font(fontB).fontSize(10).fillColor(COLORS.textSecondary);
            doc.text(item.label + ':', boxX + 12, y, { width: labelW });
            doc.font(fontR).fontSize(10).fillColor(COLORS.text);
            doc.text(String(item.value || '-'), boxX + 152, y, { width: valueW, lineGap: 2, align: 'justify' });
            y += rH;
        });

        doc.y = startY + boxH + 10;
    }

    // ============================================================
    // RISK BADGE Helper
    // ============================================================

    private drawRiskBadge(doc: any, risk: string, x: number, y: number, fontB: string) {
        const color = this.getRiskColor(risk);
        const label = risk || '-';
        const badgeW = Math.max(doc.widthOfString(label) + 14, 50);

        doc.roundedRect(x, y - 2, badgeW, 14, 3).fill(color);
        doc.font(fontB).fontSize(7).fillColor(COLORS.white);
        doc.text(label, x + 4, y, { width: badgeW - 8, align: 'center' });
    }

    // ============================================================
    // RISK BAR CHART — Horizontal Risk Distribution
    // ============================================================

    private drawRiskBarChart(
        doc: any,
        riskDist: { kritik: number; yuksek: number; orta: number; dusuk: number },
        total: number,
        fontR: string, fontB: string
    ) {
        const W = doc.page.width;
        const chartX = 60;
        const chartW = W - 120;
        const barH = 18;
        const gap = 8;
        let y = doc.y + 5;

        // Check page overflow
        if (y + 140 > doc.page.height - 60) {
            doc.addPage();
            y = 82;
        }

        // Title
        doc.font(fontB).fontSize(10).fillColor(COLORS.primary);
        doc.text('Risk Seviyesi Dağılımı', chartX, y, { width: chartW });
        y += 20;

        const risks = [
            { label: 'Kritik', count: riskDist.kritik, color: COLORS.riskKritik },
            { label: 'Yüksek', count: riskDist.yuksek, color: COLORS.riskYuksek },
            { label: 'Orta', count: riskDist.orta, color: COLORS.riskOrta },
            { label: 'Düşük', count: riskDist.dusuk, color: COLORS.riskDusuk },
        ];

        const labelWidth = 55;
        const valueWidth = 50;
        const maxBarW = chartW - labelWidth - valueWidth - 10;

        risks.forEach(risk => {
            const pct = total > 0 ? (risk.count / total) : 0;
            const barW = Math.max(pct * maxBarW, risk.count > 0 ? 4 : 0);

            // Label
            doc.font(fontB).fontSize(8).fillColor(COLORS.text);
            doc.text(risk.label, chartX, y + 3, { width: labelWidth });

            // Background bar (gray track)
            doc.roundedRect(chartX + labelWidth, y, maxBarW, barH, 3).fill('#f1f5f9');

            // Value bar
            if (barW > 0) {
                doc.roundedRect(chartX + labelWidth, y, barW, barH, 3).fill(risk.color);
            }

            // Count + percentage text
            const pctStr = total > 0 ? `%${(pct * 100).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}` : '%0';
            doc.font(fontR).fontSize(8).fillColor(COLORS.textSecondary);
            doc.text(`${risk.count} (${pctStr})`, chartX + labelWidth + maxBarW + 5, y + 3, { width: valueWidth });

            y += barH + gap;
        });

        doc.y = y + 5;
    }

    // ============================================================
    // KPI STAT CARDS — Dashboard-style visual cards
    // ============================================================

    private drawStatCards(doc: any, cards: { label: string; value: string; color: string; subtext?: string }[], fontR: string, fontB: string) {
        const W = doc.page.width;
        const cardW = (W - 120 - 30) / 3; // 3 cards per row with gaps
        const cardH = 65;
        const startX = 60;
        let y = doc.y + 10;

        // Check page overflow
        const totalRows = Math.ceil(cards.length / 3);
        if (y + totalRows * (cardH + 12) > doc.page.height - 60) {
            doc.addPage();
            y = 82;
        }

        cards.forEach((card, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            const x = startX + col * (cardW + 15);
            const cy = y + row * (cardH + 12);

            // Card shadow (subtle)
            doc.save(); doc.fillColor('#000000', 0.05); doc.roundedRect(x + 2, cy + 2, cardW, cardH, 6).fill(); doc.restore();
            // Card background
            doc.roundedRect(x, cy, cardW, cardH, 6).fillAndStroke(COLORS.white, '#e2e8f0');
            // Color accent bar at top
            doc.roundedRect(x, cy, cardW, 4, 6).fill(card.color);
            doc.rect(x, cy + 3, cardW, 3).fill(card.color); // mask bottom radius

            // Value (large number)
            doc.font(fontB).fontSize(22).fillColor(card.color);
            doc.text(card.value, x + 12, cy + 14, { width: cardW - 24 });

            // Label
            doc.font(fontR).fontSize(8).fillColor(COLORS.textSecondary);
            doc.text(card.label, x + 12, cy + 40, { width: cardW - 24 });

            // Subtext
            if (card.subtext) {
                doc.font(fontR).fontSize(7).fillColor(COLORS.textMuted);
                doc.text(card.subtext, x + 12, cy + 52, { width: cardW - 24 });
            }
        });

        doc.y = y + Math.ceil(cards.length / 3) * (cardH + 12) + 5;
    }

    // ============================================================
    // DONUT CHART — Status/Category distribution
    // ============================================================

    private drawDonutChart(
        doc: any,
        data: { label: string; value: number; color: string }[],
        title: string,
        fontR: string, fontB: string
    ) {
        const W = doc.page.width;
        const total = data.reduce((sum, d) => sum + d.value, 0);
        if (total === 0) return;

        let y = doc.y + 10;
        if (y + 160 > doc.page.height - 60) {
            doc.addPage();
            y = 82;
        }

        // Title
        doc.font(fontB).fontSize(10).fillColor(COLORS.primary);
        doc.text(title, 60, y, { width: W - 120 });
        y += 20;

        const cx = 160; // Center of donut
        const cy2 = y + 60;
        const outerR = 55;
        const innerR = 30;

        // Draw donut segments
        let startAngle = -Math.PI / 2; // Start from top
        data.forEach(segment => {
            if (segment.value === 0) return;
            const sliceAngle = (segment.value / total) * 2 * Math.PI;
            const endAngle = startAngle + sliceAngle;

            // Draw arc segment using small line segments
            doc.save();
            doc.path(this.donutArcPath(cx, cy2, outerR, innerR, startAngle, endAngle));
            doc.fill(segment.color);
            doc.restore();

            startAngle = endAngle;
        });

        // Inner circle (white donut hole)
        doc.circle(cx, cy2, innerR).fill(COLORS.white);

        // Center text
        doc.font(fontB).fontSize(16).fillColor(COLORS.primary);
        doc.text(String(total), cx - 20, cy2 - 12, { width: 40, align: 'center' });
        doc.font(fontR).fontSize(7).fillColor(COLORS.textMuted);
        doc.text('Toplam', cx - 20, cy2 + 6, { width: 40, align: 'center' });

        // Legend (right side)
        let legendY = y + 10;
        const legendX = 240;
        data.forEach(item => {
            if (item.value === 0) return;
            // Color dot
            doc.circle(legendX, legendY + 5, 4).fill(item.color);
            // Label
            doc.font(fontR).fontSize(9).fillColor(COLORS.text);
            doc.text(item.label, legendX + 12, legendY, { width: 120 });
            // Value + percentage
            const pct = total > 0 ? `%${((item.value / total) * 100).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}` : '%0';
            doc.font(fontB).fontSize(9).fillColor(COLORS.textSecondary);
            doc.text(`${item.value} (${pct})`, legendX + 140, legendY, { width: 100 });
            legendY += 18;
        });

        doc.y = Math.max(cy2 + outerR + 15, legendY + 10);
    }

    /** Helper to create donut arc path */
    private donutArcPath(cx: number, cy: number, outerR: number, innerR: number, startAngle: number, endAngle: number): string {
        const outerStartX = cx + outerR * Math.cos(startAngle);
        const outerStartY = cy + outerR * Math.sin(startAngle);
        const outerEndX = cx + outerR * Math.cos(endAngle);
        const outerEndY = cy + outerR * Math.sin(endAngle);
        const innerStartX = cx + innerR * Math.cos(endAngle);
        const innerStartY = cy + innerR * Math.sin(endAngle);
        const innerEndX = cx + innerR * Math.cos(startAngle);
        const innerEndY = cy + innerR * Math.sin(startAngle);

        const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

        return `M ${outerStartX} ${outerStartY} ` +
            `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEndX} ${outerEndY} ` +
            `L ${innerStartX} ${innerStartY} ` +
            `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerEndX} ${innerEndY} Z`;
    }

    // ============================================================
    // SIMPLE TABLE Helper
    // ============================================================

    private drawSimpleTable(doc: any, headers: string[], rows: string[][], colWidths: number[], fontR: string, fontB: string) {
        const tableX = 60;
        const totalTableW = colWidths.reduce((s, w) => s + w, 0);
        const headerH = 26;
        let y = doc.y + 10;

        const drawHeader = (topY: number) => {
            doc.rect(tableX, topY, totalTableW, headerH).fill(COLORS.primary);
            let hx = tableX;
            headers.forEach((header, i) => {
                if (i > 0) {
                    doc.save(); doc.moveTo(hx, topY).lineTo(hx, topY + headerH).lineWidth(0.4).strokeColor('#ffffff', 0.35).stroke(); doc.restore();
                }
                doc.font(fontB).fontSize(10).fillColor(COLORS.white);
                doc.text(header, hx + 6, topY + 7, { width: colWidths[i] - 12, lineBreak: false });
                hx += colWidths[i];
            });
            return topY + headerH;
        };

        // Check if header + at least one row fits on page
        if (y + headerH + 30 > doc.page.height - 65) {
            doc.addPage();
            y = 82;
        }

        let currentTableStartY = y;
        y = drawHeader(y);

        // Data rows (Arial 10pt with dynamic multi-line cell wrapping & full grid borders)
        rows.forEach((row, rowIndex) => {
            doc.font(fontR).fontSize(10);
            const cellHeights = row.map((cell, i) => {
                const txt = String(cell || '-');
                return doc.heightOfString(txt, { width: colWidths[i] - 12, lineGap: 1.5 });
            });
            const rowH = Math.max(24, Math.max(...cellHeights) + 12);

            // Page overflow check
            if (y + rowH > doc.page.height - 65) {
                doc.rect(tableX, currentTableStartY, totalTableW, y - currentTableStartY).lineWidth(0.8).strokeColor(COLORS.primary).stroke();
                doc.addPage();
                y = 82;
                currentTableStartY = y;
                y = drawHeader(y);
            }

            const bgColor = rowIndex % 2 === 0 ? COLORS.white : COLORS.bgLight;
            doc.rect(tableX, y, totalTableW, rowH).fill(bgColor);
            // Row bottom border
            doc.moveTo(tableX, y + rowH).lineTo(tableX + totalTableW, y + rowH).lineWidth(0.4).strokeColor(COLORS.border).stroke();

            let x = tableX;
            row.forEach((cell, i) => {
                if (i > 0) {
                    doc.moveTo(x, y).lineTo(x, y + rowH).lineWidth(0.4).strokeColor(COLORS.borderLight).stroke();
                }
                doc.font(fontR).fontSize(10).fillColor(COLORS.text);
                doc.text(String(cell || '-'), x + 6, y + 6, { width: colWidths[i] - 12, lineGap: 1.5 });
                x += colWidths[i];
            });
            y += rowH;
        });

        // Outer table frame border
        doc.rect(tableX, currentTableStartY, totalTableW, y - currentTableStartY).lineWidth(0.8).strokeColor(COLORS.primary).stroke();
        doc.y = y + 12;
    }

    // ============================================================
    // SIGNATURE PAGE
    // ============================================================

    private drawSignaturePage(doc: any, user: any, fontR: string, fontB: string) {
        doc.addPage();
        const W = doc.page.width;
        let y = 82;

        this.drawSectionHeader(doc, 'ONAY VE İMZA', '', fontB, y);
        y = doc.y + 20;

        doc.font(fontR).fontSize(10).fillColor(COLORS.text);
        doc.text(
            `Bu rapor, ${ORG.departmentName} tarafından hazırlanmış olup, aşağıda imzaları bulunan yetkili personel tarafından gözden geçirilmiş ve onaylanmıştır.`,
            60, y, { width: W - 120, lineGap: 4 }
        );
        y += 60;

        // Two signature columns
        const colW = (W - 160) / 2;
        const signatures = [
            { title: 'Hazırlayan', name: user?.displayName || user?.username || '................................' },
            { title: `Onaylayan (${ORG.headTitle})`, name: '................................' }
        ];

        signatures.forEach((sig, i) => {
            const sx = 60 + i * (colW + 40);

            // Box
            doc.roundedRect(sx, y, colW, 120, 4).strokeColor(COLORS.border).lineWidth(0.5).stroke();

            // Title
            doc.font(fontB).fontSize(10).fillColor(COLORS.primary);
            doc.text(sig.title, sx + 15, y + 15, { width: colW - 30, align: 'center' });

            // Name
            doc.font(fontR).fontSize(10).fillColor(COLORS.text);
            doc.text(sig.name, sx + 15, y + 45, { width: colW - 30, align: 'center' });

            // Date & signature line
            doc.font(fontR).fontSize(9).fillColor(COLORS.textMuted);
            doc.text('Tarih: ....../....../..........', sx + 15, y + 70, { width: colW - 30, align: 'center' });

            // Signature line
            doc.moveTo(sx + 30, y + 100).lineTo(sx + colW - 30, y + 100).lineWidth(0.5).strokeColor(COLORS.border).stroke();
            doc.font(fontR).fontSize(7).fillColor(COLORS.textMuted);
            doc.text('İmza', sx + 15, y + 103, { width: colW - 30, align: 'center' });
        });

        doc.y = y + 160;
    }

    // ============================================================
    // STANDARD REPORT CONTENT (Denetim Özet / Komite / YK)
    // ============================================================

    private async generateStandardContent(
        doc: any, audits: any[], fontR: string, fontB: string,
        sections: { title: string; page: number }[],
        startDate: Date, endDate: Date
    ) {
        const W = doc.page.width;
        const allFindings = audits.flatMap(a => a.findings || []);
        const riskDist = {
            kritik: allFindings.filter(f => f.risk?.toLowerCase().includes('kritik')).length,
            yuksek: allFindings.filter(f => f.risk?.toLowerCase().includes('yüksek') || f.risk?.toLowerCase().includes('yuksek')).length,
            orta: allFindings.filter(f => f.risk?.toLowerCase().includes('orta')).length,
            dusuk: allFindings.filter(f => f.risk?.toLowerCase().includes('düşük') || f.risk?.toLowerCase().includes('dusuk')).length,
        };

        // ===== SECTION 1: YÖNETİCİ ÖZETİ =====
        doc.addPage();
        sections.push({ title: 'Yönetici Özeti', page: doc.bufferedPageRange().count });
        this.drawSectionHeader(doc, '1. YÖNETİCİ ÖZETİ', '', fontB);

        doc.font(fontR).fontSize(10).fillColor(COLORS.text);
        doc.text(
            `Bu rapor, ${startDate.toLocaleDateString('tr-TR')} - ${endDate.toLocaleDateString('tr-TR')} tarihleri arasında gerçekleştirilen iç denetim faaliyetlerinin sonuçlarını özetlemektedir.`,
            60, doc.y, { width: W - 120, lineGap: 4, align: 'justify' }
        );
        doc.moveDown(0.5);
        doc.text(
            `Dönem içerisinde toplam ${audits.length} adet denetim görevi yürütülmüş, bu denetimlerde ${allFindings.length} adet bulgu tespit edilmiştir.`,
            60, doc.y, { width: W - 120, lineGap: 4, align: 'justify' }
        );
        doc.moveDown(1);

        // === PREMIUM KPI STAT CARDS ===
        const completedAudits = audits.filter(a => a.status?.toLowerCase().includes('tamaml') || a.status?.toLowerCase().includes('kapal')).length;
        const completionRate = audits.length > 0 ? Math.round((completedAudits / audits.length) * 100) : 0;

        this.drawStatCards(doc, [
            { label: 'Toplam Denetim', value: String(audits.length), color: COLORS.primary, subtext: `${completedAudits} tamamlandı` },
            { label: 'Toplam Bulgu', value: String(allFindings.length), color: COLORS.warning, subtext: `${riskDist.kritik + riskDist.yuksek} yüksek öncelikli` },
            { label: 'Tamamlanma Oranı', value: `%${completionRate}`, color: COLORS.success, subtext: `${audits.length - completedAudits} devam eden` },
            { label: 'Kritik Bulgu', value: String(riskDist.kritik), color: COLORS.riskKritik, subtext: 'Acil aksiyon gerektirir' },
            { label: 'Yüksek Risk', value: String(riskDist.yuksek), color: COLORS.riskYuksek, subtext: 'Kısa vadede çözülmeli' },
            { label: 'Orta / Düşük Risk', value: `${riskDist.orta} / ${riskDist.dusuk}`, color: COLORS.riskOrta, subtext: 'Takip edilmeli' },
        ], fontR, fontB);

        // === RISK DONUT CHART ===
        if (allFindings.length > 0) {
            doc.moveDown(0.5);
            this.drawDonutChart(doc, [
                { label: 'Kritik', value: riskDist.kritik, color: COLORS.riskKritik },
                { label: 'Yüksek', value: riskDist.yuksek, color: COLORS.riskYuksek },
                { label: 'Orta', value: riskDist.orta, color: COLORS.riskOrta },
                { label: 'Düşük', value: riskDist.dusuk, color: COLORS.riskDusuk },
            ], 'Risk Seviyesi Dağılımı', fontR, fontB);

            // === RISK BAR CHART ===
            this.drawRiskBarChart(doc, riskDist, allFindings.length, fontR, fontB);
        }

        // Risk distribution explanation
        if (riskDist.kritik > 0 || riskDist.yuksek > 0) {
            doc.moveDown(0.5);
            // Uyarı ikonu vektörel çizilir (Arial'da ⚠ glifi yoktur, boş kutu basılır)
            const warnY = doc.y;
            doc.save();
            doc.polygon([66, warnY + 11], [72, warnY + 1], [78, warnY + 11]).fill(COLORS.danger);
            doc.font(fontB).fontSize(7).fillColor(COLORS.white).text('!', 66, warnY + 3.5, { width: 12, align: 'center', lineBreak: false });
            doc.restore();
            doc.font(fontB).fontSize(10).fillColor(COLORS.danger);
            doc.text('Dikkat Gerektiren Bulgular:', 84, warnY, { width: W - 144 });
            doc.font(fontR).fontSize(10).fillColor(COLORS.text);
            if (riskDist.kritik > 0) {
                doc.text(`• ${riskDist.kritik} adet KRİTİK risk seviyesinde bulgu tespit edilmiştir. Acil aksiyon gerekmektedir.`, 70, doc.y, { width: W - 140, lineGap: 3 });
            }
            if (riskDist.yuksek > 0) {
                doc.text(`• ${riskDist.yuksek} adet YÜKSEK risk seviyesinde bulgu tespit edilmiştir. Kısa vadede düzeltici aksiyon planlanmalıdır.`, 70, doc.y, { width: W - 140, lineGap: 3 });
            }
        }

        // ===== SECTION 2: DENETİM LİSTESİ =====
        doc.addPage();
        sections.push({ title: 'Denetim Listesi', page: doc.bufferedPageRange().count });
        this.drawSectionHeader(doc, '2. DENETİM LİSTESİ', '', fontB);

        const auditHeaders = ['#', 'Denetim Kodu', 'Denetim Adı', 'Birim', 'Durum', 'Bulgu'];
        const auditColWidths = [28, 82, 155, 85, 75, 50];
        const auditRows = audits.map((a, i) => [
            String(i + 1),
            a.auditCode || '-',
            a.title || 'Başlıksız',
            a.AuditableUnit?.name || a.department || '-',
            a.status || '-',
            String(a.findings?.length || 0)
        ]);
        this.drawSimpleTable(doc, auditHeaders, auditRows, auditColWidths, fontR, fontB);

        // ===== SECTION 3: BULGU ÖZETİ =====
        if (allFindings.length > 0) {
            doc.addPage();
            sections.push({ title: 'Bulgu Özet Tablosu', page: doc.bufferedPageRange().count });
            this.drawSectionHeader(doc, '3. BULGU ÖZET TABLOSU', '', fontB);

            const findingHeaders = ['#', 'Bulgu Kodu', 'Başlık', 'Risk', 'Durum', 'Denetim'];
            const findingColWidths = [25, 75, 160, 55, 80, 80];
            const findingRows = allFindings.map((f: any, i: number) => [
                String(i + 1),
                f.code || '-',
                f.title || '-',
                f.risk || '-',
                f.status || '-',
                audits.find(a => a.id === f.auditId)?.auditCode || '-'
            ]);
            this.drawSimpleTable(doc, findingHeaders, findingRows, findingColWidths, fontR, fontB);
        }

        // ===== SECTION 4: BULGU DETAYLARI =====
        if (allFindings.length > 0) {
            doc.addPage();
            sections.push({ title: 'Bulgu Detayları', page: doc.bufferedPageRange().count });
            this.drawSectionHeader(doc, '4. BULGU DETAYLARI', '', fontB);

            for (let i = 0; i < allFindings.length; i++) {
                const finding: any = allFindings[i];
                const auditTitle = audits.find(a => a.id === finding.auditId)?.title || '-';

                // Check page overflow — each finding needs ~200px space
                if (doc.y > doc.page.height - 250) {
                    doc.addPage();
                }

                // Finding header
                const fHeaderY = doc.y + 5;
                doc.roundedRect(60, fHeaderY, W - 120, 22, 3).fill(COLORS.primaryLight);
                doc.font(fontB).fontSize(10).fillColor(COLORS.primary);
                doc.text(`Bulgu ${i + 1}: ${finding.code || '-'}`, 68, fHeaderY + 5, { width: W - 200 });

                // Risk badge
                this.drawRiskBadge(doc, finding.risk, W - 135, fHeaderY + 4, fontB);

                doc.y = fHeaderY + 30;

                // Finding info
                this.drawInfoBox(doc, finding.title || 'Başlıksız Bulgu', [
                    { label: 'Denetim', value: auditTitle },
                    { label: 'Kategori', value: finding.category || '-' },
                    { label: 'Durum', value: finding.status || '-' },
                    { label: 'Açıklama', value: finding.description || '-' },
                    { label: 'Kök Neden', value: finding.rootCause || '-' },
                    { label: 'Öneri', value: finding.recommendation || '-' },
                ], fontR, fontB);

                doc.moveDown(0.5);
            }
        }

        // ===== SECTION 5: DENETİM DETAYLARI =====
        if (audits.length > 0) {
            doc.addPage();
            sections.push({ title: 'Denetim Detayları', page: doc.bufferedPageRange().count });
            this.drawSectionHeader(doc, `${allFindings.length > 0 ? '5' : '3'}. DENETİM DETAYLARI`, '', fontB);

            for (const audit of audits) {
                if (doc.y > doc.page.height - 200) {
                    doc.addPage();
                }

                this.drawInfoBox(doc, `${audit.auditCode || '-'} — ${audit.title || 'Başlıksız'}`, [
                    { label: 'Birim', value: audit.AuditableUnit?.name || audit.department || '-' },
                    { label: 'Durum', value: audit.status || '-' },
                    { label: 'Başlangıç', value: audit.startDate || '-' },
                    { label: 'Bitiş', value: audit.endDate || '-' },
                    { label: 'Kapsam', value: audit.scope || '-' },
                    { label: 'Amaç', value: audit.objective || '-' },
                    { label: 'Bulgu Sayısı', value: `${audit.findings?.length || 0} adet` },
                ], fontR, fontB);

                doc.moveDown(0.5);
            }
        }
    }

    // ============================================================
    // ACTIVITY REPORT CONTENT  (Faaliyet Raporu)
    // ============================================================

    private async generateActivityContent(
        doc: any, startDate: Date, endDate: Date, audits: any[],
        fontR: string, fontB: string,
        sections: { title: string; page: number }[]
    ) {
        const W = doc.page.width;
        const allFindings = audits.flatMap(a => a.findings || []);

        // Fetch timesheets
        const timesheets = await this.prisma.auditTimesheet.findMany({
            where: {
                date: {
                    gte: startDate.toISOString().split('T')[0],
                    lte: endDate.toISOString().split('T')[0]
                }
            },
            include: { user: true }
        });
        const totalHours = timesheets.reduce((sum, t) => sum + Number(t.hours || 0), 0);

        // Log verileri rapor içeriği değildir, kaldırıldı.

        // ===== SECTION 1: FAALİYET ÖZETİ =====
        doc.addPage();
        sections.push({ title: 'Faaliyet Özeti', page: doc.bufferedPageRange().count });
        this.drawSectionHeader(doc, '1. FAALİYET ÖZETİ', '', fontB);

        doc.font(fontR).fontSize(10).fillColor(COLORS.text);
        doc.text(
            `${startDate.toLocaleDateString('tr-TR')} - ${endDate.toLocaleDateString('tr-TR')} dönemine ait ${ORG.departmentName} faaliyet özeti aşağıda sunulmaktadır.`,
            60, doc.y, { width: W - 120, lineGap: 4 }
        );
        doc.moveDown(1);

        this.drawStatCards(doc, [
            { label: 'Toplam Denetim', value: String(audits.length), color: COLORS.primary, subtext: 'Dönem içi denetim' },
            { label: 'Toplam Bulgu', value: String(allFindings.length), color: COLORS.warning, subtext: 'Tespit edilen bulgu' },
            { label: 'Toplam Efor', value: `${totalHours.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}s`, color: COLORS.success, subtext: 'Adam-saat efor' },
            { label: 'Personel', value: String(new Set(timesheets.map(t => t.userId)).size), color: COLORS.primary, subtext: 'Aktif müfettiş' },
            { label: 'Ortalama Bulgu', value: audits.length > 0 ? (allFindings.length / audits.length).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : '0', color: COLORS.riskOrta, subtext: 'Denetim başına bulgu' },
        ], fontR, fontB);

        // ===== SECTION 2: PERSONEL EFOR DAĞILIMI =====
        doc.addPage();
        sections.push({ title: 'Personel Efor Dağılımı', page: doc.bufferedPageRange().count });
        this.drawSectionHeader(doc, '2. PERSONEL EFOR DAĞILIMI', '', fontB);

        const userEffort: Record<string, { hours: number; count: number }> = {};
        timesheets.forEach(t => {
            if (t.user) {
                const name = t.user.displayName || t.user.username || 'Bilinmeyen';
                if (!userEffort[name]) userEffort[name] = { hours: 0, count: 0 };
                userEffort[name].hours += Number(t.hours || 0);
                userEffort[name].count += 1;
            }
        });

        const effortHeaders = ['#', 'Personel', 'Toplam Saat', 'Kayıt Sayısı', 'Oran'];
        const effortColWidths = [30, 170, 90, 85, 80];
        const effortRows = Object.entries(userEffort)
            .sort((a, b) => b[1].hours - a[1].hours)
            .map(([name, data], i) => [
                String(i + 1),
                name,
                data.hours.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
                String(data.count),
                totalHours > 0 ? '%' + ((data.hours / totalHours) * 100).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '-'
            ]);
        this.drawSimpleTable(doc, effortHeaders, effortRows, effortColWidths, fontR, fontB);

        // ===== SECTION 3: DENETİM DURUM DAĞILIMI =====
        doc.addPage();
        sections.push({ title: 'Denetim Durum Dağılımı', page: doc.bufferedPageRange().count });
        this.drawSectionHeader(doc, '3. DENETİM DURUM DAĞILIMI', '', fontB);

        const statusDist: Record<string, number> = {};
        audits.forEach(a => {
            statusDist[a.status || 'Belirsiz'] = (statusDist[a.status || 'Belirsiz'] || 0) + 1;
        });

        // Status donut chart
        const statusColors = [COLORS.primary, COLORS.success, COLORS.warning, COLORS.riskOrta, COLORS.danger, COLORS.textMuted];
        const statusDonutData = Object.entries(statusDist).map(([status, count], i) => ({
            label: status,
            value: count,
            color: statusColors[i % statusColors.length]
        }));
        this.drawDonutChart(doc, statusDonutData, 'Denetim Durum Dağılımı', fontR, fontB);

        doc.moveDown(0.5);

        const statusHeaders = ['Durum', 'Adet', 'Oran'];
        const statusColWidths = [200, 100, 155];
        const statusRows = Object.entries(statusDist).map(([status, count]) => [
            status,
            String(count),
            audits.length > 0 ? '%' + ((count / audits.length) * 100).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '-'
        ]);
        this.drawSimpleTable(doc, statusHeaders, statusRows, statusColWidths, fontR, fontB);

        // Audit list
        doc.moveDown(1);
        const auditHeaders = ['#', 'Kod', 'Denetim Adı', 'Durum', 'Bulgu'];
        const auditColWidths = [30, 80, 215, 80, 70];
        const auditRows = audits.map((a, i) => [
            String(i + 1),
            a.auditCode || '-',
            a.title || '-',
            a.status || '-',
            String(a.findings?.length || 0)
        ]);
        this.drawSimpleTable(doc, auditHeaders, auditRows, auditColWidths, fontR, fontB);

        // ===== SECTION 4: BULGU ÖZETİ =====
        if (allFindings.length > 0) {
            doc.addPage();
            sections.push({ title: 'Bulgu Özeti', page: doc.bufferedPageRange().count });
            this.drawSectionHeader(doc, '4. BULGU ÖZETİ', '', fontB);

            const riskDist = {
                kritik: allFindings.filter(f => f.risk?.toLowerCase().includes('kritik')).length,
                yuksek: allFindings.filter(f => f.risk?.toLowerCase().includes('yüksek') || f.risk?.toLowerCase().includes('yuksek')).length,
                orta: allFindings.filter(f => f.risk?.toLowerCase().includes('orta')).length,
                dusuk: allFindings.filter(f => f.risk?.toLowerCase().includes('düşük') || f.risk?.toLowerCase().includes('dusuk')).length,
            };

            this.drawRiskBarChart(doc, riskDist, allFindings.length, fontR, fontB);

            doc.moveDown(1);

            const findingHeaders = ['#', 'Kod', 'Başlık', 'Risk', 'Durum'];
            const findingColWidths = [30, 75, 220, 75, 75];
            const findingRows = allFindings.map((f: any, i: number) => [
                String(i + 1),
                f.code || '-',
                f.title || '-',
                f.risk || '-',
                f.status || '-'
            ]);
            this.drawSimpleTable(doc, findingHeaders, findingRows, findingColWidths, fontR, fontB);
        }
    }
}
