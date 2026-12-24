import { DENETIM } from './denetim-durumu';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDate } from './audit-utils';
import {
    PDF_COLORS,
    applyPdfTemplate,
    drawPdfSectionHeader,
    drawPdfCoverPage,
    PDF_CONTENT_START_Y,
    PDF_SAFE_BOTTOM,
    sanitizePdfText,
    registerCorporateArialFont,
} from './pdf-theme';

/** Denetim sayfasından indirilen belge, denetimin aşamasına göre değişir. */
export const denetimBelgesiAdi = (durum: string): string => {
    if (durum === DENETIM.TASLAK || durum === DENETIM.PLANLANDI) return 'Denetim Bildirimi';
    return durum === DENETIM.SAHADA || durum === DENETIM.INCELEMEDE ? 'Denetim Çalışma Planı' : 'Denetim Raporu';
};

export const exportAuditToPdf = async (auditData: any, findings: any[]) => {
    try {
        const doc = new jsPDF('p', 'pt', 'a4');
        const font = await registerCorporateArialFont(doc);
        const H = doc.internal.pageSize.getHeight();
        const marginX = 36;

        const reportTitle = denetimBelgesiAdi(auditData.status);

        // === PAGE 1: COVER (MERKEZİ SADE KURUMSAL KAPAK) ===
        drawPdfCoverPage(doc, {
            reportTitle,
            subtitle: auditData.title || '-',
            reportCode: auditData.auditCode || null,
            metaItems: [
                ['Denetim Kodu', auditData.auditCode || '-'],
                ['Birim / Kapsam', auditData.department || auditData.unit?.name || '-'],
                ['Durum', auditData.status || '-'],
                ['Rapor Tarihi', formatDate(auditData.createdAt || new Date().toISOString())],
            ],
        });

        let y = PDF_CONTENT_START_Y;

        // === PAGE 2: DENETİM DETAYLARI (Arial 10pt Çerçeveli Tablo) ===
        doc.addPage();
        y = PDF_CONTENT_START_Y;
        y = drawPdfSectionHeader(doc, '1. DENETİM KAPSAM VE METODOLOJİ BİLGİLERİ', y);

        autoTable(doc, {
            startY: y,
            margin: { left: marginX, right: marginX },
            head: [[sanitizePdfText('Alan'), sanitizePdfText('Detay / Açıklama')]],
            body: [
                [sanitizePdfText('Denetim Amacı'), sanitizePdfText(auditData.objective || 'Belirtilmemiş')],
                [sanitizePdfText('Denetim Kapsamı'), sanitizePdfText(auditData.scope || 'Belirtilmemiş')],
                [sanitizePdfText('Uygulanan Metodoloji'), sanitizePdfText(auditData.methodology || 'Belirtilmemiş')],
                [sanitizePdfText('Dayanak / Kriterler'), sanitizePdfText(auditData.criteria || 'Belirtilmemiş')],
            ],
            theme: 'grid',
            headStyles: {
                font,
                fillColor: PDF_COLORS.primary,
                textColor: PDF_COLORS.white,
                fontStyle: 'bold',
                fontSize: 10,
            },
            styles: {
                font,
                fontSize: 10,
                cellPadding: 7,
                lineColor: PDF_COLORS.border,
                lineWidth: 0.5,
                textColor: PDF_COLORS.text,
            },
            columnStyles: {
                0: { fontStyle: 'bold', cellWidth: 140, fillColor: PDF_COLORS.bgLight, textColor: PDF_COLORS.textSecondary },
            },
        });

        y = (doc as any).lastAutoTable.finalY + 24;

        // === FINDINGS SECTION (Arial 10pt Çerçeveli Tablo) ===
        if (findings && findings.length > 0) {
            if (y > H - PDF_SAFE_BOTTOM - 90) {
                doc.addPage();
                y = PDF_CONTENT_START_Y;
            }
            y = drawPdfSectionHeader(doc, `2. TESPİT VE BULGULAR ÖZETİ (${findings.length} Adet)`, y);

            autoTable(doc, {
                startY: y,
                margin: { left: marginX, right: marginX, bottom: PDF_SAFE_BOTTOM },
                head: [[
                    sanitizePdfText('Kod'),
                    sanitizePdfText('Bulgu Başlığı'),
                    sanitizePdfText('Risk'),
                    sanitizePdfText('Durum'),
                    sanitizePdfText('Tarih')
                ]],
                body: findings.map(f => [
                    sanitizePdfText(f.findingCode || f.code || '-'),
                    sanitizePdfText(f.title || '-'),
                    sanitizePdfText(f.riskLevel || f.risk || '-'),
                    sanitizePdfText(f.status || '-'),
                    sanitizePdfText(formatDate(f.createdAt))
                ]),
                theme: 'grid',
                headStyles: {
                    font,
                    fillColor: PDF_COLORS.primary,
                    textColor: PDF_COLORS.white,
                    fontStyle: 'bold',
                    fontSize: 10,
                },
                styles: {
                    font,
                    fontSize: 10,
                    cellPadding: 6,
                    lineColor: PDF_COLORS.border,
                    lineWidth: 0.5,
                    textColor: PDF_COLORS.text,
                },
                columnStyles: {
                    0: { fontStyle: 'bold', cellWidth: 75 },
                    2: { cellWidth: 65 },
                    3: { cellWidth: 85 },
                    4: { cellWidth: 70 },
                },
                alternateRowStyles: { fillColor: PDF_COLORS.bgLight },
            });
        } else {
            y += 15;
            doc.setFont(font, 'normal');
            doc.setFontSize(10);
            doc.setTextColor(...PDF_COLORS.textMuted);
            doc.text(sanitizePdfText('Bu denetime ait kayıtlı bulgu bulunmamaktadır.'), marginX, y);
        }

        // Tüm sayfalara kurumsal dış çerçeve + header + footer uygula (1. sayfa kapak)
        applyPdfTemplate(doc, reportTitle, true);

        doc.save(`${auditData.auditCode || 'Denetim'} - ${reportTitle}.pdf`);
        return true;
    } catch (error) {
        console.error('PDF oluşturma hatası:', error);
        return false;
    }
};

