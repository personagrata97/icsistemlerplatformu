import { yetkiliMi } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';

/** Bir modülün listelerini ve numaralarını o modülün yöneticisi düzenler ve görür; sistem yöneticisi hepsini düzenler. */
const SAHIP = { audit: 'AUDIT:GOVERNANCE_PUBLISH', control: 'CONTROL:STAFF_MANAGE', risk: 'RISK:STAFF_MANAGE', sanction: 'SANCTION:PARAM_EDIT', ethics: 'ETHICS:ASSIGN', settings: 'ADMIN:PARAM_EDIT' } as const satisfies Record<string, YetkiKodu>;
export type AyarModulu = keyof typeof SAHIP;
export const AYAR_SAHIPLERI = ['ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'CONTROL:STAFF_MANAGE', 'SANCTION:PARAM_EDIT', 'ETHICS:ASSIGN'] as const;
export const ayariDuzenler = (user: any, modul: AyarModulu) => yetkiliMi(user, 'ADMIN:PARAM_EDIT') || yetkiliMi(user, SAHIP[modul]);
/** Metinleri olan modüllerin yöneticileri (listeler ve numaralar Risk Yönetimi'nde yoktur) */
export const METIN_SAHIPLERI = [...AYAR_SAHIPLERI, 'RISK:STAFF_MANAGE'] as const;
