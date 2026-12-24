// ============================================================
// PDF TEMA MERKEZİ — Tüm frontend PDF çıktıları için tek kaynak
// ============================================================
// Backend report-generator.service.ts ve pdf-report.service.ts ile
// birebir aynı kurumsal renk paleti, çift katmanlı kenar çerçevesi
// ve Arial 10pt (Türkçe UTF-8 destekli) yazı tipi standardını kullanır.
// ============================================================

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ORG } from './org-config';
import { getFrontendGovernanceConfig } from './governance-runtime';

// Backend BRAND_COLORS ile birebir senkron kurumsal renk paleti
export const PDF_COLORS = {
    primary: [10, 122, 75] as [number, number, number],        // #0A7A4B (Emlak Katılım Yeşili)
    primaryDark: [6, 79, 49] as [number, number, number],      // #064F31
    primaryLight: [230, 244, 238] as [number, number, number], // #E6F4EE
    gold: [201, 168, 76] as [number, number, number],          // #c9a84c (Altın Aksan)
    white: [255, 255, 255] as [number, number, number],
    text: [26, 26, 46] as [number, number, number],            // #1a1a2e
    textSecondary: [74, 85, 104] as [number, number, number],  // #4a5568
    textMuted: [113, 128, 150] as [number, number, number],    // #718096
    border: [203, 213, 224] as [number, number, number],       // #cbd5e0
    bgLight: [248, 250, 252] as [number, number, number],      // #f8fafc
    riskKritik: [136, 19, 55] as [number, number, number],     // #881337
    riskYuksek: [220, 38, 38] as [number, number, number],     // #dc2626
    riskOrta: [249, 115, 22] as [number, number, number],      // #f97316
    riskDusuk: [202, 138, 4] as [number, number, number],      // #ca8a04
    success: [10, 122, 75] as [number, number, number],        // #0A7A4B
    danger: [220, 38, 38] as [number, number, number],         // #dc2626
};

let cachedArialRegularB64: string | null = null;
let cachedArialBoldB64: string | null = null;
let cachedLogoB64: string | null = null;
let cachedLogoFormat: 'PNG' | 'JPEG' = 'PNG';
let cachedLogoAspectRatio = 3.6;
let activeFontFamily = 'Arial';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
    }
    return typeof btoa === 'function' ? btoa(binary) : Buffer.from(buffer).toString('base64');
}

/**
 * Kurumsal Arial Regular ve Bold TTF yazı tiplerini ve Şirket Logosunu jsPDF içerisine yükler.
 * Gövde metni standardı olarak Arial 10pt ayarlar.
 */
export async function registerCorporateArialFont(doc: jsPDF): Promise<string> {
    try {
        if (!cachedArialRegularB64 || !cachedArialBoldB64 || !cachedLogoB64) {
            if (typeof window !== 'undefined' && typeof fetch === 'function') {
                const [regRes, boldRes, logoRes] = await Promise.all([
                    fetch('/fonts/Arial-Regular.ttf').catch(() => null),
                    fetch('/fonts/Arial-Bold.ttf').catch(() => null),
                    fetch('/logo.png').catch(() => null),
                ]);
                if (regRes && regRes.ok && boldRes && boldRes.ok) {
                    const [regBuf, boldBuf] = await Promise.all([regRes.arrayBuffer(), boldRes.arrayBuffer()]);
                    cachedArialRegularB64 = arrayBufferToBase64(regBuf);
                    cachedArialBoldB64 = arrayBufferToBase64(boldBuf);
                }
                if (logoRes && logoRes.ok) {
                    const logoBuf = await logoRes.arrayBuffer();
                    const bytes = new Uint8Array(logoBuf);
                    cachedLogoFormat = (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) ? 'JPEG' : 'PNG';
                    cachedLogoB64 = arrayBufferToBase64(logoBuf);
                    if (typeof Image !== 'undefined') {
                        await new Promise<void>((resolve) => {
                            const img = new Image();
                            img.onload = () => {
                                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                                    cachedLogoAspectRatio = img.naturalWidth / img.naturalHeight;
                                }
                                resolve();
                            };
                            img.onerror = () => resolve();
                            img.src = `data:image/${cachedLogoFormat === 'JPEG' ? 'jpeg' : 'png'};base64,${cachedLogoB64}`;
                        });
                    }
                }
            }
        }

        if (cachedArialRegularB64 && cachedArialBoldB64) {
            doc.addFileToVFS('Arial-Regular.ttf', cachedArialRegularB64);
            doc.addFont('Arial-Regular.ttf', 'Arial', 'normal');
            doc.addFileToVFS('Arial-Bold.ttf', cachedArialBoldB64);
            doc.addFont('Arial-Bold.ttf', 'Arial', 'bold');
            activeFontFamily = 'Arial';
            doc.setFont('Arial', 'normal');
            doc.setFontSize(10);
            return 'Arial';
        }
    } catch {
        // Fallback if font fetch fails
    }
    activeFontFamily = 'helvetica';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    return 'helvetica';
}

