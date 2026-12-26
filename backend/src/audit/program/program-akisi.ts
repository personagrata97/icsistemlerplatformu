import { yetkiliMi } from '../../auth/permission.util';
import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';
import { ayniKisiMi } from '../../common/four-eyes.util';
import { DENETIM } from '../denetim-durumu';
import { gozetimGerekli } from '../finding-workflow';

/** frontend/lib/calisma-programi.ts ile aynı tutulur. */
export const PROGRAM = {
    TASLAK: 'Taslak',
    KONTROLDE: 'Kontrol Bekliyor',
    MUDURDE: 'Müdür Onayında',
    ONAYLANDI: 'Onaylandı',
    REVIZYON: 'Revizyon Gerekli',
} as const;
export const ADIM = {
    PLANLANDI: 'Planlandı',
    SURUYOR: 'Devam Ediyor',
    ONAYDA: 'Onay Bekliyor',
    ONAYLANDI: 'Onaylandı',
    REVIZYON: 'Revizyon',
} as const;
export const TEST_SONUCU = { BASARILI: 'Başarılı', KISMEN: 'Kısmen Başarılı', BASARISIZ: 'Başarısız', UYGULANAMADI: 'Uygulanamadı' } as const;
export const ETKINLIK = { ETKIN: 'Etkin', DEGIL: 'Etkin Değil', UYGULANAMAZ: 'Uygulanabilir Değil' } as const;

/** Başlıklar ve adımlar yalnızca bu durumlarda değişir */
export const programDuzenlenebilir = (durum: string): boolean => durum === PROGRAM.TASLAK || durum === PROGRAM.REVIZYON;
/** Sonuç girilip değiştirilebilen adım durumları */
export const SONUCA_ACIK: string[] = [ADIM.PLANLANDI, ADIM.SURUYOR, ADIM.REVIZYON];
/** Sonuçlar saha çalışmasında ve gözden geçirmede girilir */
export const SAHA_DONEMI: string[] = [DENETIM.SAHADA, DENETIM.INCELEMEDE];

export type ProgramIslemi = 'SIL' | 'GOZETIME_GONDER' | 'MUDURE_GONDER' | 'GERI_CEK' | 'REVIZYON_ISTE' | 'GOZETIM_ONAY' | 'MUDUR_ONAY' | 'REVIZYONA_AL';

export interface ProgramBaglami {
    ek?: EkDurum;
    durum: string;
    /** Denetimin çalışması sürüyor */
    denetimAcik: boolean;
    adimSayisi: number;
    /** Sahada çalışılmaya başlanan adım sayısı */
    baslananAdim: number;
    /** Oluşturan, gönderen ve sorumlu kişi; programı onaylayamaz */
    hazirlayanlar: string[];
    gonderenId: string | null;
    kontrolEdenId: string | null;
    /** Denetim ekibi ve gözetim sorumlusu */
    gorevliler: string[];
    gozetimSorumlulari: string[];
    /** Müdür onayı verebilecek etkin kullanıcılar */
    onaylayanlar: string[];
}

const gozetimSorumlusu = (b: ProgramBaglami, k: any) => b.gozetimSorumlulari.includes(k?.id);
const hazirladi = (b: ProgramBaglami, k: any) => ayniKisiMi(b.hazirlayanlar, k?.id);
/** Denetimde görevli ya da gözetim yetkisi olan kişi */
export const calisabilir = (b: { gorevliler: string[] }, k: any): boolean =>
    b.gorevliler.includes(k?.id) || yetkiliMi(k, 'AUDIT:FINDING_SUPERVISE', 'AUDIT:AUDIT_APPROVE');
const calisir = (b: ProgramBaglami, k: any) => b.denetimAcik && calisabilir(b, k);
/** Programı gönderen kişi de hazırlayan sayılır. */
const gonderince = (b: ProgramBaglami, k: any) => ({ ...b, hazirlayanlar: [...b.hazirlayanlar, k?.id] });
const gondermeEngeli = (b: ProgramBaglami, k: any) => {
    if (!b.adimSayisi) return 'Onaya göndermeden önce en az bir test adımı ekleyin.';
    return b.onaylayanlar.some(id => !ayniKisiMi(gonderince(b, k).hazirlayanlar, id)) ? null : 'Programı onaylayabilecek başka bir yetkili yok.';
};
const ekOnayEngeli = (b: ProgramBaglami, k: any) => (hazirladi(b, k) || ayniKisiMi([b.kontrolEdenId], k?.id) ? 'Hazırladığınız ya da gözetim onayı verdiğiniz çalışma programına bu onayı başka bir yetkili verir.' : null);
const HAZIRLIK: string[] = [PROGRAM.TASLAK, PROGRAM.REVIZYON];
const ONAYDA: string[] = [PROGRAM.KONTROLDE, PROGRAM.MUDURDE];

