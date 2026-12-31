import { KISMI_NOT, yanitSahibiEngeli } from '../common/birim-gorusu';
import { tarihYaz } from '../common/tarih';
import { yetkiliMi } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';
import { AkisIslemi, akisKur, SunulanAkisIslemi } from '../common/akis';
import type { EkDurum } from '../common/akis-ayari/tanim';
import { ayniKisiMi } from '../common/four-eyes.util';
import { RISK_KABULU_BEKLIYOR } from '../risk-kabulu/risk-kabulu-akisi';

/** Bulgu durumları. Durum adı kullanan her yer buradan okur. */
export const BULGU = {
    TASLAK: 'Taslak',
    GOZETIMDE: 'Gözetim Onayında',
    MUDURDE: 'Müdür Onayında',
    REVIZYON: 'Revizyon Gerekli',
    TEBLIGE_HAZIR: 'Tebliğe Hazır',
    TEBLIG_EDILDI: 'Tebliğ Edildi',
    BIRIM_YANITLADI: 'Birim Yanıtladı',
    TAKIPTE: 'Takip Ediliyor',
    TARIHI_GECMIS: 'Tarihi Geçmiş',
    DOGRULAMADA: 'Doğrulama Bekliyor',
    TAMAMLANDI: 'Tamamlandı',
    RISK_KABUL: 'Risk Kabul Edildi',
    DENETIMDE_GIDERILDI: 'Denetimde Giderildi',
    SILME_ONAYINDA: 'Silinme Onayı Bekliyor',
    SILINDI: 'Silindi',
} as const;

export type BulguDurumu = typeof BULGU[keyof typeof BULGU];

/** Tebliğden önceki, yalnızca teftişin gördüğü aşamalar */
export const TEBLIG_ONCESI: string[] = [BULGU.TASLAK, BULGU.GOZETIMDE, BULGU.MUDURDE, BULGU.REVIZYON, BULGU.TEBLIGE_HAZIR];
/** Sayı kartlarındaki gruplar. Her durum tek gruptadır, grupların toplamı bulgu sayısını verir. */
export const BULGU_GRUBU = {
    hazirlanan: [BULGU.TASLAK, BULGU.REVIZYON, BULGU.TEBLIGE_HAZIR],
    onayda: [BULGU.GOZETIMDE, BULGU.MUDURDE, BULGU.SILME_ONAYINDA],
    yanitta: [BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI],
    takipte: [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS, BULGU.DOGRULAMADA],
    sonuclanan: [BULGU.TAMAMLANDI, BULGU.RISK_KABUL, BULGU.DENETIMDE_GIDERILDI],
};
/** Başka işlem beklemeyen durumlar */
export const SONUCLANMIS: string[] = BULGU_GRUBU.sonuclanan;
/** Açık bulgu sayılmayan durumlar: sonuçlananlar, henüz bulgu olmamış taslaklar ve silinenler */
export const ACIK_SAYILMAYAN: string[] = [...SONUCLANMIS, BULGU.TASLAK, BULGU.SILME_ONAYINDA, BULGU.SILINDI];
/** Termin tarihi izlenen durumlar */
export const TERMIN_IZLENEN: string[] = [BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE];

export type BulguIslemi =
    | 'GOZETIME_GONDER' | 'MUDURE_GONDER' | 'GOZETIM_ONAY' | 'GOZETIM_IADE' | 'MUDUR_ONAY' | 'MUDUR_IADE'
    | 'REVIZYONA_AL' | 'TEBLIG_ET' | 'TAKIBE_AL' | 'DOGRULAMAYA_AL' | 'DOGRULAMA_RED' | 'KAPAT'
    | 'SURE_UZAT' | 'SILME_TALEBI' | 'SILME_ONAY' | 'SILME_RED'
    | 'GERI_CEK' | 'YANITI_IADE_ET' | 'TEBLIGI_GERI_AL' | 'YENIDEN_AC' | 'SILME_GERI_CEK';

