// PDF kütüphaneleri yalnızca dışa aktarma fonksiyonlarında dinamik olarak yüklenir
import { acikBulguMu, BULGU } from './finding-status';
import type { AuditStaff } from './audit-api';
import {
    getRiskColorHex,
    getRiskBadgeClass as _getRiskBadgeClass,
    getRiskScoreColor as _getRiskScoreColor,
    getRiskLevelFromScore as _getRiskLevelFromScore,
} from './risk-colors';
import { formatDate, formatDateTime, formatPhone, getPhotoUrl } from './format-utils';
export { formatDate, formatDateTime, formatPhone, getPhotoUrl };

/** Merkezi denetim kodu gösterimi. Ham veritabanı kimliği asla ekrana basılmaz. */
export const AUDIT_CODE_PLACEHOLDER = 'Kod Atanmamış';
export const getAuditCode = (audit: any, fallback: string = AUDIT_CODE_PLACEHOLDER): string => {
    const code = audit?.auditCode || audit?.code;
    return code && String(code).trim() && String(code) !== 'undefined' ? String(code) : fallback;
};

export const extractYear = (dateValue: any) => {
    if (!dateValue) return null;
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return null;
    return d.getFullYear().toString();
};

export const filterByYear = (items: any[], dateFieldPriorities: string[], selectedYear: string) => {
    if (selectedYear === 'Tümü') return items;
    return items.filter(item => {
        // Check fields in priority order to prevent duplicate multi-year counting
        for (const field of dateFieldPriorities) {
            if (item[field]) {
                return extractYear(item[field]) === selectedYear;
            }
        }
        return false;
    });
};

// Risk Renkleri - Merkezi frontend/lib/risk-colors.ts Tek Kaynağına Delege Edilir
// (Düşük=Sarı, Orta=Turuncu, Yüksek=Kırmızı, Kritik=Bordo)
export const getRiskColor = getRiskColorHex;
export const getRiskBadgeClass = _getRiskBadgeClass;
export const getRiskScoreColor = _getRiskScoreColor;
export const getRiskLevelFromScore = _getRiskLevelFromScore;

export const getAuditCycleFromScore = (score: number): number => {
    if (score >= 85) return 1;
    if (score >= 65) return 2;
    if (score >= 40) return 3;
    return 5;
};

// formatDate, formatDateTime, formatPhone ve getPhotoUrl merkezi ./format-utils modülünden re-export edilir.

// ============================================================
// METİN BİÇİMLENDİRME
// ============================================================

import React from 'react';
export const renderSmartText = (text: string): React.ReactNode[] | null => {
    if (!text) return null;
    const parts = text.split(/([\w.-]+@[\w.-]+\.\w+)|(".*?")|([A-Z]{2,4}-\d{4}-\d{3,4})|(Alıcı:|Sorumlu:|Gerekçe:|Açıklama:)/g);
    return parts.map((part, i) => {
        if (!part) return null;
        if (/^[\w.-]+@[\w.-]+\.\w+$/.test(part)) return React.createElement('a', { key: i, href: `mailto:${part}`, className: "font-bold text-blue-600 hover:text-blue-800 hover:underline" }, part);
        if (/^".*"$/.test(part)) return React.createElement('span', { key: i, className: "font-bold text-slate-900 bg-slate-100/50 px-1 rounded mx-0.5" }, part);
        if (/^[A-Z]{2,4}-\d{4}-\d{3,4}$/.test(part)) return React.createElement('span', { key: i, className: "inline-flex items-center px-1.5 py-0.5 bg-slate-200/70 text-slate-700 text-2xs font-bold rounded font-mono mx-0.5 border border-slate-300/50" }, part);
        if (/^(Alıcı:|Sorumlu:|Gerekçe:|Açıklama:)$/.test(part)) return React.createElement('span', { key: i, className: "font-extrabold text-slate-800" }, part);
        return React.createElement('span', { key: i }, part);
    });
};

