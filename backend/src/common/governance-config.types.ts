/** Kurum parametreleri: kurum bilgileri, denetim kuralları ve bulgu süreleri. Kurum Bilgileri ve Denetim Kuralları ekranlarından değişir, her değişiklik yeni sürümdür. */
import type { YaziTipi } from './belge/yazi-tipleri';
import { ORG } from './org-config';

export interface GovernanceIdentityConfig {
    companyFullName: string;
    departmentName: string;
    headTitle: string;
    confidentiality: string;
    fontFamily: YaziTipi;
    bodyFontSizePt: number;
    textAlign: 'justify' | 'left';
    /** uploads/kurum altındaki dosya adı; boşsa kurulumla gelen kullanılır */
    logoFile: string;
    iconFile: string;
    /** Kurum rengi, #rrggbb */
    primaryColor: string;
    /** Kurum içi sayılan e-posta uzantıları (kurum.com.tr) */
    emailDomains: string[];
    /** Belge bağlantısı verilebilen ortak klasörler: \\sunucu\paylaşım ya da https adresi */
    sharedFolders: string[];
    /** Doğum günü, kıdem yılı ve terfi kutlamaları */
    celebrationsEnabled: boolean;
}

export interface GovernanceWorkflowConfig {
    /** Birimden ayrıldıktan sonra o birimi denetleyemeyeceği süre (ay). Sıfırsa yasak yok. */
    coolingOffAssignmentMonths: number;
    /** Danışmanlık bittikten sonra o birimi denetleyemeyeceği süre (ay). Sıfırsa yasak yok. */
    coolingOffConsultingMonths: number;
    /** Her yıl verilen beyan. Verilmeden denetim kayıtları açılmaz. */
    requireIndependenceDeclaration: boolean;
    /** Her denetimin başında verilen beyan. Ekipten biri vermeden saha çalışması başlamaz. */
    requireAuditDeclaration: boolean;
    requireApprovalForCleanDeclaration: boolean; // Çatışma bildirilmeyen beyan da yönetici onayından geçsin
    /** Kişilerin imzaladığı beyan metinleri. Değişince yalnızca yeni beyanlara işler. */
    yillikBeyanMetni: string;
    denetimBeyanMetni: string;
    requireApprovedProgramForFieldwork: boolean; // Çalışma programı Başmüfettiş+Müdür onayı
    requireWorkpaperSupervisorSignOff: boolean; // Çalışma kağıtlarında gözetim onayı
    requireManagerApprovalForNotification: boolean; // Bulgu tebliği öncesi Müdür onayı
    requireJustificationOnStatusReturn: boolean; // İade/revizyonda zorunlu gerekçe
    closingRequiresAllFindingsApproved: boolean; // Raporlama/Kapanış öncesi tüm bulguların onaylı olması
    managerSignsAuditReport: boolean;      // Denetim raporunu birim yöneticisi de imzalar
    signatureMethod: 'SISTEM' | 'DISARIDA';   // Raporlar sistemde şifreyle ya da sistem dışında (ıslak, güvenli elektronik) imzalanır
    criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' | 'AUDIT_MANAGER';
}

/** TEFTIS: bulgu onay yetkilileri, UST_BIRIM: birimin bağlı olduğu birim, BIRIM: seçilen birim ya da kurul */
export interface GecikmeKademesi { gun: number; alici: 'TEFTIS' | 'UST_BIRIM' | 'BIRIM'; birimId?: string | null; birimAdi?: string | null }

export interface GovernanceFindingPolicyConfig {
    solutionCategories: string[];
    maxDaysMatrix: Record<string, Record<string, number>>; // risk -> çözüm kategorisi -> gün
    branchMaxDays: number;             // Şube bulgularında verilebilecek en uzun süre
    toleranceDays: number;             // Sürelerin üzerine kabul edilen pay
    yearEndBlackoutEnabled: boolean;
    yearEndBlackoutStartMonth: number;
    yearEndBlackoutStartDay: number;
    yearEndBlackoutEndMonth: number;
    yearEndBlackoutEndDay: number;
    unitResponseDeadlineDays: number;  // Tebliğden sonra birimin yanıt süresi (iş günü)
    reminderDaysBefore: number[];      // Termine kaç gün kala hatırlatılacağı
    overdueReminderDays: number[];     // Termin geçtikten kaç gün sonra hatırlatılacağı
    escalations: GecikmeKademesi[];    // Gecikmenin birimin dışına ne zaman, kime bildirileceği
    maxExtensions: number;
    extensionDays: Record<string, number>; // risk -> ilk uzatmada eklenebilecek gün
    secondExtensionNeedsApproval: boolean; // İlkinden sonraki uzatmada bağlı üst yöneticinin onayı
}