/** Program akışı: Taslak → Gözetim → Müdür → Onaylandı. Hazırlayan ve kontrol eden onaylayamaz; onaylı program ancak revizyona alınarak değişir. */
export const PROGRAM_ISLEMLERI: Record<ProgramIslemi, AkisIslemi<ProgramBaglami, null>> = {
    SIL: {
        ad: 'Sil', kayit: 'Çalışma programı silindi', kaynak: HAZIRLIK, yetki: ['AUDIT:EDIT'], gorunum: 'kaldirma', kosul: calisir,
        engel: b => (b.baslananAdim ? 'Sonucu girilmiş adımı olan program silinemez.' : null),
    },
    GOZETIME_GONDER: {
        ad: 'Gözetim Onayına Gönder', kayit: 'Çalışma programı gözetim onayına gönderildi', kaynak: HAZIRLIK, yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: (b, k) => calisir(b, k) && gozetimGerekli(gonderince(b, k)), engel: gondermeEngeli,
    },
    MUDURE_GONDER: {
        ad: 'Müdür Onayına Gönder', kayit: 'Çalışma programı müdür onayına gönderildi', kaynak: HAZIRLIK, yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: (b, k) => calisir(b, k) && !gozetimGerekli(gonderince(b, k)), engel: gondermeEngeli,
    },
    GERI_CEK: {
        ad: 'Geri Çek', kayit: 'Çalışma programı geri çekildi', kaynak: ONAYDA, yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        kosul: (b, k) => b.denetimAcik && Boolean(k?.id) && b.gonderenId === k.id,
    },
    REVIZYON_ISTE: {
        ad: 'Revizyon İste', kayit: 'Çalışma programı için revizyon istendi', kaynak: ONAYDA, yetki: ['AUDIT:PROGRAM_SUPERVISE', 'AUDIT:PROGRAM_APPROVE'],
        gorevliYapabilir: gozetimSorumlusu, gorunum: 'tehlike', not: { etiket: 'Revizyon gerekçesi', zorunlu: true },
        kosul: (b, k) => b.denetimAcik && !hazirladi(b, k),
    },
    GOZETIM_ONAY: {
        ad: 'Gözetim Onayı Ver', kayit: 'Çalışma programına gözetim onayı verildi', kaynak: [PROGRAM.KONTROLDE], yetki: ['AUDIT:PROGRAM_SUPERVISE'],
        gorevliYapabilir: gozetimSorumlusu, gorunum: 'birincil', kosul: b => b.denetimAcik, ekOnay: { iade: 'REVIZYON_ISTE', kosul: b => b.denetimAcik, engel: ekOnayEngeli },
        engel: (b, k) => {
            if (hazirladi(b, k)) return 'Kendi hazırladığınız çalışma programına gözetim onayı veremezsiniz.';
            return b.onaylayanlar.some(id => !ayniKisiMi([...b.hazirlayanlar, k?.id], id)) ? null
                : 'Müdür onayını verebilecek başka yetkili yok. Gözetim onayını başka bir yetkili versin.';
        },
    },
    MUDUR_ONAY: {
        ad: 'Müdür Onayı Ver', kayit: 'Çalışma programı onaylandı', kaynak: [PROGRAM.MUDURDE], yetki: ['AUDIT:PROGRAM_APPROVE'], gorunum: 'birincil',
        kosul: b => b.denetimAcik, ekOnay: { iade: 'REVIZYON_ISTE', kosul: b => b.denetimAcik, engel: ekOnayEngeli },
        engel: (b, k) => (hazirladi(b, k) || ayniKisiMi([b.kontrolEdenId], k?.id) ? 'Hazırladığınız ya da gözetim onayı verdiğiniz çalışma programını onaylayamazsınız.' : null),
    },
    REVIZYONA_AL: {
        ad: 'Revizyona Al', kayit: 'Çalışma programı revizyona alındı', kaynak: [PROGRAM.ONAYLANDI], yetki: ['AUDIT:EDIT', 'AUDIT:PROGRAM_SUPERVISE', 'AUDIT:PROGRAM_APPROVE'],
        gorunum: 'ikincil', not: { etiket: 'Revizyon gerekçesi', zorunlu: true, enAz: 10 },
        kosul: calisir,
    },
};
export const PROGRAM_AKISI = akisKur(PROGRAM_ISLEMLERI, {
    kod: 'CALISMA_PROGRAMI', ad: 'Çalışma programı', modul: 'audit', gorur: ['AUDIT:VIEW'], yol: [PROGRAM.TASLAK, PROGRAM.KONTROLDE, PROGRAM.MUDURDE, PROGRAM.ONAYLANDI],
});

export type AdimIslemi = 'GERI_CEK' | 'ONAYA_GONDER' | 'REVIZYON_ISTE' | 'ONAYLA' | 'YENIDEN_AC';

