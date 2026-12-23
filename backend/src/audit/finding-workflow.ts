import { yetkiliMi } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';
import { ayniKisiMi } from '../common/four-eyes.util';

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
    DENETIMDE_GIDERILDI: 'Denetim Esnasında Giderildi',
    SILME_ONAYINDA: 'Silinme Onayı Bekliyor',
    SILINDI: 'Silindi',
} as const;

export type BulguDurumu = typeof BULGU[keyof typeof BULGU];

/** Tebliğden önceki, yalnızca teftişin gördüğü aşamalar */
export const TEBLIG_ONCESI: string[] = [BULGU.TASLAK, BULGU.GOZETIMDE, BULGU.MUDURDE, BULGU.REVIZYON, BULGU.TEBLIGE_HAZIR];
/** Başka işlem beklemeyen durumlar */
export const SONUCLANMIS: string[] = [BULGU.TAMAMLANDI, BULGU.RISK_KABUL, BULGU.DENETIMDE_GIDERILDI];
/** Açık bulgu sayılmayan durumlar: sonuçlananlar, henüz bulgu olmamış taslaklar ve silinenler */
export const ACIK_SAYILMAYAN: string[] = [...SONUCLANMIS, BULGU.TASLAK, BULGU.SILME_ONAYINDA, BULGU.SILINDI];
/** Termin tarihi izlenen durumlar */
export const TERMIN_IZLENEN: string[] = [BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE];

export type BulguIslemi =
    | 'GOZETIME_GONDER' | 'MUDURE_GONDER' | 'GOZETIM_ONAY' | 'GOZETIM_IADE' | 'MUDUR_ONAY' | 'MUDUR_IADE'
    | 'REVIZYONA_AL' | 'TEBLIG_ET' | 'TAKIBE_AL' | 'DOGRULAMAYA_AL' | 'DOGRULAMA_RED' | 'KAPAT' | 'RISK_KABUL'
    | 'SURE_UZAT' | 'SILME_TALEBI' | 'SILME_ONAY' | 'SILME_RED';

export interface BulguBaglami {
    durum: string;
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
    birimVar: boolean;
    terminVar: boolean;
}

export interface BulguAyarlari {
    requireManagerApprovalForNotification: boolean;
    criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' | 'AUDIT_MANAGER';
}

interface IslemTanimi {
    /** Düğmede görünen ad */
    ad: string;
    /** Geçmişte ve işlem kayıtlarında görünen ad */
    kayit: string;
    kaynak: string[];
    yetki: YetkiKodu[];
    /** Yetkisi olmasa da denetimin gözetim sorumlusu yapabilir */
    gozetimSorumlusuYapabilir?: boolean;
    gorunum: 'birincil' | 'ikincil' | 'tehlike';
    not?: { etiket: string; zorunlu: boolean; enAz?: number };
    /** Not dışında bilgi isteyen işlemler kendi penceresini ve ucunu kullanır */
    pencere?: 'TEBLIG' | 'RISK_KABUL' | 'SURE_UZAT' | 'SIL';
    kosul?: (b: BulguBaglami) => boolean;
    engel?: (b: BulguBaglami, kullanici: any, ayar: BulguAyarlari) => string | null;
}

/**
 * Gözetim aşaması gerekli mi? Gözetim sorumlusu yoksa, bulguyu kendisi hazırladıysa ya da
 * ondan başka müdür onayı verebilecek kimse yoksa bulgu doğrudan müdür onayına gider; onaylayan yine ikinci bir kişidir.
 */
export function gozetimGerekli(b: Pick<BulguBaglami, 'gozetimSorumlulari' | 'hazirlayanlar' | 'onaylayanlar'>): boolean {
    return b.gozetimSorumlulari.some(sorumlu => !ayniKisiMi(b.hazirlayanlar, sorumlu)
        && b.onaylayanlar.some(id => id !== sorumlu && !ayniKisiMi(b.hazirlayanlar, id)));
}

const onaylayabilenVar = (b: BulguBaglami) => b.onaylayanlar.some(id => !ayniKisiMi([...b.hazirlayanlar, b.gozetimiOnaylayanId], id));
const BASKA_ONAYLAYAN_YOK = 'Bu bulgu için onay verebilecek başka yetkili bulunmuyor.';

function gondermeEngeli(b: BulguBaglami): string | null {
    if (b.eksikAlanlar.length) return `Onaya göndermeden önce doldurun: ${b.eksikAlanlar.join(', ')}.`;
    return b.onaylayanlar.some(id => !ayniKisiMi(b.hazirlayanlar, id)) ? null : BASKA_ONAYLAYAN_YOK;
}

