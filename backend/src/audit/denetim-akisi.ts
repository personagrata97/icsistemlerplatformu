import { yetkiliMi } from '../auth/permission.util';
import { AkisIslemi, akisKur } from '../common/akis';
import type { EkDurum } from '../common/akis-ayari/tanim';
import { ayniKisiMi } from '../common/four-eyes.util';
import { DENETIM } from './denetim-durumu';

export type DenetimIslemi =
    | 'PLANLA' | 'TASLAGA_AL' | 'BASLAT' | 'INCELEMEYE_GONDER' | 'SAHAYA_IADE' | 'MUDURE_GONDER' | 'MUDUR_IADE' | 'TAMAMLA'
    | 'YENIDEN_AC' | 'IPTAL_ET' | 'YENIDEN_PLANLA' | 'SURE_UZAT' | 'SURE_RED' | 'SURE_ONAY' | 'SILME_TALEBI' | 'SILME_RED' | 'SILME_ONAY'
    | 'GERI_CEK' | 'SURE_GERI_CEK' | 'SILME_GERI_CEK';

export interface DenetimBaglami {
    ek?: EkDurum;
    durum: string;
    olusturanId: string | null;
    gozetimSorumlusuId: string | null;
    /** Denetimi yürütenler; gözetim sorumlusu dahil değildir */
    ekip: string[];
    /** Denetimi tamamlayabilecek etkin kullanıcılar */
    onaylayanlar: string[];
    silmeOnaylayanlar: string[];
    silmeTalepEdenId: string | null;
    /** Gözden geçirmeyi bitirip müdür onayına gönderen kişi */
    gozdenGecirenId: string | null;
    /** Planlama için doldurulması gereken alanlar */
    eksikAlanlar: string[];
    /** Bu denetim için onaylanmış bağımsızlık beyanı olmayan görevliler */
    beyaniEksikler: string[];
    onayliProgram: number;
    onaysizProgram: number;
    /** Sonucu girilip onaya gönderilmemiş test adımları */
    bitmeyenAdim: number;
    /** Onayı tamamlanmamış bütün test adımları */
    onaysizAdim: number;
    /** Henüz müdür onayına ulaşmamış bulgu sayısı */
    hazirlananBulgu: number;
    /** Onayı tamamlanmamış bütün bulgular */
    onaysizBulgu: number;
    /** Gözetim onayı verilmemiş çalışma kâğıtları */
    onaysizKagit: number;
    tebligliBulgu: number;
    /** Birimden istenip henüz sonuçlanmamış belgeler */
    acikBelgeTalebi: number;
    bekleyenSureTalebi: { isteyenId: string } | null;
}

export interface DenetimAyarlari {
    requireAuditDeclaration: boolean;
    requireApprovedProgramForFieldwork: boolean;
    requireWorkpaperSupervisorSignOff: boolean;
    requireJustificationOnStatusReturn: boolean;
    closingRequiresAllFindingsApproved: boolean;
}

export type DenetimPenceresi = 'SURE_UZAT' | 'SIL';

const gozetimSorumlusu = (b: DenetimBaglami, k: any) => Boolean(k?.id) && b.gozetimSorumlusuId === k.id;
const gorevli = (b: DenetimBaglami, k: any) => b.ekip.includes(k?.id) || gozetimSorumlusu(b, k) || b.olusturanId === k?.id;

/** Denetimin adını, birimini, takvimini ve ekibini belirleyebilen kişi */
export const planlayabilir = (b: Pick<DenetimBaglami, 'durum' | 'olusturanId' | 'gozetimSorumlusuId'>, k: any): boolean =>
    yetkiliMi(k, 'AUDIT:FINDING_SUPERVISE', 'AUDIT:AUDIT_APPROVE')
    || (Boolean(k?.id) && b.gozetimSorumlusuId === k.id)
    || (b.durum === DENETIM.TASLAK && Boolean(k?.id) && b.olusturanId === k.id);

/** Denetimde görevi olan ya da gözetim yetkisi bulunan kişi */
export const calisabilir = (b: DenetimBaglami, k: any): boolean =>
    gorevli(b, k) || yetkiliMi(k, 'AUDIT:FINDING_SUPERVISE', 'AUDIT:AUDIT_APPROVE');

const beyanEngeli = (b: DenetimBaglami, ayar: DenetimAyarlari) => (ayar.requireAuditDeclaration && b.beyaniEksikler.length
    ? `Geçerli bağımsızlık beyanı olmayan ekip üyesi var: ${b.beyaniEksikler.join(', ')}.` : null);
