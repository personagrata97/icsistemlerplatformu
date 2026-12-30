import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { yetkiliMi } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';
import { type AkisTanimi, akisTanit, EK_ONAY, type EkDurum, type EkOnayAdimi } from './akis-ayari/tanim';

/**
 * İş akışlarının ortak kuralları. Her modül kendi işlem tablosunu yazar; hangi düğmenin sunulacağı,
 * neden kapalı olduğu ve işlemin yapılıp yapılamayacağı aynı tablodan okunur.
 * B: işlemin bakacağı bilgiler, A: yönetim ayarları.
 */
export interface AkisIslemi<B, A, P extends string = string> {
    /** Düğmede görünen ad */
    ad: string;
    /** Geçmişte ve işlem kayıtlarında görünen ad */
    kayit: string;
    kaynak: string[];
    yetki: YetkiKodu[];
    /** Yetkisi olmasa da kayıttaki görevi nedeniyle işlemi yapabilenler */
    gorevliYapabilir?: (b: B, kullanici: any) => boolean;
    /** kaldirma: silme, iptal ve geri alma; ekranda üç nokta menüsünde durur */
    gorunum: 'birincil' | 'ikincil' | 'tehlike' | 'kaldirma';
    not?: { etiket: string; zorunlu: boolean | ((ayar: A) => boolean); enAz?: number };
    /** Kaydın durumuna göre istenen not; varsa `not` yerine geçer */
    kosulluNot?: (b: B) => { etiket: string; zorunlu: boolean; enAz?: number } | null;
    /** İşlemi yapan kişi, belge imzalar gibi şifresini yeniden yazar */
    sifre?: true;
    /** Not dışında bilgi isteyen işlemler kendi penceresini ve ucunu kullanır */
    pencere?: P;
    /** Sağlanmıyorsa işlem hiç sunulmaz */
    kosul?: (b: B, kullanici: any) => boolean;
    /** Kaydın o anki durumundan doğan, kişiyle ilgisi olmayan engel; yetkisiz erişim sayılmaz */
    bekle?: (b: B, kullanici: any) => string | null;
    /** Sunulan işlemi bu kişi yapamıyorsa nedeni */
    engel?: (b: B, kullanici: any, ayar: A) => string | null;
    /** Bu işlemden önce, modül yöneticisinin iş akışına eklediği başka onaylar alınabilir */
    ekOnay?: {
        /** Ek onayı verecek kişi kaydı bu işlemle iade eder */
        iade?: string;
        kosul?: (b: B) => boolean;
        /** Kendi çalışmasına ek onay verme gibi kişiden doğan engel */
        engel?: (b: B, kullanici: any, ayar: A) => string | null;
    };
}

export interface SunulanAkisIslemi<I extends string, P extends string = string> {
    islem: I;
    ad: string;
    gorunum: 'birincil' | 'ikincil' | 'tehlike' | 'kaldirma';
    pencere: P | null;
    not: { etiket: string; zorunlu: boolean; enAz?: number } | null;
    sifre?: true;
    engel: string | null;
    /** İşlem bir ek onaysa hangi kaydın hangi işlemi için verildiği */
    ekOnay?: { akis: string; kayitId: string; islem: string };
}