function kapatmaEngeli(b: BulguBaglami, kullanici: any, ayar: BulguAyarlari): string | null {
    if (['Kritik', 'Yüksek'].includes(b.risk)) {
        const yalnizMudur = ayar.criticalHighCloseMinRole === 'AUDIT_MANAGER';
        const yetkiler: YetkiKodu[] = yalnizMudur ? ['AUDIT:FINDING_APPROVE'] : ['AUDIT:FINDING_SUPERVISE', 'AUDIT:FINDING_APPROVE'];
        if (!yetkiliMi(kullanici, ...yetkiler)) {
            return `Kritik ve yüksek riskli bulguları yalnızca ${yalnizMudur ? 'müdür' : 'gözetim sorumlusu ya da müdür'} kapatabilir.`;
        }
        if (ayniKisiMi(b.hazirlayanlar, kullanici.id)) return 'Kendi hazırladığınız kritik ya da yüksek riskli bulguyu kapatamazsınız.';
    }
    if (!b.birimVar) return 'Sorumlu birimi olmayan bulgu kapatılamaz.';
    if (!b.terminVar) return 'Termin tarihi olmayan bulgu kapatılamaz.';
    return null;
}

const itirazEngeli = (b: BulguBaglami) => (b.bekleyenItiraz ? 'Birimin itirazı karara bağlanmadan bu işlem yapılamaz.' : null);
const ONAY_ICIN_HAZIR = [BULGU.TASLAK, BULGU.REVIZYON];

