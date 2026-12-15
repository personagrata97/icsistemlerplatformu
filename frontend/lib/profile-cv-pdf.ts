import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ORG } from './org-config';
import { formatDate } from './format-utils';
import {
    PDF_COLORS,
    registerCorporateArialFont,
    getPdfFontFamily,
    drawCorporatePdfLogo,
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
 * modern kurumsal PDF Özgeçmiş (CV) üretir ve indirir.
 */
export async function exportPersonalCvPdf(workspace: ProfileWorkspaceData): Promise<void> {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    await registerCorporateArialFont(doc);
    const fontFamily = getPdfFontFamily();
    doc.setFont(fontFamily, 'normal');

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 16;

    // Üst Kurumsal Şerit
    doc.setFillColor(...PDF_COLORS.primary);
    doc.rect(0, 0, pageW, 3.5, 'F');

    await drawCorporatePdfLogo(doc, margin, 9, 34, 11);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.text);
    doc.text(ORG.companyFullName.toLocaleUpperCase('tr-TR'), pageW - margin, 13, { align: 'right' });

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.textMuted);
    doc.text(MODULE_UNIT_HEADERS[workspace.module] || MODULE_UNIT_HEADERS.portal, pageW - margin, 18, { align: 'right' });

    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.35);
    doc.line(margin, 24, pageW - margin, 24);

    // Kişi Başlık Bloğu
    let y = 32;
    const p = workspace.profile;
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(p.displayName || '-', margin, y);

    y += 6;
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.text);
    const subtitle = [p.title, p.department].filter(Boolean).join(' • ') || 'Kurum Çalışanı';
    doc.text(subtitle, margin, y);

    y += 5.5;
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_COLORS.textMuted);
    const contactLine = [
        p.registerNumber ? `Sicil No: ${p.registerNumber}` : null,
        p.email ? `E-posta: ${p.email}` : null,
        p.phoneNumber ? `Telefon: ${p.phoneNumber}` : null,
        p.jobStartDate ? `Kıdem: ${p.seniorityLabel}` : null,
    ].filter(Boolean).join('   |   ');
    doc.text(contactLine || '-', margin, y);
    y += 7;

    // Mesleki Özet
    if (p.summary) {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(...PDF_COLORS.border);
        const lines = doc.splitTextToSize(p.summary, pageW - margin * 2 - 8);
        const boxH = lines.length * 4.5 + 8;
        doc.roundedRect(margin, y, pageW - margin * 2, boxH, 2, 2, 'FD');
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...PDF_COLORS.text);
        doc.text(lines, margin + 4, y + 6);
        y += boxH + 6;
    }

    const drawSectionTitle = (title: string) => {
        if (y > pageH - 35) {
            doc.addPage();
            y = 18;
        }
        doc.setFillColor(...PDF_COLORS.primary);
        doc.rect(margin, y, 2.2, 5, 'F');
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(...PDF_COLORS.primary);
        doc.text(title, margin + 4.5, y + 4);
        y += 8;
    };

    // 1. İş Deneyimleri (Kurum içi mevcut görev + önceki deneyimler)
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
        drawSectionTitle('İŞ DENEYİMLERİ');
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            styles: { font: fontFamily, fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold' },
            head: [['Kurum', 'Pozisyon / Birim', 'Dönem', 'Açıklama']],
            body: expRows,
        });
        y = (doc as any).lastAutoTable.finalY + 7;
    }

    // 2. Kurum İçi Kariyer & Terfi Geçmişi
    if (workspace.cv.promotions.length > 0) {
        drawSectionTitle('KURUM İÇİ KARİYER VE TERFİ GEÇMİŞİ');
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            styles: { font: fontFamily, fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold' },
            head: [['Tarih', 'İşlem Türü', 'Unvan', 'Birim']],
            body: workspace.cv.promotions.map((pr: any) => [
                formatDate(pr.promotionDate),
                pr.type || 'Terfi',
                pr.title || '-',
                pr.department || '-',
            ]),
        });
        y = (doc as any).lastAutoTable.finalY + 7;
    }

    // 3. Öğrenim Bilgileri
    if (workspace.cv.education.length > 0) {
        drawSectionTitle('ÖĞRENİM BİLGİLERİ');
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            styles: { font: fontFamily, fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold' },
            head: [['Üniversite / Kurum', 'Bölüm', 'Derece', 'Mezuniyet']],
            body: workspace.cv.education.map((ed: any) => [
                ed.schoolName || '-',
                ed.department || '-',
                ed.degree || 'Lisans',
                ed.graduationYear ? String(ed.graduationYear) : '-',
            ]),
        });
        y = (doc as any).lastAutoTable.finalY + 7;
    }

    // 4. Sertifikalar & Yetkinlikler
    if (workspace.cv.certificates.length > 0 || p.skills.length > 0) {
        drawSectionTitle('MESLEKİ SERTİFİKALAR VE YETKİNLİKLER');
        if (workspace.cv.certificates.length > 0) {
            autoTable(doc, {
                startY: y,
                margin: { left: margin, right: margin },
                styles: { font: fontFamily, fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
                headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold' },
                head: [['Sertifika', 'Veren Kurum', 'Tarih']],
                body: workspace.cv.certificates.map((c: any) => [
                    c.name || '-',
                    c.provider || '-',
                    c.date || '-',
                ]),
            });
            y = (doc as any).lastAutoTable.finalY + 5;
        }
        if (p.skills.length > 0) {
            doc.setFont(fontFamily, 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(...PDF_COLORS.text);
            const skillsTxt = `Yetkinlikler: ${p.skills.join(', ')}`;
            const sLines = doc.splitTextToSize(skillsTxt, pageW - margin * 2);
            doc.text(sLines, margin, y + 3);
            y += sLines.length * 4.5 + 6;
        }
    }

    // 5. Eğitimler ve Yıllık CPE Özeti
    if (workspace.trainingSummary.trainings.length > 0) {
        drawSectionTitle(`EĞİTİMLER VE ${workspace.trainingSummary.year} YILI CPE (${workspace.trainingSummary.cpeCompletedHours} / ${workspace.trainingSummary.cpeTargetHours} SAAT)`);
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            styles: { font: fontFamily, fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
            headStyles: { fillColor: PDF_COLORS.primary, textColor: 255, fontStyle: 'bold' },
            head: [['Eğitim Adı', 'Kurum', 'Tarih', 'Saat', 'Durum']],
            body: workspace.trainingSummary.trainings.slice(0, 20).map((t: any) => [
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

    const safeName = (p.displayName || 'Personel').replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ_-]/g, '_');
    doc.save(`${safeName}_Ozgecmis_${new Date().getFullYear()}.pdf`);
}
