import { Prisma } from '@prisma/client';
import { yetkiliMi } from '../../auth/permission.util';
import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';
import { calisabilir } from '../program/program-akisi';

export const KAGIT = { TASLAK: 'Taslak', INCELENDI: 'Gözden Geçirildi', ONAYLANDI: 'Onaylandı', REVIZYON: 'Revizyon Bekliyor' } as const;

/** Rapora eklenen belgeler. Çalışma kâğıdı sayılmaz, gözden geçirme akışına girmez. */
export const RAPOR_EKI_TURLERI = ['Açılış Tutanağı', 'Kapanış Tutanağı', 'Nihai Rapor', 'Bulgu Kanıtı', 'Rapor Eki'];
export const kagitKosulu: Prisma.AuditWorkpaperWhereInput = { isDeleted: false, OR: [{ category: null }, { category: { notIn: RAPOR_EKI_TURLERI } }] };

export type KagitIslemi = 'YENI_SURUM' | 'DUZENLEMEYE_AL' | 'DUZENLEMEYI_BIRAK' | 'GOZDEN_GECIR' | 'ONAYLA' | 'REVIZYON_ISTE' | 'YENIDEN_AC' | 'SIL';

export interface KagitBaglami {
    ek?: EkDurum;
    durum: string;
    raporEki: boolean;
    /** Denetim sonuçlanmamış */
    denetimAcik: boolean;
    /** Denetim ekibi ve gözetim sorumlusu */
    gorevliler: string[];
    gozetimSorumlulari: string[];
    /** İlk dosyayı ya da sonraki sürümlerden birini yükleyen herkes; hiçbiri kendi çalışmasını onaylayamaz */
    hazirlayanlar: string[];
    gozdenGecirenId: string | null;
    kilitleyen: { id: string; ad: string } | null;
    /** Bu dosyadan örneklem seçildiyse dosya değişmez */
    orneklem: string | null;
    /** Bu çalışma kâğıdına dayanan bulgu */
    bulgu: string | null;
}

const gozetimde = (b: KagitBaglami, k: any) => b.gozetimSorumlulari.includes(k?.id);
const hazirladi = (b: KagitBaglami, k: any) => b.hazirlayanlar.includes(k?.id);
const calisir = (b: KagitBaglami, k: any) => b.denetimAcik && calisabilir(b, k);
const kagitta = (b: KagitBaglami, k: any) => !b.raporEki && calisir(b, k);
const baskasinda = (b: KagitBaglami, k: any) => (b.kilitleyen && b.kilitleyen.id !== k?.id ? `Çalışma kâğıdını ${b.kilitleyen.ad} düzenliyor.` : null);
const duzenleniyor = (b: KagitBaglami) => (b.kilitleyen ? `Çalışma kâğıdını ${b.kilitleyen.ad} düzenliyor. Düzenleme bitince karar verebilirsiniz.` : null);
const orneklemEngeli = (b: KagitBaglami) => (b.orneklem ? `"${b.orneklem}" örneklemi bu dosyadan seçildi, dosya değiştirilemez.` : null);
/** Gözden geçirme ile gözetim onayı üç ve daha kalabalık ekipte ayrı kişilerden alınır. Küçük ekipte onay verebilen kişi doğrudan onaylar. */
const ikiKademeli = (b: KagitBaglami) => b.gorevliler.length > 2;
const HAZIRLIK: string[] = [KAGIT.TASLAK, KAGIT.REVIZYON];