export interface BulguBaglami {
    ek?: EkDurum;
    durum: string;
    /** Denetim tamamlandıysa raporu da onaylanmıştır */
    denetimTamam: boolean;
    /** Bulguyu onaya gönderen kişi */
    gonderenId: string | null;
    risk: string;
    tebligEdildi: boolean;
    denetimdeGiderildi: boolean;
    /** Kaydı açan, son düzenleyen, onaya gönderen ve sorumlu müfettiş */
    hazirlayanlar: Array<string | null | undefined>;
    /** Gözetim onayını vermiş olan kişi */
    gozetimiOnaylayanId: string | null;
    /** Denetimin gözetim sorumluları: atanan sorumlu ve ekipte gözetim görevi olanlar */
    gozetimSorumlulari: string[];
    /** Müdür onayı verebilecek etkin kullanıcılar */
    onaylayanlar: string[];
    /** Silme talebini onaylayabilecek etkin kullanıcılar */
    silmeOnaylayanlar: string[];
    silmeTalepEdenId: string | null;
    eksikAlanlar: string[];
    acikAksiyon: number;
    bekleyenItiraz: boolean;
    bekleyenSureTalebi: boolean;
    /** Birimin istediği risk kabulü sonuçlanmadı */
    bekleyenKabul?: boolean;
    /** Birim adına yanıtı veren kişi */
    yanitlayanId?: string | null;
    /** Birim bulguya kısmen katıldı */
    kismenKatildi?: boolean;
    /** Birimin yanıt süresi dolmadıysa son günü */
    yanitBekleniyor?: Date | null;
    birimVar: boolean;
    terminVar: boolean;
}

export interface BulguAyarlari {
    requireManagerApprovalForNotification: boolean;
    criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' | 'AUDIT_MANAGER';
}

type BulguPenceresi = 'TEBLIG' | 'SURE_UZAT' | 'SIL';

const gozetimSorumlusu = (b: BulguBaglami, kullanici: any) => b.gozetimSorumlulari.includes(kullanici?.id);

/**
 * Gözetim aşaması gerekli mi? Gözetim sorumlusu yoksa, bulguyu kendisi hazırladıysa ya da
 * ondan başka müdür onayı verebilecek kimse yoksa bulgu doğrudan müdür onayına gider; onaylayan yine ikinci bir kişidir.
 */
export function gozetimGerekli(b: Pick<BulguBaglami, 'gozetimSorumlulari' | 'hazirlayanlar' | 'onaylayanlar'>): boolean {
    return b.gozetimSorumlulari.some(sorumlu => !ayniKisiMi(b.hazirlayanlar, sorumlu)
        && b.onaylayanlar.some(id => id !== sorumlu && !ayniKisiMi(b.hazirlayanlar, id)));
}

const onaylayabilenVar = (b: BulguBaglami) => b.onaylayanlar.some(id => !ayniKisiMi([...b.hazirlayanlar, b.gozetimiOnaylayanId], id));
const BASKA_ONAYLAYAN_YOK = 'Bu bulguyu onaylayabilecek başka yetkili yok.';

function gondermeEngeli(b: BulguBaglami): string | null {
    if (b.eksikAlanlar.length) return `Onaya göndermeden önce doldurun: ${b.eksikAlanlar.join(', ')}.`;
    return b.onaylayanlar.some(id => !ayniKisiMi(b.hazirlayanlar, id)) ? null : BASKA_ONAYLAYAN_YOK;
}

function kapatmaEngeli(b: BulguBaglami, kullanici: any, ayar: BulguAyarlari): string | null {
    if (['Kritik', 'Yüksek'].includes(b.risk)) {
        const yalnizMudur = ayar.criticalHighCloseMinRole === 'AUDIT_MANAGER';
        const yetkiler: YetkiKodu[] = yalnizMudur ? ['AUDIT:FINDING_APPROVE'] : ['AUDIT:FINDING_SUPERVISE', 'AUDIT:FINDING_APPROVE'];
        if (!yetkiliMi(kullanici, ...yetkiler) && (yalnizMudur || !gozetimSorumlusu(b, kullanici))) {
            return `Kritik ve yüksek riskli bulguları yalnızca ${yalnizMudur ? 'müdür' : 'gözetim sorumlusu ya da müdür'} kapatabilir.`;
        }
        if (ayniKisiMi(b.hazirlayanlar, kullanici.id)) return 'Kendi hazırladığınız kritik ya da yüksek riskli bulguyu kapatamazsınız.';
    }
    if (!b.birimVar) return 'Sorumlu birimi olmayan bulgu kapatılamaz.';
    if (!b.terminVar) return 'Termin tarihi olmayan bulgu kapatılamaz.';
    return null;
}