export function getPdfFontFamily(): string {
    return activeFontFamily;
}

export function drawCorporatePdfLogo(doc: jsPDF, x: number, y: number, maxW = 100, maxH = 36): boolean {
    if (cachedLogoB64) {
        try {
            let drawW = maxW;
            let drawH = drawW / cachedLogoAspectRatio;
            if (drawH > maxH) {
                drawH = maxH;
                drawW = drawH * cachedLogoAspectRatio;
            }
            const offsetX = x + (maxW - drawW) / 2;
            const offsetY = y + (maxH - drawH) / 2;
            doc.addImage(cachedLogoB64, cachedLogoFormat, offsetX, offsetY, drawW, drawH);
            return true;
        } catch {
            return false;
        }
    }
    return false;
}

/**
 * Türkçe karakterleri bozmadan metni normalize eder (Arial UTF-8 fontu aktifken Türkçe karakterler tam korunur).
 */
export function sanitizePdfText(text: string | null | undefined): string {
    if (text === null || text === undefined) return '';
    const str = String(text);
    if (activeFontFamily === 'Arial') {
        return str;
    }
    const trMap: Record<string, string> = {
        'ç': 'c', 'Ç': 'C',
        'ğ': 'g', 'Ğ': 'G',
        'ı': 'i', 'I': 'I', 'İ': 'I',
        'ö': 'o', 'Ö': 'O',
        'ş': 's', 'Ş': 'S',
        'ü': 'u', 'Ü': 'U'
    };
    return str.replace(/[çÇğĞıIİöÖşŞüÜ]/g, (match) => trMap[match] || match);
}

/**
 * Tüm sayfalara sade kurumsal dış çerçeve (tek ince nötr çizgi #CBD5E1) çizer.
 */
export function drawPdfPageFrame(doc: jsPDF, _isCover = false) {
    if (getFrontendGovernanceConfig()?.identity?.pageBorderEnabled === false) return;
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const s = W < 400 ? (25.4 / 72) : 1;
    doc.setDrawColor(203, 213, 225); // #CBD5E1 (backend PdfReportService ile birebir)
    doc.setLineWidth(0.5 * s);
    doc.rect(20 * s, 20 * s, W - 40 * s, H - 40 * s);
}

/**
 * Tüm PDF içerik sayfalarına kurumsal üst bilgi (beyaz zemin, orantılı logo ve sağa hizalı başlık) çizer.
 */