export const exportFindingToPdf = async (finding: any) => {
    try {
        const doc = new jsPDF('p', 'pt', 'a4');
        const font = await registerCorporateArialFont(doc);
        const marginX = 36;
        const reportTitle = 'Bulgu Detay Raporu';
        let y = PDF_CONTENT_START_Y;

        // Section header
        y = drawPdfSectionHeader(doc, '1. BULGU KÜNYE BİLGİLERİ', y);

        // Info table (Arial 10pt, Framed Grid)
        autoTable(doc, {
            startY: y,
            margin: { left: marginX, right: marginX },
            head: [[sanitizePdfText('Alan'), sanitizePdfText('Değer')]],
            body: [
                [sanitizePdfText('Bulgu Kodu'), sanitizePdfText(finding.findingCode || finding.code || '-')],
                [sanitizePdfText('Bulgu Başlığı'), sanitizePdfText(finding.title || '-')],
                [sanitizePdfText('İlgili Denetim'), sanitizePdfText(finding.auditName || finding.auditTitle || '-')],
                [sanitizePdfText('Risk Seviyesi'), sanitizePdfText(finding.riskLevel || finding.risk || '-')],
                [sanitizePdfText('Durum'), sanitizePdfText(finding.status || '-')],
                [sanitizePdfText('Sorumlu Birim'), sanitizePdfText(finding.department || finding.unitName || '-')],
                [sanitizePdfText('Dayanak / Kriter'), sanitizePdfText(finding.criteria || '-')],
                [sanitizePdfText('Oluşturulma Tarihi'), sanitizePdfText(formatDate(finding.createdAt))],
                [sanitizePdfText('Kapatılma Tarihi'), sanitizePdfText(finding.closedAt ? formatDate(finding.closedAt) : '-')],
            ],
            theme: 'grid',
            headStyles: {
                font,
                fillColor: PDF_COLORS.primary,
                textColor: PDF_COLORS.white,
                fontStyle: 'bold',
                fontSize: 10,
            },
            styles: {
                font,
                fontSize: 10,
                cellPadding: 6,
                lineColor: PDF_COLORS.border,
                lineWidth: 0.5,
                textColor: PDF_COLORS.text,
            },
            columnStyles: {
                0: { fontStyle: 'bold', cellWidth: 140, fillColor: PDF_COLORS.bgLight, textColor: PDF_COLORS.textSecondary },
            },
        });

        y = (doc as any).lastAutoTable.finalY + 22;

        // Description & Recommendation Table (Framed Arial 10pt)
        if (y > doc.internal.pageSize.getHeight() - PDF_SAFE_BOTTOM - 100) {
            doc.addPage();
            y = PDF_CONTENT_START_Y;
        }
        y = drawPdfSectionHeader(doc, '2. TESPİT, KÖK NEDEN VE ÖNERİ DETAYLARI', y);

        const detailRows: string[][] = [
            [sanitizePdfText('Mevcut Durum / Tespit'), sanitizePdfText(finding.description || 'Açıklama belirtilmemiş.')],
        ];
        if (finding.rootCause) {
            detailRows.push([sanitizePdfText('Kök Neden Analizi'), sanitizePdfText(finding.rootCause)]);
        }
        if (finding.effect) {
            detailRows.push([sanitizePdfText('Etki'), sanitizePdfText(finding.effect)]);
        }
        if (finding.recommendation) {
            detailRows.push([sanitizePdfText('Müfettiş Önerisi'), sanitizePdfText(finding.recommendation)]);
        }
        if (finding.actionPlan) {
            detailRows.push([sanitizePdfText('Aksiyon Planı'), sanitizePdfText(finding.actionPlan)]);
        }

        autoTable(doc, {
            startY: y,
            margin: { left: marginX, right: marginX, bottom: PDF_SAFE_BOTTOM },
            head: [[sanitizePdfText('Bölüm'), sanitizePdfText('Açıklama')]],
            body: detailRows,
            theme: 'grid',
            headStyles: {
                font,
                fillColor: PDF_COLORS.primary,
                textColor: PDF_COLORS.white,
                fontStyle: 'bold',
                fontSize: 10,
            },
            styles: {
                font,
                fontSize: 10,
                cellPadding: 7,
                lineColor: PDF_COLORS.border,
                lineWidth: 0.5,
                textColor: PDF_COLORS.text,
            },
            columnStyles: {
                0: { fontStyle: 'bold', cellWidth: 140, fillColor: PDF_COLORS.bgLight, textColor: PDF_COLORS.textSecondary },
            },
        });

        applyPdfTemplate(doc, reportTitle, false);

        doc.save(`${finding.findingCode || finding.code || 'Bulgu'} - Bulgu Detay Raporu.pdf`);
        return true;
    } catch (error) {
        console.error('PDF oluşturma hatası:', error);
        return false;
    }
};

