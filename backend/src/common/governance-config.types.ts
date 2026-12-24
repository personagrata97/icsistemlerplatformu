// ============================================================
// MERKEZİ KURUMSAL YÖNETİŞİM VE MEVZUAT MOTORU TİPLERİ
// ============================================================
// Tüm kurum kimliği, rapor standartları, iş akışı kuralları,
// bağımsızlık süreleri, bulgu SLA matrisi, örnekleme eşikleri
// tek bir versiyonlanmış şema altında toplanır.
// %100 Şirket İçi (Air-Gapped) — Dış ağ/AI bağlantısı YOKTUR.
// ============================================================

import type { YaziTipi } from './belge/yazi-tipleri';

export interface GovernanceIdentityConfig {
    companyFullName: string;
    departmentName: string;
    headTitle: string;
    confidentiality: string;
    fontFamily: YaziTipi;
    bodyFontSizePt: number;
    textAlign: 'justify' | 'left';
    logoFilePath?: string;
    /** Doğum günü, kıdem yılı ve terfi kutlamaları */
    celebrationsEnabled: boolean;
}

export interface ReportTypeRule {
    key: string;
    prefix: string | null;
    label: string;
    shortLabel: string;
    numberFormat: string; // Örn: "{PREFIX}-{YEAR}-{SEQ:2}"
}

export interface GovernanceWorkflowConfig {
    coolingOffAssignmentYears: number;     // Eski görev yaptığı birimde denetim yasağı (yıl)
    coolingOffConsultingYears: number;     // Danışmanlık yaptığı birimde güvence denetimi yasağı (yıl)
    requireIndependenceDeclaration: boolean; // Saha başlangıcı öncesi beyan zorunluluğu
    requireApprovalForCleanDeclaration: boolean; // Çatışma bildirilmeyen beyan da yönetici onayından geçsin
    requireApprovedProgramForFieldwork: boolean; // Çalışma programı Başmüfettiş+Müdür onayı
    requireWorkpaperSupervisorSignOff: boolean; // Çalışma kağıtlarında Süpervizör onay zorunluluğu
    requireManagerApprovalForNotification: boolean; // Bulgu tebliği öncesi Müdür onayı
    requireJustificationOnStatusReturn: boolean; // İade/revizyonda zorunlu gerekçe
    closingRequiresAllFindingsApproved: boolean; // Raporlama/Kapanış öncesi tüm bulguların onaylı olması
    managerSignsAuditReport: boolean;      // Denetim raporunu birim yöneticisi de imzalar
    signatureMethod: 'SISTEM' | 'DISARIDA';   // Raporlar sistemde şifreyle ya da sistem dışında (ıslak, güvenli elektronik) imzalanır
    criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' | 'AUDIT_MANAGER';
}

export interface GovernanceFindingPolicyConfig {
    solutionCategories: string[];
    maxDaysMatrix: Record<string, Record<string, number>>; // risk -> category -> gün
    branchBonusDays: number;
    yearEndBlackoutEnabled: boolean;
    yearEndBlackoutStartMonth: number; // 1-12 (12 = Aralık)
    yearEndBlackoutStartDay: number;   // 1
    yearEndBlackoutEndMonth: number;   // 1-12 (1 = Ocak)
    yearEndBlackoutEndDay: number;     // 15
    unitResponseDeadlineDays: number;  // Tebliğ sonrası birim aksiyon planı süresi (iş günü)
    overdueReminderDays: number[];     // Eskalasyon günleri
}

export interface GovernanceSamplingAndRiskConfig {
    auditFrequencyYears: Record<'Yüksek' | 'Orta' | 'Düşük', { branch: number; hq: number }>;
    minSampleSizes: Record<string, number>; // Günlük, Haftalık, Aylık, Çeyreklik, Yıllık, Sürekli
    internalQualityReviewYears: number;
    externalQualityReviewYears: number;
    annualCpeTargetHours: number;
}

export interface GovernanceConfig {
    schemaVersion: number;
    identity: GovernanceIdentityConfig;
    reportTypes: ReportTypeRule[];
    workflow: GovernanceWorkflowConfig;
    findingPolicy: GovernanceFindingPolicyConfig;
    samplingAndRisk: GovernanceSamplingAndRiskConfig;
}

export interface RuleDiffProposal {
    path: string;
    section: string;
    label: string;
    currentValue: any;
    proposedValue: any;
    evidenceSnippet: string;
    confidence: 'HIGH' | 'MEDIUM';
}

