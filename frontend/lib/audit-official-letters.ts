import { ORG } from './org-config';
import { formatDate } from './format-utils';
import { getAuditCode } from './audit-utils';
import {
    PDF_COLORS,
    registerCorporateArialFont,
    getPdfFontFamily,
    drawCorporatePdfLogo,
    drawPdfPageFrame,
} from './pdf-theme';

export interface OfficialLetterAuditor {
    id?: string;
    name: string;
    title?: string;
    role?: string;
}

/**
 * Denetim kaydından görevli müfettiş listesini (ad + unvan) çıkarır.
 * Gözetim Sorumlusu ayrı rolde tutulur; yalnızca görevli müfettişler listelenir (yoksa tüm ekip kullanılır).
 */
export function extractAssignedAuditors(audit: any, staffList: any[] = []): OfficialLetterAuditor[] {
    const rawList: OfficialLetterAuditor[] = [];

    // 1. İlişkisel teamMembers öncelikli
    if (Array.isArray(audit?.teamMembers) && audit.teamMembers.length > 0) {
        for (const tm of audit.teamMembers) {
            const u = tm?.user || tm;
            const name = u?.displayName || u?.name || tm?.name || '';
            if (!name) continue;
            const role = tm?.rol || tm?.role || '';
            const staffMatch = staffList.find(
                (s) => s.id === (u?.id || tm?.userId) || s.name === name || s.displayName === name,
            );
            rawList.push({
                id: u?.id || tm?.userId,
                name,
                title: u?.title || staffMatch?.title || tm?.title || '',
                role,
            });
        }
    }

    // 2. JSON team alanı (fallback)
    if (rawList.length === 0 && audit?.team) {
        let parsed: any[] = [];
        try {
            parsed = typeof audit.team === 'string' ? JSON.parse(audit.team) : audit.team;
        } catch {
            parsed = [];
        }
        if (Array.isArray(parsed)) {
            for (const item of parsed) {
                if (typeof item === 'string') {
                    const staffMatch = staffList.find((s) => s.id === item || s.name === item || s.displayName === item);
                    rawList.push({
                        id: staffMatch?.id || item,
                        name: staffMatch?.name || staffMatch?.displayName || item,
                        title: staffMatch?.title || '',
                        role: 'Müfettiş',
                    });
                } else if (item && (item.name || item.displayName || item.id)) {
                    const name = item.name || item.displayName || '';
                    const staffMatch = staffList.find((s) => s.id === item.id || (name && (s.name === name || s.displayName === name)));
                    rawList.push({
                        id: item.id || staffMatch?.id,
                        name: name || staffMatch?.name || staffMatch?.displayName || '',
                        title: item.title || staffMatch?.title || '',
                        role: item.role || item.rol || '',
                    });
                }
            }
        }
    }

    // Tekilleştir
    const unique: OfficialLetterAuditor[] = [];
    const seen = new Set<string>();
    for (const a of rawList) {
        const key = (a.name || '').trim().toLocaleLowerCase('tr-TR');
        if (!key || seen.has(key)) continue;
        seen.add(key);
        unique.push(a);
    }

    // Görevli müfettişleri (Gözetim Sorumlusu hariç) ayır; hiç yoksa tümünü döndür
    const inspectorsOnly = unique.filter((a) => {
        const r = (a.role || '').toLocaleLowerCase('tr-TR');
        return !r.includes('gözetim') && !r.includes('gözetmen') && !r.includes('supervisor');
    });

    return inspectorsOnly.length > 0 ? inspectorsOnly : unique;
}

/**
 * "Yasin KÖKTAŞ (Yetkili Müfettiş Yardımcısı), Taha UZUN (Müfettiş Yardımcısı)" formatında dizge üretir.
 */
export function formatAuditorsWithTitles(audit: any, staffList: any[] = []): string {
    const auditors = extractAssignedAuditors(audit, staffList);
    if (auditors.length === 0) return 'Atanmamış';
    return auditors
        .map((a) => (a.title ? `${a.name} (${a.title})` : a.name))
        .join(', ');
}

/**
 * "Sayın Yasin KÖKTAŞ, Sayın Taha UZUN" hitabını üretir.
 */
