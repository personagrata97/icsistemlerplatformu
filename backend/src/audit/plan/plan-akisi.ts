import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';
import { yetkiliMi } from '../../auth/permission.util';

/** frontend/lib/denetim-plani.ts ile aynı tutulur. */
export const PLAN = {
    TASLAK: 'Taslak',
    ONAYDA: 'Onay Bekliyor',
    ONAYLANDI: 'Onaylandı',
    KALKTI: 'Yürürlükten Kalktı',
} as const;
export const PLAN_TURU = { YILLIK: 'Yıllık', COK_YILLIK: 'Çok Yıllık' } as const;

export type PlanIslemi = 'SIL' | 'ONAYA_GONDER' | 'GERI_CEK' | 'IADE_ET' | 'ONAYLA' | 'REVIZYON';

export interface PlanBaglami {
    ek?: EkDurum;
    durum: string;
    satirSayisi: number;
    /** Tarihi ya da süresi girilmemiş satırlar */
    eksikSatir: number;
    gonderenId: string | null;
    /** Planı onaylayabilecek etkin kullanıcılar */
    onaylayanlar: string[];
    belgeVar: boolean;
    /** Aynı dönemde hazırlanan ya da onay bekleyen başka sürüm */
    acikSurumVar: boolean;
}

const gonderen = (b: PlanBaglami, k: any) => Boolean(k?.id) && b.gonderenId === k.id;

/**
 * Plan akışı: Taslak → Onay Bekliyor → Onaylandı. Onaylı sürüm değişmez; değişiklik için gerekçeli revizyon açılır.
 * Onay, Yönetim Kurulu kararının ve imzalı planın sisteme işlenmesidir; planı onaya gönderen kişi yapamaz.
 */
export const PLAN_ISLEMLERI: Record<PlanIslemi, AkisIslemi<PlanBaglami, null, 'ONAY'>> = {
    SIL: { ad: 'Sil', kayit: 'Denetim planı silindi', kaynak: [PLAN.TASLAK], yetki: ['AUDIT:PLAN_MANAGE'], gorunum: 'kaldirma' },
    ONAYA_GONDER: {
        ad: 'Onaya Gönder', kayit: 'Denetim planı onaya gönderildi', kaynak: [PLAN.TASLAK], yetki: ['AUDIT:PLAN_MANAGE'], gorunum: 'birincil',
        engel: (b, k) => {
            if (!b.satirSayisi) return 'Onaya göndermek için plana en az bir denetim ekleyin.';
            if (b.eksikSatir) return `${b.eksikSatir} denetimin tarihi ya da süresi girilmemiş.`;
            return b.onaylayanlar.some(id => id !== k?.id) ? null : 'Planı onaylayabilecek başka bir yetkili yok.';
        },
    },
    GERI_CEK: {
        ad: 'Geri Çek', kayit: 'Denetim planı geri çekildi', kaynak: [PLAN.ONAYDA], yetki: ['AUDIT:PLAN_MANAGE'], gorunum: 'ikincil', kosul: gonderen,
    },
    IADE_ET: {
        ad: 'İade Et', kayit: 'Denetim planı iade edildi', kaynak: [PLAN.ONAYDA], yetki: ['AUDIT:PLAN_APPROVE'], gorunum: 'ikincil',
        not: { etiket: 'İade gerekçesi', zorunlu: true }, kosul: (b, k) => !gonderen(b, k),
    },
    ONAYLA: {
        ad: 'Onayla', kayit: 'Denetim planı onaylandı', kaynak: [PLAN.ONAYDA], yetki: ['AUDIT:PLAN_APPROVE'], gorunum: 'birincil', pencere: 'ONAY',
        ekOnay: { iade: 'IADE_ET', engel: (b, k) => (gonderen(b, k) ? 'Planı onaya siz gönderdiniz; başka bir yetkili onaylayabilir.' : null) },
        engel: (b, k) => {
            if (gonderen(b, k)) return 'Planı onaya siz gönderdiniz; başka bir yetkili onaylayabilir.';
            return b.belgeVar ? null : 'Onaydan önce imzalı plan belgesini yükleyin.';
        },
    },
    REVIZYON: {
        ad: 'Plan Revizyonu', kayit: 'Plan revizyonu açıldı', kaynak: [PLAN.ONAYLANDI], yetki: ['AUDIT:PLAN_MANAGE'], gorunum: 'ikincil',
        not: { etiket: 'Revizyon gerekçesi', zorunlu: true, enAz: 10 },
        engel: b => (b.acikSurumVar ? 'Bu dönem için hazırlanan başka bir sürüm var.' : null),
    },
};

export const PLAN_AKISI = akisKur(PLAN_ISLEMLERI, {
    kod: 'DENETIM_PLANI', ad: 'Denetim planı', modul: 'audit', yol: [PLAN.TASLAK, PLAN.ONAYDA, PLAN.ONAYLANDI],
    // Onaylanmamış planı yalnızca bu yetkiler görür.
    gorur: ['AUDIT:PLAN_MANAGE', 'AUDIT:PLAN_APPROVE'],
});

/** Onaylanmamış sürümleri yalnızca planı hazırlayan ve onaylayanlar görür. */
export const taslakPlaniGorebilir = (k: any) => yetkiliMi(k, 'AUDIT:PLAN_MANAGE', 'AUDIT:PLAN_APPROVE');
