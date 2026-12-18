import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { ORG } from '../common/org-config';
import { BRAND_COLORS } from '../common/brand-colors';
import { getActiveGovernanceConfig } from '../common/governance-config.types';

const PDFDocument = require('pdfkit');

// Merkezi brand-colors.ts'den alınır
export const PDF_COLORS = BRAND_COLORS;

@Injectable()
export class PdfReportService {
    private readonly logger = new Logger(PdfReportService.name);
    private readonly assetsDir = path.join(process.cwd(), 'uploads', 'assets');
    private readonly arialRegular = path.join(this.assetsDir, 'Arial-Regular.ttf');
    private readonly arialBold = path.join(this.assetsDir, 'Arial-Bold.ttf');
    private readonly fallbackRegular = path.join(this.assetsDir, 'LiberationSans-Regular.ttf');
    private readonly fallbackBold = path.join(this.assetsDir, 'LiberationSans-Bold.ttf');
    private readonly logoPath = path.join(this.assetsDir, 'logo.png');

    getFontRegularPath(): string {
        const fontFamily = getActiveGovernanceConfig().identity?.fontFamily || 'Arial';
        if (fontFamily === 'Calibri' && fs.existsSync('C:\\Windows\\Fonts\\calibri.ttf')) return 'C:\\Windows\\Fonts\\calibri.ttf';
        if (fontFamily === 'Times New Roman' && fs.existsSync('C:\\Windows\\Fonts\\times.ttf')) return 'C:\\Windows\\Fonts\\times.ttf';
        if (fs.existsSync(this.arialRegular)) return this.arialRegular;
        if (fs.existsSync('C:\\Windows\\Fonts\\arial.ttf')) return 'C:\\Windows\\Fonts\\arial.ttf';
        return this.fallbackRegular;
    }

    getFontBoldPath(): string {
        const fontFamily = getActiveGovernanceConfig().identity?.fontFamily || 'Arial';
        if (fontFamily === 'Calibri' && fs.existsSync('C:\\Windows\\Fonts\\calibrib.ttf')) return 'C:\\Windows\\Fonts\\calibrib.ttf';
        if (fontFamily === 'Times New Roman' && fs.existsSync('C:\\Windows\\Fonts\\timesbd.ttf')) return 'C:\\Windows\\Fonts\\timesbd.ttf';
        if (fs.existsSync(this.arialBold)) return this.arialBold;
        if (fs.existsSync('C:\\Windows\\Fonts\\arialbd.ttf')) return 'C:\\Windows\\Fonts\\arialbd.ttf';
        return this.fallbackBold;
    }

    getBodyTextAlign(): 'justify' | 'left' {
        return getActiveGovernanceConfig().identity?.textAlign || 'justify';
    }

    registerCorporateFonts(doc: any): { fontR: string; fontB: string } {
        const regPath = this.getFontRegularPath();
        const boldPath = this.getFontBoldPath();
        let fontR = 'Helvetica';
        let fontB = 'Helvetica-Bold';

        if (fs.existsSync(regPath)) {
            doc.registerFont('Regular', regPath);
            doc.registerFont('CustomRegular', regPath);
            doc.registerFont('Arial', regPath);
            fontR = 'Regular';
        }
        if (fs.existsSync(boldPath)) {
            doc.registerFont('Bold', boldPath);
            doc.registerFont('CustomBold', boldPath);
            doc.registerFont('Arial-Bold', boldPath);
            fontB = 'Bold';
        }

        // Kurumsal standart: Dinamik Yönetişim Motorundan (varsayılan Arial 10pt)
        const govIdentity = getActiveGovernanceConfig().identity;
        doc.font(fontR).fontSize(govIdentity?.bodyFontSizePt || 10);
        return { fontR, fontB };
    }

    createDocument(options?: any) {
        const doc = new PDFDocument({
            size: 'A4',
            margin: 54,
            bufferPages: true,
            ...options
        });

        this.registerCorporateFonts(doc);
        return doc;
    }

