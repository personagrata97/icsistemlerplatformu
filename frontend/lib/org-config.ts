// ============================================================
// ORGANİZASYON KONFİGÜRASYONU — MERKEZİ VE DİNAMİK (Frontend)
// ============================================================
// Ayarlar -> Yönetişim Motoru (GovernanceEngineTab) üzerindeki
// aktif kurum kimliğini (veya .env.local varsayılanlarını) okur.
// ============================================================

import { getFrontendGovernanceConfig } from './governance-runtime';

export const ORG = {
    /** Şirket kısa adı */
    get companyName(): string {
        return getFrontendGovernanceConfig()?.identity?.companyName
            || process.env.NEXT_PUBLIC_ORG_COMPANY_NAME
            || 'Emlak Katılım Tasarruf Finansman AŞ';
    },

    /** Şirket tam tüzel unvanı */
    get companyFullName(): string {
        return getFrontendGovernanceConfig()?.identity?.companyFullName
            || process.env.NEXT_PUBLIC_ORG_COMPANY_NAME
            || 'Emlak Katılım Tasarruf Finansman AŞ';
    },

    /** İç Denetim / Teftiş biriminin adı */
    get departmentName(): string {
        return getFrontendGovernanceConfig()?.identity?.departmentName
            || process.env.NEXT_PUBLIC_ORG_DEPARTMENT_NAME
            || 'Teftiş Kurulu Müdürlüğü';
    },

    /** Birim yöneticisi unvanı */
    get headTitle(): string {
        return getFrontendGovernanceConfig()?.identity?.headTitle
            || 'Teftiş Kurulu Müdürü';
    },

    /** Platform / uygulama markası */
    get platformName(): string {
        return getFrontendGovernanceConfig()?.identity?.platformName
            || process.env.NEXT_PUBLIC_ORG_PLATFORM_NAME
            || 'İç Sistemler Platformu';
    },

    /** Gizlilik derecesi */
    get confidentiality(): string {
        return getFrontendGovernanceConfig()?.identity?.confidentiality
            || 'HİZMETE ÖZEL — GİZLİ';
    },

    /** Rapor alt bilgi notu */
    get footerNotice(): string {
        return `Bu rapor, ${this.companyFullName} ${this.departmentName} tarafından hazırlanmıştır.`;
    },

    /** Resmi yazışma imza bloğu */
    get letterSignature(): string {
        return this.departmentName;
    },
};