export function drawPdfHeader(doc: jsPDF, title: string, departmentName?: string, subDepartmentName?: string) {
    const W = doc.internal.pageSize.getWidth();
    const s = W < 400 ? (25.4 / 72) : 1;
    const font = getPdfFontFamily();
    const deptLabel = (departmentName || ORG.departmentName).toLocaleUpperCase('tr-TR');
    const subLabel = subDepartmentName ? subDepartmentName.toLocaleUpperCase('tr-TR') : '';

    if (cachedLogoB64) {
        try {
            const maxW = 100 * s;
            const maxH = 26 * s;
            let drawW = maxW;
            let drawH = drawW / cachedLogoAspectRatio;
            if (drawH > maxH) {
                drawH = maxH;
                drawW = drawH * cachedLogoAspectRatio;
            }
            doc.addImage(cachedLogoB64, 'PNG', 32 * s, 26 * s + (maxH - drawH) / 2, drawW, drawH);
        } catch { /* ignore */ }
    }

    if (subLabel) {
        doc.setFont(font, 'bold');
        doc.setFontSize(8);
        doc.setTextColor(17, 24, 39); // #111827
        doc.text(sanitizePdfText(ORG.companyFullName.toLocaleUpperCase('tr-TR')), W - 32 * s, 32 * s, { align: 'right' });

        doc.setFont(font, 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(55, 65, 81); // #374151
        doc.text(sanitizePdfText(deptLabel), W - 32 * s, 42 * s, { align: 'right' });

        doc.setFont(font, 'normal');
        doc.setFontSize(7);
        doc.setTextColor(75, 85, 99); // #4B5563
        doc.text(sanitizePdfText(`${subLabel}  |  ${title}`), W - 32 * s, 51 * s, { align: 'right' });
    } else {
        doc.setFont(font, 'bold');
        doc.setFontSize(8);
        doc.setTextColor(17, 24, 39); // #111827
        doc.text(sanitizePdfText(ORG.companyFullName.toLocaleUpperCase('tr-TR')), W - 32 * s, 35 * s, { align: 'right' });

        doc.setFont(font, 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(75, 85, 99); // #4B5563
        doc.text(sanitizePdfText(`${deptLabel}  |  ${title}`), W - 32 * s, 47 * s, { align: 'right' });
    }

    doc.setDrawColor(203, 213, 225); // #CBD5E1
    doc.setLineWidth(0.5 * s);
    doc.line(32 * s, 57 * s, W - 32 * s, 57 * s);
}

/**
 * Tüm PDF sayfalarına kurumsal alt bilgi (footer) çizer.
 */
export function drawPdfFooter(doc: jsPDF, pageNum: number, totalPages: number, departmentName?: string, subDepartmentName?: string) {
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const s = W < 400 ? (25.4 / 72) : 1;
    const footerY = H - 44 * s;
    const font = getPdfFontFamily();
    const baseDept = departmentName || ORG.departmentName;
    const deptLabel = subDepartmentName ? `${baseDept} / ${subDepartmentName}` : baseDept;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5 * s);
    doc.line(32 * s, footerY, W - 32 * s, footerY);

    doc.setFont(font, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.textMuted);
    doc.text(sanitizePdfText(ORG.confidentiality), 32 * s, footerY + 12 * s);
    doc.text(sanitizePdfText(`${ORG.companyFullName} - ${deptLabel}`), W / 2, footerY + 12 * s, { align: 'center' });

    doc.setFont(font, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.textSecondary);
    doc.text(sanitizePdfText(`Sayfa ${pageNum} / ${totalPages}`), W - 32 * s, footerY + 12 * s, { align: 'right' });
}

/**
 * Tüm sayfalar oluşturulduktan sonra her sayfaya dış çerçeve + header + footer uygular.
 */
export function applyPdfTemplate(doc: jsPDF, title: string, hasCoverPage = false, departmentName?: string, subDepartmentName?: string) {
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        const isCover = hasCoverPage && i === 1;
        drawPdfPageFrame(doc, isCover);
        if (!isCover) {
            drawPdfHeader(doc, title, departmentName, subDepartmentName);
            drawPdfFooter(doc, i, pageCount, departmentName, subDepartmentName);
        }
    }
}

/**
 * Bölüm başlığı çizer (Section Header).
 */