const talepEngeli = (b: BulguBaglami) => (b.bekleyenItiraz ? 'Birimin itirazına henüz karar verilmedi. Önce itirazı değerlendirin.' : b.bekleyenKabul ? RISK_KABULU_BEKLIYOR : null);
/** İtiraz ya da risk kabulü talebi sürerken karar verilmez. Birim adına yanıtı veren kişi kendi yanıtını değerlendiremez. */
const yanitEngeli = (b: BulguBaglami, k: any) => talepEngeli(b) ?? yanitSahibiEngeli(b.yanitlayanId, k?.id);
const ONAY_ICIN_HAZIR = [BULGU.TASLAK, BULGU.REVIZYON];
const raporEngeli = (b: BulguBaglami) => (b.denetimTamam ? 'Denetim tamamlandı, bulgu onaylı raporda yer alıyor. Önce denetimi yeniden açın.' : null);

const ekOnayEngeli = (b: BulguBaglami, k: any) => {
    if (ayniKisiMi(b.hazirlayanlar, k.id)) return 'Kendi hazırladığınız bulguya onay veremezsiniz.';
    return b.durum === BULGU.MUDURDE && ayniKisiMi([b.gozetimiOnaylayanId], k.id) ? 'Gözetim onayını siz verdiğiniz için bu onayı başka bir yetkili verir.' : null;
};