// Eski senkron süre hesaplama (takvim günü) - Asenkronun zor olduğu yerlerde uyumluluk için
export const calculateDuration = (startDate?: string, endDate?: string): number => {
    if (!startDate || !endDate) return 0;
    try {
        const parseDateSafe = (val: string): Date => {
            const trMatch = String(val).trim().match(/^(\d{2})\.(\d{2})\.(\d{4})/);
            if (trMatch) {
                return new Date(Number(trMatch[3]), Number(trMatch[2]) - 1, Number(trMatch[1]));
            }
            return new Date(val);
        };
        const start = parseDateSafe(startDate);
        const end = parseDateSafe(endDate);
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
        const diffTime = Math.max(0, end.getTime() - start.getTime());
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    } catch {
        return 0;
    }
};

// ============================================================
// M16: BULGU SÜRE ÖLÇÜMLERİ VE BİRİM KARNESİ
// ============================================================

// Risk seviyesine göre maksimum cevaplanma süreleri (iş günü)
export const SLA_TANIMLARI: Record<string, { cevaplanmaSuresi: number; gidermeHedefSuresi: number }> = {
    'Kritik': { cevaplanmaSuresi: 5, gidermeHedefSuresi: 30 },
    'Yüksek': { cevaplanmaSuresi: 10, gidermeHedefSuresi: 60 },
    'Orta': { cevaplanmaSuresi: 15, gidermeHedefSuresi: 90 },
    'Düşük': { cevaplanmaSuresi: 20, gidermeHedefSuresi: 180 },
};

// Bulgu cevaplanma süresi hesaplama (tebliğ tarihi → birim yanıt tarihi)
export const hesaplaCevaplanmaSuresi = (tebligTarihi?: string, yanitTarihi?: string): number | null => {
    if (!tebligTarihi || !yanitTarihi) return null;
    return calculateDuration(tebligTarihi, yanitTarihi);
};

// Bulgu giderilme süresi hesaplama (açılma tarihi → kapatılma tarihi)
export const hesaplaGiderulmeSuresi = (acilmaTarihi?: string, kapatilmaTarihi?: string): number | null => {
    if (!acilmaTarihi || !kapatilmaTarihi) return null;
    return calculateDuration(acilmaTarihi, kapatilmaTarihi);
};

// SLA uyum kontrolü
export const slaUyumKontrolu = (riskSeviyesi: string, gercekSure: number | null, slaAlani: 'cevaplanmaSuresi' | 'gidermeHedefSuresi'): 'uyumlu' | 'uyumsuz' | 'belirsiz' => {
    if (gercekSure === null) return 'belirsiz';
    const sla = SLA_TANIMLARI[riskSeviyesi];
    if (!sla) return 'belirsiz';
    return gercekSure <= sla[slaAlani] ? 'uyumlu' : 'uyumsuz';
};

// Bulgu yaşlandırma hesaplama (kaç gündür açık)
export const hesaplaBulguYasi = (acilmaTarihi?: string, kapanmaTarihi?: string): number => {
    if (!acilmaTarihi) return 0;
    const bitisTarihi = kapanmaTarihi || new Date().toISOString();
    return calculateDuration(acilmaTarihi, bitisTarihi);
};

// Birim Karnesi hesaplama yardımcısı
export interface BirimKarnesi {
    birimAdi: string;
    toplamBulgu: number;
    acikBulgu: number;
    kapaliBulgu: number;
    tekrarlayanBulgu: number;
    ortalamaCevaplanmaSuresi: number;
    ortalamaGiderulmeSuresi: number;
    slaUyumOrani: number; // yüzde
    riskDagilimi: Record<string, number>;
}

