import { useSyncExternalStore } from 'react';
import { cagir, dosyaFormu } from './cagir';
import { kurumuYenile } from './kurum';

/** backend/src/common/governance-config.types.ts ile aynı alanlar */
export interface KurumKimligi {
    companyFullName: string; departmentName: string; headTitle: string; confidentiality: string;
    fontFamily: string; bodyFontSizePt: number; textAlign: 'justify' | 'left'; logoFile: string; iconFile: string; primaryColor: string; emailDomains: string[]; sharedFolders: string[]; celebrationsEnabled: boolean;
}
export interface DenetimAkisi {
    coolingOffAssignmentMonths: number; coolingOffConsultingMonths: number;
    requireIndependenceDeclaration: boolean; requireAuditDeclaration: boolean; requireApprovalForCleanDeclaration: boolean; yillikBeyanMetni: string; denetimBeyanMetni: string; requireApprovedProgramForFieldwork: boolean;
    requireWorkpaperSupervisorSignOff: boolean; requireManagerApprovalForNotification: boolean; requireJustificationOnStatusReturn: boolean;
    closingRequiresAllFindingsApproved: boolean; managerSignsAuditReport: boolean;
    signatureMethod: 'SISTEM' | 'DISARIDA'; criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' | 'AUDIT_MANAGER';
}
/** TEFTIS: bulgu onay yetkilileri, UST_BIRIM: birimin bağlı olduğu birim, BIRIM: seçilen birim ya da kurul */
export interface GecikmeKademesi { gun: number; alici: 'TEFTIS' | 'UST_BIRIM' | 'BIRIM'; birimId?: string | null; birimAdi?: string | null }
export interface BulguSureleri {
    solutionCategories: string[]; maxDaysMatrix: Record<string, Record<string, number>>; branchMaxDays: number; toleranceDays: number;
    yearEndBlackoutEnabled: boolean; yearEndBlackoutStartMonth: number; yearEndBlackoutStartDay: number; yearEndBlackoutEndMonth: number; yearEndBlackoutEndDay: number;
    unitResponseDeadlineDays: number; reminderDaysBefore: number[]; overdueReminderDays: number[]; escalations: GecikmeKademesi[]; maxExtensions: number; extensionDays: Record<string, number>; secondExtensionNeedsApproval: boolean;
}
export interface SiklikVeKalite {
    auditFrequencyYears: Record<string, { branch: number; hq: number }>; minSampleSizes: Record<string, number>;
    internalQualityReviewYears: number; externalQualityReviewYears: number; annualCpeTargetHours: number;
}
/** Denetim evrenindeki risk puanının kuralları (backend/src/audit/evren/evren-hesabi.ts) */
export interface EvrenRiski {
    agirliklar: Record<'maliEtki' | 'suistimal' | 'islemHacmi' | 'karmasiklik' | 'kritiklik' | 'calisan', number>; calisanEsikleri: { orta: number; yuksek: number }; degisimArtisi: number;
    kalanRiskOrani: Record<'Güçlü' | 'Orta' | 'Zayıf', number>;
    acikBulguPuani: Record<'Kritik' | 'Yüksek' | 'Orta' | 'Düşük', number>; acikBulguTavani: number; kapananBulguPuani: Record<'Kritik' | 'Yüksek', number>; kapananBulguTavani: number; kapananBulguYili: number;
    kontrolPuani: number; kontrolTavani: number; uyariPuani: number; uyariTavani: number; seviyeEsikleri: Record<'Kritik' | 'Yüksek' | 'Orta', number>; degerlendirmeAyi: number;
}
/** Denetim kuralları Teftiş Kurulu dışındaki kullanıcılara gelmez; onlarda yalnızca kurum bilgileri doludur. */
export interface Parametreler { identity: KurumKimligi; workflow: DenetimAkisi; findingPolicy: BulguSureleri; samplingAndRisk: SiklikVeKalite; evrenRiski: EvrenRiski }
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

const gorunum = ({ identity: k }: Parametreler) => [k.logoFile, k.iconFile, k.primaryColor, k.companyFullName].join('|');

/** Yürürlükteki parametreler; oturum açılınca ve değişiklikten sonra okunur. */
export async function parametreleriOku(): Promise<Parametreler> {
    const onceki = yururlukteki;
    yururlukteki = (await cagir<{ config: Parametreler }>('governance/config', 'Kurum ayarları yüklenemedi.')).config;
    if (onceki && gorunum(onceki) !== gorunum(yururlukteki)) kurumuYenile();
    dinleyenler.forEach(f => f());
    return yururlukteki;
}
export const parametreler = () => yururlukteki;
export const useParametreler = () => useSyncExternalStore(dinle, parametreler, () => null);

export const parametreApi = {
    onizle: (config: ParametreDegisikligi) => cagir<{ farklar: ParametreFarki[]; dogrudan: boolean }>('governance/config/onizle', 'Değişiklikler okunamadı.', 'POST', { config }),
    kaydet: (config: ParametreDegisikligi, gerekce: string, sourceDocumentId?: string) =>
        cagir<{ versionNumber: number; dogrudan: boolean }>('governance/config', 'Değişiklik kaydedilemedi.', 'POST', { config, gerekce, sourceDocumentId }),
    gorselYukle: (tur: 'logo' | 'simge', dosya: File) => cagir<{ dosya: string }>(`governance/gorsel/${tur}`, 'Görsel yüklenemedi.', 'POST', dosyaFormu(dosya)),
    surumler: (kapsam: Kapsam) => cagir<Surum[]>(`governance/versions?kapsam=${kapsam}`, 'Sürümler yüklenemedi.'),
    surum: (id: string) => cagir<SurumAyrintisi>(`governance/versions/${id}`, 'Sürüm okunamadı.'),
    onayla: (id: string) => cagir(`governance/versions/${id}/onayla`, 'Değişiklik onaylanamadı.', 'POST', {}),
    geriCevir: (id: string, gerekce: string) => cagir(`governance/versions/${id}/geri-cevir`, 'Değişiklik kapatılamadı.', 'POST', { gerekce }),
    geriDon: (id: string, gerekce: string) => cagir<{ versionNumber: number; dogrudan: boolean }>(`governance/versions/${id}/geri-don`, 'Sürüme dönülemedi.', 'POST', { gerekce }),
};