export function akisKur<I extends string, B extends { durum: string; ek?: EkDurum }, A, P extends string = string>(
    tablo: Record<I, AkisIslemi<B, A, P>>,
    tanim: AkisTanimi,
    /** Durum kod olarak saklanıyorsa iletide görünecek adı */
    durumAdlari: Record<string, string> = {},
) {
    /** İş akışına eklenen kural notu zorunlu yapabilir ya da en az uzunluğunu artırabilir; gevşetemez. */
    const notKurali = (islem: I, ayar: A, b: B) => {
        const not = tablo[islem].kosulluNot?.(b) ?? tablo[islem].not, ek = b.ek;
        if (!not) return null;
        const enAz = ek?.ayar.notlar[islem], zorunlu = typeof not.zorunlu === 'function' ? not.zorunlu(ayar) : not.zorunlu;
        return enAz ? { ...not, zorunlu: true, enAz: Math.max(enAz, not.enAz ?? 1) } : { ...not, zorunlu };
    };
    /** İşlemden önce verilmemiş ilk ek onay */
    const siradaki = (islem: I, b: B): EkOnayAdimi | undefined => b.ek?.ayar.ekOnaylar.find(a => a.islem === islem && !b.ek!.verilen.some(v => v.adim === a.id && v.durum === b.durum));
    const verdikleri = (b: B, kullanici: any) => b.ek?.verilen.filter(v => v.durum === b.durum && v.onaylayanId === kullanici?.id) ?? [];
    /** İşlemden önce sıradaki ek onayı bu kişi verebilecek görevde mi? Veriyorsa adımı ve engeli döner. */
    const ekOnayi = (islem: I, b: B, kullanici: any, ayar: A): { adim: EkOnayAdimi; engel: string | null } | null => {
        const t = tablo[islem], adim = t.ekOnay && t.kaynak.includes(b.durum) && (t.ekOnay.kosul?.(b) ?? true) ? siradaki(islem, b) : undefined;
        if (!adim || !kullanici?.roles?.some((r: string) => adim.roller.includes(r))) return null;
        // Onayı veren asıl işlemi yapamaz; onu yapabilecek başka kimse yoksa kayıt burada kalırdı.
        const sonrakiVar = b.ek!.adaylar.some(k => k.id !== kullanici.id && yetkisiVar(islem, b, k) && (t.kosul?.(b, k) ?? true) && !t.engel?.(b, k, ayar) && !verdikleri(b, k).length);
        return {
            adim, engel: t.bekle?.(b, kullanici) ?? t.ekOnay!.engel?.(b, kullanici, ayar)
                ?? (verdikleri(b, kullanici).length ? 'Bu kaydın önceki onayını siz verdiğiniz için sıradakini başka bir yetkili verir.' : null)
                ?? (sonrakiVar ? null : `Bu onayı verirseniz "${t.ad}" işlemini yapabilecek başka yetkili kalmıyor. Modül yöneticisi iş akışını ya da rolleri düzenleyebilir.`),
        };
    };
    const ekOnayBekliyor = (islem: I, b: B): string | null => {
        const adim = tablo[islem].ekOnay && siradaki(islem, b);
        if (!adim) return null;
        return b.ek!.adaylar.some(k => k.roles.some(r => adim.roller.includes(r))) ? `Önce "${adim.ad}" verilir.` : `"${adim.ad}" verebilecek etkin kullanıcı yok. Modül yöneticisi iş akışını ya da rolleri düzenleyebilir.`;
    };
    const ekOnaydaIade = (islem: I, b: B, kullanici: any, ayar: A) => tablo[islem].kaynak.includes(b.durum)
        && (Object.keys(tablo) as I[]).some(x => tablo[x].ekOnay?.iade === islem && ekOnayi(x, b, kullanici, ayar)?.engel === null);
    const yetkisiVar = (islem: I, b: B, kullanici: any) => yetkiliMi(kullanici, ...tablo[islem].yetki) || Boolean(tablo[islem].gorevliYapabilir?.(b, kullanici));
    const gecerli = (islem: I, b: B, kullanici: any, ayar: A = null as A): boolean => {
        const t = tablo[islem];
        if (b.ek && ekOnaydaIade(islem, b, kullanici, ayar)) return true;
        return yetkisiVar(islem, b, kullanici) && t.kaynak.includes(b.durum) && (t.kosul?.(b, kullanici) ?? true);
    };
    const bekle = (islem: I, b: B, kullanici: any) => tablo[islem].bekle?.(b, kullanici) ?? ekOnayBekliyor(islem, b);
    const engel = (islem: I, b: B, kullanici: any, ayar: A): string | null => {
        if (b.ek && ekOnaydaIade(islem, b, kullanici, ayar)) return null;
        return bekle(islem, b, kullanici) ?? tablo[islem].engel?.(b, kullanici, ayar)
            ?? (tablo[islem].ekOnay && verdikleri(b, kullanici).some(v => v.islem === islem) ? 'Bu kaydın ek onayını siz verdiğiniz için bu işlemi başka bir yetkili yapar.' : null);
    };
    const akis = {
        gecerli,
        engel,
        /** Kullanıcının görebileceği işlemler; ekran düğmeleri yalnızca bu listeden çizilir. */
        sunulan: (b: B, kullanici: any, ayar: A): SunulanAkisIslemi<I, P>[] => {
            const adlar = Object.keys(tablo) as I[];
            const islemler: SunulanAkisIslemi<I, P>[] = adlar.filter(islem => gecerli(islem, b, kullanici, ayar)).map(islem => {
                const { ad, gorunum, pencere, sifre } = tablo[islem];
                return { islem, ad, gorunum, pencere: pencere ?? null, not: notKurali(islem, ayar, b), ...(sifre && { sifre }), engel: engel(islem, b, kullanici, ayar) };
            });
            const ekler = b.ek ? adlar.flatMap(islem => ekOnayi(islem, b, kullanici, ayar) ?? []) : [];
            return [...islemler, ...ekler.map(({ adim, engel: neden }) => ({
                islem: (EK_ONAY + adim.id) as I, ad: `${adim.ad} Ver`, gorunum: 'birincil' as const, pencere: null, not: { etiket: 'Değerlendirme notu', zorunlu: false }, engel: neden,
                ekOnay: { akis: tanim.kod, kayitId: b.ek!.kayitId, islem: adim.islem },
            }))];
        },
        /** Verilecek ek onayın adımı; verilemiyorsa nedeniyle hata verir. */
        ekOnayDenetle: (islem: string, b: B, kullanici: any, ayar: A): EkOnayAdimi => {
            const onay = Object.prototype.hasOwnProperty.call(tablo, islem) ? ekOnayi(islem as I, b, kullanici, ayar) : null;
            if (!onay) throw new ConflictException('Bu kayıtta sizden beklenen bir ek onay yok. Sayfayı yenileyin.');
            if (onay.engel) throw new ForbiddenException(onay.engel);
            return onay.adim;
        },
        /** Kaydın şu anki durumunda beklenen ek onaylar */
        beklenenEkOnaylar: (b: B): EkOnayAdimi[] => (Object.keys(tablo) as I[])
            .flatMap(islem => (tablo[islem].ekOnay && tablo[islem].kaynak.includes(b.durum) && (tablo[islem].ekOnay!.kosul?.(b) ?? true) ? siradaki(islem, b) ?? [] : [])),
        /** İşlem yapılamıyorsa nedeniyle hata verir; yapılabiliyorsa temizlenmiş notu döndürür. */
        denetle: (islem: I, b: B, kullanici: any, ayar: A, not: string | undefined, kayitAdi: string): string | null => {
            const tanim = Object.prototype.hasOwnProperty.call(tablo, islem) ? tablo[islem] : null;
            if (!tanim) throw new BadRequestException('Tanımsız işlem.');
            if (!gecerli(islem, b, kullanici, ayar)) {
                // Yetkisi olan kişinin geç kalan isteği yetkisiz erişim sayılmaz, güvenlik kaydı bırakmaz.
                const Hata = yetkisiVar(islem, b, kullanici) && !tanim.kaynak.includes(b.durum) ? ConflictException : ForbiddenException;
                throw new Hata(`"${tanim.ad}" işlemini yapamazsınız. ${kayitAdi} durumu: ${durumAdlari[b.durum] ?? b.durum}.`);
            }
            const neden = engel(islem, b, kullanici, ayar);
            if (neden) throw bekle(islem, b, kullanici) ? new ConflictException(neden) : new ForbiddenException(neden);
            const metin = not?.trim() || null;
            const kural = notKurali(islem, ayar, b);
            const enAz = kural?.enAz ?? 1;
            if (kural?.zorunlu && (metin?.length ?? 0) < enAz) {
                throw new BadRequestException(enAz > 1 ? `${kural.etiket} için en az ${enAz} karakter yazın.` : `${kural.etiket} zorunludur.`);
            }
            return metin;
        },
    };
    akisTanit({ tanim, tablo, durumAdlari, sunulan: akis.sunulan, ekOnayDenetle: akis.ekOnayDenetle, beklenenEkOnaylar: akis.beklenenEkOnaylar });
    return akis;
}