export function drawPdfSectionHeader(doc: jsPDF, title: string, y: number): number {
    const W = doc.internal.pageSize.getWidth();
    const s = W < 400 ? (25.4 / 72) : 1;
    const font = getPdfFontFamily();

    // Kurumsal yeşil dikey vurgu çubuğu
    doc.setFillColor(...PDF_COLORS.primary);
    doc.rect(36 * s, y, 4 * s, 16 * s, 'F');

    // Başlık (13pt Bold)
    doc.setFont(font, 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(sanitizePdfText(title), 46 * s, y + 12 * s);

    // Alt çizgi
    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.5 * s);
    doc.line(36 * s, y + 20 * s, W - 36 * s, y + 20 * s);

    return y + 32 * s;
}

/**
 * İçerik bölümü başlangıç Y koordinatı (Header bandının altında).
 */
export const PDF_CONTENT_START_Y = 66;

/**
 * Sayfa sonunda güvenli alan (Footer ve dış çerçeve ile çakışmayı önler).
 */
export const PDF_SAFE_BOTTOM = 56;

/**
 * Belge birimine (pt vs mm) duyarlı içerik başlangıç Y koordinatı döner.
 */
export function getPdfContentStartY(doc: jsPDF): number {
    const W = doc.internal.pageSize.getWidth();
    const s = W < 400 ? (25.4 / 72) : 1;
    return PDF_CONTENT_START_Y * s;
}

/**
 * Belge birimine (pt vs mm) duyarlı alt güvenli boşluk döner.
 */
export function getPdfSafeBottom(doc: jsPDF): number {
    const W = doc.internal.pageSize.getWidth();
    const s = W < 400 ? (25.4 / 72) : 1;
    return PDF_SAFE_BOTTOM * s;
}

/**
 * Backend PdfReportService.drawCoverPage ile birebir senkron sade kurumsal kapak çizer
 * (kalın yeşil şerit yok, altın çizgi yok, uydurma REF kodu yok).
 */