export interface AdimBaglami {
    ek?: EkDurum;
    durum: string;
    denetimDurumu: string;
    kontrolTesti: boolean;
    sonuc: string | null;
    degerlendirme: string | null;
    tasarimEtkinligi: string | null;
    isleyisEtkinligi: string | null;
    /** Sonucu giren ve onaya gönderen; adımı onaylayamaz */
    calisanlar: string[];
    gonderenId: string | null;
    gorevliler: string[];
    gozetimSorumlulari: string[];
    /** Adımı onaylayabilecek etkin kullanıcılar */
    onaylayanlar: string[];
}

const sahada = (b: AdimBaglami) => SAHA_DONEMI.includes(b.denetimDurumu);
const adimdaCalisti = (b: AdimBaglami, k: any) => ayniKisiMi(b.calisanlar, k?.id);
const adimGozetimi = (b: AdimBaglami, k: any) => b.gozetimSorumlulari.includes(k?.id);

/** Kontrol etkinliği ile test sonucu birbiriyle çelişemez. */
export function sonucCeliskisi(b: Pick<AdimBaglami, 'kontrolTesti' | 'sonuc' | 'tasarimEtkinligi' | 'isleyisEtkinligi'>): string | null {
    const etkinDegil = [b.tasarimEtkinligi, b.isleyisEtkinligi].includes(ETKINLIK.DEGIL);
    return b.kontrolTesti && etkinDegil && b.sonuc === TEST_SONUCU.BASARILI ? 'Tasarımı ya da işleyişi etkin olmayan kontrolün testi başarılı sayılamaz.' : null;
}

function adimEksigi(b: AdimBaglami): string | null {
    if (!b.sonuc) return 'Onaya göndermeden önce test sonucunu seçin.';
    if (!b.degerlendirme?.trim()) return 'Onaya göndermeden önce yapılan çalışmayı ve ulaşılan sonucu yazın.';
    if (b.kontrolTesti && b.sonuc !== TEST_SONUCU.UYGULANAMADI && !(b.tasarimEtkinligi && b.isleyisEtkinligi)) {
        return 'Onaya göndermeden önce kontrolün tasarım ve işleyiş etkinliğini seçin.';
    }
    return sonucCeliskisi(b);
}

/** Adım akışı: Planlandı → Devam Ediyor → Onay Bekliyor → Onaylandı. Çalışan kişi kendi adımını onaylayamaz. */
export const ADIM_ISLEMLERI: Record<AdimIslemi, AkisIslemi<AdimBaglami, null>> = {
    GERI_CEK: {
        ad: 'Geri Çek', kayit: 'Test adımı geri çekildi', kaynak: [ADIM.ONAYDA], yetki: ['AUDIT:EDIT'], gorunum: 'ikincil',
        kosul: (b, k) => sahada(b) && Boolean(k?.id) && b.gonderenId === k.id,
    },
    ONAYA_GONDER: {
        ad: 'Onaya Gönder', kayit: 'Test adımı onaya gönderildi', kaynak: [ADIM.SURUYOR, ADIM.REVIZYON], yetki: ['AUDIT:EDIT'], gorunum: 'birincil',
        kosul: (b, k) => sahada(b) && calisabilir(b, k),
        engel: (b, k) => adimEksigi(b) ?? (b.onaylayanlar.some(id => !ayniKisiMi([...b.calisanlar, k?.id], id)) ? null : 'Test adımını onaylayabilecek başka bir yetkili yok.'),
    },
    REVIZYON_ISTE: {
        ad: 'Revizyon İste', kayit: 'Test adımı için revizyon istendi', kaynak: [ADIM.ONAYDA], yetki: ['AUDIT:FINDING_SUPERVISE'], gorevliYapabilir: adimGozetimi,
        gorunum: 'tehlike', not: { etiket: 'Revizyon gerekçesi', zorunlu: true }, kosul: (b, k) => sahada(b) && !adimdaCalisti(b, k),
    },
    ONAYLA: {
        ad: 'Onayla', kayit: 'Test adımı onaylandı', kaynak: [ADIM.ONAYDA], yetki: ['AUDIT:FINDING_SUPERVISE'], gorevliYapabilir: adimGozetimi, gorunum: 'birincil',
        kosul: sahada, engel: (b, k) => (adimdaCalisti(b, k) ? 'Kendi çalıştığınız test adımını onaylayamazsınız.' : null),
        ekOnay: { iade: 'REVIZYON_ISTE', kosul: sahada, engel: (b, k) => (adimdaCalisti(b, k) ? 'Kendi çalıştığınız test adımına onay veremezsiniz.' : null) },
    },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Onaylı test adımı yeniden açıldı', kaynak: [ADIM.ONAYLANDI], yetki: ['AUDIT:FINDING_SUPERVISE'], gorevliYapabilir: adimGozetimi,
        gorunum: 'ikincil', not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 }, kosul: sahada,
    },
};
export const ADIM_AKISI = akisKur(ADIM_ISLEMLERI, {
    kod: 'TEST_ADIMI', ad: 'Test adımı', modul: 'audit', gorur: ['AUDIT:VIEW'], yol: [ADIM.PLANLANDI, ADIM.SURUYOR, ADIM.ONAYDA, ADIM.ONAYLANDI],
});
