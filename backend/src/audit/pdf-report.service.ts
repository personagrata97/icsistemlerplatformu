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
     * Tüm sayfalara sade kurumsal dış çerçeve (tek ince siyah çizgi) çizer.
     */
    drawPageFrame(doc: any, _isCover = false) {
        if (getActiveGovernanceConfig().identity?.pageBorderEnabled === false) return;
        const W = doc.page.width;
        const H = doc.page.height;
        doc.save();
        doc.rect(20, 20, W - 40, H - 40).lineWidth(0.5).strokeColor('#111827').stroke();
        doc.restore();
    }

    addHeaderAndFooter(doc: any, title: string, includeWatermark = true, hasCoverPage = false) {
        const totalPages = doc.bufferedPageRange().count;
        const regPath = this.getFontRegularPath();
        const boldPath = this.getFontBoldPath();
        const fontR = fs.existsSync(regPath) ? 'Regular' : 'Helvetica';
        const fontB = fs.existsSync(boldPath) ? 'Bold' : 'Helvetica-Bold';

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

            // Kurumsal Sayfa Çerçevesi
            this.drawPageFrame(doc, hasCoverPage && pageNum === 1);

            // Filigran / Watermark
            if (includeWatermark) {
                doc.save();
                doc.font(fontB);
                doc.fontSize(44);
                doc.fillColor('#94a3b8');
                doc.fillOpacity(0.06);
                doc.rotate(-35, { origin: [W / 2, H / 2] });
                doc.text(`${ORG.companyName.toLocaleUpperCase('tr-TR')} — ${ORG.confidentiality}`, W / 2 - 250, H / 2 - 20, { align: 'center', width: 500, lineBreak: false });
                doc.restore();
            }

            // Kurumsal Üst Bilgi (Kapak sayfası haricinde — beyaz zemin üzerinde dengeli logo ve sağa hizalı başlık)
            if (!hasCoverPage || pageNum > 1) {
                doc.save();
                if (fs.existsSync(this.logoPath)) {
                    try {
                        doc.image(this.logoPath, 32, 26, { fit: [100, 26], align: 'left', valign: 'center' });
                    } catch { /* logo render hatası kritik değil */ }
                }

                doc.font(fontB).fontSize(8).fillColor('#111827');
                doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), 145, 27, { width: W - 177, align: 'right', lineBreak: false });

                doc.font(fontR).fontSize(7.5).fillColor('#4B5563');
                doc.text(`${ORG.departmentName.toLocaleUpperCase('tr-TR')}  |  ${title}`, 145, 39, { width: W - 177, align: 'right', lineBreak: false });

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
                doc.text(`${ORG.companyFullName} — ${ORG.departmentName}`, 175, footerY + 7, { width: W - 295, align: 'center', lineBreak: false });

                doc.font(fontB).fontSize(7.5).fillColor(PDF_COLORS.textSecondary);
                doc.text(`Sayfa ${pageNum} / ${totalPages}`, W - 115, footerY + 7, { align: 'right', width: 83, lineBreak: false });
                doc.restore();
            }

            doc.page.margins.top = prevTop;
            doc.page.margins.bottom = prevBottom;
        }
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