export function drawPdfCoverPage(
    doc: jsPDF,
    opts: {
        reportTitle: string;
        subtitle?: string;
        reportCode?: string | null;
        metaItems: [string, string][];
        departmentName?: string;
        includeWatermark?: boolean;
    }
) {
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const s = W < 400 ? (25.4 / 72) : 1;
    const font = getPdfFontFamily();
    const deptName = opts.departmentName || ORG.departmentName;

    if (opts.reportCode) {
        doc.setFont(font, 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...PDF_COLORS.textSecondary);
        doc.text(sanitizePdfText(`Rapor No: ${opts.reportCode}`), W - 36 * s, 34 * s, { align: 'right' });
    }

    let y = 78 * s;
    const hasLogo = drawCorporatePdfLogo(doc, (W - 140 * s) / 2, y, 140 * s, 56 * s);
    y += hasLogo ? 82 * s : 40 * s;

    doc.setFont(font, 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...PDF_COLORS.primaryDark);
    doc.text(sanitizePdfText(ORG.companyFullName.toLocaleUpperCase('tr-TR')), W / 2, y, { align: 'center' });
    y += 22 * s;

    doc.setFont(font, 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...PDF_COLORS.textSecondary);
    doc.text(sanitizePdfText(deptName.toLocaleUpperCase('tr-TR')), W / 2, y, { align: 'center' });

    y += 26 * s;
    doc.setDrawColor(...PDF_COLORS.primary);
    doc.setLineWidth(1.2 * s);
    doc.line(W / 2 - 32 * s, y, W / 2 + 32 * s, y);

    y += 34 * s;
    doc.setFont(font, 'bold');
    doc.setFontSize(22);
    doc.setTextColor(...PDF_COLORS.primary);
    const reportTitleLines = doc.splitTextToSize(sanitizePdfText(opts.reportTitle.toLocaleUpperCase('tr-TR')), W - 96 * s);
    doc.text(reportTitleLines, W / 2, y, { align: 'center' });
    y += reportTitleLines.length * 24 * s + 10 * s;

    if (opts.subtitle) {
        doc.setFont(font, 'normal');
        doc.setFontSize(12);
        doc.setTextColor(...PDF_COLORS.text);
        const subLines = doc.splitTextToSize(sanitizePdfText(opts.subtitle), W - 140 * s);
        doc.text(subLines, W / 2, y, { align: 'center' });
        y += subLines.length * 16 * s + 24 * s;
    } else {
        y += 20 * s;
    }

    const boxX = 90 * s;
    const boxW = W - 180 * s;
    const rowH = 23 * s;
    const boxH = Math.max(60 * s, opts.metaItems.length * rowH + 24 * s);
    doc.setDrawColor(...PDF_COLORS.border);
    doc.setFillColor(...PDF_COLORS.bgLight);
    doc.roundedRect(boxX, y, boxW, boxH, 5 * s, 5 * s, 'FD');

    let metaY = y + 20 * s;
    opts.metaItems.forEach(([label, value]) => {
        doc.setFont(font, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(...PDF_COLORS.textSecondary);
        doc.text(sanitizePdfText(`${label}:`), boxX + 20 * s, metaY);
        doc.setFont(font, 'normal');
        doc.setFontSize(10);
        doc.setTextColor(...PDF_COLORS.text);
        doc.text(sanitizePdfText(value || '-'), boxX + 140 * s, metaY);
        metaY += rowH;
    });

    if (opts.includeWatermark !== false && ORG.confidentiality) {
        doc.setFont(font, 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...PDF_COLORS.textMuted);
        doc.text(sanitizePdfText(ORG.confidentiality), W / 2, H - 50 * s, { align: 'center' });
    }
}

/**
 * jsPDF AutoTable tablolarının ortak kurumsal ayarları; ölçüler belge birimine (pt/mm) göre çevrilir.
 */
export function getCorporateAutoTableTheme(doc: jsPDF) {
    const font = getPdfFontFamily();
    const s = doc.internal.pageSize.getWidth() < 400 ? 25.4 / 72 : 1;
    return {
        theme: 'grid' as const,
        margin: { top: getPdfContentStartY(doc), bottom: getPdfSafeBottom(doc), left: 36 * s, right: 36 * s },
        headStyles: { font, fillColor: PDF_COLORS.primary, textColor: PDF_COLORS.white, fontStyle: 'bold' as const },
        styles: {
            font,
            fontSize: 9,
            cellPadding: 6 * s,
            overflow: 'linebreak' as const,
            lineColor: PDF_COLORS.border,
            lineWidth: 0.5 * s,
            textColor: PDF_COLORS.text,
        },
        alternateRowStyles: { fillColor: PDF_COLORS.bgLight },
    };
}

/** Belge gövdesini yukarıdan aşağı yazar: numaralı başlık, paragraf ve tablo; sayfa dolunca yenisine geçer */
export function pdfAkisi(doc: jsPDF, font: string) {
    const [genislik, yukseklik] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()];
    let y = PDF_CONTENT_START_Y;
    let bolum = 0;
    const sigmazsa = (pay: number) => {
        if (y > yukseklik - PDF_SAFE_BOTTOM - pay) { doc.addPage(); y = PDF_CONTENT_START_Y; }
    };
    const temizle = (satirlar: any): any => satirlar?.map((s: any) => s.map((h: any) => (typeof h === 'string' ? sanitizePdfText(h) : h)));
    return {
        baslik(ad: string) {
            sigmazsa(100);
            y = drawPdfSectionHeader(doc, `${++bolum}. ${ad}`, y);
        },
        paragraf(metin: string) {
            doc.setFont(font, 'normal');
            doc.setFontSize(10);
            doc.setTextColor(...PDF_COLORS.text);
            for (const satir of doc.splitTextToSize(sanitizePdfText(metin), genislik - 72)) {
                sigmazsa(14);
                doc.text(satir, 36, y);
                y += 14;
            }
            y += 16;
        },
        tablo(ayar: Parameters<typeof autoTable>[1]) {
            const tema = getCorporateAutoTableTheme(doc);
            autoTable(doc, { ...tema, ...ayar, styles: { ...tema.styles, ...ayar.styles }, head: temizle(ayar.head), body: temizle(ayar.body), startY: y });
            y = (doc as any).lastAutoTable.finalY + 24;
        },
    };
}