export function formatAuditorSalutation(audit: any, staffList: any[] = []): string {
    const auditors = extractAssignedAuditors(audit, staffList);
    if (auditors.length === 0) return 'Sayın Görevli Müfettişler';
    return auditors.map((a) => `Sayın ${a.name}`).join(', ');
}

/**
 * Birim adına Türkçe doğru yönelme eki ve ikinci çoğul iyelik hitabı üretir.
 * Örn: "Mali İşler Direktörlüğü" -> to: "Mali İşler Direktörlüğüne", possessive: "Direktörlüğünüz"
 */
export function formatTurkishUnitAddressing(unitName?: string): { to: string; possessive: string } {
    const clean = (unitName || 'İlgili Birim').trim();
    const lower = clean.toLocaleLowerCase('tr-TR');

    if (lower.endsWith('direktörlüğü')) {
        return { to: `${clean}ne`, possessive: 'Direktörlüğünüz' };
    }
    if (lower.endsWith('müdürlüğü')) {
        return { to: `${clean}ne`, possessive: 'Müdürlüğünüz' };
    }
    if (lower.endsWith('başkanlığı')) {
        return { to: `${clean}na`, possessive: 'Başkanlığınız' };
    }
    if (lower.endsWith('şubesi')) {
        return { to: `${clean}ne`, possessive: 'Şubeniz' };
    }
    if (lower.endsWith('birimi')) {
        return { to: `${clean}ne`, possessive: 'Biriminiz' };
    }
    if (lower.endsWith('servisi')) {
        return { to: `${clean}ne`, possessive: 'Servisiniz' };
    }
    if (lower.endsWith('departmanı')) {
        return { to: `${clean}na`, possessive: 'Departmanınız' };
    }
    return { to: `${clean} Birimine`, possessive: 'Biriminiz' };
}

/**
 * Kapsam metnini satır/madde listesine ayırır.
 */
export function parseScopeBulletItems(scope?: string): string[] {
    if (!scope || !scope.trim()) return [];
    return scope
        .split(/\r?\n/)
        .map((line) => line.replace(/^[\s•\-\*–—]+/, '').trim())
        .filter(Boolean);
}

/**
 * Denetim türüne göre 5. maddedeki rapor adını döndürür (örn. "Süreç Denetimi" -> "Süreç Denetim Raporu").
 */
export function getReportLabelForAuditType(auditType?: string): string {
    const t = (auditType || 'Süreç Denetimi').trim();
    const lower = t.toLocaleLowerCase('tr-TR');
    if (lower.includes('süreç')) return 'Süreç Denetim Raporu';
    if (lower.includes('şube')) return 'Şube Denetim Raporu';
    if (lower.includes('bilgi teknoloji') || lower.startsWith('bt')) return 'Bilgi Teknolojileri Denetim Raporu';
    if (lower.includes('uyum')) return 'Uyum Denetim Raporu';
    if (lower.includes('birim')) return 'Birim Denetim Raporu';
    if (lower.includes('inceleme')) return 'İnceleme Raporu';
    if (lower.includes('soruşturma')) return 'Soruşturma Raporu';
    if (lower.includes('takip')) return 'Takip Denetim Raporu';
    if (lower.includes('danışman')) return 'Danışmanlık Raporu';
    return 'İç Denetim Raporu';
}

function getAuditPeriodDisplay(audit: any): string {
    if (audit?.period && String(audit.period).trim()) return String(audit.period).trim();
    const start = formatDate(audit?.plannedStartDate || audit?.startDate);
    const end = formatDate(audit?.plannedEndDate || audit?.endDate);
    if (start !== '-' && end !== '-') return `${start} - ${end}`;
    return '-';
}

/**
 * DENETİM GÖREVLENDİRME YAZISI — Kanonik metin içeriği (İletişim günlüğü / mail şablonu için)
 */
