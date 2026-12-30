import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';

export const INCELEME = { INCELEMEDE: 'INCELEMEDE', ONAYDA: 'ONAYDA', SONUCLANDI: 'SONUCLANDI' } as const;
/** frontend/lib/inceleme-api.ts ile aynı tutulur. */
export const INCELEME_ADI: Record<string, string> = { INCELEMEDE: 'İnceleniyor', ONAYDA: 'Onay Bekliyor', SONUCLANDI: 'Sonuçlandı' };
export const NEDEN = { YUKSEK_RISK: 'Yüksek risk puanı', KAMU_GOREVI: 'Kamusal nüfuz sahibi', OLUMSUZ_HABER: 'Olumsuz haber', BELGE: 'Tutarsız bilgi ya da belge', DONEMLIK: 'Dönemlik inceleme', DIGER: 'Diğer' } as const;
export const SONUC = { DEVAM: 'Olağan ilişki sürsün', TEDBIRLI: 'Sıkılaştırılmış tedbirle sürsün', SONLANDIR: 'İş ilişkisi sonlandırılsın' } as const;
export const KAYNAK = { TICARET_SICILI: 'Ticaret Sicili Gazetesi', RESMI_GAZETE: 'Resmî Gazete', TMSF: 'TMSF', BASIN: 'Basın ve internet', KURUM: 'Kurum içi kayıtlar' } as const;
export const KAYNAK_SONUCU = { TEMIZ: 'Olumsuz kayıt yok', KAYIT: 'Olumsuz kayıt var', GEREKMEZ: 'İlgisi yok' } as const;
export const BILGI = { amac: 'İş ilişkisinin amacı', faaliyet: 'Meslek ya da faaliyet', fonKaynagi: 'Fonun kaynağı' } as const;

export type IncelemeIslemi = 'ONER' | 'GERI_CEK' | 'IADE_ET' | 'ONAYLA' | 'YENIDEN_AC';
export interface IncelemeBaglami { ek?: EkDurum; durum: string; onerenId: string | null; eksikler: string[] }

const gerekce = { etiket: 'Gerekçe', zorunlu: true, enAz: 10 };
export const INCELEME_ISLEMLERI: Record<IncelemeIslemi, AkisIslemi<IncelemeBaglami, null, 'SONUC'>> = {
    ONER: {
        ad: 'Sonucu Yaz', kayit: 'Müşteri incelemesi sonuçlandırıldı', kaynak: [INCELEME.INCELEMEDE], yetki: ['SANCTION:MATCH_DECIDE'], gorunum: 'birincil', pencere: 'SONUC', not: { ...gerekce, enAz: 20 },
        bekle: b => (b.eksikler.length ? `Önce tamamlayın: ${b.eksikler.join(', ')}.` : null),
    },
    GERI_CEK: { ad: 'Geri Çek', kayit: 'Müşteri incelemesi geri çekildi', kaynak: [INCELEME.ONAYDA], yetki: ['SANCTION:MATCH_DECIDE'], gorunum: 'ikincil', kosul: (b, u) => b.onerenId === u?.id },
    IADE_ET: { ad: 'İade Et', kayit: 'Müşteri incelemesi iade edildi', kaynak: [INCELEME.ONAYDA], yetki: ['SANCTION:MATCH_APPROVE'], gorunum: 'ikincil', not: gerekce, kosul: (b, u) => b.onerenId !== u?.id },
    ONAYLA: { ad: 'Onayla', kayit: 'Müşteri incelemesi onaylandı', kaynak: [INCELEME.ONAYDA], yetki: ['SANCTION:MATCH_APPROVE'], gorunum: 'birincil', kosul: (b, u) => b.onerenId !== u?.id, ekOnay: { iade: 'IADE_ET', engel: (b, u) => (b.onerenId === u?.id ? 'Sonucu siz yazdığınız için bu onayı başka bir yetkili verir.' : null) } },
    YENIDEN_AC: { ad: 'Yeniden Aç', kayit: 'Müşteri incelemesi yeniden açıldı', kaynak: [INCELEME.SONUCLANDI], yetki: ['SANCTION:MATCH_APPROVE'], gorunum: 'ikincil', not: gerekce },
};
export const incelemeAkisi = akisKur(INCELEME_ISLEMLERI, {
    kod: 'MUSTERI_INCELEMESI', ad: 'Müşteri incelemesi', modul: 'sanction', gorur: ['SANCTION:VIEW'], yol: [INCELEME.INCELEMEDE, INCELEME.ONAYDA, INCELEME.SONUCLANDI],
}, INCELEME_ADI);
