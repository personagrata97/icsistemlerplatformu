// ============================================================
// BULGU TAKİP PROSEDÜRÜ MEVZUAT VE POLİTİKA MOTORU (FRONTEND)
// ============================================================
// Ayarlar -> Yönetişim Motoru (GovernanceEngineTab) üzerindeki
// dinamik SLA matrisi, şube ek süresi ve yıl sonu kısıtıyla tam entegredir.
// ============================================================

import { getFrontendGovernanceConfig } from './governance-runtime';

export const SOLUTION_CATEGORIES = [
    'Yetkilerin belirlenmesi veya düzenlenmesi',
    'Fiili uygulamanın süreçlere uygun işletilmesi',
    'Politika, prosedür, iş akışı ve kontrol noktası',
    'Sistemsel geliştirme'
] as const;

export type SolutionCategory = typeof SOLUTION_CATEGORIES[number];

export const OFFICIAL_FINDING_STATUSES = {
    UNIT_SELECTABLE: ['Tamamlandı', 'Devam Ediyor', 'Birim Yanıtladı'] as const,
    AUDIT_ONLY: ['Kapatıldı', 'Tarihi Geçmiş', 'Risk Kabul Edildi'] as const,
    OPERATIONAL: ['Taslak', 'Tebliğ Edildi', 'Açık'] as const,
};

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

export function isYearEndBlackout(date: Date | string): boolean {
    const dObj = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(dObj.getTime())) return false;
    const policy = getFrontendGovernanceConfig()?.findingPolicy;
    if (policy && policy.yearEndBlackoutEnabled === false) return false;

    const startMonth = (policy?.yearEndBlackoutStartMonth ?? 12) - 1;
    const startDay = policy?.yearEndBlackoutStartDay ?? 1;
    const endMonth = (policy?.yearEndBlackoutEndMonth ?? 1) - 1;
    const endDay = policy?.yearEndBlackoutEndDay ?? 15;

    const m = dObj.getMonth();
    const d = dObj.getDate();
    if (m === startMonth && d >= startDay) return true;
    if (m === endMonth && d <= endDay) return true;
    return false;
}

export function checkDueDateCompliance(params: {
    dueDate?: string | Date | null;
    risk?: string;
    solutionCategory?: string;
    isBranch?: boolean;
    notificationDate?: string | Date;
}): { isValid: boolean; warning?: string; error?: string; maxDays?: number; maxAllowedDate?: string } {
    if (!params.dueDate) return { isValid: true };
    const due = typeof params.dueDate === 'string' ? new Date(params.dueDate) : params.dueDate;
    if (isNaN(due.getTime())) return { isValid: true };

    const policy = getFrontendGovernanceConfig()?.findingPolicy;
    const dynamicMatrix = policy?.maxDaysMatrix || MAX_DAYS_MATRIX;
    const branchBonusDays = typeof policy?.branchBonusDays === 'number' ? policy.branchBonusDays : 0;

    if (isYearEndBlackout(due)) {
        return {
            isValid: false,
            error: 'Bulgu Takip Prosedürü Madde 56 Uyarınca: Yıl sonu raporlama dönemi olması sebebiyle 1 Aralık - 15 Ocak tarihleri arasına aksiyon tarihi verilemez.'
        };
    }

    const notif = params.notificationDate ? new Date(params.notificationDate) : new Date();
    const diffMs = due.getTime() - notif.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    const branchCap = 60 + branchBonusDays;
    if (params.isBranch && diffDays > branchCap) {
        return {
            isValid: false,
            error: `Bulgu Takip Prosedürü Madde 56 Uyarınca: Şube denetimlerine ait bulgular için verilecek aksiyon tarihi ${branchCap} günü geçemez (Talep edilen süre: ${diffDays} gün).`
        };
    }

    const riskKey = params.risk || 'Orta';
    const catKey = params.solutionCategory || '';
    const baseMaxDays = dynamicMatrix[riskKey]?.[catKey];

    if (baseMaxDays !== undefined) {
        const effectiveMaxDays = baseMaxDays + (params.isBranch ? branchBonusDays : 0);
        const allowedDate = new Date(notif);
        allowedDate.setDate(allowedDate.getDate() + effectiveMaxDays);
        const maxAllowedDate = allowedDate.toISOString().split('T')[0];

        if (diffDays > effectiveMaxDays + 5) {
            return {
                isValid: false,
                error: `Bulgu Takip Prosedürü Süre Matrisi: "${riskKey}" risk ve "${catKey}" için azami süre ${effectiveMaxDays === 0 ? 'Aynı Gün (0 gün)' : `${effectiveMaxDays} gün`}dür. (Azami Vade: ${maxAllowedDate})`,
                maxDays: effectiveMaxDays,
                maxAllowedDate
            };
        }
        return {
            isValid: true,
            maxDays: effectiveMaxDays,
            maxAllowedDate,
            warning: effectiveMaxDays === 0 ? 'Bu kategori için aksiyonun derhal/aynı gün tamamlanması beklenmektedir.' : undefined
        };
    }

    return { isValid: true };
}