export const BULGU_ISLEMLERI: Record<BulguIslemi, AkisIslemi<BulguBaglami, BulguAyarlari, BulguPenceresi>> = {
    GOZETIME_GONDER: {
        ad: 'Gözetim Onayına Gönder', kayit: 'Bulgu gözetim onayına gönderildi', kaynak: ONAY_ICIN_HAZIR, yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: b => !b.tebligEdildi && gozetimGerekli(b), engel: gondermeEngeli,
    },
    MUDURE_GONDER: {
        ad: 'Müdür Onayına Gönder', kayit: 'Bulgu müdür onayına gönderildi', kaynak: ONAY_ICIN_HAZIR, yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: b => !b.tebligEdildi && !gozetimGerekli(b), engel: gondermeEngeli,
    },
    GERI_CEK: {
        ad: 'Geri Çek', kayit: 'Bulgu onaydan geri çekildi', kaynak: [BULGU.GOZETIMDE, BULGU.MUDURDE], yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        kosul: (b, k) => ayniKisiMi([b.gonderenId], k.id),
    },
    GOZETIM_IADE: {
        ad: 'Revizyon İste', kayit: 'Gözetim revizyon istedi', kaynak: [BULGU.GOZETIMDE], yetki: ['AUDIT:FINDING_SUPERVISE'], gorevliYapabilir: gozetimSorumlusu, gorunum: 'tehlike',
        not: { etiket: 'Revizyon gerekçesi', zorunlu: true }, kosul: b => !b.tebligEdildi,
        engel: (b, k) => (ayniKisiMi(b.hazirlayanlar, k.id) ? 'Kendi hazırladığınız bulguya gözetim onayı veremezsiniz.' : null),
    },
    GOZETIM_ONAY: {
        ad: 'Gözetim Onayı Ver', kayit: 'Gözetim onayı verildi', kaynak: [BULGU.GOZETIMDE], yetki: ['AUDIT:FINDING_SUPERVISE'], gorevliYapabilir: gozetimSorumlusu, gorunum: 'birincil',
        not: { etiket: 'Değerlendirme notu', zorunlu: false }, ekOnay: { iade: 'GOZETIM_IADE', engel: ekOnayEngeli },
        engel: (b, k, ayar) => {
            if (ayniKisiMi(b.hazirlayanlar, k.id)) return 'Kendi hazırladığınız bulguya gözetim onayı veremezsiniz.';
            const sonrakiVar = b.onaylayanlar.some(id => id !== k.id && !ayniKisiMi(b.hazirlayanlar, id));
            return ayar.requireManagerApprovalForNotification && !sonrakiVar
                ? 'Müdür onayını verebilecek başka yetkili yok. Gözetim onayını başka bir gözetim yetkilisi versin.' : null;
        },
    },
    MUDUR_IADE: {
        ad: 'Revizyon İste', kayit: 'Müdür revizyon istedi', kaynak: [BULGU.MUDURDE], yetki: ['AUDIT:FINDING_APPROVE'], gorunum: 'tehlike',
        not: { etiket: 'Revizyon gerekçesi', zorunlu: true },
        engel: (b, k) => (ayniKisiMi(b.hazirlayanlar, k.id) ? 'Kendi hazırladığınız bulgu hakkında karar veremezsiniz.' : null),
    },
    MUDUR_ONAY: {
        ad: 'Müdür Onayı Ver', kayit: 'Müdür onayı verildi', kaynak: [BULGU.MUDURDE], yetki: ['AUDIT:FINDING_APPROVE'], gorunum: 'birincil',
        not: { etiket: 'Değerlendirme notu', zorunlu: false }, ekOnay: { iade: 'MUDUR_IADE', engel: ekOnayEngeli },
        engel: (b, k) => {
            if (!ayniKisiMi([...b.hazirlayanlar, b.gozetimiOnaylayanId], k.id)) return null;
            return onaylayabilenVar(b) ? 'Hazırladığınız ya da gözetim onayını verdiğiniz bulguyu siz onaylayamazsınız.' : BASKA_ONAYLAYAN_YOK;
        },
    },
    REVIZYONA_AL: {
        ad: 'Revizyona Al', kayit: 'Bulgu revizyona alındı', kaynak: [BULGU.TEBLIGE_HAZIR], yetki: ['AUDIT:FINDING_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Revizyon gerekçesi', zorunlu: true },
    },
    TEBLIG_ET: {
        ad: 'Tebliğ Et', kayit: 'Bulgu tebliğ edildi', kaynak: [BULGU.TEBLIGE_HAZIR], yetki: ['AUDIT:EDIT'], gorunum: 'birincil', pencere: 'TEBLIG',
        engel: b => (b.birimVar ? null : 'Tebliğ için önce sorumlu birimi seçin.'),
    },
    TEBLIGI_GERI_AL: {
        ad: 'Tebliği Geri Al', kayit: 'Bulgunun tebliği geri alındı', kaynak: [BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.TARIHI_GECMIS, BULGU.DOGRULAMADA],
        yetki: ['AUDIT:FINDING_APPROVE'], gorunum: 'kaldirma', not: { etiket: 'Geri alma gerekçesi', zorunlu: true, enAz: 10 },
        kosul: b => b.tebligEdildi, engel: raporEngeli,
    },
    YANITI_IADE_ET: {
        ad: 'Yanıtı İade Et', kayit: 'Birimin yanıtı iade edildi', kaynak: [BULGU.BIRIM_YANITLADI], yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        not: { etiket: 'İade gerekçesi', zorunlu: true, enAz: 10 }, engel: yanitEngeli,
    },
    TAKIBE_AL: {
        ad: 'Takibe Al', kayit: 'Bulgu takibe alındı', kaynak: [BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI], yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        // Birim yanıt vermediyse süresi dolmadan takibe alınmaz, dolduysa nedeni yazılır.
        engel: (b, k) => yanitEngeli(b, k) ?? (b.durum === BULGU.TEBLIG_EDILDI && b.yanitBekleniyor ? `Birimin yanıt süresi ${tarihYaz(b.yanitBekleniyor)} tarihinde doluyor.` : null),
        kosulluNot: b => (b.durum === BULGU.TEBLIG_EDILDI ? { etiket: 'Yanıt alınmadan takibe alma gerekçesi', zorunlu: true, enAz: 10 } : b.kismenKatildi ? KISMI_NOT : null),
    },
    DOGRULAMAYA_AL: {
        ad: 'Doğrulamaya Al', kayit: 'Bulgu doğrulamaya alındı', kaynak: [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], yetki: ['AUDIT:EDIT'], gorunum: 'birincil', engel: b => (b.bekleyenKabul ? RISK_KABULU_BEKLIYOR : null),
    },
    DOGRULAMA_RED: {
        ad: 'Takibe Geri Gönder', kayit: 'Bulgu takibe geri gönderildi', kaynak: [BULGU.DOGRULAMADA], yetki: ['AUDIT:EDIT'], gorunum: 'tehlike',
        not: { etiket: 'Geri gönderme gerekçesi', zorunlu: true },
    },
    KAPAT: {
        ad: 'Doğrula ve Kapat', kayit: 'Bulgu kapatıldı', kaynak: [BULGU.BIRIM_YANITLADI, BULGU.DOGRULAMADA], yetki: ['AUDIT:EDIT', 'AUDIT:FINDING_SUPERVISE', 'AUDIT:FINDING_APPROVE'],
        gorunum: 'birincil', not: { etiket: 'Kapanış açıklaması', zorunlu: true, enAz: 20 },
        // Yanıt aşamasındaki bulgu ancak açık aksiyonu yoksa kapatılabilir. Doğrulamada kapatmak, aksiyonların yapıldığını onaylamaktır.
        kosul: b => b.durum === BULGU.DOGRULAMADA || b.acikAksiyon === 0,
        engel: (b, k, ayar) => yanitEngeli(b, k) ?? kapatmaEngeli(b, k, ayar),
    },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Sonuçlanan bulgu yeniden açıldı', kaynak: SONUCLANMIS, yetki: ['AUDIT:FINDING_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 },
        // Tebliğ edilmiş bulgunun metni değişmez, yalnızca takibi sürer; hiç tebliğ edilmemiş bulgunun metni ise yeniden düzenlemeye açılır.
        engel: b => (b.tebligEdildi ? null : raporEngeli(b)),
    },
    SURE_UZAT: {
        ad: 'Süre Uzat', kayit: 'Süre uzatma istendi', kaynak: [BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], yetki: ['AUDIT:EDIT'],
        gorunum: 'ikincil', pencere: 'SURE_UZAT', kosul: b => b.terminVar,
        engel: b => (b.bekleyenKabul ? RISK_KABULU_BEKLIYOR : b.bekleyenSureTalebi ? 'Karar bekleyen bir süre uzatma talebi var.' : null),
    },
    SILME_TALEBI: {
        ad: 'Silme Talebi', kayit: 'Bulgu için silme talebi oluşturuldu', kaynak: TEBLIG_ONCESI, yetki: ['AUDIT:DELETE'], gorunum: 'kaldirma', pencere: 'SIL',
        not: { etiket: 'Silme gerekçesi', zorunlu: true }, kosul: b => !b.tebligEdildi,
        bekle: (b, k) => (b.silmeOnaylayanlar.some(id => id !== k.id) ? null : 'Silme talebini onaylayabilecek başka yetkili yok.'),
    },
    SILME_GERI_CEK: {
        ad: 'Silme Talebini Geri Çek', kayit: 'Bulgu silme talebi geri çekildi', kaynak: [BULGU.SILME_ONAYINDA], yetki: ['AUDIT:DELETE'], gorunum: 'ikincil',
        kosul: (b, k) => ayniKisiMi([b.silmeTalepEdenId], k.id),
    },
    SILME_RED: {
        ad: 'Silme Talebini Reddet', kayit: 'Bulgu silme talebi reddedildi', kaynak: [BULGU.SILME_ONAYINDA], yetki: ['AUDIT:DELETE_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Ret gerekçesi', zorunlu: false }, kosul: (b, k) => !ayniKisiMi([b.silmeTalepEdenId], k.id),
    },
    SILME_ONAY: {
        ad: 'Silmeyi Onayla', kayit: 'Bulgu silindi', kaynak: [BULGU.SILME_ONAYINDA], yetki: ['AUDIT:DELETE_APPROVE'], gorunum: 'tehlike',
        engel: (b, k) => (ayniKisiMi([b.silmeTalepEdenId], k.id) ? 'Kendi silme talebinizi onaylayamazsınız.' : null),
    },
};

export const BULGU_AKISI = akisKur(BULGU_ISLEMLERI, {
    kod: 'BULGU', ad: 'Bulgu', modul: 'audit', gorur: ['AUDIT:VIEW'],
    yol: [BULGU.TASLAK, BULGU.GOZETIMDE, BULGU.MUDURDE, BULGU.TEBLIGE_HAZIR, BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.DOGRULAMADA, BULGU.TAMAMLANDI],
});
export type SunulanIslem = SunulanAkisIslemi<BulguIslemi, BulguPenceresi>;
export const sunulanIslemler = BULGU_AKISI.sunulan;

/** İçerik yalnızca onaya gönderilmeden önce ya da revizyon sırasında değişir; onaylanan ve tebliğ edilen metin sabittir. */
export const icerikDuzenlenebilir = (b: { status: string; notificationDate: Date | string | null }): boolean =>
    (ONAY_ICIN_HAZIR as string[]).includes(b.status) && !b.notificationDate;
