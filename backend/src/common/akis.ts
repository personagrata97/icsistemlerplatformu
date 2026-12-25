import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { yetkiliMi } from '../auth/permission.util';
import type { YetkiKodu } from '../auth/permission-catalog';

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
    /** Not dışında bilgi isteyen işlemler kendi penceresini ve ucunu kullanır */
    pencere?: P;
    /** Sağlanmıyorsa işlem hiç sunulmaz */
    kosul?: (b: B, kullanici: any) => boolean;
    /** Kaydın o anki durumundan doğan, kişiyle ilgisi olmayan engel; yetkisiz erişim sayılmaz */
    bekle?: (b: B, kullanici: any) => string | null;
    /** Sunulan işlemi bu kişi yapamıyorsa nedeni */
    engel?: (b: B, kullanici: any, ayar: A) => string | null;
}

export interface SunulanAkisIslemi<I extends string, P extends string = string> {
    islem: I;
    ad: string;
    gorunum: 'birincil' | 'ikincil' | 'tehlike' | 'kaldirma';
    pencere: P | null;
    not: { etiket: string; zorunlu: boolean; enAz?: number } | null;
    engel: string | null;
}

export function akisKur<I extends string, B extends { durum: string }, A, P extends string = string>(
    tablo: Record<I, AkisIslemi<B, A, P>>,
    /** Durum kod olarak saklanıyorsa iletide görünecek adı */
    durumAdlari: Record<string, string> = {},
) {
    const notKurali = (islem: I, ayar: A) => {
        const not = tablo[islem].not;
        return not ? { ...not, zorunlu: typeof not.zorunlu === 'function' ? not.zorunlu(ayar) : not.zorunlu } : null;
    };
    const yetkisiVar = (islem: I, b: B, kullanici: any) => yetkiliMi(kullanici, ...tablo[islem].yetki) || Boolean(tablo[islem].gorevliYapabilir?.(b, kullanici));
    const gecerli = (islem: I, b: B, kullanici: any): boolean => {
        const t = tablo[islem];
        return yetkisiVar(islem, b, kullanici) && t.kaynak.includes(b.durum) && (t.kosul?.(b, kullanici) ?? true);
    };
    const engel = (islem: I, b: B, kullanici: any, ayar: A): string | null => tablo[islem].bekle?.(b, kullanici) ?? tablo[islem].engel?.(b, kullanici, ayar) ?? null;

    return {
        gecerli,
        engel,
        /** Kullanıcının görebileceği işlemler; ekran düğmeleri yalnızca bu listeden çizilir. */
        sunulan: (b: B, kullanici: any, ayar: A): SunulanAkisIslemi<I, P>[] => (Object.keys(tablo) as I[])
            .filter(islem => gecerli(islem, b, kullanici))
            .map(islem => {
                const { ad, gorunum, pencere } = tablo[islem];
                return { islem, ad, gorunum, pencere: pencere ?? null, not: notKurali(islem, ayar), engel: engel(islem, b, kullanici, ayar) };
            }),
        /** İşlem yapılamıyorsa nedeniyle hata verir; yapılabiliyorsa temizlenmiş notu döndürür. */
        denetle: (islem: I, b: B, kullanici: any, ayar: A, not: string | undefined, kayitAdi: string): string | null => {
            const tanim = Object.prototype.hasOwnProperty.call(tablo, islem) ? tablo[islem] : null;
            if (!tanim) throw new BadRequestException('Tanımsız işlem.');
            if (!gecerli(islem, b, kullanici)) {
                // Yetkisi olan kişinin geç kalan isteği yetkisiz erişim sayılmaz, güvenlik kaydı bırakmaz.
                const Hata = yetkisiVar(islem, b, kullanici) && !tanim.kaynak.includes(b.durum) ? ConflictException : ForbiddenException;
                throw new Hata(`"${tanim.ad}" işlemini yapamazsınız. ${kayitAdi} durumu: ${durumAdlari[b.durum] ?? b.durum}.`);
            }
            const neden = engel(islem, b, kullanici, ayar);
            if (neden) throw tanim.bekle?.(b, kullanici) ? new ConflictException(neden) : new ForbiddenException(neden);
            const metin = not?.trim() || null;
            const kural = notKurali(islem, ayar);
            const enAz = kural?.enAz ?? 1;
            if (kural?.zorunlu && (metin?.length ?? 0) < enAz) {
                throw new BadRequestException(enAz > 1 ? `${kural.etiket} için en az ${enAz} karakter yazın.` : `${kural.etiket} zorunludur.`);
            }
            return metin;
        },
    };
}
