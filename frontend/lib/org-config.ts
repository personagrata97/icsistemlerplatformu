import { getFrontendGovernanceConfig } from './governance-runtime';

/** Kurum bilgileri; Kurum Parametreleri ekranındaki yürürlükteki değerler */
export const ORG = {
    get companyFullName(): string { return getFrontendGovernanceConfig()?.identity?.companyFullName || process.env.NEXT_PUBLIC_ORG_COMPANY_NAME || 'Emlak Katılım Tasarruf Finansman AŞ'; },
    get departmentName(): string { return getFrontendGovernanceConfig()?.identity?.departmentName || process.env.NEXT_PUBLIC_ORG_DEPARTMENT_NAME || 'Teftiş Kurulu Müdürlüğü'; },
};