export const KAGIT_ISLEMLERI: Record<KagitIslemi, AkisIslemi<KagitBaglami, null, 'SURUM'>> = {
    YENI_SURUM: {
        ad: 'Yeni Sürüm Yükle', kayit: 'Çalışma kâğıdının yeni sürümü yüklendi', kaynak: HAZIRLIK, yetki: ['AUDIT:EDIT'], gorunum: 'ikincil', pencere: 'SURUM', kosul: kagitta,
        bekle: (b, k) => baskasinda(b, k) ?? orneklemEngeli(b),
    },
    DUZENLEMEYE_AL: {
        ad: 'Düzenlemeye Al', kayit: 'Çalışma kâğıdı düzenlemeye alındı', kaynak: HAZIRLIK, yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        kosul: (b, k) => kagitta(b, k) && !b.kilitleyen && !b.orneklem,
    },
    DUZENLEMEYI_BIRAK: {
        ad: 'Düzenlemeyi Bırak', kayit: 'Çalışma kâğıdının düzenlemesi bırakıldı', kaynak: Object.values(KAGIT), yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        kosul: (b, k) => !!b.kilitleyen && (b.kilitleyen.id === k?.id || gozetimde(b, k) || yetkiliMi(k, 'AUDIT:FINDING_SUPERVISE')),
    },
    GOZDEN_GECIR: {
        ad: 'Gözden Geçir', kayit: 'Çalışma kâğıdı gözden geçirildi', kaynak: HAZIRLIK, yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: (b, k) => kagitta(b, k) && !hazirladi(b, k) && !gozetimde(b, k) && (ikiKademeli(b) || !yetkiliMi(k, 'AUDIT:FINDING_SUPERVISE')), bekle: duzenleniyor,
    },
    ONAYLA: {
        ad: 'Onayla', kayit: 'Çalışma kâğıdına gözetim onayı verildi', kaynak: [KAGIT.TASLAK, KAGIT.INCELENDI], yetki: ['AUDIT:FINDING_SUPERVISE'], gorevliYapabilir: gozetimde, gorunum: 'birincil',
        kosul: (b, k) => kagitta(b, k) && !hazirladi(b, k) && (b.durum === KAGIT.INCELENDI || !ikiKademeli(b)),
        ekOnay: {
            iade: 'REVIZYON_ISTE', kosul: b => !b.raporEki && b.denetimAcik && (b.durum === KAGIT.INCELENDI || !ikiKademeli(b)),
            engel: (b, k) => (hazirladi(b, k) ? 'Kendi hazırladığınız çalışma kâğıdına onay veremezsiniz.' : b.gozdenGecirenId === k?.id ? 'Gözden geçirdiğiniz çalışma kâğıdına bu onayı başka bir yetkili verir.' : null),
        },
        bekle: duzenleniyor, engel: (b, k) => (ikiKademeli(b) && b.gozdenGecirenId === k?.id ? 'Gözden geçirdiğiniz çalışma kâğıdını başka bir yetkili onaylar.' : null),
    },
    REVIZYON_ISTE: {
        ad: 'Revizyon İste', kayit: 'Çalışma kâğıdı için revizyon istendi', kaynak: [KAGIT.TASLAK, KAGIT.INCELENDI], yetki: ['AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT'], gorunum: 'ikincil',
        not: { etiket: 'Düzeltilecekler', zorunlu: true }, kosul: (b, k) => kagitta(b, k) && !hazirladi(b, k), bekle: duzenleniyor,
    },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Onaylı çalışma kâğıdı yeniden açıldı', kaynak: [KAGIT.ONAYLANDI], yetki: ['AUDIT:FINDING_SUPERVISE'], gorevliYapabilir: gozetimde, gorunum: 'ikincil',
        not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 }, kosul: kagitta,
    },
    SIL: {
        ad: 'Sil', kayit: 'Çalışma kâğıdı silindi', kaynak: HAZIRLIK, yetki: ['AUDIT:EDIT'], gorunum: 'kaldirma', not: { etiket: 'Gerekçe', zorunlu: true },
        kosul: (b, k) => calisir(b, k) && (hazirladi(b, k) || gozetimde(b, k) || yetkiliMi(k, 'AUDIT:FINDING_SUPERVISE')),
        bekle: (b, k) => baskasinda(b, k) ?? orneklemEngeli(b) ?? (b.bulgu ? `${b.bulgu} bulgusu bu çalışma kâğıdına dayanıyor.` : null),
    },
};
export const kagitAkisi = akisKur(KAGIT_ISLEMLERI, {
    kod: 'CALISMA_KAGIDI', ad: 'Çalışma kâğıdı', modul: 'audit', gorur: ['AUDIT:VIEW'], yol: [KAGIT.TASLAK, KAGIT.INCELENDI, KAGIT.ONAYLANDI],
});
