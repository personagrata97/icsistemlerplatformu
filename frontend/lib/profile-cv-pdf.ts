import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ORG } from './org-config';
import { formatDate } from './format-utils';
import {
    PDF_COLORS,
    registerCorporateArialFont,
    getPdfFontFamily,
    drawCorporatePdfLogo,
    drawPdfPageFrame,
} from './pdf-theme';
import type { ProfileModuleKey, ProfileWorkspaceData } from './profile-api';

const MODULE_UNIT_HEADERS: Record<ProfileModuleKey, string> = {
    audit: 'TEFTİŞ KURULU MÜDÜRLÜĞÜ',
    control: 'İÇ KONTROL VE UYUM MÜDÜRLÜĞÜ',
    risk: 'RİSK YÖNETİMİ MÜDÜRLÜĞÜ',
    sanction: 'İÇ KONTROL VE UYUM MÜDÜRLÜĞÜ - UYUM BİRİMİ',
    portal: 'KURUMSAL PERSONEL ÖZGEÇMİŞİ',
};

/**
 * Bulunulan modülün kurumsal müdürlük antetiyle (noktasız Emlak Katılım Tasarruf Finansman AŞ)
 * 2 sütunlu modern kurumsal PDF Özgeçmiş (CV) üretir ve indirir.
 */