export interface GovernanceSamplingAndRiskConfig {
    auditFrequencyYears: Record<'Yüksek' | 'Orta' | 'Düşük', { branch: number; hq: number }>;
    minSampleSizes: Record<string, number>; // Günlük, Haftalık, Aylık, Çeyreklik, Yıllık, Sürekli
    internalQualityReviewYears: number;
    externalQualityReviewYears: number;
    annualCpeTargetHours: number;
}

/** Denetim evrenindeki birimlerin risk puanı. Oranlar yüzde, puanlar 100 üzerindendir. */
export interface GovernanceEvrenRiskiConfig {
    agirliklar: Record<'maliEtki' | 'suistimal' | 'islemHacmi' | 'karmasiklik' | 'kritiklik' | 'calisan', number>;
    calisanEsikleri: { orta: number; yuksek: number };
    degisimArtisi: number;
    kalanRiskOrani: Record<'Güçlü' | 'Orta' | 'Zayıf', number>; // Kontrol etkinliğine göre doğal riskin ne kadarının kaldığı
    acikBulguPuani: Record<'Kritik' | 'Yüksek' | 'Orta' | 'Düşük', number>;
    acikBulguTavani: number;
    kapananBulguPuani: Record<'Kritik' | 'Yüksek', number>;
    kapananBulguTavani: number;
    kapananBulguYili: number;
    kontrolPuani: number;
    kontrolTavani: number;
    uyariPuani: number;
    uyariTavani: number;
    seviyeEsikleri: Record<'Kritik' | 'Yüksek' | 'Orta', number>;
    degerlendirmeAyi: number; // Risk değerlendirmesinin kaç ayda bir yenileneceği
}

export interface GovernanceConfig {
    schemaVersion: number;
    identity: GovernanceIdentityConfig;
    workflow: GovernanceWorkflowConfig;
    findingPolicy: GovernanceFindingPolicyConfig;
    samplingAndRisk: GovernanceSamplingAndRiskConfig;
    evrenRiski: GovernanceEvrenRiskiConfig;
}

/** Yüklenen prosedür metninden okunan, yürürlükteki değerden farklı kural */
export interface RuleDiffProposal {
    path: string;
    label: string;
    currentValue: string;
    proposedValue: any;
    evidenceSnippet: string;
    /** Kaydedilecek değişiklik */
    degisiklik: any;
}

