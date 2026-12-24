/** Kurum bilgileri. Değerler Kurum Parametreleri ekranından gelir; buradaki ilk değerler yalnızca kurulumda kullanılır. */
export const ORG = {
    companyFullName: process.env.ORG_COMPANY_FULL_NAME || 'Emlak Katılım Tasarruf Finansman AŞ',
    /** Teftiş biriminin adı */
    departmentName: process.env.ORG_DEPARTMENT_NAME || 'Teftiş Kurulu Müdürlüğü',
    confidentiality: process.env.ORG_CONFIDENTIALITY || 'HİZMETE ÖZEL — GİZLİ',
    /** Teftiş biriminin yöneticisi; belgelerin imza bölümünde */
    headTitle: process.env.ORG_HEAD_TITLE || 'Teftiş Kurulu Müdürü',
};

export function syncOrgFromGovernance(kimlik?: Partial<typeof ORG>) {
    for (const alan of Object.keys(ORG) as (keyof typeof ORG)[]) if (kimlik?.[alan]) ORG[alan] = kimlik[alan]!;
}