export const DEFAULT_GOVERNANCE_CONFIG: GovernanceConfig = {
    schemaVersion: 1,
    identity: {
        companyFullName: process.env.ORG_COMPANY_FULL_NAME || 'Emlak Katılım Tasarruf Finansman AŞ',
        departmentName: process.env.ORG_DEPARTMENT_NAME || 'Teftiş Kurulu Müdürlüğü',
        headTitle: process.env.ORG_HEAD_TITLE || 'Teftiş Kurulu Müdürü',
        confidentiality: process.env.ORG_CONFIDENTIALITY || 'HİZMETE ÖZEL — GİZLİ',
        fontFamily: 'Arial',
        bodyFontSizePt: 10,
        textAlign: 'justify',
        logoFilePath: '/uploads/assets/logo.png',
        celebrationsEnabled: true,
    },
    reportTypes: [
        { key: 'SUBE_DENETIM', prefix: 'ŞUB', label: 'Şube Denetim Raporu', shortLabel: 'Şube Denetimi', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'SUREC_DENETIM', prefix: 'SÜR', label: 'Süreç Denetim Raporu', shortLabel: 'Süreç Denetimi', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'BILGI_SISTEMLERI', prefix: 'BİS', label: 'Bilgi Sistemleri Denetim Raporu', shortLabel: 'Bilgi Sistemleri', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'INCELEME', prefix: 'İNC', label: 'İnceleme Raporu', shortLabel: 'İnceleme', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'SORUSTURMA', prefix: 'SOR', label: 'Soruşturma Raporu', shortLabel: 'Soruşturma', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'IZLEME', prefix: 'İZL', label: 'İzleme Raporu', shortLabel: 'İzleme', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'DANISMANLIK', prefix: 'DAN', label: 'Danışmanlık Raporu', shortLabel: 'Danışmanlık', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'BILGI_NOTU', prefix: 'BLG', label: 'Bilgi Notu', shortLabel: 'Bilgi Notu', numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}' },
        { key: 'FAALIYET', prefix: null, label: 'Teftiş Kurulu Faaliyet Raporu', shortLabel: 'Faaliyet Raporu', numberFormat: '' },
        { key: 'DENETIM_KOMITESI', prefix: null, label: 'Denetim Komitesi Sunumu', shortLabel: 'DK Sunumu', numberFormat: '' },
        { key: 'YONETIM_KURULU', prefix: null, label: 'Yönetim Kurulu Raporu', shortLabel: 'YK Raporu', numberFormat: '' },
        { key: 'BULGU_OZETI', prefix: null, label: 'Bulgu Özeti Raporu', shortLabel: 'Bulgu Özeti', numberFormat: '' },
        { key: 'BULGU_YASLANDIRMA', prefix: null, label: 'Bulgu Yaşlandırma Raporu', shortLabel: 'Yaşlandırma', numberFormat: '' },
        { key: 'RISK_DEGERLENDIRME', prefix: null, label: 'Risk Değerlendirme Raporu', shortLabel: 'Risk Değerlendirme', numberFormat: '' },
        { key: 'PLAN_ILERLEME', prefix: null, label: 'Denetim Planı Gerçekleşme Raporu', shortLabel: 'Plan Gerçekleşme', numberFormat: '' },
    ],
    workflow: {
        coolingOffAssignmentYears: 2,
        coolingOffConsultingYears: 1,
        requireIndependenceDeclaration: true,
        requireApprovalForCleanDeclaration: false,
        requireApprovedProgramForFieldwork: true,
        requireWorkpaperSupervisorSignOff: true,
        requireManagerApprovalForNotification: true,
        requireJustificationOnStatusReturn: true,
        closingRequiresAllFindingsApproved: true,
        managerSignsAuditReport: false,
        signatureMethod: 'SISTEM',
        criticalHighCloseMinRole: 'AUDIT_SUPERVISOR',
    },
    findingPolicy: {
        solutionCategories: [
            'Yetkilerin belirlenmesi veya düzenlenmesi',
            'Fiili uygulamanın süreçlere uygun işletilmesi',
            'Politika, prosedür, iş akışı ve kontrol noktası',
            'Sistemsel geliştirme',
        ],
        maxDaysMatrix: {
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
        },
        branchBonusDays: 0,
        yearEndBlackoutEnabled: true,
        yearEndBlackoutStartMonth: 12,
        yearEndBlackoutStartDay: 1,
        yearEndBlackoutEndMonth: 1,
        yearEndBlackoutEndDay: 15,
        unitResponseDeadlineDays: 7,
        overdueReminderDays: [7, 15, 30],
    },
    samplingAndRisk: {
        auditFrequencyYears: {
            'Yüksek': { branch: 1, hq: 1 },
            'Orta': { branch: 3, hq: 2 },
            'Düşük': { branch: 4, hq: 4 },
        },
        minSampleSizes: {
            'Günlük': 25,
            'Haftalık': 10,
            'Aylık': 4,
            'Çeyreklik': 2,
            'Yıllık': 1,
            'Sürekli': 25,
        },
        internalQualityReviewYears: 1,
        externalQualityReviewYears: 5,
        annualCpeTargetHours: 40,
    },
};

// Runtime global snapshot (safely shared across static helpers & DI services)
let _activeGovernanceConfig: GovernanceConfig = JSON.parse(JSON.stringify(DEFAULT_GOVERNANCE_CONFIG));

export function getActiveGovernanceConfig(): GovernanceConfig {
    return _activeGovernanceConfig;
}

export function setActiveGovernanceConfig(next: GovernanceConfig): void {
    _activeGovernanceConfig = deepMergeConfig(DEFAULT_GOVERNANCE_CONFIG, next);
}

export function deepMergeConfig<T extends Record<string, any>>(base: T, patch: any): T {
    if (!patch || typeof patch !== 'object') return JSON.parse(JSON.stringify(base));
    const result: any = Array.isArray(base) ? [...patch] : { ...base };
    if (!Array.isArray(base)) {
        for (const key of Object.keys(patch)) {
            if (patch[key] === undefined) continue;
            if (
                base[key] &&
                typeof base[key] === 'object' &&
                !Array.isArray(base[key]) &&
                typeof patch[key] === 'object' &&
                !Array.isArray(patch[key])
            ) {
                result[key] = deepMergeConfig(base[key], patch[key]);
            } else {
                result[key] = patch[key];
            }
        }
    }
    return result;
}