export const hesaplaBirimKarnesi = (birimAdi: string, bulgular: any[]): BirimKarnesi => {
    const birimBulgulari = bulgular.filter(b => b.unitName === birimAdi || b.department === birimAdi);
    const acik = birimBulgulari.filter(acikBulguMu);
    const kapali = birimBulgulari.filter(b => b.status === BULGU.TAMAMLANDI);
    const tekrarlayan = birimBulgulari.filter(b => b.isRepeatFinding || b.isRecurring);

    // Cevaplanma süreleri
    const cevaplanmaSureleri = birimBulgulari
        .map(b => hesaplaCevaplanmaSuresi(b.notifiedAt, b.respondedAt))
        .filter((s): s is number => s !== null);
    const ortCevaplanma = cevaplanmaSureleri.length > 0
        ? Math.round(cevaplanmaSureleri.reduce((a, b) => a + b, 0) / cevaplanmaSureleri.length)
        : 0;

    // Giderilme süreleri
    const giderulmeSureleri = kapali
        .map(b => hesaplaGiderulmeSuresi(b.createdAt, b.closedAt || b.updatedAt))
        .filter((s): s is number => s !== null);
    const ortGiderulme = giderulmeSureleri.length > 0
        ? Math.round(giderulmeSureleri.reduce((a, b) => a + b, 0) / giderulmeSureleri.length)
        : 0;

    // SLA uyum
    const slaKontrolleri = birimBulgulari.map(b => {
        const sure = hesaplaCevaplanmaSuresi(b.notifiedAt, b.respondedAt);
        return slaUyumKontrolu(b.riskLevel || b.risk || 'Orta', sure, 'cevaplanmaSuresi');
    }).filter(s => s !== 'belirsiz');
    const slaUyumlu = slaKontrolleri.filter(s => s === 'uyumlu').length;
    const slaOran = slaKontrolleri.length > 0 ? Math.round((slaUyumlu / slaKontrolleri.length) * 100) : 100;

    // Risk dağılımı
    const riskDagilimi: Record<string, number> = {};
    birimBulgulari.forEach(b => {
        const risk = b.riskLevel || b.risk || 'Belirtilmemiş';
        riskDagilimi[risk] = (riskDagilimi[risk] || 0) + 1;
    });

    return {
        birimAdi,
        toplamBulgu: birimBulgulari.length,
        acikBulgu: acik.length,
        kapaliBulgu: kapali.length,
        tekrarlayanBulgu: tekrarlayan.length,
        ortalamaCevaplanmaSuresi: ortCevaplanma,
        ortalamaGiderulmeSuresi: ortGiderulme,
        slaUyumOrani: slaOran,
        riskDagilimi,
    };
};

// Etik Bildirim Kategorileri - Tek Kaynak Doğruluk Noktası
export const ETHICS_CATEGORIES = [
    { value: 'Yolsuzluk', label: 'Yolsuzluk ve Rüşvet' },
    { value: 'Hırsızlık', label: 'Hırsızlık, Zimmet ve Varlıkların Kötüye Kullanımı' },
    { value: 'MaliSuclar', label: 'Mali Suçlar ve Kayıt Hileleri' },
    { value: 'Cikar', label: 'Çıkar Çatışması' },
    { value: 'Mobbing', label: 'Mobbing (Psikolojik Taciz)' },
    { value: 'Taciz', label: 'Cinsel Taciz ve Şiddet' },
    { value: 'Ayrimcilik', label: 'Ayrımcılık ve Eşitsizlik' },
    { value: 'BilgiGuvenligi', label: 'Bilgi Güvenliği ve KVKK İhlali' },
    { value: 'Tedarikci', label: 'Tedarikçi ve İş Ortağı İhlalleri' },
    { value: 'Mevzuat', label: 'Mevzuat ve Kurum Politikalarına Aykırılık' },
    { value: 'ISG', label: 'Çevre, İş Sağlığı ve Güvenliği' },
    { value: 'Itibar', label: 'Kurum İtibarını Zedeleyici Eylemler' },
    { value: 'Diger', label: 'Diğer' }
];

export const DISCIPLINARY_ACTIONS = [
    { value: 'Dikkat Çekme', label: 'Dikkat Çekme', subtitle: 'Madde 6 — Yazılı ikaz (ceza sayılmaz, özlük dosyasında tutulur)' },
    { value: 'İhtar', label: 'İhtar', subtitle: 'Madde 8 — Yazılı kusur bildirimi' },
    { value: 'Kınama', label: 'Kınama', subtitle: 'Madde 9 — Terfi 1 yıl engellenir' },
    { value: 'Ağır Kınama', label: 'Ağır Kınama', subtitle: 'Madde 10 — Terfi 2 yıl engellenir' },
    { value: 'İşten Çıkarma', label: 'İşten Çıkarma', subtitle: 'Madde 11 — İhbarsız ve tazminatsız haklı fesih' },
    { value: 'İkale / Bildirimli Fesih', label: 'İkale / Bildirimli Fesih', subtitle: 'Madde 11 — Disiplin Komitesi önerisi' },
    { value: 'Görevden Uzaklaştırma', label: 'Görevden Uzaklaştırma', subtitle: 'Madde 14 — Geçici tedbir (Teftiş teklifi + GM onayı)' },
    { value: 'Şirket Kaybı Tahsilatı', label: 'Şirket Kaybı Tahsilatı', subtitle: 'Madde 18 — Mali sorumluluk / zarar tahsilatı' },
    { value: 'Savcılığa Suç Duyurusu', label: 'Savcılığa Suç Duyurusu', subtitle: 'Madde 5 / 17 / 18 — Yargı yoluna başvuru' },
];

