import { yetkiliMi } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';

/** Bir modülün listelerini ve numaralarını o modülün yöneticisi düzenler ve görür; sistem yöneticisi hepsini düzenler. */
export const SAHIP = { audit: 'AUDIT:GOVERNANCE_PUBLISH', control: 'CONTROL:STAFF_MANAGE', risk: 'RISK:STAFF_MANAGE', sanction: 'SANCTION:PARAM_EDIT', ethics: 'ETHICS:ASSIGN', settings: 'ADMIN:PARAM_EDIT' } as const satisfies Record<string, YetkiKodu>;
export type AyarModulu = keyof typeof SAHIP;
/** Yalnızca listesi, numarası ya da metni olan modüllerin yöneticileri sayılır; ötekinin ekranı boş açılırdı. */
export const LISTE_SAHIPLERI = ['ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'CONTROL:STAFF_MANAGE', 'ETHICS:ASSIGN'] as const;
export const NUMARA_SAHIPLERI = [...LISTE_SAHIPLERI, 'SANCTION:PARAM_EDIT'] as const;
export const ayariDuzenler = (user: any, modul: AyarModulu) => yetkiliMi(user, 'ADMIN:PARAM_EDIT') || yetkiliMi(user, SAHIP[modul]);
export const METIN_SAHIPLERI = [...LISTE_SAHIPLERI, 'RISK:STAFF_MANAGE'] as const;