const programEngeli = (b: DenetimBaglami, ayar: DenetimAyarlari) => {
    if (!ayar.requireApprovedProgramForFieldwork) return null;
    if (b.onaysizProgram) return `Onayı tamamlanmamış ${b.onaysizProgram} çalışma programı var.`;
    return b.onayliProgram ? null : 'Denetimin onaylı çalışma programı yok.';
};
const adimEngeli = (b: DenetimBaglami) => (b.onaysizAdim ? `Onayı tamamlanmamış ${b.onaysizAdim} test adımı var.` : null);
const kagitEngeli = (b: DenetimBaglami, ayar: DenetimAyarlari) => (ayar.requireWorkpaperSupervisorSignOff && b.onaysizKagit
    ? `Gözetim onayı verilmemiş ${b.onaysizKagit} çalışma kâğıdı var.` : null);
const talepEngeli = (b: DenetimBaglami) => (b.acikBelgeTalebi ? `Birimden istenip sonuçlanmamış ${b.acikBelgeTalebi} belge var. İletişim sekmesinden sonuçlandırın ya da geri çekin.` : null);
const iadeGerekcesi = { etiket: 'İade gerekçesi', zorunlu: (a: DenetimAyarlari) => a.requireJustificationOnStatusReturn };

/** Gözden geçirmenin bitmesi için denetimde tamamlanmış olması gerekenler */
const incelemeEksigi = (b: DenetimBaglami, ayar: DenetimAyarlari) => (ayar.closingRequiresAllFindingsApproved && b.hazirlananBulgu
    ? `Müdür onayına ulaşmamış ${b.hazirlananBulgu} bulgu var.` : adimEngeli(b) ?? kagitEngeli(b, ayar) ?? talepEngeli(b));
const kapanisEksigi = (b: DenetimBaglami, ayar: DenetimAyarlari) => (ayar.closingRequiresAllFindingsApproved && b.onaysizBulgu
    ? `Onayı tamamlanmamış ${b.onaysizBulgu} bulgu var.` : beyanEngeli(b, ayar) ?? adimEngeli(b) ?? kagitEngeli(b, ayar) ?? talepEngeli(b));
const EKIPTE = 'Ekibinde yer aldığınız denetime onay veremezsiniz.';

