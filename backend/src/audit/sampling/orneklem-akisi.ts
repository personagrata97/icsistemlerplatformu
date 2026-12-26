import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';
import { calisabilir } from '../program/program-akisi';

export const ORNEKLEM = { INCELENIYOR: 'İnceleniyor', TAMAMLANDI: 'Tamamlandı', BULGUDA: 'Bulguya Dönüştürüldü' } as const;

export type OrneklemIslemi = 'SONUCU_KAYDET' | 'BULGU_OLUSTUR' | 'YENIDEN_AC' | 'SIL';
export interface OrneklemBaglami {
    ek?: EkDurum;
    durum: string;
    denetimAcik: boolean;
    gorevliler: string[];
    /** İncelenmemiş kayıt sayısı */
    kalan: number;
    incelenen: number;
    aykiri: number;
    /** Örneklemden açılmış ve silinmemiş bulgu */
    bulgu: string | null;
    /** Sonucu bu örnekleme dayanan onaylı test adımı */
    onayliAdim: boolean;
}

const calisir = (b: OrneklemBaglami, k: any) => b.denetimAcik && calisabilir(b, k);
const gerekce = { etiket: 'Gerekçe', enAz: 10 };

export const ORNEKLEM_ISLEMLERI: Record<OrneklemIslemi, AkisIslemi<OrneklemBaglami, null, 'SONUC'>> = {
    SONUCU_KAYDET: {
        ad: 'Sonucu Kaydet', kayit: 'Örneklem sonucu kaydedildi', kaynak: [ORNEKLEM.INCELENIYOR], yetki: ['AUDIT:EDIT'], gorunum: 'birincil', pencere: 'SONUC', kosul: calisir,
        bekle: b => (b.kalan ? `${b.kalan.toLocaleString('tr-TR')} kayıt henüz incelenmedi.` : null),
    },
    BULGU_OLUSTUR: { ad: 'Bulgu Oluştur', kayit: 'Örneklemden bulgu oluşturuldu', kaynak: [ORNEKLEM.TAMAMLANDI], yetki: ['AUDIT:EDIT'], gorunum: 'birincil', kosul: (b, k) => calisir(b, k) && b.aykiri > 0 },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Örneklem yeniden açıldı', kaynak: [ORNEKLEM.TAMAMLANDI, ORNEKLEM.BULGUDA], yetki: ['AUDIT:EDIT'], gorunum: 'ikincil', not: { ...gerekce, zorunlu: true }, kosul: calisir,
        bekle: b => (b.bulgu ? `Örneklem ${b.bulgu} bulgusuna dayanak. Önce bulgu silinir.` : b.onayliAdim ? 'Örneklem onaylanmış bir test adımına bağlı. Önce test adımı yeniden açılır.' : null),
    },
    SIL: {
        ad: 'Sil', kayit: 'Örneklem silindi', kaynak: [ORNEKLEM.INCELENIYOR], yetki: ['AUDIT:EDIT'], gorunum: 'kaldirma', not: { ...gerekce, zorunlu: true }, kosul: calisir,
        bekle: b => (b.onayliAdim ? 'Örneklem onaylanmış bir test adımına bağlı.' : null),
    },
};
export const orneklemAkisi = akisKur(ORNEKLEM_ISLEMLERI, { kod: 'ORNEKLEM', ad: 'Örneklem', modul: 'audit', gorur: ['AUDIT:VIEW'], yol: [ORNEKLEM.INCELENIYOR, ORNEKLEM.TAMAMLANDI, ORNEKLEM.BULGUDA] });