export const BULGU_ISLEMLERI: Record<BulguIslemi, IslemTanimi> = {
    GOZETIME_GONDER: {
        ad: 'Gözetim Onayına Gönder', kayit: 'Bulgu gözetim onayına gönderildi', kaynak: ONAY_ICIN_HAZIR, yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: b => !b.tebligEdildi && gozetimGerekli(b), engel: gondermeEngeli,
    },
    MUDURE_GONDER: {
        ad: 'Müdür Onayına Gönder', kayit: 'Bulgu müdür onayına gönderildi', kaynak: ONAY_ICIN_HAZIR, yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: b => !b.tebligEdildi && !gozetimGerekli(b), engel: gondermeEngeli,
    },
    GOZETIM_IADE: {
        ad: 'Revizyon İste', kayit: 'Gözetim revizyon istedi', kaynak: [BULGU.GOZETIMDE], yetki: ['AUDIT:FINDING_SUPERVISE'], gozetimSorumlusuYapabilir: true, gorunum: 'tehlike',
        not: { etiket: 'Revizyon gerekçesi', zorunlu: true }, kosul: b => !b.tebligEdildi,
        engel: (b, k) => (ayniKisiMi(b.hazirlayanlar, k.id) ? 'Kendi hazırladığınız bulguya gözetim onayı veremezsiniz.' : null),
    },
    GOZETIM_ONAY: {
        ad: 'Gözetim Onayı Ver', kayit: 'Gözetim onayı verildi', kaynak: [BULGU.GOZETIMDE], yetki: ['AUDIT:FINDING_SUPERVISE'], gozetimSorumlusuYapabilir: true, gorunum: 'birincil',
        not: { etiket: 'Değerlendirme notu', zorunlu: false },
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
        not: { etiket: 'Değerlendirme notu', zorunlu: false },
        engel: (b, k) => {
            if (!ayniKisiMi([...b.hazirlayanlar, b.gozetimiOnaylayanId], k.id)) return null;
            return onaylayabilenVar(b) ? 'Hazırladığınız veya gözetim onayı verdiğiniz bulguyu yönetici olarak onaylayamazsınız.' : BASKA_ONAYLAYAN_YOK;
        },
    },
    REVIZYONA_AL: {
        ad: 'Revizyona Al', kayit: 'Bulgu revizyona alındı', kaynak: [BULGU.TEBLIGE_HAZIR], yetki: ['AUDIT:FINDING_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Revizyon gerekçesi', zorunlu: true },
    },
    TEBLIG_ET: {
        ad: 'Tebliğ Et', kayit: 'Bulgu tebliğ edildi', kaynak: [BULGU.TEBLIGE_HAZIR], yetki: ['AUDIT:EDIT'], gorunum: 'birincil', pencere: 'TEBLIG',
        engel: b => (b.birimVar ? null : 'Tebliğ için bulgunun sorumlu birimi seçilmiş olmalıdır.'),
    },
    TAKIBE_AL: {
        ad: 'Takibe Al', kayit: 'Bulgu takibe alındı', kaynak: [BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.REVIZYON], yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: b => b.durum === BULGU.BIRIM_YANITLADI || b.tebligEdildi, engel: itirazEngeli,
    },
    DOGRULAMAYA_AL: {
        ad: 'Doğrulamaya Al', kayit: 'Bulgu doğrulamaya alındı', kaynak: [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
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
        engel: (b, k, ayar) => itirazEngeli(b) ?? kapatmaEngeli(b, k, ayar),
    },
    RISK_KABUL: {
        ad: 'Risk Kabulü', kayit: 'Risk kabul edildi', kaynak: [BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.TARIHI_GECMIS, BULGU.DOGRULAMADA],
        yetki: ['AUDIT:FINDING_APPROVE'], gorunum: 'ikincil', pencere: 'RISK_KABUL', not: { etiket: 'Karar özeti', zorunlu: true },
        engel: (b, k) => (ayniKisiMi(b.hazirlayanlar, k.id) ? 'Kendi hazırladığınız bulgu için risk kabulü yapamazsınız.' : itirazEngeli(b)),
    },
    SURE_UZAT: {
        ad: 'Süre Uzat', kayit: 'Süre uzatma istendi', kaynak: [BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], yetki: ['AUDIT:EDIT'],
        gorunum: 'ikincil', pencere: 'SURE_UZAT', kosul: b => b.terminVar,
        engel: b => (b.bekleyenSureTalebi ? 'Karar bekleyen bir süre uzatma talebi var.' : null),
    },
    SILME_TALEBI: {
        ad: 'Silme Talebi', kayit: 'Bulgu için silme talebi oluşturuldu', kaynak: TEBLIG_ONCESI, yetki: ['AUDIT:DELETE'], gorunum: 'tehlike', pencere: 'SIL',
        not: { etiket: 'Silme gerekçesi', zorunlu: true }, kosul: b => !b.tebligEdildi,
        engel: (b, k) => (b.silmeOnaylayanlar.some(id => id !== k.id) ? null : 'Silme talebini onaylayabilecek başka yetkili bulunmuyor.'),
    },
    SILME_RED: {
        ad: 'Silme Talebini Reddet', kayit: 'Bulgu silme talebi reddedildi', kaynak: [BULGU.SILME_ONAYINDA], yetki: ['AUDIT:DELETE_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'Ret gerekçesi', zorunlu: false },
    },
    SILME_ONAY: {
        ad: 'Silmeyi Onayla', kayit: 'Bulgu silindi', kaynak: [BULGU.SILME_ONAYINDA], yetki: ['AUDIT:DELETE_APPROVE'], gorunum: 'tehlike',
        engel: (b, k) => (ayniKisiMi([b.silmeTalepEdenId], k.id) ? 'Kendi silme talebinizi onaylayamazsınız.' : null),
    },
};

/** İşlem bu durumda bu kullanıcıya hiç sunulmuyorsa false */
export function islemGecerli(islem: BulguIslemi, b: BulguBaglami, kullanici: any): boolean {
    const t = BULGU_ISLEMLERI[islem];
    const yetkili = yetkiliMi(kullanici, ...t.yetki) || Boolean(t.gozetimSorumlusuYapabilir && b.gozetimSorumlulari.includes(kullanici?.id));
    return yetkili && t.kaynak.includes(b.durum) && (t.kosul?.(b) ?? true);
}

/** İşlem sunuluyor ama şu anda yapılamıyorsa nedeni */
export const islemEngeli = (islem: BulguIslemi, b: BulguBaglami, kullanici: any, ayar: BulguAyarlari): string | null =>
    BULGU_ISLEMLERI[islem].engel?.(b, kullanici, ayar) ?? null;

export interface SunulanIslem {
    islem: BulguIslemi;
    ad: string;
    gorunum: IslemTanimi['gorunum'];
    pencere: IslemTanimi['pencere'] | null;
    not: IslemTanimi['not'] | null;
    engel: string | null;
}

/** Kullanıcının bulguda görebileceği işlemler; ekran düğmeleri yalnızca bu listeden çizilir. */
export function sunulanIslemler(b: BulguBaglami, kullanici: any, ayar: BulguAyarlari): SunulanIslem[] {
    return (Object.keys(BULGU_ISLEMLERI) as BulguIslemi[])
        .filter(islem => islemGecerli(islem, b, kullanici))
        .map(islem => {
            const { ad, gorunum, pencere, not } = BULGU_ISLEMLERI[islem];
            return { islem, ad, gorunum, pencere: pencere ?? null, not: not ?? null, engel: islemEngeli(islem, b, kullanici, ayar) };
        });
}

/** İçerik yalnızca onaya gönderilmeden önce ya da revizyon sırasında değişir; onaylanan ve tebliğ edilen metin sabittir. */
export const icerikDuzenlenebilir = (b: { status: string; notificationDate: Date | string | null }): boolean =>
    (ONAY_ICIN_HAZIR as string[]).includes(b.status) && !b.notificationDate;