export const DEFAULT_GOVERNANCE_CONFIG: GovernanceConfig = {
    schemaVersion: 1,
    identity: {
        companyFullName: ORG.companyFullName,
        departmentName: ORG.departmentName,
        headTitle: ORG.headTitle,
        confidentiality: ORG.confidentiality,
        fontFamily: 'Arial',
        bodyFontSizePt: 10,
        textAlign: 'justify',
        logoFile: '',
        iconFile: '',
        primaryColor: '#009c45',
        emailDomains: (process.env.ORG_EMAIL_DOMAINS ?? 'emlakkatilimtfs.com.tr').split(',').map(u => u.trim().toLowerCase()).filter(Boolean),
        sharedFolders: [],
        celebrationsEnabled: true,
    },
    workflow: {
        coolingOffAssignmentMonths: 24,
        coolingOffConsultingMonths: 12,
        requireIndependenceDeclaration: true,
        requireAuditDeclaration: true,
        requireApprovalForCleanDeclaration: false,
        yillikBeyanMetni: 'Denetleyebileceğim birimlerle ve çalışanlarıyla mali ya da ticari ilişkim olmadığını, bu birimlerde eşimin, akrabamın ya da yakınımın çalışmadığını ve tarafsızlığımı etkileyecek başka bir durum olmadığını beyan ederim. Bu durum değişirse aynı gün bildireceğim.',
        denetimBeyanMetni: 'Denetlenen birimle ve çalışanlarıyla mali ya da ticari ilişkim olmadığını, birimde eşimin, akrabamın ya da yakınımın çalışmadığını ve tarafsızlığımı etkileyecek başka bir durum olmadığını beyan ederim. Denetim boyunca tarafsız davranacağım. Bu durum değişirse aynı gün bildireceğim.',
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
        branchMaxDays: 60,
        toleranceDays: 5,
        yearEndBlackoutEnabled: true,
        yearEndBlackoutStartMonth: 12,
        yearEndBlackoutStartDay: 1,
        yearEndBlackoutEndMonth: 1,
        yearEndBlackoutEndDay: 15,
        unitResponseDeadlineDays: 7,
        reminderDaysBefore: [3, 1],
        overdueReminderDays: [7, 15, 30],
        escalations: [{ gun: 7, alici: 'TEFTIS' }, { gun: 30, alici: 'UST_BIRIM' }],
        maxExtensions: 2,
        extensionDays: { 'Kritik': 30, 'Yüksek': 90, 'Orta': 180, 'Düşük': 270 },
        secondExtensionNeedsApproval: true,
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
    evrenRiski: {
        agirliklar: { maliEtki: 3, suistimal: 3, islemHacmi: 2, karmasiklik: 2, kritiklik: 1, calisan: 1 },
        calisanEsikleri: { orta: 20, yuksek: 50 },
        degisimArtisi: 20,
        kalanRiskOrani: { 'Güçlü': 40, 'Orta': 70, 'Zayıf': 100 },
        acikBulguPuani: { 'Kritik': 10, 'Yüksek': 6, 'Orta': 3, 'Düşük': 1 },
        acikBulguTavani: 20,
        kapananBulguPuani: { 'Kritik': 3, 'Yüksek': 1 },
        kapananBulguTavani: 10,
        kapananBulguYili: 3,
        kontrolPuani: 5,
        kontrolTavani: 15,
        uyariPuani: 5,
        uyariTavani: 15,
        seviyeEsikleri: { 'Kritik': 85, 'Yüksek': 65, 'Orta': 40 },
        degerlendirmeAyi: 12,
    },
};

let yururlukteki: GovernanceConfig = JSON.parse(JSON.stringify(DEFAULT_GOVERNANCE_CONFIG));

export const getActiveGovernanceConfig = (): GovernanceConfig => yururlukteki;
export const setActiveGovernanceConfig = (next: GovernanceConfig): void => { yururlukteki = birlestir(DEFAULT_GOVERNANCE_CONFIG, next); };

const nesne = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const ustuneYaz = (temel: any, degisen: any): any => (nesne(temel) && nesne(degisen)
    ? Object.fromEntries([...new Set([...Object.keys(temel), ...Object.keys(degisen)])].map(k => [k, degisen[k] === undefined ? temel[k] : ustuneYaz(temel[k], degisen[k])]))
    : degisen);

/** Süreler önce yıl olarak, iki beyan tek kural olarak saklanıyordu. O günlerin sürümleri bugünkü alanlara çevrilir. */
function bugunkuAlanlar(kayitli: any): any {
    const wf = kayitli?.workflow;
    if (!nesne(wf) || (wf.coolingOffAssignmentYears === undefined && wf.coolingOffConsultingYears === undefined)) return kayitli;
    const { coolingOffAssignmentYears: gorev, coolingOffConsultingYears: danismanlik, ...digerleri } = wf;
    return {
        ...kayitli, workflow: {
            ...(gorev !== undefined && { coolingOffAssignmentMonths: gorev * 12 }), ...(danismanlik !== undefined && { coolingOffConsultingMonths: danismanlik * 12 }),
            ...(wf.requireIndependenceDeclaration !== undefined && { requireAuditDeclaration: wf.requireIndependenceDeclaration }), ...digerleri,
        },
    };
}

/** Değişen alanları yürürlükteki değerlerin üzerine yazar. Süre tablosunda yalnızca tanımlı çözüm kategorileri kalır. */
export function birlestir(temel: GovernanceConfig, degisen: any): GovernanceConfig {
    const sonuc: GovernanceConfig = JSON.parse(JSON.stringify(nesne(degisen) ? ustuneYaz(temel, bugunkuAlanlar(degisen)) : temel)), f = sonuc.findingPolicy;
    f.maxDaysMatrix = Object.fromEntries(Object.entries(f.maxDaysMatrix).map(([risk, gunler]) => [risk, Object.fromEntries(f.solutionCategories.filter(k => k in gunler).map(k => [k, gunler[k]]))]));
    return sonuc;
}
