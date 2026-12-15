import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDate } from './audit-utils';
import { ORG } from './org-config';
import {
    PDF_COLORS,
    applyPdfTemplate,
    drawPdfSectionHeader,
    PDF_CONTENT_START_Y,
    PDF_SAFE_BOTTOM,
    sanitizePdfText,
    registerCorporateArialFont,
    drawCorporatePdfLogo,
} from './pdf-theme';

export const exportAuditToPdf = async (auditData: any, findings: any[]) => {
    try {
        const doc = new jsPDF('p', 'pt', 'a4');
        const font = await registerCorporateArialFont(doc);
        const W = doc.internal.pageSize.getWidth();
        const H = doc.internal.pageSize.getHeight();
        const marginX = 36;

        let reportTitle = 'Denetim Raporu';

        if (auditData.status === 'Taslak' || auditData.status === 'Planlandı') {
            reportTitle = 'Denetim Bildirimi';
        } else if (auditData.status === 'Devam Ediyor' || auditData.status === 'Gözden Geçirme') {
            reportTitle = 'Denetim Çalışma Planı';
        } else {
            reportTitle = 'Denetim Raporu';
        }

        // === PAGE 1: COVER (SADE KURUMSAL KAPAK) ===
        // Şirket Logosu (orantılı)
        drawCorporatePdfLogo(doc, (W - 140) / 2, 70, 140, 56);

        let y = 155;
        doc.setFont(font, 'bold');
        doc.setFontSize(14);
        doc.setTextColor(...PDF_COLORS.primaryDark);
        doc.text(sanitizePdfText(ORG.companyFullName.toLocaleUpperCase('tr-TR')), W / 2, y, { align: 'center' });
        y += 22;
        doc.setFont(font, 'normal');
        doc.setFontSize(11);
        doc.setTextColor(...PDF_COLORS.textSecondary);
        doc.text(sanitizePdfText(ORG.departmentName.toLocaleUpperCase('tr-TR')), W / 2, y, { align: 'center' });

        // İnce ayırıcı çizgi
        y += 28;
        doc.setDrawColor(...PDF_COLORS.gold);
        doc.setLineWidth(1.5);
        doc.line(W / 2 - 40, y, W / 2 + 40, y);

        // Report Title
        y += 40;
        doc.setFont(font, 'bold');
        doc.setFontSize(22);
        doc.setTextColor(...PDF_COLORS.primary);
        doc.text(sanitizePdfText(reportTitle.toLocaleUpperCase('tr-TR')), W / 2, y, { align: 'center' });

        // Audit Title
        y += 32;
        doc.setFont(font, 'normal');
        doc.setFontSize(13);
        doc.setTextColor(...PDF_COLORS.text);
        const titleLines = doc.splitTextToSize(sanitizePdfText(auditData.title || '-'), W - 160);
        doc.text(titleLines, W / 2, y, { align: 'center' });

        // Framed Metadata Box (Arial 10pt)
        y += titleLines.length * 18 + 40;
        const boxX = 90;
        const boxW = W - 180;
        doc.setDrawColor(...PDF_COLORS.border);
        doc.setFillColor(...PDF_COLORS.bgLight);
        doc.roundedRect(boxX, y, boxW, 110, 4, 4, 'FD');

        const metaItems = [
            ['Denetim Kodu', auditData.auditCode || '-'],
            ['Birim / Kapsam', auditData.department || auditData.unit?.name || '-'],
            ['Durum', auditData.status || '-'],
            ['Rapor Tarihi', formatDate(auditData.createdAt || new Date().toISOString())],
        ];
        let metaY = y + 24;
        metaItems.forEach(([label, value]) => {
            doc.setFont(font, 'bold');
            doc.setFontSize(10);
            doc.setTextColor(...PDF_COLORS.textSecondary);
            doc.text(`${sanitizePdfText(label)}:`, boxX + 20, metaY);
            doc.setFont(font, 'normal');
            doc.setFontSize(10);
            doc.setTextColor(...PDF_COLORS.text);
            doc.text(sanitizePdfText(value), boxX + 135, metaY);
            metaY += 22;
        });

        // Kapak alt bilgi notu (sade)
        doc.setFont(font, 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...PDF_COLORS.textMuted);
        doc.text(sanitizePdfText(ORG.confidentiality), W / 2, H - 50, { align: 'center' });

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
