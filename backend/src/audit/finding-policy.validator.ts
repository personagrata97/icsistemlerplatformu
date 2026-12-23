import { BadRequestException } from '@nestjs/common';
import { getActiveGovernanceConfig } from '../common/governance-config.types';

// ============================================================
// BULGU TAKİP PROSEDÜRÜ MEVZUAT VE POLİTİKA MOTORU
// ============================================================
// Emlak Katılım Tasarruf Finansman AŞ Teftiş Kurulu Müdürlüğü
// "Bulgu Takip Prosedürü" hükümlerine birebir uygun validasyon motoru.
// ============================================================

export const SOLUTION_CATEGORIES = [
    'Yetkilerin belirlenmesi veya düzenlenmesi',
    'Fiili uygulamanın süreçlere uygun işletilmesi',
    'Politika, prosedür, iş akışı ve kontrol noktası',
    'Sistemsel geliştirme'
] as const;

export type SolutionCategory = typeof SOLUTION_CATEGORIES[number];

export const OFFICIAL_FINDING_STATUSES = {
    // Denetlenen birim veya şube tarafından seçilebilecek durumlar
    UNIT_SELECTABLE: ['Tamamlandı', 'Devam Ediyor', 'Birim Yanıtladı'] as const,
    // YALNIZCA Teftiş Kurulu Müdürlüğü / Müfettiş tarafından kullanılabilecek durumlar
    AUDIT_ONLY: ['Kapatıldı', 'Tarihi Geçmiş', 'Risk Kabul Edildi'] as const,
    // Operasyonel taslak/başlangıç durumları
    OPERATIONAL: ['Taslak', 'Tebliğ Edildi', 'Açık'] as const,
};

/**
 * Bulgu Risk Düzeyi ve Çözüm Kategorisine Göre Maksimum Verilebilecek Süreler (Gün Bazında)
 * Prosedür Tablosu:
 * Kritik: Yetki: Hemen (0g) | Fiili: Hemen (0g) | Politika: 1 ay (30g) | Sistemsel: 3 ay (90g)
 * Yüksek: Yetki: 1 ay (30g) | Fiili: 1 ay (30g) | Politika: 3 ay (90g) | Sistemsel: 9 ay (270g)
 * Orta:   Yetki: 1 ay (30g) | Fiili: 3 ay (90g) | Politika: 6 ay (180g) | Sistemsel: 12 ay (365g)
 * Düşük:  Yetki: 1 ay (30g) | Fiili: 6 ay (180g) | Politika: 6 ay (180g) | Sistemsel: 12 ay (365g)
 */
export const MAX_DAYS_MATRIX: Record<string, Record<string, number>> = {
    'Kritik': {
        'Yetkilerin belirlenmesi veya düzenlenmesi': 0,
        'Fiili uygulamanın süreçlere uygun işletilmesi': 0,
        'Politika, prosedür, iş akışı ve kontrol noktası': 30,
        'Sistemsel geliştirme': 90,
    },
    'Yüksek': {
        'Yetkilerin belirlenmesi veya düzenlenmesi': 30,
        'Fiili uygulamanın süreçlere uygun işletilmesi': 30,
        'Politika, prosedür, iş akışı ve kontrol noktası': 90,
        'Sistemsel geliştirme': 270,
    },
    'Orta': {
        'Yetkilerin belirlenmesi veya düzenlenmesi': 30,
        'Fiili uygulamanın süreçlere uygun işletilmesi': 90,
        'Politika, prosedür, iş akışı ve kontrol noktası': 180,
        'Sistemsel geliştirme': 365,
    },
    'Düşük': {
        'Yetkilerin belirlenmesi veya düzenlenmesi': 30,
        'Fiili uygulamanın süreçlere uygun işletilmesi': 180,
        'Politika, prosedür, iş akışı ve kontrol noktası': 180,
        'Sistemsel geliştirme': 365,
    },
};

/**
 * 1 Aralık - 15 Ocak yıl sonu raporlama dönemi kısıtı kontrolü.
 * Prosedür Madde 56: "Yıl sonu raporlama dönemi olması sebebiyle 1 Aralık - 15 Ocak tarihleri arasına aksiyon tarihi verilmemesi esastır."
 */
export function isYearEndBlackout(date: Date): boolean {
    const fp = getActiveGovernanceConfig().findingPolicy;
    if (!fp.yearEndBlackoutEnabled) return false;
    const m = date.getMonth() + 1; // 1 = Ocak, 12 = Aralık
    const d = date.getDate();
    if (m === fp.yearEndBlackoutStartMonth && d >= fp.yearEndBlackoutStartDay) return true;
    if (m === fp.yearEndBlackoutEndMonth && d <= fp.yearEndBlackoutEndDay) return true;
    return false;
}

/**
 * Prosedür kurallarına göre bulgu termin tarihini doğrular.
 */