export const INVESTIGATION_DISCIPLINARY_OPTIONS = [
    { value: 'Karar Bekleniyor', label: 'Karar Bekleniyor' },
    { value: 'Disiplin Cezası Gerekli Görülmedi', label: 'Disiplin Cezası Gerekli Görülmedi' },
    ...DISCIPLINARY_ACTIONS,
];

export const exportMutabakatFormuPDF = async (finding: any, audit?: any) => {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const { PDF_COLORS, applyPdfTemplate, drawPdfSectionHeader, PDF_CONTENT_START_Y, registerCorporateArialFont, getPdfFontFamily } = await import('./pdf-theme');

    const doc = new jsPDF('p', 'pt', 'a4');
    await registerCorporateArialFont(doc);
    const font = getPdfFontFamily();
    const reportTitle = 'Bulgu Mutabakat ve Aksiyon Formu';
    let currentY = PDF_CONTENT_START_Y;

    currentY = drawPdfSectionHeader(doc, '1. Bulgu ve Denetim Künyesi', currentY);

    const summaryRows = [
        ['Bulgu Kodu', finding.code || finding.id || '-'],
        ['Bulgu Başlığı', finding.title || '-'],
        ['İlgili Denetim', audit ? `${audit.title} (${audit.auditCode})` : '-'],
        ['İlgili Birim / Sorumlu', finding.department || finding.assignedTo || '-'],
        ['Risk Seviyesi ve Durum', `${finding.risk || '-'} / ${finding.status || '-'}`],
        ['Termin Tarihi', formatDate(finding.dueDate)],
    ];

    autoTable(doc, {
        startY: currentY,
        margin: { left: 36, right: 36 },
        body: summaryRows,
        theme: 'grid',
        styles: { font, fontSize: 9.5, cellPadding: 5, lineColor: PDF_COLORS.border as any, lineWidth: 0.3 },
        columnStyles: { 0: { cellWidth: 140, fontStyle: 'bold', fillColor: PDF_COLORS.bgLight as any } },
    });

    currentY = (doc as any).lastAutoTable.finalY + 20;
    currentY = drawPdfSectionHeader(doc, '2. Bulgu Tespitleri ve Mutabakat Yanıtı', currentY);

    const detailRows = [
        ['Bulgu Açıklaması', finding.description || 'Açıklama bulunmuyor.'],
        ['Birim Yanıtı / Aksiyon Planı', finding.departmentResponse || finding.actionPlan || 'Birim henüz yanıt vermedi.'],
        ['Müfettiş Değerlendirmesi', finding.rejectionNote || '-'],
    ];

    autoTable(doc, {
        startY: currentY,
        margin: { left: 36, right: 36 },
        head: [['Bölüm', 'İçerik ve Değerlendirme']],
        body: detailRows,
        theme: 'grid',
        headStyles: { font, fillColor: PDF_COLORS.primary as any, textColor: PDF_COLORS.white as any, fontStyle: 'bold' },
        styles: { font, fontSize: 9.5, cellPadding: 6, lineColor: PDF_COLORS.border as any, lineWidth: 0.3 },
        columnStyles: { 0: { cellWidth: 140, fontStyle: 'bold' } },
    });

    applyPdfTemplate(doc, reportTitle);
    doc.save(`${finding.code || finding.id || 'Bulgu'} - Bulgu Mutabakat ve Aksiyon Formu.pdf`);
};