export function buildAssignmentLetterText(audit: any, staffList: any[] = []): string {
    const auditCode = getAuditCode(audit, '-');
    const title = audit?.title || 'Denetim Görevi';
    const type = audit?.type || 'Süreç Denetimi';
    const period = getAuditPeriodDisplay(audit);
    const unit = audit?.department || audit?.AuditableUnit?.name || audit?.auditableUnit?.name || 'İlgili Birim';
    const startDate = formatDate(audit?.plannedStartDate || audit?.startDate);
    const endDate = formatDate(audit?.plannedEndDate || audit?.endDate);
    const auditorsLine = formatAuditorsWithTitles(audit, staffList);
    const salutation = formatAuditorSalutation(audit, staffList);
    const objective =
        audit?.objective?.trim() ||
        'Denetimin amacı; süreçte yürütülen işlemlerin iç düzenlemelere ve mevzuata uygunluğu ile sürece ilişkin kontrollerin etkinliğinin değerlendirilmesidir.';
    const scopeItems = parseScopeBulletItems(audit?.scope);
    const scopeBlock =
        scopeItems.length > 0
            ? `Denetim, ${period} dönemine ilişkin olarak aşağıdaki işlem gruplarını kapsar:\n${scopeItems.map((i) => `• ${i}`).join('\n')}`
            : `Denetim, ${period} dönemine ilişkin süreç ve kontrol faaliyetlerini kapsar.`;
    const reportLabel = getReportLabelForAuditType(type);

    return `${salutation}

Aşağıda bilgileri yer alan denetim görevinin yürütülmesi hususunda görevlendirilmiş bulunmaktasınız.

Denetim No: ${auditCode}
Denetim Adı: ${title}
Denetim Türü: ${type}
Denetim Dönemi: ${period}
Denetlenen Birim: ${unit}
Denetim Başlangıç Tarihi: ${startDate}
Planlanan Bitiş Tarihi: ${endDate}
Görevli Müfettişler: ${auditorsLine}

AMAÇ
${objective}

KAPSAM
${scopeBlock}

DENETİMİN YÜRÜTÜLMESİ
Denetim, Teftiş Kurulu Müdürlüğü Politikası ile İç Denetim Metodolojisi Prosedürü esaslarına göre yürütülür. Bu kapsamda;
• Çalışma programı hazırlanarak kontrol ve onay sürecine sunulur.
• Denetim Başlangıç ve Kapsam Mektubu denetlenen birime iletilir.
• Yapılan çalışmalar çalışma kâğıtları ile belgelendirilir.
• Tespitler mutabakat sağlanmak üzere denetlenen birimle paylaşılır ve denetim kapanış toplantısı ile sonlandırılır.
• Denetim sonuçları ${reportLabel} ile raporlanır.

Gereğini rica ederiz.
${ORG.departmentName}`;
}

/**
 * DENETİM BAŞLANGIÇ VE KAPSAM MEKTUBU — Kanonik metin içeriği (İletişim günlüğü / mail şablonu için)
 */
export function buildOpeningScopeLetterText(audit: any, staffList: any[] = []): string {
    const title = audit?.title || 'Denetim Görevi';
    const type = audit?.type || 'Süreç Denetimi';
    const period = getAuditPeriodDisplay(audit);
    const unit = audit?.department || audit?.AuditableUnit?.name || audit?.auditableUnit?.name || 'İlgili Birim';
    const startDate = formatDate(audit?.plannedStartDate || audit?.startDate);
    const endDate = formatDate(audit?.plannedEndDate || audit?.endDate);
    const auditorsLine = formatAuditorsWithTitles(audit, staffList);
    const { to, possessive } = formatTurkishUnitAddressing(unit);
    const objective =
        audit?.objective?.trim() ||
        'Denetimin amacı; süreçte yürütülen işlemlerin iç düzenlemelere ve mevzuata uygunluğu ile sürece ilişkin kontrollerin etkinliğinin değerlendirilmesidir.';
    const scopeItems = parseScopeBulletItems(audit?.scope);
    const scopeBlock =
        scopeItems.length > 0
            ? `Denetim, ${period} dönemine ilişkin olarak aşağıdaki işlem gruplarını kapsar:\n${scopeItems.map((i) => `• ${i}`).join('\n')}`
            : `Denetim, ${period} dönemine ilişkin süreç ve kontrol faaliyetlerini kapsar.`;

    return `${to}

"${title}" kapsamında Teftiş Kurulu Müdürlüğünce yürütülecek denetime ait bilgiler aşağıda yer almaktadır.

Denetim Adı: ${title}
Denetim Türü: ${type}
Denetim Dönemi: ${period}
Denetlenen Birim: ${unit}
Denetim Başlangıç Tarihi: ${startDate}
Planlanan Bitiş Tarihi: ${endDate}
Görevli Müfettişler: ${auditorsLine}

AMAÇ
${objective}

KAPSAM
${scopeBlock}

Denetim süresince görevli müfettişlerce gerekli denetim teknikleri uygulanacak, ihtiyaç duyulan bilgi ve belgeler talep edilecektir. Tespitler mutabakat sağlanmak üzere ${possessive} ile paylaşılacaktır. Denetim kapsamı ve süresi gerekli görülen hâllerde değiştirilebilir.

Bilgi edinilmesini rica ederiz.
${ORG.departmentName}`;
}

