'use client';

import * as XLSX from 'xlsx';
import { API_BASE_URL } from './config';
import { istek } from './http';

const MODULLU = new Set(['audit', 'control', 'risk', 'sanction', 'settings', 'portal']);

/**
 * Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) koruyarak dosya adı güvenliğini sağlar.
 * Yalnızca işletim sisteminde yasaklı karakterleri temizler; asla Türkçe harfleri ASCII'ye dönüştürmez.
 */
export function sanitizeTurkishFileName(name: string, fallback = 'Rapor'): string {
    const cleaned = String(name ?? '')
        .replace(/[\\/:*?"<>|]/g, '-')
        .replace(/\s+/g, ' ')
        .trim();
    return cleaned || fallback;
}

/**
 * Excel çalışma sayfası adını Türkçe karakterleri koruyarak kurumsal standarda göre düzenler.
 * Excel kısıtı: en fazla 31 karakter ve \ / * ? : [ ] içeremez.
 */
export function sanitizeExcelSheetName(name: string, fallback = 'Veri'): string {
    const cleaned = String(name ?? '')
        .replace(/[\\/*?:[\]]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const base = cleaned || fallback;
    return base.length > 31 ? base.slice(0, 31).trim() : base;
}

/**
 * HTTP Content-Disposition başlığından RFC 5987 (filename*=UTF-8''...) öncelikli Türkçe dosya adı çözer.
 */
export function extractDownloadFileName(contentDisposition: string | null | undefined, fallbackName: string): string {
    const safeFallback = sanitizeTurkishFileName(fallbackName, 'İndirilen Dosya');
    if (!contentDisposition) return safeFallback;

    const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
        try {
            return sanitizeTurkishFileName(decodeURIComponent(utf8Match[1].trim()), safeFallback);
        } catch {
            return sanitizeTurkishFileName(utf8Match[1].trim(), safeFallback);
        }
    }

    const stdMatch = contentDisposition.match(/filename=(?:"([^"]+)"|([^;\n]+))/i);
    const raw = stdMatch?.[1] || stdMatch?.[2];
    if (raw) {
        try {
            return sanitizeTurkishFileName(decodeURIComponent(raw.trim()), safeFallback);
        } catch {
            return sanitizeTurkishFileName(raw.trim(), safeFallback);
        }
    }

    return safeFallback;
}

export const TECHNICAL_FIELD_BLACKLIST = new Set<string>([
    'id',
    'userId',
    'staffId',
    'unitId',
    'auditId',
    'planId',
    'findingId',
    'roleId',
    'permissionId',
    'targetId',
    'avatarUrl',
    'photoUrl',
    'passwordHash',
    'refreshTokens',
    'isDeleted',
    'deletedAt',
    'previousHash',
    'hash',
    'filePath',
    'evidencePath',
    'secret',
    'token',
    'otpauthUrl',
    'createdById',
    'updatedById',
    '__v',
    '_count',
]);

export const FALLBACK_FIELD_LABELS: Record<string, string> = {
    code: 'Kod',
    auditCode: 'Denetim Kodu',
    findingCode: 'Bulgu Kodu',
    title: 'Başlık',
    name: 'Ad',
    displayName: 'Ad Soyad',
    username: 'Kullanıcı Adı',
    email: 'E-Posta',
    phone: 'Telefon',
    phoneNumber: 'Telefon',
    department: 'Birim / Müdürlük',
    unitName: 'Birim Adı',
    status: 'Durum',
    type: 'Tür',
    priority: 'Öncelik',
    riskLevel: 'Risk Seviyesi',
    riskScore: 'Risk Puanı',
    createdAt: 'Oluşturma Tarihi',
    created_at: 'Oluşturma Tarihi',
    updatedAt: 'Güncelleme Tarihi',
    updated_at: 'Güncelleme Tarihi',
    startDate: 'Başlangıç Tarihi',
    endDate: 'Bitiş Tarihi',
    plannedStartDate: 'Planlanan Başlangıç',
    plannedEndDate: 'Planlanan Bitiş',
    declaredAt: 'Beyan Tarihi',
    completedAt: 'Tamamlanma Tarihi',
    approvedAt: 'Onay Tarihi',
    year: 'Yıl',
    period: 'Dönem',
    quarter: 'Çeyrek',
    description: 'Açıklama',
    summary: 'Özet',
    notes: 'Notlar',
    details: 'Detay',
    category: 'Kategori',
    registerNumber: 'Sicil No',
    hireDate: 'İşe Başlama Tarihi',
    jobStartDate: 'İşe Başlama Tarihi',
    isAnonymous: 'Anonim mi',
    hasConflict: 'Çıkar Çatışması',
    trackingCode: 'Takip Kodu',
    action: 'İşlem',
    user: 'Kullanıcı',
    targetType: 'Hedef Türü',
    targetValue: 'Hedef Değer',
    currentValue: 'Mevcut Değer',
    actualValue: 'Gerçekleşen Değer',
    hours: 'Saat / Efor',
    totalHours: 'Toplam Efor (Saat)',
    cpeHours: 'Eğitim Saati',
    certificates: 'Sertifikalar',
    skills: 'Yetkinlikler',
    roles: 'Roller',
    owner: 'Sorumlu',
    assignee: 'Atanan Kişi',
    reviewer: 'Gözden Geçiren',
    leadAuditor: 'Başdenetçi / Ekip Lideri',
};

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function formatSingleObjectLabel(obj: Record<string, any>): string {
    return (
        obj.displayName ||
        obj.name ||
        obj.title ||
        obj.label ||
        obj.code ||
        '-'
    );
}

/**
 * Hücre değerlerini Türkçe okunabilir formata çevirir; asla [object Object] üretmez.
 */
export function formatExportCellValue(val: unknown): string | number {
    if (val === null || val === undefined || val === '') return '-';
    if (typeof val === 'boolean') return val ? 'Evet' : 'Hayır';
    if (typeof val === 'number') return Number.isFinite(val) ? val : '-';

    if (val instanceof Date) {
        if (Number.isNaN(val.getTime())) return '-';
        return val.toLocaleDateString('tr-TR');
    }

    if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!trimmed) return '-';
        if (ISO_DATE_ONLY_REGEX.test(trimmed) || ISO_DATETIME_REGEX.test(trimmed)) {
            const parsed = new Date(trimmed);
            if (!Number.isNaN(parsed.getTime())) {
                const formatted = ISO_DATETIME_REGEX.test(trimmed) && !trimmed.endsWith('T00:00:00.000Z')
                    ? parsed.toLocaleString('tr-TR')
                    : parsed.toLocaleDateString('tr-TR');
                return formatted;
            }
        }
        return trimmed.length > 32700 ? `${trimmed.slice(0, 32700)}... [KIRPILDI]` : trimmed;
    }

    if (Array.isArray(val)) {
        if (val.length === 0) return '-';
        const joined = val
            .map((item) => {
                if (item === null || item === undefined) return '';
                if (typeof item === 'object') return formatSingleObjectLabel(item as Record<string, any>);
                return String(item).trim();
            })
            .filter((s) => s && s !== '-')
            .join(', ');
        const out = joined || '-';
        return out.length > 32700 ? `${out.slice(0, 32700)}... [KIRPILDI]` : out;
    }

    if (typeof val === 'object') {
        const label = formatSingleObjectLabel(val as Record<string, any>);
        const str = String(label || '-');
        return str.length > 32700 ? `${str.slice(0, 32700)}... [KIRPILDI]` : str;
    }

    return String(val);
}

/**
 * Çalışma sayfasındaki sütun genişliklerini içerik ve başlıklara göre otomatik ayarlar.
 */
export function autoSizeWorksheetColumns(ws: XLSX.WorkSheet, rows: Record<string, any>[]): void {
    if (!rows || rows.length === 0) return;
    const keys = Object.keys(rows[0]);
    ws['!cols'] = keys.map((key) => {
        let maxLen = key.length;
        for (const row of rows) {
            const valStr = String(row[key] ?? '');
            if (valStr.length > maxLen) maxLen = valStr.length;
        }
        const width = Math.min(52, Math.max(12, maxLen + 4));
        return { wch: width };
    });
}

/** Kitabı indirir ve hangi listenin kaç kaydının alındığını işlem kayıtlarına yazdırır. Bütün Excel çıktıları buradan geçer. */
export function kitabiIndir(kitap: XLSX.WorkBook, ad: string, kayitSayisi: number) {
    const liste = sanitizeTurkishFileName(ad, 'Liste').replace(/\.xlsx$/i, '');
    XLSX.writeFile(kitap, `${liste}.xlsx`);
    const modul = window.location.pathname.split('/')[1];
    istek(`${API_BASE_URL}/logs/aktarim`, { method: 'POST', body: JSON.stringify({ liste: liste.slice(0, 200), kayitSayisi, ...(MODULLU.has(modul) && { modul }) }) }).catch(() => undefined);
}

function sanitizeExportRow(row: Record<string, any>): Record<string, string | number> {
    const clean: Record<string, string | number> = {};
    for (const [key, rawValue] of Object.entries(row || {})) {
        if (TECHNICAL_FIELD_BLACKLIST.has(key)) continue;
        const header = FALLBACK_FIELD_LABELS[key] || key;
        if (header in clean && clean[header] !== '-') continue;
        clean[header] = formatExportCellValue(rawValue);
    }
    return clean;
}

/**
 * Kayıt listesini tam Türkçe dosya adı, Türkçe sayfa adı ve temiz sütunlarla Excel (.xlsx) olarak indirir.
 */
export function exportRecordsToExcel(
    data: Record<string, any>[],
    fileName: string,
    sheetName?: string,
): void {
    const safeRows = Array.isArray(data) && data.length > 0
        ? data.map((row) => sanitizeExportRow(row))
        : [{ Bilgi: 'Dışa aktarılacak kayıt bulunamadı.' }];

    const worksheet = XLSX.utils.json_to_sheet(safeRows);
    autoSizeWorksheetColumns(worksheet, safeRows);

    const workbook = XLSX.utils.book_new();
    const safeSheet = sanitizeExcelSheetName(sheetName || fileName, 'Veri');
    XLSX.utils.book_append_sheet(workbook, worksheet, safeSheet);

    kitabiIndir(workbook, fileName, data?.length ?? 0);
}