/**
 * İç Kontrol, Yaptırım ve Uyum modüllerindeki raporların kurumsal (Arial 10pt, çerçeveli, tablolu) PDF çıktısını üretir.
 */
export const exportCorporateSummaryReportToPdf = async (report: {
    code: string;
    title: string;
    unit?: string;
    date?: string;
    status?: string;
    author?: string;
    summary?: string;
    moduleName?: string;
    departmentName?: string;
    subDepartmentName?: string;
}) => {
    try {
        const doc = new jsPDF('p', 'pt', 'a4');
        const font = await registerCorporateArialFont(doc);
        const marginX = 36;
        const headerTitle = report.moduleName || 'Kurumsal Değerlendirme Raporu';
        const resolvedDepartment = report.departmentName || report.unit || 'İç Sistemler Platformu';
        let y = PDF_CONTENT_START_Y;

        y = drawPdfSectionHeader(doc, '1. RAPOR KÜNYE BİLGİLERİ', y);

        autoTable(doc, {
            startY: y,
            margin: { left: marginX, right: marginX },
            head: [[sanitizePdfText('Alan'), sanitizePdfText('Bilgi')]],
            body: [
                [sanitizePdfText('Rapor Kodu'), sanitizePdfText(report.code || '-')],
                [sanitizePdfText('Rapor Başlığı'), sanitizePdfText(report.title || '-')],
                [sanitizePdfText('İlgili Birim / Kapsam'), sanitizePdfText(report.unit || resolvedDepartment)],
                [sanitizePdfText('Hazırlayan'), sanitizePdfText(report.author || 'İç Sistemler Uzmanı')],
                [sanitizePdfText('Rapor Tarihi'), sanitizePdfText(report.date || new Date().toLocaleDateString('tr-TR'))],
                [sanitizePdfText('Durum'), sanitizePdfText(report.status || 'Belirtilmemiş')],
            ],
            theme: 'grid',
            headStyles: {
                font,
                fillColor: PDF_COLORS.primary,
                textColor: PDF_COLORS.white,
                fontStyle: 'bold',
                fontSize: 10,
            },
            styles: {
                font,
                fontSize: 10,
                cellPadding: 6,
                lineColor: PDF_COLORS.border,
                lineWidth: 0.5,
                textColor: PDF_COLORS.text,
            },
            columnStyles: {
                0: { fontStyle: 'bold', cellWidth: 145, fillColor: PDF_COLORS.bgLight, textColor: PDF_COLORS.textSecondary },
            },
        });

        y = (doc as any).lastAutoTable.finalY + 24;
        y = drawPdfSectionHeader(doc, '2. RAPOR ÖZETİ VE DEĞERLENDİRME SONUÇLARI', y);

        autoTable(doc, {
            startY: y,
            margin: { left: marginX, right: marginX, bottom: PDF_SAFE_BOTTOM },
            head: [[sanitizePdfText('Değerlendirme ve Tespit Özeti')]],
            body: [[sanitizePdfText(report.summary || 'Bu rapor kapsamında yürütülen kontroller ve değerlendirme sonuçları kurumsal standartlara uygun olarak tamamlanmıştır.')]],
            theme: 'grid',
            headStyles: {
                font,
                fillColor: PDF_COLORS.primary,
                textColor: PDF_COLORS.white,
                fontStyle: 'bold',
                fontSize: 10,
            },
            styles: {
                font,
                fontSize: 10,
                cellPadding: 10,
                lineColor: PDF_COLORS.border,
                lineWidth: 0.5,
                textColor: PDF_COLORS.text,
            },
        });

        applyPdfTemplate(doc, headerTitle, false, resolvedDepartment, report.subDepartmentName);
        const safeName = String(report.title || report.code || 'Kurumsal Rapor').replace(/[\\/:*?"<>|]/g, '').trim() || 'Kurumsal Rapor';
        doc.save(`${safeName}.pdf`);
        return true;
    } catch (error) {
        console.error('Kurumsal PDF oluşturma hatası:', error);
        return false;
    }
};