/**
 * Modern Kurumsal Resmi Yazı PDF Çizim Motoru (Emlak Katılım Tasarruf Finansman AŞ — Teftiş Kurulu Müdürlüğü)
 * Gönderilen resmi şablonların içeriğini birebir korur, sistemin modern kurumsal PDF diliyle üretir.
 */
async function renderOfficialLetterPDF(
    kind: 'ASSIGNMENT' | 'OPENING_SCOPE',
    audit: any,
    staffList: any[] = [],
) {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');

    const doc = new jsPDF('p', 'pt', 'a4');
    await registerCorporateArialFont(doc);
    const font = getPdfFontFamily();

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const marginX = 48;
    const contentW = pageW - marginX * 2;

    const auditCode = getAuditCode(audit, '-');
    const title = audit?.title || 'Denetim Görevi';
    const type = audit?.type || 'Süreç Denetimi';
    const period = getAuditPeriodDisplay(audit);
    const unit = audit?.department || audit?.AuditableUnit?.name || audit?.auditableUnit?.name || 'İlgili Birim';
    const startDate = formatDate(audit?.plannedStartDate || audit?.startDate);
    const endDate = formatDate(audit?.plannedEndDate || audit?.endDate);
    const auditorsLine = formatAuditorsWithTitles(audit, staffList);
    const docDate = formatDate(new Date());

    const headerTitle =
        kind === 'ASSIGNMENT' ? 'DENETİM GÖREVLENDİRME YAZISI' : 'DENETİM BAŞLANGIÇ VE KAPSAM MEKTUBU';

    const drawHeaderAndFooterOnPage = () => {
        // İnce kurumsal çerçeve
        drawPdfPageFrame(doc);

        // Üst kurumsal yeşil ince aksan şeridi (çerçeve içi modern dokunuş)
        doc.setFillColor(...PDF_COLORS.primary);
        doc.rect(20.5, 20.5, pageW - 41, 4, 'F');

        // Sol üst: Emlak Katılım logosu
        const hasLogo = drawCorporatePdfLogo(doc, 38, 34, 128, 34);
        if (!hasLogo) {
            doc.setFont(font, 'bold');
            doc.setFontSize(12);
            doc.setTextColor(...PDF_COLORS.primaryDark);
            doc.text('Emlak Katılım Tasarruf Finansman AŞ', 38, 54);
        }

        // Sağ üst: Belge Başlığı + Tarih
        doc.setFont(font, 'bold');
        doc.setFontSize(12.5);
        doc.setTextColor(...PDF_COLORS.primaryDark);
        doc.text(headerTitle, pageW - 38, 49, { align: 'right' });

        doc.setFont(font, 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...PDF_COLORS.textMuted);
        doc.text(`${ORG.departmentName}  |  Tarih: ${docDate}`, pageW - 38, 63, { align: 'right' });

        // Modern ince ayırıcı çizgi (yeşil + gri)
        doc.setDrawColor(...PDF_COLORS.primary);
        doc.setLineWidth(1.2);
        doc.line(38, 76, 130, 76);
        doc.setDrawColor(...PDF_COLORS.border);
        doc.setLineWidth(0.5);
        doc.line(130, 76, pageW - 38, 76);

        // Alt bilgi: Şirket İçi | Internal Use Only (Kurumsal turuncu/amber tonu)
        doc.setFont(font, 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(217, 119, 6); // #D97706
        doc.text('Şirket İçi | Internal Use Only', pageW / 2, pageH - 29, { align: 'center' });
    };

    const ensureSpace = (needed: number, curY: number): number => {
        if (curY + needed > pageH - 54) {
            doc.addPage();
            drawHeaderAndFooterOnPage();
            return 98;
        }
        return curY;
    };

    const drawSectionHeading = (label: string, curY: number): number => {
        const y = ensureSpace(36, curY);
        // Sol küçük modern yeşil şerit
        doc.setFillColor(...PDF_COLORS.primary);
        doc.roundedRect(marginX, y - 9, 3.5, 13, 1.5, 1.5, 'F');
        doc.setFont(font, 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(...PDF_COLORS.primaryDark);
        doc.text(label, marginX + 10, y + 1);
        return y + 17;
    };

    const drawBulletList = (items: string[], startY: number): number => {
        let y = startY;
        doc.setFont(font, 'normal');
        doc.setFontSize(9.8);
        doc.setTextColor(...PDF_COLORS.text);
        for (const item of items) {
            const wrapped = doc.splitTextToSize(item, contentW - 22);
            y = ensureSpace(wrapped.length * 14 + 6, y);
            // Modern yeşil nokta
            doc.setFillColor(...PDF_COLORS.primary);
            doc.circle(marginX + 10, y - 3, 2.2, 'F');
            doc.text(wrapped, marginX + 20, y);
            y += wrapped.length * 13.8 + 4;
        }
        return y;
    };

    // İlk sayfa başlık/altbilgi
    drawHeaderAndFooterOnPage();
    let y = 102;

    // 1. HİTAP VE GİRİŞ PARAGRAFI
    const { to, possessive } = formatTurkishUnitAddressing(unit);
    const salutation = kind === 'ASSIGNMENT' ? formatAuditorSalutation(audit, staffList) : to;
    const introText =
        kind === 'ASSIGNMENT'
            ? 'Aşağıda bilgileri yer alan denetim görevinin yürütülmesi hususunda görevlendirilmiş bulunmaktasınız.'
            : `${title} kapsamında Teftiş Kurulu Müdürlüğünce yürütülecek denetime ait bilgiler aşağıda yer almaktadır.`;

    doc.setFont(font, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PDF_COLORS.text);
    doc.text(salutation, marginX, y);
    y += 18;

    doc.setFont(font, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.text);
    const introLines = doc.splitTextToSize(introText, contentW);
    doc.text(introLines, marginX, y);
    y += introLines.length * 14 + 8;

    // 2. MODERN KÜNYE TABLOSU
    const metaRows: [string, string][] = [
        ...(kind === 'ASSIGNMENT' ? ([['Denetim No', auditCode]] as [string, string][]) : []),
        ['Denetim Adı', title],
        ['Denetim Türü', type],
        ['Denetim Dönemi', period],
        ['Denetlenen Birim', unit],
        ['Denetim Başlangıç Tarihi', startDate],
        ['Planlanan Bitiş Tarihi', endDate],
        ['Görevli Müfettişler', auditorsLine],
    ];

    autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        body: metaRows,
        theme: 'grid',
        styles: {
            font,
            fontSize: 9.5,
            cellPadding: { top: 5.5, bottom: 5.5, left: 8, right: 8 },
            textColor: PDF_COLORS.text as any,
            lineColor: PDF_COLORS.border as any,
            lineWidth: 0.4,
            valign: 'middle',
        },
        columnStyles: {
            0: {
                cellWidth: 155,
                fontStyle: 'bold',
                fillColor: PDF_COLORS.primaryLight as any,
                textColor: PDF_COLORS.primaryDark as any,
            },
            1: {
                fillColor: PDF_COLORS.white as any,
            },
        },
    });

    y = ((doc as any).lastAutoTable?.finalY || y + 140) + 22;

    // 3. AMAÇ
    y = drawSectionHeading('AMAÇ', y);
    const objectiveText =
        audit?.objective?.trim() ||
        'Denetimin amacı; ilgili süreçlerde yürütülen işlemlerin iç düzenlemelere ve mevzuata uygunluğu ile sürece ilişkin kontrollerin etkinliğinin değerlendirilmesidir.';
    doc.setFont(font, 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(...PDF_COLORS.text);
    const objLines = doc.splitTextToSize(objectiveText, contentW);
    y = ensureSpace(objLines.length * 14 + 12, y);
    doc.text(objLines, marginX, y);
    y += objLines.length * 14 + 14;

    // 4. KAPSAM
    y = drawSectionHeading('KAPSAM', y);
    const scopeLead = `Denetim, ${period} dönemine ilişkin olarak aşağıdaki işlem gruplarını kapsar:`;
    const scopeItems = parseScopeBulletItems(audit?.scope);

    doc.setFont(font, 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(...PDF_COLORS.text);

    if (scopeItems.length > 0) {
        const leadLines = doc.splitTextToSize(scopeLead, contentW);
        y = ensureSpace(leadLines.length * 14 + 10, y);
        doc.text(leadLines, marginX, y);
        y += leadLines.length * 14 + 6;
        y = drawBulletList(scopeItems, y);
        y += 8;
    } else {
        const fallbackScope = doc.splitTextToSize(
            `Denetim, ${period} dönemine ilişkin süreç, işlem ve iç kontrol faaliyetlerinin tamamını kapsar.`,
            contentW,
        );
        y = ensureSpace(fallbackScope.length * 14 + 10, y);
        doc.text(fallbackScope, marginX, y);
        y += fallbackScope.length * 14 + 10;
    }

    // 5. BELGE TÜRÜNE ÖZEL SON BÖLÜM
    if (kind === 'ASSIGNMENT') {
        y = drawSectionHeading('DENETİMİN YÜRÜTÜLMESİ', y);
        const execIntro =
            'Denetim, Teftiş Kurulu Müdürlüğü Politikası ile İç Denetim Metodolojisi Prosedürü esaslarına göre yürütülür. Bu kapsamda;';
        doc.setFont(font, 'normal');
        doc.setFontSize(9.8);
        doc.setTextColor(...PDF_COLORS.text);
        const execLines = doc.splitTextToSize(execIntro, contentW);
        y = ensureSpace(execLines.length * 14 + 10, y);
        doc.text(execLines, marginX, y);
        y += execLines.length * 14 + 6;

        const reportLabel = getReportLabelForAuditType(type);
        y = drawBulletList(
            [
                'Çalışma programı hazırlanarak kontrol ve onay sürecine sunulur.',
                'Denetim Başlangıç ve Kapsam Mektubu denetlenen birime iletilir.',
                'Yapılan çalışmalar çalışma kâğıtları ile belgelendirilir.',
                'Tespitler mutabakat sağlanmak üzere denetlenen birimle paylaşılır ve denetim kapanış toplantısı ile sonlandırılır.',
                `Denetim sonuçları ${reportLabel} ile raporlanır.`,
            ],
            y,
        );
        y += 14;
    } else {
        const closingNote = `Denetim süresince görevli müfettişlerce gerekli denetim teknikleri uygulanacak, ihtiyaç duyulan bilgi ve belgeler talep edilecektir. Tespitler mutabakat sağlanmak üzere ${possessive} ile paylaşılacaktır. Denetim kapsamı ve süresi gerekli görülen hâllerde değiştirilebilir.`;
        doc.setFont(font, 'normal');
        doc.setFontSize(9.8);
        doc.setTextColor(...PDF_COLORS.text);
        const noteLines = doc.splitTextToSize(closingNote, contentW);
        y = ensureSpace(noteLines.length * 14 + 28, y);
        doc.text(noteLines, marginX, y);
        y += noteLines.length * 14 + 14;
    }

    // 6. KAPANIŞ & İMZA BLOĞU
    y = ensureSpace(52, y);
    doc.setFont(font, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.text);
    doc.text(kind === 'ASSIGNMENT' ? 'Gereğini rica ederiz.' : 'Bilgi edinilmesini rica ederiz.', marginX, y);
    y += 20;

    doc.setFont(font, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PDF_COLORS.primaryDark);
    doc.text(ORG.departmentName, marginX, y);

    const safeCode = (auditCode || 'DENETIM').replace(/[^a-zA-Z0-9ÇĞİÖŞÜçğıöşü_-]/g, '_');
    const suffix = kind === 'ASSIGNMENT' ? 'Denetim_Gorevlendirme_Yazisi' : 'Denetim_Baslangic_ve_Kapsam_Mektubu';
    doc.save(`${safeCode}_${suffix}.pdf`);
}

export async function exportAssignmentLetterPDF(audit: any, staffList: any[] = []) {
    return renderOfficialLetterPDF('ASSIGNMENT', audit, staffList);
}

export async function exportOpeningScopeLetterPDF(audit: any, staffList: any[] = []) {
    return renderOfficialLetterPDF('OPENING_SCOPE', audit, staffList);
}
