import { useSyncExternalStore } from 'react';
import { cagir, dosyaFormu } from './cagir';

/** backend/src/common/governance-config.types.ts ile aynı alanlar */
export interface KurumKimligi {
    companyFullName: string; departmentName: string; headTitle: string; confidentiality: string;
    fontFamily: string; bodyFontSizePt: number; textAlign: 'justify' | 'left'; logoFilePath?: string; celebrationsEnabled: boolean;
}
export interface DenetimAkisi {
    coolingOffAssignmentYears: number; coolingOffConsultingYears: number;
    requireIndependenceDeclaration: boolean; requireApprovalForCleanDeclaration: boolean; requireApprovedProgramForFieldwork: boolean;
    requireWorkpaperSupervisorSignOff: boolean; requireManagerApprovalForNotification: boolean; requireJustificationOnStatusReturn: boolean;
    closingRequiresAllFindingsApproved: boolean; managerSignsAuditReport: boolean;
    signatureMethod: 'SISTEM' | 'DISARIDA'; criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' | 'AUDIT_MANAGER';
}
export interface BulguSureleri {
    solutionCategories: string[]; maxDaysMatrix: Record<string, Record<string, number>>; branchMaxDays: number; toleranceDays: number;
    yearEndBlackoutEnabled: boolean; yearEndBlackoutStartMonth: number; yearEndBlackoutStartDay: number; yearEndBlackoutEndMonth: number; yearEndBlackoutEndDay: number;
    unitResponseDeadlineDays: number; overdueReminderDays: number[]; maxExtensions: number; extensionDays: Record<string, number>; secondExtensionNeedsApproval: boolean;
}
export interface SiklikVeKalite {
    auditFrequencyYears: Record<string, { branch: number; hq: number }>; minSampleSizes: Record<string, number>;
    internalQualityReviewYears: number; externalQualityReviewYears: number; annualCpeTargetHours: number;
}
/** Denetim kuralları Teftiş Kurulu dışındaki kullanıcılara gelmez; onlarda yalnızca kurum bilgileri doludur. */
export interface Parametreler { identity: KurumKimligi; workflow: DenetimAkisi; findingPolicy: BulguSureleri; samplingAndRisk: SiklikVeKalite }
export type ParametreDegisikligi = { [B in keyof Parametreler]?: Partial<Parametreler[B]> };

/** Kurumun geneli (sistem yöneticisi) ya da Teftiş Kurulu'nun kuralları */
export type Kapsam = 'KURUM' | 'DENETIM';
export interface ParametreFarki { yol: string; ad: string; eski: string; yeni: string }
export interface Surum {
    id: string; versionNumber: number; status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED' | 'REJECTED'; changeSummary: string | null; decisionNote: string | null;
    createdByName: string | null; createdAt: string; publishedByName: string | null; publishedAt: string | null;
}
export interface SurumAyrintisi { degisiklikler: ParametreFarki[]; donuste: ParametreFarki[]; onaylayabilir: boolean; geriCekebilir: boolean }

let yururlukteki: Parametreler | null = null;
const dinleyenler = new Set<() => void>();
const dinle = (f: () => void) => { dinleyenler.add(f); return () => { dinleyenler.delete(f); }; };

/** Yürürlükteki parametreler; oturum açılınca ve değişiklikten sonra okunur. */
export async function parametreleriOku(): Promise<Parametreler> {
    yururlukteki = (await cagir<{ config: Parametreler }>('governance/config', 'Kurum ayarları yüklenemedi.')).config;
    dinleyenler.forEach(f => f());
    return yururlukteki;
}
export const parametreler = () => yururlukteki;
export const useParametreler = () => useSyncExternalStore(dinle, parametreler, () => null);

export const parametreApi = {
    onizle: (config: ParametreDegisikligi) => cagir<{ farklar: ParametreFarki[]; dogrudan: boolean }>('governance/config/onizle', 'Değişiklikler okunamadı.', 'POST', { config }),
    kaydet: (config: ParametreDegisikligi, gerekce: string, sourceDocumentId?: string) =>
        cagir<{ versionNumber: number; dogrudan: boolean }>('governance/config', 'Değişiklik kaydedilemedi.', 'POST', { config, gerekce, sourceDocumentId }),
    logoYukle: (dosya: File) => cagir('governance/upload-logo', 'Logo yüklenemedi.', 'POST', dosyaFormu(dosya)),
    surumler: (kapsam: Kapsam) => cagir<Surum[]>(`governance/versions?kapsam=${kapsam}`, 'Sürümler yüklenemedi.'),
    surum: (id: string) => cagir<SurumAyrintisi>(`governance/versions/${id}`, 'Sürüm okunamadı.'),
    onayla: (id: string) => cagir(`governance/versions/${id}/onayla`, 'Değişiklik onaylanamadı.', 'POST', {}),
    geriCevir: (id: string, gerekce: string) => cagir(`governance/versions/${id}/geri-cevir`, 'Değişiklik kapatılamadı.', 'POST', { gerekce }),
    geriDon: (id: string, gerekce: string) => cagir<{ versionNumber: number; dogrudan: boolean }>(`governance/versions/${id}/geri-don`, 'Sürüme dönülemedi.', 'POST', { gerekce }),
};
