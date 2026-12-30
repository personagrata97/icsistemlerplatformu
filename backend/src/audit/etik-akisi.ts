import { AkisIslemi, akisKur } from '../common/akis';
import type { EkDurum } from '../common/akis-ayari/tanim';

export const ETIK = { YENI: 'Yeni', BEYANDA: 'Beyan Bekliyor', INCELENIYOR: 'İnceleniyor', ONAYDA: 'Sonuç Onayında', KAPANDI: 'Kapatıldı' } as const;
/** İnceleyen kişinin elindeki bildirimler */
export const ETIK_INCELEYENDE: string[] = [ETIK.BEYANDA, ETIK.INCELENIYOR];
export const ONCELIKLER = ['Düşük', 'Orta', 'Yüksek', 'Kritik'];
/** İncelemenin vardığı sonuç. Sonuca göre yapılacaklar (disiplin, soruşturma) ayrıca yazılır. */
export const ETIK_SONUCLARI = ['Doğrulandı', 'Kısmen Doğrulandı', 'Doğrulanmadı', 'Kanıt Yetersiz'];
/** İncelenmeden kapatma nedenleri */
export const INCELENMEME_NEDENLERI = ['Etik Hattın Konusu Değil', 'Daha Önce Bildirilmiş', 'İstenmeyen E-posta'];

export type EtikIslemi = 'ATA' | 'ATAMAYI_DEGISTIR' | 'BEYAN_VER' | 'SONUC_SUN' | 'SONUCU_GERI_CEK' | 'INCELEMEDEN_KAPAT' | 'IADE_ET' | 'KAPAT' | 'YENIDEN_AC' | 'BILGI_DUZENLE' | 'GIZLE';
export interface EtikBaglami {
    ek?: EkDurum;
    durum: string;
    atananId: string | null;
    sunanId: string | null;
    /** Sonucu sunan dışında bu bildirimi kapatabilecek biri var mı? */
    baskaYetkili: boolean;
}

const { YENI, BEYANDA, INCELENIYOR, ONAYDA, KAPANDI } = ETIK;
const atanan = (b: EtikBaglami, u: any) => !!u && b.atananId === u.id;
const gerekce = (etiket: string) => ({ etiket, zorunlu: true, enAz: 10 });

/**
 * Etik bildirim akışı: Yeni → Beyan Bekliyor → İnceleniyor → Sonuç Onayında → Kapatıldı.
 * İnceleyen önce çıkar çatışması olmadığını beyan eder. Sonucu sunan kişi bildirimi kapatamaz.
 */
