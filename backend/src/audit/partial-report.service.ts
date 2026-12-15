import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { BRAND_COLORS } from '../common/brand-colors';
import { ORG } from '../common/org-config';
import { PdfReportService } from './pdf-report.service';

export interface PartialCopyOptions {
    reportId: string;
    mode: 'TOPLU' | 'BOLUM' | 'BIRIM';
    targetUnitId?: string;
    targetUnitName?: string;
    sectionIds?: string[];
    requestedBy: string;
}

@Injectable()
export class PartialReportService {
    private readonly logger = new Logger(PartialReportService.name);

    constructor(
        private prisma: PrismaService,
        private pdfReportService: PdfReportService
    ) {}

    private parseTeamNames(teamRaw: any, fallback: string): string {
        if (!teamRaw) return fallback;
        if (typeof teamRaw === 'string') {
            const trimmed = teamRaw.trim();
            if (trimmed.startsWith('[')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        return parsed
                            .map((m: any) => typeof m === 'string' ? m : (m?.name || m?.displayName || ''))
                            .filter(Boolean)
                            .join(', ') || fallback;
                    }
                } catch {
                    return fallback;
                }
            }
            return trimmed || fallback;
        }
        return fallback;
    }

    async createPartialCopy(options: PartialCopyOptions): Promise<{ issueId: string; fileBuffer: Buffer; turevNo: string }> {
        this.logger.log(`Kısmi Nüsha üretiliyor: Rapor ${options.reportId}, Mod: ${options.mode}, Birim: ${options.targetUnitName || 'Tüm'}`);

        // 1. İlgili Denetimi Bul (id veya auditCode üzerinden)
        const audit = await this.prisma.audit.findFirst({
            where: {
                OR: [
                    { id: options.reportId },
                    { auditCode: options.reportId }
                ]
            }
        });

        const auditFindings = audit
            ? await this.prisma.finding.findMany({
                where: {
                    auditId: audit.id,
                    isDeleted: false,
                    status: { notIn: ['Taslak', 'İptal'] }
                },
                orderBy: { created_at: 'asc' }
            })
            : [];

        if (audit?.isConfidential && options.mode === 'BIRIM') {
            throw new BadRequestException('Gizli (confidential) denetimlerden birim bazlı kısmi rapor üretilemez.');
        }

        const headOfAudit = await this.prisma.user.findFirst({
            where: {
                title: { contains: 'Başkan' }
            },
            select: { displayName: true, title: true }
        });

        // 2. Ana Rapor Bölümleri ve Bulgular
        let sections = await this.prisma.reportSection.findMany({
            where: { reportId: options.reportId },
            orderBy: { sira: 'asc' }
        });

        let findings = await this.prisma.reportFinding.findMany({
            where: { reportId: options.reportId }
        });

        const baseReportCode = audit?.auditCode || options.reportId || 'İS.1.2026';
        const unitSuffix = options.targetUnitName ? options.targetUnitName.substring(0, 3).toLocaleUpperCase('tr-TR') : 'TÜM';
        const turevNo = options.mode === 'TOPLU' ? baseReportCode : `${baseReportCode}/${options.mode === 'BIRIM' ? unitSuffix : 'KISMİ'}`;

        // Eğer ReportSection tablosunda kayıt yoksa Audit verisinden standart bölümleri oluştur
        if (sections.length === 0 && audit) {
            sections = [
                {
                    id: 'sec-1',
                    reportId: audit.id,
                    sira: 1,
                    numara: '1.',
                    baslik: 'Denetimin Amacı ve Kapsamı',
                    icerik: audit.objective || audit.scope || `${audit.title} kapsamında yürütülen inceleme ve kontrollerin değerlendirilmesi.`,
                    kismiCiktidaYerAlir: true,
                    hedefBirimIds: null
                },
                {
                    id: 'sec-2',
                    reportId: audit.id,
                    sira: 2,
                    numara: '2.',
                    baslik: 'Uygulanan Denetim Metodolojisi',
                    icerik: audit.methodology || 'İç denetim metodolojisi, süreç analizleri, örnekleme testleri ve belge incelemeleri uygulanmıştır.',
                    kismiCiktidaYerAlir: true,
                    hedefBirimIds: null
                },
                {
                    id: 'sec-3',
                    reportId: audit.id,
                    sira: 3,
                    numara: '3.',
                    baslik: 'Genel Değerlendirme ve Sonuç',
                    icerik: (audit as any).conclusion || 'Denetim çalışmaları sonucunda tespit edilen hususlar ve aksiyon planları aşağıda sunulmuştur.',
                    kismiCiktidaYerAlir: options.mode === 'TOPLU',
                    hedefBirimIds: null
                }
            ] as any[];
        }

        // Eğer ReportFinding tablosunda kayıt yoksa Audit.findings üzerinden dönüştür
        if (findings.length === 0 && audit && auditFindings.length > 0) {
            findings = auditFindings.map((f, idx) => ({
                id: f.id,
                reportId: audit.id,
                bulguNo: f.code || `B-${idx + 1}`,
                onemDuzeyi: f.risk || 'Orta',
                tespit: `${f.title}\n${f.description || ''}`,
                oneri: f.recommendation || f.actionPlan || '',
                hedefBirimId: (f as any).department || audit.department || null
            })) as any[];
        }

        // 3. Filtreleme Mantığı (Kısmi Rapor Tebliği İzolasyonu)
        let filteredSections = sections;
        if (options.mode === 'BOLUM' && options.sectionIds?.length) {
            filteredSections = sections.filter(s => options.sectionIds?.includes(s.id) || s.kismiCiktidaYerAlir);
        } else if (options.mode === 'BIRIM' && (options.targetUnitId || options.targetUnitName)) {
            filteredSections = sections.filter(s => {
                if (s.kismiCiktidaYerAlir) return true;
                if (!s.hedefBirimIds) return false;
                return (options.targetUnitId && s.hedefBirimIds.includes(options.targetUnitId)) ||
                    (options.targetUnitName && s.hedefBirimIds.includes(options.targetUnitName));
            });
        }

        let filteredFindings = findings;
        if (options.mode === 'BIRIM' && (options.targetUnitId || options.targetUnitName)) {
            const expectedName = (options.targetUnitName || '').toLocaleLowerCase('tr-TR').trim();
            filteredFindings = findings.filter(f => {
                const target = (f.hedefBirimId || '').toLocaleLowerCase('tr-TR').trim();
                const matchId = Boolean(options.targetUnitId && f.hedefBirimId === options.targetUnitId);
                const matchName = Boolean(expectedName && target === expectedName);
                return matchId || matchName;
            });
        }

        const signatories = {
            preparerName: this.parseTeamNames(audit?.team, options.requestedBy || 'Müfettiş'),
            preparerTitle: 'Müfettiş',
            supervisorName: audit?.supervisor || 'Gözetim Sorumlusu',
            supervisorTitle: 'Gözetim Sorumlusu',
            headName: headOfAudit?.displayName || 'Teftiş Kurulu Başkanı',
            headTitle: headOfAudit?.title || ORG.headTitle
        };

        // 4. PDF Üretimi (Arial 10pt + Kurumsal Çerçeve + Tablo Düzeni)
        const pdfBuffer = await this.buildPdfDocument(options, turevNo, baseReportCode, filteredSections, filteredFindings, signatories);

        // 5. ReportIssue Loglama
        const issue = await this.prisma.reportIssue.create({
            data: {
                reportId: options.reportId,
                tur: options.mode,
                hedefBirimId: options.targetUnitId || options.targetUnitName || null,
                sectionIds: JSON.stringify(filteredSections.map(s => s.id)),
                turevNo: turevNo,
                olusturanId: options.requestedBy,
            }
        });

        return {
            issueId: issue.id,
            fileBuffer: pdfBuffer,
            turevNo: turevNo,
        };
    }

    private async buildPdfDocument(
        options: PartialCopyOptions,
        turevNo: string,
        baseReportCode: string,
        sections: any[],
        findings: any[],
        signatories: {
            preparerName: string;
            preparerTitle: string;
            supervisorName: string;
            supervisorTitle: string;
            headName: string;
            headTitle: string;
        }
    ): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            const doc = this.pdfReportService.createDocument({
                margins: { top: 74, bottom: 60, left: 60, right: 60 }
            });
            const buffers: Buffer[] = [];

            doc.on('data', (chunk: Buffer) => buffers.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(buffers)));
            doc.on('error', (err: any) => reject(err));

            const W = doc.page.width;
            const contentW = W - 120;

            // Üst boşluk (Header bandının altına hizalama)
            doc.y = 74;

            // Kurumsal Logo
            const logoPath = this.pdfReportService.getLogoPath();
            if (logoPath) {
                try {
                    const logoW = 110;
                    const logoH = 45;
                    doc.image(logoPath, (W - logoW) / 2, doc.y, { fit: [logoW, logoH], align: 'center', valign: 'center' });
                    doc.y += logoH + 12;
                } catch { /* logo render hatası kritik değil */ }
            }

            // BAŞLIK BLOĞU
            doc.fillColor(BRAND_COLORS.primary).fontSize(14).font('Bold');
            doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), 60, doc.y, { align: 'center', width: contentW });
            doc.moveDown(0.2);
            doc.fontSize(11).fillColor(BRAND_COLORS.textSecondary).text(ORG.departmentName.toLocaleUpperCase('tr-TR'), 60, doc.y, { align: 'center', width: contentW });
            doc.moveDown(0.5);

            doc.fontSize(16).fillColor(BRAND_COLORS.primaryDark).text('DENETİM VE İNCELEME RAPORU', 60, doc.y, { align: 'center', width: contentW });
            if (options.mode !== 'TOPLU') {
                doc.moveDown(0.3);
                doc.fontSize(10.5).fillColor(BRAND_COLORS.gold).text(`[ KISMİ RAPOR TEBLİĞ NÜSHASI — ${options.targetUnitName || options.mode} ]`, 60, doc.y, { align: 'center', width: contentW });
            }

            doc.moveDown(1);

            // Çerçeveli Künye Kutusu (Arial 10pt)
            const metaY = doc.y;
            const metaH = 68;
            doc.roundedRect(60, metaY, contentW, metaH, 4).fillAndStroke(BRAND_COLORS.bgLight, BRAND_COLORS.border);
            doc.font('Bold').fontSize(10).fillColor(BRAND_COLORS.textSecondary);
            doc.text('Rapor Nüsha No:', 74, metaY + 10);
            doc.text('Ana Rapor Referansı:', 74, metaY + 28);
            doc.text('Tebliğ Tarihi:', 74, metaY + 46);

            doc.font('Regular').fontSize(10).fillColor(BRAND_COLORS.text);
            doc.text(turevNo, 200, metaY + 10);
            doc.text(baseReportCode, 200, metaY + 28);
            doc.text(new Date().toLocaleDateString('tr-TR'), 200, metaY + 46);

            doc.y = metaY + metaH + 18;

            // GÖVDE (BÖLÜMLER — Arial 10pt)
            sections.forEach((sec) => {
                if (doc.y > doc.page.height - 130) {
                    doc.addPage();
                    doc.y = 68;
                }
                doc.rect(60, doc.y, 3.5, 16).fill(BRAND_COLORS.primary);
                doc.font('Bold').fontSize(12).fillColor(BRAND_COLORS.primary);
                doc.text(`${sec.numara} ${sec.baslik.toLocaleUpperCase('tr-TR')}`, 70, doc.y + 1, { width: contentW - 10 });
                doc.moveDown(0.4);
                doc.font('Regular').fontSize(10).fillColor(BRAND_COLORS.text);
                doc.text(sec.icerik || '-', 60, doc.y, { width: contentW, lineGap: 2.5, align: 'justify' });
                doc.moveDown(1);
            });

            // BULGULAR (ÇERÇEVELİ KARTLAR — Arial 10pt)
            if (findings.length > 0) {
                if (doc.y > doc.page.height - 160) {
                    doc.addPage();
                    doc.y = 68;
                }
                doc.rect(60, doc.y, 3.5, 16).fill(BRAND_COLORS.primary);
                doc.font('Bold').fontSize(12).fillColor(BRAND_COLORS.primary);
                doc.text('TESPİT VE BULGULAR', 70, doc.y + 1, { width: contentW - 10 });
                doc.moveDown(0.6);

                findings.forEach((f) => {
                    doc.font('Regular').fontSize(10);
                    const tespitH = doc.heightOfString(`Tespit: ${f.tespit || '-'}`, { width: contentW - 24, lineGap: 2 });
                    const oneriH = f.oneri ? doc.heightOfString(`Öneri / Aksiyon: ${f.oneri}`, { width: contentW - 24, lineGap: 2 }) : 0;
                    const cardH = 28 + tespitH + (oneriH ? oneriH + 8 : 0) + 14;

                    if (doc.y + cardH > doc.page.height - 80) {
                        doc.addPage();
                        doc.y = 68;
                    }

                    const cardY = doc.y;
                    doc.roundedRect(60, cardY, contentW, cardH, 4).fillAndStroke(BRAND_COLORS.white, BRAND_COLORS.border);
                    doc.roundedRect(60, cardY, contentW, 24, 4).fill(BRAND_COLORS.primaryLight);
                    doc.rect(60, cardY + 20, contentW, 4).fill(BRAND_COLORS.primaryLight);

                    doc.font('Bold').fontSize(10).fillColor(BRAND_COLORS.primaryDark);
                    doc.text(`Bulgu Kodu: ${f.bulguNo}  |  Önem Düzeyi: ${f.onemDuzeyi}`, 72, cardY + 6, { width: contentW - 24 });

                    let innerY = cardY + 30;
                    doc.font('Regular').fontSize(10).fillColor(BRAND_COLORS.text);
                    doc.text(`Tespit: ${f.tespit || '-'}`, 72, innerY, { width: contentW - 24, lineGap: 2, align: 'justify' });
                    innerY += tespitH + 6;

                    if (f.oneri) {
                        doc.font('Bold').fontSize(10).fillColor(BRAND_COLORS.primary);
                        doc.text(`Öneri / Aksiyon: `, 72, innerY, { continued: true });
                        doc.font('Regular').fillColor(BRAND_COLORS.text).text(f.oneri, { width: contentW - 24, lineGap: 2, align: 'justify' });
                    }

                    doc.y = cardY + cardH + 10;
                });
            }

            // İMZA BLOĞU (Çerçeveli 3 Sütunlu Tablo)
            if (doc.y > doc.page.height - 150) {
                doc.addPage();
                doc.y = 68;
            }
            doc.moveDown(1.2);
            const sigY = doc.y;
            const colW = (contentW - 20) / 3;
            const cols = [
                { role: 'HAZIRLAYAN', name: signatories.preparerName, title: signatories.preparerTitle },
                { role: 'GÖZETİM SORUMLUSU', name: signatories.supervisorName, title: signatories.supervisorTitle },
                { role: 'ONAYLAYAN', name: signatories.headName, title: signatories.headTitle },
            ];

            cols.forEach((c, idx) => {
                const cx = 60 + idx * (colW + 10);
                doc.roundedRect(cx, sigY, colW, 74, 4).fillAndStroke(BRAND_COLORS.bgLight, BRAND_COLORS.border);
                doc.font('Bold').fontSize(9).fillColor(BRAND_COLORS.primary).text(c.role, cx + 8, sigY + 10, { width: colW - 16, align: 'center' });
                doc.font('Bold').fontSize(10).fillColor(BRAND_COLORS.text).text(c.name, cx + 8, sigY + 28, { width: colW - 16, align: 'center' });
                doc.font('Regular').fontSize(9).fillColor(BRAND_COLORS.textSecondary).text(c.title, cx + 8, sigY + 46, { width: colW - 16, align: 'center' });
            });

            // Tüm sayfalara kurumsal dış çerçeve, üst bant ve alt bilgi uygula
            this.pdfReportService.addHeaderAndFooter(doc, `Kısmi Rapor Nüshası (${turevNo})`, true, false);

            doc.end();
        });
    }
}
