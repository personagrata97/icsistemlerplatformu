import type { AkisKodu } from './tanim';
import { surumleri } from './ek-durum';

export interface AkisKaydi {
    /** akisKur ile kurulan akışın bağlamı ve yönetim ayarları */
    baglam: any;
    ayar?: any;
    ad: string;
    link: string;
    /** İşlem kaydı başka bir kaydın geçmişine yazılıyorsa (test adımı, denetimin geçmişinde görünür) */
    hedefId?: string;
    auditId?: string;
}
/** Akışı yürüten servisin ortak ek onay ve hatırlatma için sağladıkları */
export interface AkisBaglantisi {
    targetType: string;
    /** Kullanıcı kaydı göremiyorsa NotFoundException atar. */
    oku: (id: string, user: any) => Promise<AkisKaydi>;
    bekleyenler: (durumlar: string[]) => Promise<{ id: string; durum: string; created_at: Date }[]>;
    /** Notu kendi tablosunda tutan kayıtlarda; işlem kaydına ayrıca yazılmaz */
    notYaz?: (id: string, islem: string, not: string, userId: string) => Promise<unknown>;
    /** Bildirimde kaydın adı yazmaz */
    gizli?: boolean;
}
const BAGLANTILAR = new Map<AkisKodu, AkisBaglantisi>();
export const akisBagla = (kod: AkisKodu, b: AkisBaglantisi) => { BAGLANTILAR.set(kod, b); };
export const akisBaglantisi = (kod: AkisKodu) => BAGLANTILAR.get(kod);

type Dinleyici = (kod: AkisKodu, id: string) => Promise<void>;
let dinleyici: Dinleyici | null = null;
export const ilerlemeyiDinle = (d: Dinleyici) => { dinleyici = d; };
/** Kayıtta akış işlemi yapılınca çağrılır: verilmiş ek onaylar kapanır, sıradaki onaylayana haber gider. */
export async function akisIlerledi(kod: AkisKodu, id: string) {
    if (surumleri(kod).length) await dinleyici?.(kod, id);
}