export async function exportPersonalCvPdf(workspace: ProfileWorkspaceData): Promise<void> {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    await registerCorporateArialFont(doc);
    const fontFamily = getPdfFontFamily();
    doc.setFont(fontFamily, 'normal');

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 14;
    const sidebarW = 60;
    const colGap = 7;
    const rightX = margin + sidebarW + colGap;
    const rightW = pageW - rightX - margin;

    // Merkezi ince nötr sayfa çerçevesi (üstte kalın yeşil bant yok)
    drawPdfPageFrame(doc);

    await drawCorporatePdfLogo(doc, margin, 10, 32, 10.5);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.text);
    doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), pageW - margin, 14, { align: 'right' });

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.textMuted);
    doc.text(MODULE_UNIT_HEADERS[workspace.module] || MODULE_UNIT_HEADERS.portal, pageW - margin, 19, { align: 'right' });

    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.35);
    doc.line(margin, 23, pageW - margin, 23);

    const p = workspace.profile;
    const contentTopY = 27;

    // ─── SOL SÜTUN (KURUMSAL KİMLİK, İLETİŞİM, SERTİFİKA, YETKİNLİK & CPE) ───
    const railH = pageH - contentTopY - 18;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...PDF_COLORS.border);
    doc.roundedRect(margin, contentTopY, sidebarW, railH, 2.5, 2.5, 'FD');

    let leftY = contentTopY + 7;
    const leftInnerX = margin + 4.5;
    const leftInnerW = sidebarW - 9;

    // Baş harfler avatar dairesi
    const initials = (p.displayName || 'PE')
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR'))
        .join('') || 'PE';
    doc.setFillColor(...PDF_COLORS.primary);
    doc.circle(margin + sidebarW / 2, leftY + 7, 8, 'F');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(initials, margin + sidebarW / 2, leftY + 8.5, { align: 'center' });
    leftY += 20;

    // İsim & Ünvan
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...PDF_COLORS.text);
    const nameLines = doc.splitTextToSize(p.displayName || '-', leftInnerW);
    doc.text(nameLines, margin + sidebarW / 2, leftY, { align: 'center' });
    leftY += nameLines.length * 4.5 + 1.5;

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.primary);
    const titleLines = doc.splitTextToSize(p.title || 'Kurum Çalışanı', leftInnerW);
    doc.text(titleLines, margin + sidebarW / 2, leftY, { align: 'center' });
    leftY += titleLines.length * 3.8 + 4;

    doc.setDrawColor(...PDF_COLORS.border);
    doc.line(leftInnerX, leftY, margin + sidebarW - 4.5, leftY);
    leftY += 5;

    const drawLeftHeading = (label: string) => {
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(...PDF_COLORS.primary);
        doc.text(label, leftInnerX, leftY);
        leftY += 4.2;
    };

    const drawLeftItem = (k: string, v: string) => {
        if (!v || v === '-') return;
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(7);
        doc.setTextColor(...PDF_COLORS.textMuted);
        doc.text(k, leftInnerX, leftY);
        leftY += 3.3;
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(...PDF_COLORS.text);
        const lines = doc.splitTextToSize(v, leftInnerW);
        doc.text(lines, leftInnerX, leftY);
        leftY += lines.length * 3.6 + 2.2;
    };

    drawLeftHeading('KURUMSAL BİLGİLER');
    drawLeftItem('Sicil No', p.registerNumber || '-');
    drawLeftItem('Birim / Müdürlük', p.department || '-');
    drawLeftItem('E-posta', p.email || '-');
    drawLeftItem('Telefon', p.phoneNumber || '-');
    drawLeftItem('İşe Başlama / Kıdem', p.jobStartDate ? `${formatDate(p.jobStartDate)} (${p.seniorityLabel})` : '-');

    // CPE Özet Kutusu
    leftY += 1.5;
    drawLeftHeading(`EĞİTİM & ${workspace.trainingSummary.year} CPE`);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...PDF_COLORS.border);
    doc.roundedRect(leftInnerX, leftY, leftInnerW, 12, 1.5, 1.5, 'FD');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(
        `${workspace.trainingSummary.cpeCompletedHours} / ${workspace.trainingSummary.cpeTargetHours} Saat`,
        leftInnerX + leftInnerW / 2,
        leftY + 5.5,
        { align: 'center' }
    );
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.textMuted);
    doc.text(`Planlanan: ${workspace.trainingSummary.cpePlannedHours} Saat • ${workspace.trainingSummary.trainings.length} Eğitim`, leftInnerX + leftInnerW / 2, leftY + 9.8, { align: 'center' });
    leftY += 16;

    // Sertifikalar (kompakt etiket satırları)
    if (workspace.cv.certificates.length > 0) {
        drawLeftHeading('SERTİFİKALAR');
        for (const c of workspace.cv.certificates.slice(0, 6)) {
            if (leftY > pageH - 42) break;
            doc.setFillColor(236, 253, 245);
            doc.setDrawColor(167, 243, 208);
            const label = [c.name, c.provider].filter(Boolean).join(' • ');
            const lines = doc.splitTextToSize(label, leftInnerW - 5);
            const bh = lines.length * 3.5 + 3.5;
            doc.roundedRect(leftInnerX, leftY, leftInnerW, bh, 1.2, 1.2, 'FD');
            doc.setFont(fontFamily, 'bold');
            doc.setFontSize(7.4);
            doc.setTextColor(6, 95, 70);
            doc.text(lines, leftInnerX + 2.5, leftY + 4);
            leftY += bh + 2;
        }
        leftY += 2;
    }

    // Yetkinlikler
    if (p.skills.length > 0 && leftY < pageH - 30) {
        drawLeftHeading('YETKİNLİKLER');
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(...PDF_COLORS.text);
        const skillLines = doc.splitTextToSize(p.skills.join(' • '), leftInnerW);
        doc.text(skillLines, leftInnerX, leftY);
    }

    // ─── SAĞ SÜTUN (ÖZET, DENEYİM, KARİYER, ÖĞRENİM, EĞİTİM) ────────────────
    let y = contentTopY;

    const ensurePageSpace = (minHeight: number) => {
        if (y + minHeight > pageH - 22) {
            doc.addPage();
            y = 18;
        }
    };

    const drawRightSectionTitle = (title: string) => {
        ensurePageSpace(18);
        doc.setFillColor(...PDF_COLORS.primary);
        doc.rect(rightX, y, 2.2, 4.8, 'F');
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(...PDF_COLORS.primary);
        doc.text(title, rightX + 4.2, y + 3.8);
        y += 7;
    };

    if (p.summary) {
        drawRightSectionTitle('MESLEKİ ÖZET');
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(...PDF_COLORS.border);
        const lines = doc.splitTextToSize(p.summary, rightW - 6);
        const boxH = lines.length * 4.2 + 6;
        doc.roundedRect(rightX, y, rightW, boxH, 2, 2, 'FD');
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...PDF_COLORS.text);
        doc.text(lines, rightX + 3, y + 5);
        y += boxH + 6;
    }

    // 1. İş Deneyimleri
    const expRows: string[][] = [];
    if (p.jobStartDate || p.title) {
        expRows.push([
            ORG.companyFullName,
            [p.title, p.department].filter(Boolean).join(' / ') || '-',
            `${p.jobStartDate ? formatDate(p.jobStartDate) : '-'} - Günümüz`,
            p.seniorityLabel ? `Kıdem: ${p.seniorityLabel}` : 'Mevcut görev',
        ]);
    }
    for (const e of workspace.cv.experiences) {
        expRows.push([
            e.companyName || '-',
            [e.position, e.department].filter(Boolean).join(' / ') || '-',
            `${formatDate(e.startDate)} - ${e.isCurrent ? 'Devam Ediyor' : formatDate(e.endDate)}`,
            e.description || '-',
        ]);
    }
    if (expRows.length > 0) {
        drawRightSectionTitle('İŞ DENEYİMLERİ');
        autoTable(doc, {
            startY: y,
            margin: { left: rightX, right: margin },
            styles: { font: fontFamily, fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold', fontSize: 7.8 },
            head: [['Kurum', 'Pozisyon / Birim', 'Dönem', 'Açıklama']],
            body: expRows,
        });
        y = (doc as any).lastAutoTable.finalY + 6;
    }

    // 2. Kurum İçi Kariyer & Terfi Geçmişi
    if (workspace.cv.promotions.length > 0) {
        drawRightSectionTitle('KURUM İÇİ KARİYER VE TERFİ GEÇMİŞİ');
        autoTable(doc, {
            startY: y,
            margin: { left: rightX, right: margin },
            styles: { font: fontFamily, fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold', fontSize: 7.8 },
            head: [['Tarih', 'İşlem', 'Ünvan', 'Birim']],
            body: workspace.cv.promotions.map((pr: any) => [
                formatDate(pr.promotionDate),
                pr.type || 'Terfi',
                pr.title || '-',
                pr.department || '-',
            ]),
        });
        y = (doc as any).lastAutoTable.finalY + 6;
    }

    // 3. Öğrenim Bilgileri
    if (workspace.cv.education.length > 0) {
        drawRightSectionTitle('ÖĞRENİM BİLGİLERİ');
        autoTable(doc, {
            startY: y,
            margin: { left: rightX, right: margin },
            styles: { font: fontFamily, fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold', fontSize: 7.8 },
            head: [['Üniversite / Kurum', 'Bölüm', 'Derece', 'Yıl']],
            body: workspace.cv.education.map((ed: any) => [
                ed.schoolName || '-',
                ed.department || '-',
                ed.degree || 'Lisans',
                ed.graduationYear ? String(ed.graduationYear) : '-',
            ]),
        });
        y = (doc as any).lastAutoTable.finalY + 6;
    }

    // 4. Mesleki Eğitimler
    if (workspace.trainingSummary.trainings.length > 0) {
        drawRightSectionTitle(`EĞİTİMLER (${workspace.trainingSummary.year} CPE)`);
        autoTable(doc, {
            startY: y,
            margin: { left: rightX, right: margin },
            styles: { font: fontFamily, fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold', fontSize: 7.8 },
            head: [['Eğitim Adı', 'Kurum', 'Tarih', 'Saat', 'Durum']],
            body: workspace.trainingSummary.trainings.slice(0, 15).map((t: any) => [
                t.name || '-',
                t.provider || '-',
                formatDate(t.startDate),
                String(t.hours || 0),
                t.status || '-',
            ]),
        });
    }

    // Alt Bilgi (Sayfa Numaraları + Tarih)
    const totalPages = doc.getNumberOfPages();
    const todayStr = formatDate(new Date().toISOString());
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setDrawColor(...PDF_COLORS.border);
        doc.line(margin, pageH - 13, pageW - margin, pageH - 13);
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...PDF_COLORS.textMuted);
        doc.text(`${ORG.companyFullName} - Gizli Kurumsal Personel Özgeçmişi • ${todayStr}`, margin, pageH - 8.5);
        doc.text(`Sayfa ${i} / ${totalPages}`, pageW - margin, pageH - 8.5, { align: 'right' });
    }

    const safeName = (p.displayName || 'Personel').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'Personel';
    doc.save(`${safeName} - Özgeçmiş (${new Date().getFullYear()}).pdf`);
}