    /**
     * Tüm sayfalara sade kurumsal dış çerçeve (tek ince nötr çizgi #CBD5E1) çizer.
     */
    drawPageFrame(doc: any, _isCover = false) {
        if (getActiveGovernanceConfig().identity?.pageBorderEnabled === false) return;
        const W = doc.page.width;
        const H = doc.page.height;
        doc.save();
        doc.rect(20, 20, W - 40, H - 40).lineWidth(0.5).strokeColor('#CBD5E1').stroke();
        doc.restore();
    }

    addHeaderAndFooter(
        doc: any,
        title: string,
        includeWatermark = true,
        hasCoverPage = false,
        opts?: { departmentName?: string; subDepartmentName?: string }
    ) {
        const totalPages = doc.bufferedPageRange().count;
        const regPath = this.getFontRegularPath();
        const boldPath = this.getFontBoldPath();
        const fontR = fs.existsSync(regPath) ? 'Regular' : 'Helvetica';
        const fontB = fs.existsSync(boldPath) ? 'Bold' : 'Helvetica-Bold';
        const baseDept = opts?.departmentName || ORG.departmentName;
        const deptLabel = baseDept.toLocaleUpperCase('tr-TR');
        const subLabel = opts?.subDepartmentName ? opts.subDepartmentName.toLocaleUpperCase('tr-TR') : '';
        const footerDeptLabel = opts?.subDepartmentName ? `${baseDept} / ${opts.subDepartmentName}` : baseDept;

        for (let i = 0; i < totalPages; i++) {
            doc.switchToPage(i);
            const pageNum = i + 1;
            const W = doc.page.width;
            const H = doc.page.height;
            // Alt bilgi metinleri alt kenar boşluğuna yazıldığında PDFKit'in
            // otomatik boş sayfa eklemesini engellemek için kenar boşlukları geçici sıfırlanır.
            const prevTop = doc.page.margins.top;
            const prevBottom = doc.page.margins.bottom;
            doc.page.margins.top = 0;
            doc.page.margins.bottom = 0;

            // Kurumsal Sayfa Çerçevesi (Tek ince nötr çizgi)
            this.drawPageFrame(doc, hasCoverPage && pageNum === 1);

            // Filigran / Watermark
            if (includeWatermark && ORG.confidentiality) {
                doc.save();
                doc.font(fontB);
                doc.fontSize(42);
                doc.fillColor('#94a3b8');
                doc.fillOpacity(0.05);
                doc.rotate(-35, { origin: [W / 2, H / 2] });
                doc.text(`${ORG.companyName.toLocaleUpperCase('tr-TR')} — ${ORG.confidentiality}`, W / 2 - 250, H / 2 - 20, { align: 'center', width: 500, lineBreak: false });
                doc.restore();
            }

            // Kurumsal Üst Bilgi (Kapak sayfası haricinde — beyaz zemin üzerinde orantılı logo ve sağa hizalı başlık)
            if (!hasCoverPage || pageNum > 1) {
                doc.save();
                if (fs.existsSync(this.logoPath)) {
                    try {
                        doc.image(this.logoPath, 32, 26, { fit: [100, 26], align: 'left', valign: 'center' });
                    } catch { /* logo render hatası kritik değil */ }
                }

                if (subLabel) {
                    doc.font(fontB).fontSize(8).fillColor('#111827');
                    doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), 145, 24, { width: W - 177, align: 'right', lineBreak: false });
                    doc.font(fontB).fontSize(7.5).fillColor('#374151');
                    doc.text(deptLabel, 145, 34, { width: W - 177, align: 'right', lineBreak: false });
                    doc.font(fontR).fontSize(7).fillColor('#4B5563');
                    doc.text(`${subLabel}  |  ${title}`, 145, 44, { width: W - 177, align: 'right', lineBreak: false });
                } else {
                    doc.font(fontB).fontSize(8).fillColor('#111827');
                    doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), 145, 27, { width: W - 177, align: 'right', lineBreak: false });
                    doc.font(fontR).fontSize(7.5).fillColor('#4B5563');
                    doc.text(`${deptLabel}  |  ${title}`, 145, 39, { width: W - 177, align: 'right', lineBreak: false });
                }

                doc.moveTo(32, 57).lineTo(W - 32, 57).lineWidth(0.5).strokeColor('#CBD5E1').stroke();
                doc.restore();
            }

            // Kurumsal Alt Bilgi / Sayfa Numarası
            if (!hasCoverPage || pageNum > 1) {
                const footerY = H - 46;
                doc.save();
                doc.moveTo(32, footerY).lineTo(W - 32, footerY).strokeColor('#CBD5E1').lineWidth(0.5).stroke();

                doc.font(fontR).fontSize(7.5).fillColor(PDF_COLORS.textMuted);
                doc.text(ORG.confidentiality, 32, footerY + 7, { width: 140, lineBreak: false });
                doc.text(`${ORG.companyFullName} — ${footerDeptLabel}`, 175, footerY + 7, { width: W - 295, align: 'center', lineBreak: false });

                doc.font(fontB).fontSize(7.5).fillColor(PDF_COLORS.textSecondary);
                doc.text(`Sayfa ${pageNum} / ${totalPages}`, W - 115, footerY + 7, { align: 'right', width: 83, lineBreak: false });
                doc.restore();
            }

            doc.page.margins.top = prevTop;
            doc.page.margins.bottom = prevBottom;
        }
    }

    /**
     * Sade kurumsal kapak sayfası (üstte kalın yeşil bant YOK, çift çerçeve YOK, uydurma REF kodu YOK).
     */
    drawCoverPage(
        doc: any,
        opts: {
            reportTitle: string;
            subtitle?: string;
            reportCode?: string | null;
            metaItems: { label: string; value: string }[];
            departmentName?: string;
            includeWatermark?: boolean;
        }
    ) {
        const regPath = this.getFontRegularPath();
        const boldPath = this.getFontBoldPath();
        const fontR = fs.existsSync(regPath) ? 'Regular' : 'Helvetica';
        const fontB = fs.existsSync(boldPath) ? 'Bold' : 'Helvetica-Bold';
        const deptName = opts.departmentName || ORG.departmentName;

        const W = doc.page.width;
        const H = doc.page.height;
        const prevTop = doc.page.margins.top;
        const prevBottom = doc.page.margins.bottom;
        doc.page.margins.top = 0;
        doc.page.margins.bottom = 0;

        // Sadece gerçek rapor kodu varsa sağ üstte göster
        if (opts.reportCode) {
            doc.font(fontB).fontSize(8.5).fillColor('#4A5568');
            doc.text(`Rapor No: ${opts.reportCode}`, W - 240, 34, { width: 205, align: 'right', lineBreak: false });
        }

        // Ortalanmış Orantılı Kurumsal Logo
        let y = 84;
        if (fs.existsSync(this.logoPath)) {
            const logoW = 135;
            const logoH = 56;
            const logoX = (W - logoW) / 2;
            try {
                doc.image(this.logoPath, logoX, y, { fit: [logoW, logoH], align: 'center', valign: 'center' });
            } catch { /* logo hatası kritik değil */ }
            y += logoH + 30;
        } else {
            y += 50;
        }

        // Şirket Tam Ünvanı & Müdürlük
        doc.font(fontB).fontSize(14).fillColor('#064F31');
        doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), 44, y, { align: 'center', width: W - 88 });
        y += 24;
        doc.font(fontR).fontSize(11).fillColor('#4A5568');
        doc.text(deptName.toLocaleUpperCase('tr-TR'), 44, y, { align: 'center', width: W - 88 });

        // Kısa İnce Ayırıcı Çizgi
        y += 28;
        const lineW = 64;
        doc.moveTo((W - lineW) / 2, y).lineTo((W + lineW) / 2, y).lineWidth(1.2).strokeColor('#0A7A4B').stroke();

        // Rapor Başlığı
        y += 32;
        doc.font(fontB).fontSize(22).fillColor('#0A7A4B');
        doc.text(opts.reportTitle.toLocaleUpperCase('tr-TR'), 44, y, { align: 'center', width: W - 88, lineGap: 5 });
        const titleH = doc.heightOfString(opts.reportTitle.toLocaleUpperCase('tr-TR'), { width: W - 88, lineGap: 5 });
        y += Math.max(36, titleH + 14);

        if (opts.subtitle) {
            doc.font(fontR).fontSize(11.5).fillColor('#4A5568');
            doc.text(opts.subtitle, 56, y, { align: 'center', width: W - 112, lineGap: 3 });
            const subH = doc.heightOfString(opts.subtitle, { width: W - 112, lineGap: 3 });
            y += subH + 22;
        } else {
            y += 18;
        }

        // Künye Kutusu (#F8FAFC / #CBD5E1)
        const boxW = W - 180;
        const boxX = 90;
        const rowH = 25;
        const boxH = Math.max(60, opts.metaItems.length * rowH + 26);
        doc.roundedRect(boxX, y, boxW, boxH, 5).fillAndStroke('#F8FAFC', '#CBD5E1');

        const labelX = boxX + 22;
        const valueX = boxX + 152;
        let lineY = y + 16;
        opts.metaItems.forEach((item) => {
            doc.font(fontB).fontSize(10).fillColor('#4A5568');
            doc.text(`${item.label}:`, labelX, lineY, { width: 122 });
            doc.font(fontR).fontSize(10).fillColor(PDF_COLORS.text);
            doc.text(item.value || '-', valueX, lineY, { width: boxW - 170 });
            lineY += rowH;
        });

        // Alt Gizlilik Bildirimi & İnce Çerçeveli Damga
        const noticeY = H - 122;
        doc.font(fontR).fontSize(8).fillColor(PDF_COLORS.textMuted);
        doc.text(ORG.footerNotice, 36, noticeY, { align: 'center', width: W - 72 });
        doc.text('İzinsiz kopyalanamaz, çoğaltılamaz ve üçüncü taraflarla paylaşılamaz.', 36, noticeY + 13, { align: 'center', width: W - 72 });

        if (opts.includeWatermark !== false && ORG.confidentiality) {
            const stampW = 154;
            const stampH = 24;
            const stampX = (W - stampW) / 2;
            const stampY = noticeY + 33;
            doc.roundedRect(stampX, stampY, stampW, stampH, 3).lineWidth(0.75).strokeColor('#CBD5E1').stroke();
            doc.font(fontB).fontSize(8.5).fillColor(PDF_COLORS.textSecondary);
            doc.text(ORG.confidentiality.toLocaleUpperCase('tr-TR'), stampX, stampY + 7, { width: stampW, align: 'center', lineBreak: false });
        }

        doc.save();
        doc.font(fontR).fontSize(7.5).fillColor(PDF_COLORS.textMuted);
        const bottomMeta = opts.reportCode
            ? `${ORG.companyFullName} — ${deptName} | ${opts.reportCode}`
            : `${ORG.companyFullName} — ${deptName}`;
        doc.text(bottomMeta, 30, H - 36, { align: 'center', width: W - 60, lineBreak: false });
        doc.restore();

        doc.page.margins.top = prevTop;
        doc.page.margins.bottom = prevBottom;
    }

    /**
     * Standart bölüm başlığı çizer (sol #0A7A4B dikey vurgu çubuğu + ince #CBD5E1 alt çizgi) ve yeni doc.y döner.
     */
    drawSectionHeader(doc: any, title: string, subtitle?: string, y?: number): number {
        const regPath = this.getFontRegularPath();
        const boldPath = this.getFontBoldPath();
        const fontR = fs.existsSync(regPath) ? 'Regular' : 'Helvetica';
        const fontB = fs.existsSync(boldPath) ? 'Bold' : 'Helvetica-Bold';
        const W = doc.page.width;
        const leftX = doc.page.margins?.left ?? 60;
        const rightX = doc.page.margins?.right ?? 60;
        const startY = y !== undefined ? Math.max(y, 74) : Math.max(doc.y, 74);

        doc.rect(leftX, startY, 3.5, 18).fill('#0A7A4B');
        doc.font(fontB).fontSize(12.5).fillColor('#0A7A4B');
        doc.text(title, leftX + 10, startY + 1, { width: W - leftX - rightX - 10 });

        if (subtitle) {
            doc.font(fontR).fontSize(9.5).fillColor(PDF_COLORS.textSecondary);
            doc.text(subtitle, leftX + 10, startY + 19, { width: W - leftX - rightX - 10 });
        }

        const lineY = startY + (subtitle ? 35 : 23);
        doc.moveTo(leftX, lineY).lineTo(W - rightX, lineY).lineWidth(0.5).strokeColor('#CBD5E1').stroke();

        doc.y = lineY + 10;
        return doc.y;
    }

    /**
     * Standart yuvarlak köşeli #F8FAFC / #CBD5E1 künye kartı çizer ve yeni Y döner.
     */
    drawMetadataBox(doc: any, items: { label: string; value: string }[], startY?: number): number {
        const regPath = this.getFontRegularPath();
        const boldPath = this.getFontBoldPath();
        const fontR = fs.existsSync(regPath) ? 'Regular' : 'Helvetica';
        const fontB = fs.existsSync(boldPath) ? 'Bold' : 'Helvetica-Bold';
        const W = doc.page.width;
        const leftX = doc.page.margins?.left ?? 60;
        const rightX = doc.page.margins?.right ?? 60;
        const contentW = W - leftX - rightX;
        const boxY = startY !== undefined ? startY : doc.y;
        const rowH = 19;
        const boxH = Math.max(44, items.length * rowH + 16);

        doc.roundedRect(leftX, boxY, contentW, boxH, 4).fillAndStroke('#F8FAFC', '#CBD5E1');
        let lineY = boxY + 10;
        items.forEach((item) => {
            doc.font(fontB).fontSize(9.5).fillColor(PDF_COLORS.textSecondary);
            doc.text(`${item.label}:`, leftX + 14, lineY, { width: 132 });
            doc.font(fontR).fontSize(9.5).fillColor(PDF_COLORS.text);
            doc.text(item.value || '-', leftX + 150, lineY, { width: contentW - 164 });
            lineY += rowH;
        });

        doc.y = boxY + boxH + 14;
        return doc.y;
    }

    /**
     * 3 sütunlu yuvarlak köşeli kurumsal imza bloğu çizer.
     */
    drawSignatureBlock(doc: any, columns: { role: string; name: string; title: string }[]): void {
        if (!columns || columns.length === 0) return;
        const regPath = this.getFontRegularPath();
        const boldPath = this.getFontBoldPath();
        const fontR = fs.existsSync(regPath) ? 'Regular' : 'Helvetica';
        const fontB = fs.existsSync(boldPath) ? 'Bold' : 'Helvetica-Bold';
        const W = doc.page.width;
        const leftX = doc.page.margins?.left ?? 60;
        const rightX = doc.page.margins?.right ?? 60;
        const contentW = W - leftX - rightX;

        if (doc.y > doc.page.height - 140) {
            doc.addPage();
            doc.y = 74;
        }
        const sigY = doc.y + 8;
        const gap = 10;
        const colW = (contentW - gap * (columns.length - 1)) / columns.length;

        columns.forEach((c, idx) => {
            const cx = leftX + idx * (colW + gap);
            doc.roundedRect(cx, sigY, colW, 74, 4).fillAndStroke('#F8FAFC', '#CBD5E1');
            doc.font(fontB).fontSize(8.5).fillColor('#0A7A4B').text(c.role, cx + 8, sigY + 10, { width: colW - 16, align: 'center' });
            doc.font(fontB).fontSize(9.5).fillColor(PDF_COLORS.text).text(c.name || '-', cx + 8, sigY + 27, { width: colW - 16, align: 'center' });
            doc.font(fontR).fontSize(8.5).fillColor(PDF_COLORS.textSecondary).text(c.title || '-', cx + 8, sigY + 46, { width: colW - 16, align: 'center' });
        });

        doc.y = sigY + 84;
    }

    getLogoPath(): string | null {
        return fs.existsSync(this.logoPath) ? this.logoPath : null;
    }

    /**
     * Kurumsal şirket logosunu belirtilen konuma fit ederek çizer.
     */
    drawCorporateLogo(doc: any, x: number, y: number, maxWidth = 130, maxHeight = 60): boolean {
        if (fs.existsSync(this.logoPath)) {
            try {
                doc.image(this.logoPath, x, y, { fit: [maxWidth, maxHeight], align: 'center', valign: 'center' });
                return true;
            } catch {
                return false;
            }
        }
        return false;
    }
}
