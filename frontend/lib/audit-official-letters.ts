import { dosyaAdi, dosyaIndir } from './dosya-indir';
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

/** Denetimde görevli müfettişler (ad ve ünvan); gözetim sorumlusu ekip listesinde yer almaz. */
export function extractAssignedAuditors(audit: any, staffList: any[] = []): OfficialLetterAuditor[] {
    return ((audit?.team ?? []) as OfficialLetterAuditor[]).map(u => ({ ...u, title: u.title || staffList.find(s => s.id === u.id)?.title || '' }));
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

export const YAZI_TURLERI: Record<string, string> = {
    ASSIGNMENT_LETTER: 'Denetim Görevlendirme Yazısı',
    OPENING_SCOPE_LETTER: 'Denetim Başlangıç ve Kapsam Mektubu',
    DRAFT_REPORT: 'Taslak Rapor Yazısı',
    FINAL_REPORT: 'Kesin Rapor Yazısı',
    OTHER: 'Diğer',
};
/** Eski kayıtlardaki tür adı */
export const yaziTuruAdi = (tur: string): string => YAZI_TURLERI[tur === 'NOTIFICATION' ? 'OPENING_SCOPE_LETTER' : tur] ?? tur;

/** Yazı türünün hazır konusu ve metni; kullanıcı pencerede değiştirebilir. */
export function yaziTaslagi(tur: string, audit: any, staffList: any[] = []): { subject: string; content: string } {
    const ad = audit?.title || 'Denetim';
    const kod = getAuditCode(audit, '');
    const konu = (metin: string) => `${kod && kod !== 'Kod Atanmamış' ? `${kod} - ` : ''}${ad} - ${metin}`;
    switch (tur) {
        case 'ASSIGNMENT_LETTER': return { subject: konu(YAZI_TURLERI[tur]), content: buildAssignmentLetterText(audit, staffList) };
        case 'OPENING_SCOPE_LETTER': return { subject: `${ad} - ${YAZI_TURLERI[tur]}`, content: buildOpeningScopeLetterText(audit, staffList) };
        case 'DRAFT_REPORT': return {
            subject: konu('Taslak Rapor'),
            content: `${formatTurkishUnitAddressing(audit?.department).to}\n\n"${ad}" kapsamında hazırlanan taslak denetim raporu değerlendirmenize sunulmuştur.\n\nBulgulara ilişkin görüşlerinizi, mutabakat durumunuzu ve aksiyon planlarınızı sisteme girmenizi rica ederiz.\n\n${ORG.departmentName}`,
        };
        case 'FINAL_REPORT': return {
            subject: konu('Kesin Rapor'),
            content: `${formatTurkishUnitAddressing(audit?.department).to}\n\n"${ad}" kapsamında hazırlanan denetim raporu kesinleşmiştir.\n\nBulgulara ilişkin aksiyonların belirlenen termin tarihlerine kadar tamamlanması gerekmektedir.\n\nBilgi edinilmesini rica ederiz.\n${ORG.departmentName}`,
        };
        default: return { subject: '', content: '' };
    }
}

type Parca = { tur: 'kunye'; satirlar: [string, string][] } | { tur: 'baslik' | 'madde' | 'metin'; metin: string };

/** Yazı metnini belge parçalarına ayırır: "Ad: değer" satırları künye tablosu, büyük harfli satırlar bölüm başlığı, • ile başlayanlar maddedir. */
export function yaziParcalari(icerik: string): Parca[] {
    const satirlar = icerik.split(/\r?\n/).map(x => x.trim());
    const kunye = (x?: string) => x?.match(/^([^:•"]{2,40}): (.+)$/);
    const parcalar: Parca[] = [];
    for (let i = 0; i < satirlar.length; i++) {
        const satir = satirlar[i];
        if (!satir) continue;
        const [k, sonraki] = [kunye(satir), kunye(satirlar[i + 1])];
        const son = parcalar[parcalar.length - 1];
        if (k && (sonraki || (son?.tur === 'kunye' && satirlar[i - 1]))) {
            if (son?.tur === 'kunye') son.satirlar.push([k[1], k[2]]);
            else parcalar.push({ tur: 'kunye', satirlar: [[k[1], k[2]]] });
        } else if (/^[•*-]\s+/.test(satir)) {
            parcalar.push({ tur: 'madde', metin: satir.replace(/^[•*-]\s+/, '') });
        } else {
            const baslik = satir.length <= 60 && /\p{L}{3}/u.test(satir) && satir === satir.toLocaleUpperCase('tr-TR') && !/[.;:]$/.test(satir);
            parcalar.push({ tur: baslik ? 'baslik' : 'metin', metin: satir });
        }
    }
    return parcalar;
}

/** Resmî yazının PDF'i, penceredeki metnin kendisinden üretilir. */
export async function yaziPdfIndir({ type, subject, content, tarih }: { type: string; subject: string; content: string; tarih?: string | null }, audit: any) {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const doc = new jsPDF('p', 'pt', 'a4');
    await registerCorporateArialFont(doc);
    const font = getPdfFontFamily();
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const x = 48;
    const genislik = pageW - x * 2;
    const alt = pageH - 54;
    const ust = 102;
    const belgeAdi = type === 'OTHER' ? subject : yaziTuruAdi(type);
    const buyuk = belgeAdi.toLocaleUpperCase('tr-TR');

    const cerceve = () => {
        drawPdfPageFrame(doc);
        if (!drawCorporatePdfLogo(doc, 38, 34, 128, 34)) {
            doc.setFont(font, 'bold').setFontSize(12).setTextColor(...PDF_COLORS.primaryDark);
            doc.text(ORG.companyName, 38, 54);
        }
        doc.setFont(font, 'bold').setFontSize(12).setTextColor(...PDF_COLORS.primaryDark);
        doc.text(doc.splitTextToSize(buyuk, pageW - 230).slice(0, 1), pageW - 38, 46, { align: 'right' });
        doc.setFont(font, 'normal').setFontSize(8.5).setTextColor(...PDF_COLORS.textMuted);
        doc.text(`${ORG.departmentName}  |  Tarih: ${formatDate(tarih || new Date())}`, pageW - 38, 60, { align: 'right' });
        doc.setDrawColor(...PDF_COLORS.border).setLineWidth(0.5);
        doc.line(38, 74, pageW - 38, 74);
        doc.setFontSize(8);
        doc.text('Şirket İçi', pageW / 2, pageH - 29, { align: 'center' });
    };
    let y = ust;
    const yer = (gereken: number) => {
        if (y + gereken <= alt) return;
        doc.addPage();
        cerceve();
        y = ust;
    };
    const yaz = (metin: string, { kalin = false, girinti = 0, bosluk = 10 } = {}) => {
        doc.setFont(font, kalin ? 'bold' : 'normal').setFontSize(10).setTextColor(...PDF_COLORS.text);
        const satirlar: string[] = doc.splitTextToSize(metin, genislik - girinti);
        satirlar.forEach((satir, i) => {
            yer(14);
            if (girinti && i === 0) {
                doc.setFillColor(...PDF_COLORS.primary);
                doc.circle(x + 10, y - 3, 2, 'F');
            }
            doc.text(satir, x + girinti, y);
            y += 14;
        });
        y += bosluk;
    };

    cerceve();
    const parcalar = yaziParcalari(content);
    parcalar.forEach((p, i) => {
        if (p.tur === 'kunye') {
            autoTable(doc, {
                startY: y - 4, margin: { left: x, right: x, top: ust - 10, bottom: 54 }, body: p.satirlar, theme: 'grid',
                styles: { font, fontSize: 9.5, cellPadding: { top: 5.5, bottom: 5.5, left: 8, right: 8 }, textColor: PDF_COLORS.text as any, lineColor: PDF_COLORS.border as any, lineWidth: 0.4, valign: 'middle' },
                columnStyles: { 0: { cellWidth: 155, fontStyle: 'bold', fillColor: PDF_COLORS.primaryLight as any, textColor: PDF_COLORS.primaryDark as any } },
                didDrawPage: d => { if (d.pageNumber > 1) cerceve(); },
            });
            y = (doc as any).lastAutoTable.finalY + 24;
        } else if (p.tur === 'baslik') {
            yer(50);
            doc.setFillColor(...PDF_COLORS.primary);
            doc.roundedRect(x, y - 9, 3.5, 13, 1.5, 1.5, 'F');
            doc.setFont(font, 'bold').setFontSize(10.5).setTextColor(...PDF_COLORS.primaryDark);
            doc.text(p.metin, x + 10, y + 1);
            y += 18;
        } else if (p.tur === 'madde') {
            yaz(p.metin, { girinti: 20, bosluk: parcalar[i + 1]?.tur === 'madde' ? 3 : 12 });
        } else {
            // Hitap (ilk satır) ve imza (son satır) koyu yazılır
            yaz(p.metin, { kalin: i === 0 || i === parcalar.length - 1 });
        }
    });
    dosyaIndir(doc.output('blob'), `${dosyaAdi(`${getAuditCode(audit, 'Denetim')} - ${belgeAdi}`)}.pdf`);
}