export const DENETIM_ISLEMLERI: Record<DenetimIslemi, AkisIslemi<DenetimBaglami, DenetimAyarlari, DenetimPenceresi>> = {
    PLANLA: {
        ad: 'Plana Al', kayit: 'Denetim plana alındı', kaynak: [DENETIM.TASLAK], yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: planlayabilir,
        engel: b => (b.eksikAlanlar.length ? `Plana almadan önce doldurun: ${b.eksikAlanlar.join(', ')}.` : null),
    },
    TASLAGA_AL: {
        ad: 'Taslağa Al', kayit: 'Denetim taslağa alındı', kaynak: [DENETIM.PLANLANDI], yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        not: iadeGerekcesi, kosul: planlayabilir,
    },
    BASLAT: {
        ad: 'Denetimi Başlat', kayit: 'Denetim başlatıldı', kaynak: [DENETIM.PLANLANDI], yetki: ['AUDIT:EDIT'], gorunum: 'birincil', kosul: calisabilir,
        engel: (b, _k, ayar) => {
            if (b.eksikAlanlar.length) return `Başlatmadan önce doldurun: ${b.eksikAlanlar.join(', ')}.`;
            return beyanEngeli(b, ayar) ?? programEngeli(b, ayar);
        },
    },
    INCELEMEYE_GONDER: {
        ad: 'Gözden Geçirmeye Gönder', kayit: 'Denetim gözden geçirmeye gönderildi', kaynak: [DENETIM.SAHADA], yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: calisabilir,
        // Ekibe saha sırasında katılan kişinin beyanı da burada aranır.
        engel: (b, _k, ayar) => beyanEngeli(b, ayar) ?? (b.bitmeyenAdim ? `Sonucu onaya gönderilmemiş ${b.bitmeyenAdim} test adımı var.` : talepEngeli(b)),
    },
    GERI_CEK: {
        ad: 'Geri Çek', kayit: 'Denetim geri çekildi', kaynak: [DENETIM.INCELEMEDE, DENETIM.MUDURDE], yetki: ['AUDIT:EDIT', 'AUDIT:FINDING_SUPERVISE'], gorunum: 'ikincil',
        // Ekip gözden geçirmeden, gözden geçiren müdür onayından geri çeker. Gözetim sorumlusunun ayrıca iade işlemi vardır.
        kosul: (b, k) => (b.durum === DENETIM.INCELEMEDE ? b.ekip.includes(k?.id) && !gozetimSorumlusu(b, k) && !yetkiliMi(k, 'AUDIT:FINDING_SUPERVISE') : ayniKisiMi([b.gozdenGecirenId], k?.id)),
    },
    SAHAYA_IADE: {
        ad: 'Sahaya İade Et', kayit: 'Denetim saha çalışmasına iade edildi', kaynak: [DENETIM.INCELEMEDE], yetki: ['AUDIT:FINDING_SUPERVISE'],
        gorevliYapabilir: gozetimSorumlusu, gorunum: 'tehlike', not: iadeGerekcesi,
    },
    MUDURE_GONDER: {
        ad: 'Müdür Onayına Gönder', kayit: 'Denetim müdür onayına gönderildi', kaynak: [DENETIM.INCELEMEDE], yetki: ['AUDIT:FINDING_SUPERVISE'],
        gorevliYapabilir: gozetimSorumlusu, gorunum: 'birincil',
        ekOnay: { iade: 'SAHAYA_IADE', engel: (b, k, ayar) => (ayniKisiMi(b.ekip, k.id) ? EKIPTE : incelemeEksigi(b, ayar)) },
        engel: (b, k, ayar) => {
            if (ayniKisiMi(b.ekip, k.id)) return 'Ekibinde yer aldığınız denetimin gözden geçirmesini siz tamamlayamazsınız.';
            if (!b.onaylayanlar.some(id => id !== k.id && !b.ekip.includes(id))) {
                return 'Müdür onayını verebilecek başka yetkili yok. Gözden geçirmeyi başka bir gözetim yetkilisi tamamlasın.';
            }
            return incelemeEksigi(b, ayar);
        },
    },
    MUDUR_IADE: {
        ad: 'Gözden Geçirmeye İade Et', kayit: 'Denetim gözden geçirmeye iade edildi', kaynak: [DENETIM.MUDURDE], yetki: ['AUDIT:AUDIT_APPROVE'],
        gorunum: 'tehlike', not: iadeGerekcesi,
    },
    TAMAMLA: {
        ad: 'Onayla ve Tamamla', kayit: 'Denetim tamamlandı', kaynak: [DENETIM.MUDURDE], yetki: ['AUDIT:AUDIT_APPROVE'], gorunum: 'birincil',
        not: { etiket: 'Değerlendirme notu', zorunlu: false },
        ekOnay: {
            iade: 'MUDUR_IADE',
            engel: (b, k, ayar) => (ayniKisiMi(b.ekip, k.id) ? EKIPTE : ayniKisiMi([b.gozdenGecirenId], k.id) ? 'Gözden geçirmeyi siz yaptığınız için bu onayı başka bir yetkili verir.' : kapanisEksigi(b, ayar)),
        },
        engel: (b, k, ayar) => {
            if (ayniKisiMi(b.ekip, k.id)) return 'Ekibinde yer aldığınız denetimi onaylayamazsınız.';
            if (ayniKisiMi([b.gozdenGecirenId], k.id)) return 'Gözden geçirmesini yaptığınız denetimi ayrıca müdür olarak onaylayamazsınız.';
            return kapanisEksigi(b, ayar);
        },
    },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Tamamlanan denetim yeniden açıldı', kaynak: [DENETIM.TAMAMLANDI], yetki: ['AUDIT:AUDIT_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 },
    },
    IPTAL_ET: {
        ad: 'Denetimi İptal Et', kayit: 'Denetim iptal edildi', kaynak: [DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.INCELEMEDE], yetki: ['AUDIT:AUDIT_APPROVE'],
        gorunum: 'kaldirma', not: { etiket: 'İptal gerekçesi', zorunlu: true },
        engel: b => (b.tebligliBulgu ? 'Birime tebliğ edilmiş bulgusu olan denetim iptal edilemez.' : null),
    },
    YENIDEN_PLANLA: {
        ad: 'Taslağa Geri Al', kayit: 'İptal edilen denetim taslağa alındı', kaynak: [DENETIM.IPTAL], yetki: ['AUDIT:AUDIT_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Gerekçe', zorunlu: true, enAz: 10 },
    },
    SURE_UZAT: {
        ad: 'Süre Uzat', kayit: 'Denetim için süre uzatma istendi', kaynak: [DENETIM.SAHADA, DENETIM.INCELEMEDE], yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        pencere: 'SURE_UZAT', kosul: (b, k) => !b.bekleyenSureTalebi && calisabilir(b, k),
    },
    SURE_GERI_CEK: {
        ad: 'Süre Talebini Geri Çek', kayit: 'Süre uzatma talebi geri çekildi', kaynak: [DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.MUDURDE], yetki: ['AUDIT:EDIT'],
        gorunum: 'ikincil', kosul: (b, k) => ayniKisiMi([b.bekleyenSureTalebi?.isteyenId], k?.id),
    },
    SURE_RED: {
        ad: 'Süre Talebini Reddet', kayit: 'Süre uzatma talebi reddedildi', kaynak: [DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.MUDURDE], yetki: ['AUDIT:PLAN_APPROVE'],
        gorunum: 'ikincil', not: { etiket: 'Ret gerekçesi', zorunlu: true }, kosul: b => b.bekleyenSureTalebi !== null,
        engel: (b, k) => (ayniKisiMi([b.bekleyenSureTalebi?.isteyenId], k.id) ? 'Kendi süre uzatma talebinize karar veremezsiniz.' : null),
    },
    SURE_ONAY: {
        ad: 'Süre Talebini Onayla', kayit: 'Süre uzatma talebi onaylandı', kaynak: [DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.MUDURDE], yetki: ['AUDIT:PLAN_APPROVE'],
        gorunum: 'ikincil', not: { etiket: 'Değerlendirme notu', zorunlu: false }, kosul: b => b.bekleyenSureTalebi !== null,
        engel: (b, k) => (ayniKisiMi([b.bekleyenSureTalebi?.isteyenId], k.id) ? 'Kendi süre uzatma talebinize karar veremezsiniz.' : null),
    },
    SILME_TALEBI: {
        ad: 'Silme Talebi', kayit: 'Silme talebi oluşturuldu', kaynak: [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.IPTAL],
        yetki: ['AUDIT:DELETE'], gorunum: 'kaldirma', pencere: 'SIL', not: { etiket: 'Silme gerekçesi', zorunlu: true },
        bekle: (b, k) => {
            if (b.tebligliBulgu) return 'Birime tebliğ edilmiş bulgusu olan denetim silinemez.';
            return b.silmeOnaylayanlar.some(id => id !== k.id) ? null : 'Silme talebini onaylayabilecek başka yetkili yok.';
        },
    },
    SILME_GERI_CEK: {
        ad: 'Silme Talebini Geri Çek', kayit: 'Silme talebi geri çekildi', kaynak: [DENETIM.SILME_ONAYINDA], yetki: ['AUDIT:DELETE'], gorunum: 'ikincil',
        kosul: (b, k) => ayniKisiMi([b.silmeTalepEdenId], k?.id),
    },
    SILME_RED: {
        ad: 'Silme Talebini Reddet', kayit: 'Silme talebi reddedildi', kaynak: [DENETIM.SILME_ONAYINDA], yetki: ['AUDIT:DELETE_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Ret gerekçesi', zorunlu: false }, kosul: (b, k) => !ayniKisiMi([b.silmeTalepEdenId], k?.id),
    },
    SILME_ONAY: {
        ad: 'Silmeyi Onayla', kayit: 'Silme talebi onaylandı', kaynak: [DENETIM.SILME_ONAYINDA], yetki: ['AUDIT:DELETE_APPROVE'], gorunum: 'tehlike',
        engel: (b, k) => (ayniKisiMi([b.silmeTalepEdenId], k.id) ? 'Kendi silme talebinizi onaylayamazsınız.' : null),
    },
};

export const DENETIM_AKISI = akisKur(DENETIM_ISLEMLERI, {
    kod: 'DENETIM', ad: 'Denetim', modul: 'audit', gorur: ['AUDIT:VIEW'],
    yol: [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.MUDURDE, DENETIM.TAMAMLANDI],
});

/** Kapsam, görüş gibi içerik alanları müdür onayına kadar değişebilir. */
export const icerikDegisebilir = (durum: string): boolean =>
    [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.INCELEMEDE].includes(durum as never);
/** Tür, birim, süreç ve takvim saha başladıktan sonra değişmez; bitiş tarihi süre uzatma talebiyle ileri alınır. */
export const planDegisebilir = (durum: string): boolean => durum === DENETIM.TASLAK || durum === DENETIM.PLANLANDI;