export function validateFindingDueDate(params: {
    dueDate: Date | string;
    notificationDate?: Date | string | null;
    risk?: string | null;
    category?: string | null;
    isBranch?: boolean;
}): void {
    if (!params.dueDate) return;
    const due = new Date(params.dueDate);
    if (isNaN(due.getTime())) return;

    const fp = getActiveGovernanceConfig().findingPolicy;

    // 1. Kural: Yıl sonu kısıtı
    if (isYearEndBlackout(due)) {
        throw new BadRequestException(
            `Bulgu Takip Prosedürü Madde 56 Uyarınca: Yıl sonu raporlama dönemi olması sebebiyle (${fp.yearEndBlackoutStartDay}/${fp.yearEndBlackoutStartMonth} - ${fp.yearEndBlackoutEndDay}/${fp.yearEndBlackoutEndMonth}) tarihleri arasına aksiyon tarihi verilemez.`
        );
    }

    const notif = params.notificationDate ? new Date(params.notificationDate) : new Date();
    const diffMs = due.getTime() - notif.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    // 2. Kural: Şube Denetimi Kısıtı (Varsayılan 60 gün + branchBonusDays)
    const maxBranchDays = 60 + (fp.branchBonusDays || 0);
    if (params.isBranch && diffDays > maxBranchDays) {
        throw new BadRequestException(
            `Bulgu Takip Prosedürü Madde 56 Uyarınca: Şube denetimlerine ait bulgular için verilecek aksiyon tarihi ${maxBranchDays} günü geçemez (Talep edilen süre: ${diffDays} gün).`
        );
    }

    // 3. Kural: Risk Düzeyi ve Çözüm Kategorisi Azami Süre Matrisi (Dinamik Yönetişim Motorundan Okunur)
    const riskKey = params.risk || 'Orta';
    const categoryKey = params.category || '';
    const matrix = fp.maxDaysMatrix || MAX_DAYS_MATRIX;
    const riskMatrix = matrix[riskKey];
    // Çözüm kategorisi seçilmemişse süre sınırsız kalmaz; o risk düzeyindeki en uzun süre uygulanır.
    const maxDays = riskMatrix ? riskMatrix[categoryKey] ?? Math.max(...Object.values(riskMatrix)) : undefined;

    if (maxDays !== undefined) {
        // Tolerans olarak hafta sonu vb. için +5 gün pay tanınır
        if (diffDays > maxDays + 5) {
            throw new BadRequestException(
                `Bulgu Takip Prosedürü Süre Matrisi Uyarınca: "${riskKey}" risk düzeyindeki ${categoryKey ? `"${categoryKey}" kategorisindeki ` : ''}bulgular için azami süre ${maxDays === 0 ? 'Hemen (Aynı Gün)' : `${maxDays} gün`} olarak belirlenmiştir.`
            );
        }
    }
}

/**
 * Süre Uzatma (Extension) Limitleri Kontrolü:
 * 1. Uzatma: Teftiş Kurulu Yöneticisi onayı ile; Yüksek max 3 ay (90g), Orta max 6 ay (180g), Düşük max 9 ay (270g).
 * 2. Uzatma: Ancak bağlı GMY onayı ile.
 */
export function validateExtensionRequest(params: {
    risk: string;
    extensionIndex: number; // 1 = ilk uzatma, 2 = ikinci uzatma
    addedDays: number;
    isGMYApproved?: boolean;
}): void {
    if (params.extensionIndex > 2) {
        throw new BadRequestException(
            'Bulgu Takip Prosedürü Madde 195: Bir bulgu için en fazla iki defa süre uzatımı yapılabilir.'
        );
    }

    if (params.extensionIndex === 2 && !params.isGMYApproved) {
        throw new BadRequestException(
            'Bulgu Takip Prosedürü Madde 195: İkinci kez süre uzatımı ancak bağlı bulunulan Genel Müdür Yardımcısının (GMY) onayı ile yapılabilir.'
        );
    }

    if (params.extensionIndex === 1) {
        let maxAllowedDays = 90; // Default Yüksek 3 ay
        const r = params.risk?.toLowerCase() || '';
        if (r.includes('kritik')) maxAllowedDays = 30;
        else if (r.includes('yüksek') || r.includes('yuksek')) maxAllowedDays = 90; // 3 ay
        else if (r.includes('orta')) maxAllowedDays = 180; // 6 ay
        else if (r.includes('düşük') || r.includes('dusuk')) maxAllowedDays = 270; // 9 ay

        if (params.addedDays > maxAllowedDays + 5) {
            throw new BadRequestException(
                `Bulgu Takip Prosedürü Madde 195: İlk uzatma süresi "${params.risk}" risk düzeyli bulgularda ${Math.round(maxAllowedDays / 30)} ayı (${maxAllowedDays} gün) aşamaz.`
            );
        }
    }
}