export const ETIK_ISLEMLERI: Record<EtikIslemi, AkisIslemi<EtikBaglami, null, 'ATAMA' | 'BEYAN' | 'SONUC' | 'INCELENMEME' | 'KAPATMA' | 'BILGI' | 'GIZLEME'>> = {
    ATA: { ad: 'İnceleyecek Kişiyi Seç', kayit: 'Bildirim incelemeye verildi', kaynak: [YENI], yetki: ['ETHICS:ASSIGN'], gorunum: 'birincil', pencere: 'ATAMA' },
    BEYAN_VER: { ad: 'Çıkar Çatışması Beyanı Ver', kayit: 'Çıkar çatışması beyanı verildi', kaynak: [BEYANDA], yetki: [], gorevliYapabilir: atanan, gorunum: 'birincil', pencere: 'BEYAN' },
    SONUC_SUN: { ad: 'Sonucu Onaya Sun', kayit: 'İnceleme sonucu onaya sunuldu', kaynak: [INCELENIYOR], yetki: [], gorevliYapabilir: atanan, gorunum: 'birincil', pencere: 'SONUC' },
    SONUCU_GERI_CEK: { ad: 'Sonucu Geri Çek', kayit: 'İnceleme sonucu geri çekildi', kaynak: [ONAYDA], yetki: [], gorevliYapabilir: (b, u) => !!u && b.sunanId === u.id, gorunum: 'ikincil' },
    KAPAT: {
        ad: 'Bildirimi Kapat', kayit: 'Bildirim kapatıldı', kaynak: [ONAYDA], yetki: ['ETHICS:CLOSE'], gorunum: 'birincil', pencere: 'KAPATMA',
        // İncelenen bildirimi hiçbir durumda inceleyen kapatamaz; incelemeyi başkasına vermek her zaman mümkündür.
        engel: (b, u) => (b.sunanId !== u?.id || (!b.atananId && !b.baskaYetkili) ? null : b.baskaYetkili ? 'Sonucu siz sundunuz, bildirimi başka bir yetkili kapatır.'
            : 'Sonucu siz sundunuz, kapatabilecek başka yetkili de yok. Sistem yöneticisi Etik Kurulu Üyesi rolünü bir kişiye daha vermeli.'),
    },
    IADE_ET: { ad: 'İncelemeye İade Et', kayit: 'Bildirim incelemeye iade edildi', kaynak: [ONAYDA], yetki: ['ETHICS:CLOSE'], gorunum: 'ikincil', not: gerekce('İade gerekçesi'), kosul: (b, u) => b.sunanId !== u?.id },
    ATAMAYI_DEGISTIR: { ad: 'İnceleyeni Değiştir', kayit: 'İnceleyen kişi değiştirildi', kaynak: [BEYANDA, INCELENIYOR], yetki: ['ETHICS:ASSIGN'], gorunum: 'ikincil', pencere: 'ATAMA' },
    BILGI_DUZENLE: { ad: 'Konu ve Önceliği Düzenle', kayit: 'Bildirim bilgileri düzenlendi', kaynak: [YENI, BEYANDA, INCELENIYOR], yetki: ['ETHICS:ASSIGN'], gorunum: 'ikincil', pencere: 'BILGI' },
    GIZLE: { ad: 'Göremeyecek Kişileri Seç', kayit: 'Bildirimi göremeyecek kişiler değiştirildi', kaynak: [YENI, BEYANDA, INCELENIYOR, ONAYDA, KAPANDI], yetki: ['ETHICS:ASSIGN'], gorunum: 'ikincil', pencere: 'GIZLEME' },
    INCELEMEDEN_KAPAT: { ad: 'İncelemeden Kapat', kayit: 'İncelenmeden kapatma onaya sunuldu', kaynak: [YENI], yetki: ['ETHICS:ASSIGN'], gorunum: 'kaldirma', pencere: 'INCELENMEME' },
    YENIDEN_AC: { ad: 'Yeniden Aç', kayit: 'Etik bildirim yeniden açıldı', kaynak: [KAPANDI], yetki: ['ETHICS:CLOSE'], gorunum: 'ikincil', not: gerekce('Yeniden açma gerekçesi') },
};
export const etikAkisi = akisKur(ETIK_ISLEMLERI, {
    kod: 'ETIK_BILDIRIM', ad: 'Etik bildirim', modul: 'audit', gorur: ['ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED'], yol: Object.values(ETIK),
    kurallar: [
        ['KRITIK', 'Kritik öncelikli bildirimin inceleme süresi', 7], ['YUKSEK', 'Yüksek öncelikli bildirimin inceleme süresi', 15], ['ORTA', 'Orta öncelikli bildirimin inceleme süresi', 30], ['DUSUK', 'Düşük öncelikli bildirimin inceleme süresi', 45],
    ].map(([kod, ad, varsayilan]) => ({ kod: `SURE_${kod}`, ad: ad as string, varsayilan: varsayilan as number, birim: 'gün', enAz: 1, enCok: 180 })),
});
/** Önceliğin süre kuralı */
export const SURE_KURALI: Record<string, string> = { Kritik: 'SURE_KRITIK', Yüksek: 'SURE_YUKSEK', Orta: 'SURE_ORTA', Düşük: 'SURE_DUSUK' };
