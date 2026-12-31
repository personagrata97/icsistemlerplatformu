import type { YetkiKodu } from '../auth/permission-catalog';
import { yetkiliMi } from '../auth/permission.util';

/**
 * Bilgi bankasının bölümleri. Mevzuat ve diğer birimlerin belgeleri ortaktır; birimin kendi belgelerini
 * ve şablonlarını o modülü görebilenler açar. Teftiş Kurulu, diğer iç sistem birimlerinin belgelerini de okur.
 */
const BOLUMLER = {
    MEVZUAT: { gorur: null, yonetir: null },
    DIGER_BIRIMLER: { gorur: null, yonetir: null },
    TEFTIS_KURULU: { gorur: ['AUDIT:VIEW'], yonetir: 'AUDIT:VIEW' },
    TEMPLATES: { gorur: ['AUDIT:VIEW'], yonetir: 'AUDIT:VIEW' },
    IC_KONTROL: { gorur: ['CONTROL:VIEW', 'AUDIT:VIEW'], yonetir: 'CONTROL:VIEW' },
    IC_KONTROL_SABLON: { gorur: ['CONTROL:VIEW'], yonetir: 'CONTROL:VIEW' },
    RISK_YONETIMI: { gorur: ['RISK:VIEW', 'AUDIT:VIEW'], yonetir: 'RISK:VIEW' },
    RISK_SABLON: { gorur: ['RISK:VIEW'], yonetir: 'RISK:VIEW' },
    MASAK_UYUM: { gorur: ['SANCTION:VIEW', 'AUDIT:VIEW'], yonetir: 'SANCTION:VIEW' },
    MASAK_SABLON: { gorur: ['SANCTION:VIEW'], yonetir: 'SANCTION:VIEW' },
} satisfies Record<string, { gorur: YetkiKodu[] | null; yonetir: YetkiKodu | null }>;

export type Bolum = keyof typeof BOLUMLER;
export const BOLUM_KODLARI = Object.keys(BOLUMLER) as Bolum[];
const bolum = (kod: string) => (BOLUM_KODLARI.includes(kod as Bolum) ? BOLUMLER[kod as Bolum] : null);

export const bolumuGorur = (kod: string, user: any) => { const b = bolum(kod); return !!b && (!b.gorur || yetkiliMi(user, ...b.gorur)); };
export const bolumuYonetir = (kod: string, user: any) => { const b = bolum(kod); return !!b && (!b.yonetir || yetkiliMi(user, b.yonetir)); };

/** Bulguya dayanak olabilecek belgeler. Rapor, şablon ve Teftiş Kurulu'nun kendi belgeleri aranmaz. */
export const DAYANAK_BOLUMLERI: Bolum[] = ['MEVZUAT', 'DIGER_BIRIMLER', 'IC_KONTROL', 'RISK_YONETIMI', 'MASAK_UYUM'];

export const BELGE_UZANTILARI = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.png', '.jpg', '.jpeg', '.zip'];
/** Tür, yükleyenin tarayıcısından değil dosyanın denetlenmiş uzantısından yazılır. */
export const BELGE_TURU: Record<string, string> = {
    '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.txt': 'text/plain', '.csv': 'text/csv', '.zip': 'application/zip',
    '.doc': 'application/msword', '.xls': 'application/vnd.ms-excel',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
