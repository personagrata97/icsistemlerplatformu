import { applyDecorators, BadRequestException, Type as Sinif, ValidationError } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsNotEmpty, IsNumber, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength,
    ValidateBy, ValidateIf, ValidateNested, getMetadataStorage,
} from 'class-validator';
import { ALAN_ADLARI } from './logs/log-fields';

/**
 * İstek gövdesindeki alanların ortak kuralları. Her uç gövdesini bu kurallarla tanımlanmış bir sınıfla alır;
 * sınıfta yazmayan alan servise hiç ulaşmaz (govde.spec.ts bunu denetler).
 */
interface Zorunluluk {
    zorunlu?: boolean;
}
const bosDegilse = (zorunlu?: boolean) => (zorunlu ? [] : [IsOptional()]);
const bosuTemizle = () => Transform(({ value }) => (value === '' ? null : value));

/** Metin; baştaki ve sondaki boşluklar atılır. */
export const Metin = (ad: string, { zorunlu, enAz, enFazla = 300 }: Zorunluluk & { enAz?: number; enFazla?: number } = {}) => applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    ...bosDegilse(zorunlu),
    IsString({ message: ({ value }) => (value === undefined || value === null ? `${ad} zorunludur.` : `${ad} geçersiz.`) }),
    MaxLength(enFazla, { message: `${ad} en fazla ${enFazla} karakter olabilir.` }),
    ...(enAz ? [MinLength(enAz, { message: `${ad} için en az ${enAz} karakter yazın.` })] : zorunlu ? [IsNotEmpty({ message: `${ad} zorunludur.` })] : []),
);
export const UZUN_METIN = 10000;

/** Başka bir kaydın kimliği; boş gelirse bağ kaldırılır. */
export const Kimlik = (ad: string, { zorunlu }: Zorunluluk = {}) => applyDecorators(
    bosuTemizle(), ...bosDegilse(zorunlu),
    Matches(/^[\w.-]{1,100}$/, { message: zorunlu ? `${ad} seçin.` : `${ad} geçersiz.` }),
);
export const Kimlikler = (ad: string, { zorunlu, enCok = 500 }: Zorunluluk & { enCok?: number } = {}) => applyDecorators(
    ...bosDegilse(zorunlu), IsArray({ message: `${ad} geçersiz.` }), ArrayMaxSize(enCok, { message: `${ad} en fazla ${enCok} kayıt içerebilir.` }),
    ...(zorunlu ? [ArrayMinSize(1, { message: `${ad} seçin.` })] : []), Matches(/^[\w.-]{1,100}$/, { each: true, message: `${ad} geçersiz.` }),
);

export const Secenek = (ad: string, degerler: readonly string[], { zorunlu }: Zorunluluk = {}) => applyDecorators(
    bosuTemizle(), ...bosDegilse(zorunlu), IsIn([...degerler], { message: zorunlu ? `${ad} seçin.` : `${ad} geçersiz.` }),
);

/** Sayı; dosyayla birlikte gelen formlarda metin olarak yazılmış sayı da çevrilir. */
export const Sayi = (ad: string, { zorunlu, enAz = 0, enCok = 1e15, tam }: Zorunluluk & { enAz?: number; enCok?: number; tam?: boolean } = {}) => applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? (value.trim() === '' ? null : Number(value)) : value)),
    ...bosDegilse(zorunlu),
    tam ? IsInt({ message: `${ad} için tam sayı girin.` }) : IsNumber({ allowNaN: false, allowInfinity: false }, { message: `${ad} için sayı girin.` }),
    Min(enAz, { message: enAz === 0 ? `${ad} sıfırdan küçük olamaz.` : `${ad} en az ${enAz} olabilir.` }),
    Max(enCok, { message: `${ad} en çok ${enCok.toLocaleString('tr-TR')} olabilir.` }),
);

/** YYYY-AA-GG ya da tam zaman. 1900 öncesi ve 2200 sonrası yazım hatası sayılır. */
export const Tarih = (ad: string, { zorunlu }: Zorunluluk = {}) => applyDecorators(
    bosuTemizle(), ...bosDegilse(zorunlu),
    ValidateBy({
        name: 'tarih',
        validator: {
            validate: v => {
                if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/.test(v)) return false;
                const [yil, ay, gun] = v.slice(0, 10).split('-').map(Number);
                const t = new Date(Date.UTC(yil, ay - 1, gun));
                return yil >= 1900 && yil <= 2200 && t.getUTCMonth() === ay - 1 && t.getUTCDate() === gun && !isNaN(new Date(v).getTime());
            },
            defaultMessage: () => (zorunlu ? `${ad} zorunludur.` : `${ad} geçersiz.`),
        },
    }),
);

export const EvetHayir = (ad: string, { zorunlu }: Zorunluluk = {}) => applyDecorators(
    Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value)), ...bosDegilse(zorunlu), IsBoolean({ message: `${ad} geçersiz.` }),
);
export const Eposta = (ad: string, { zorunlu }: Zorunluluk = {}) => applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value)), ...bosDegilse(zorunlu),
    IsEmail({}, { message: `${ad} geçerli bir e-posta adresi değil.` }), MaxLength(200, { message: `${ad} çok uzun.` }),
);

/** Kısa metinlerin listesi */
export const Metinler = (ad: string, { zorunlu, enCok = 100, enFazla = 300 }: Zorunluluk & { enCok?: number; enFazla?: number } = {}) => applyDecorators(
    ...bosDegilse(zorunlu), IsArray({ message: `${ad} geçersiz.` }), ArrayMaxSize(enCok, { message: `${ad} en fazla ${enCok} kayıt içerebilir.` }),
    IsString({ each: true, message: `${ad} geçersiz.` }), MaxLength(enFazla, { each: true, message: `${ad} içindeki metin en fazla ${enFazla} karakter olabilir.` }),
);

/** İç içe kayıtların listesi */
export const Liste = (ad: string, sinif: () => Sinif<object>, { zorunlu, enCok = 500 }: Zorunluluk & { enCok?: number } = {}) => applyDecorators(
    ...bosDegilse(zorunlu), IsArray({ message: `${ad} geçersiz.` }), ArrayMaxSize(enCok, { message: `${ad} en fazla ${enCok} kayıt içerebilir.` }),
    ...(zorunlu ? [ArrayMinSize(1, { message: `${ad} zorunludur.` })] : []), ValidateNested({ each: true }), Type(sinif),
);

/** İç içe tek kayıt */
export const Nesne = (ad: string, sinif: () => Sinif<object>, { zorunlu }: Zorunluluk = {}) => applyDecorators(
    ...bosDegilse(zorunlu), IsObject({ message: `${ad} geçersiz.` }), ValidateNested(), Type(sinif),
);
/** Adı kullanıcıya bağlı satırların sayıları: { Kritik: 30, Yüksek: 90 }. `derinlik` 2 ise satırların içinde sütunlar vardır. */
export const SayiTablosu = (ad: string, { enAz = 0, enCok, derinlik = 1 }: { enAz?: number; enCok: number; derinlik?: 1 | 2 }) => {
    const gecerli = (v: unknown, d: number): boolean => (d === 0
        ? Number.isInteger(v) && (v as number) >= enAz && (v as number) <= enCok
        : !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 50 && Object.values(v).every(x => gecerli(x, d - 1)));
    return applyDecorators(IsOptional(), ValidateBy({ name: 'sayiTablosu', validator: { validate: v => gecerli(v, derinlik), defaultMessage: () => `${ad} ${enAz} ile ${enCok} arasında tam sayı olabilir.` } }));
};

export const SayiListesi = (ad: string, { enAz = 1, enCok, enFazla }: { enAz?: number; enCok: number; enFazla: number }) => applyDecorators(
    IsArray({ message: `${ad} geçersiz.` }), ArrayMaxSize(enFazla, { message: `${ad} için en fazla ${enFazla} değer yazın.` }),
    IsInt({ each: true, message: `${ad} için tam sayı girin.` }), Min(enAz, { each: true, message: `${ad} en az ${enAz} olabilir.` }), Max(enCok, { each: true, message: `${ad} en çok ${enCok} olabilir.` }),
);

/** Güncelleme gövdesi: alanlar aynıdır, gönderilmeyen alan değişmez. Zorunlu alan gönderilirse yine boş olamaz. */
export function Kismi<T extends object>(Temel: Sinif<T>): Sinif<Partial<T>> {
    class KismiGovde extends (Temel as Sinif<object>) { }
    const alanlar = new Set(getMetadataStorage().getTargetValidationMetadatas(Temel, '', false, false).map(m => m.propertyName));
    for (const alan of alanlar) ValidateIf((_, deger) => deger !== undefined)(KismiGovde.prototype, alan);
    return KismiGovde as Sinif<Partial<T>>;
}

const VARSAYILAN_ILETI = /\b(must|should|cannot|nested property)\b/;
/** İletisi yazılmamış kuralların Türkçe karşılığı */
const KURAL: Record<string, string> = {
    isNotEmpty: 'zorunludur', isDefined: 'zorunludur', isString: 'geçersiz', isNumber: 'için sayı girin', isInt: 'için tam sayı girin', isBoolean: 'geçersiz',
    maxLength: 'çok uzun', minLength: 'çok kısa', isLength: 'uzunluğu geçersiz', min: 'çok küçük', max: 'çok büyük', isArray: 'geçersiz', arrayMinSize: 'zorunludur',
    arrayNotEmpty: 'zorunludur', arrayMaxSize: 'çok fazla kayıt içeriyor', isDateString: 'geçersiz',
};

/** Doğrulama hatalarını kullanıcının okuyacağı tek iletiye çevirir. Her alandan bir ileti yazılır. */
export function dogrulamaHatasi(hatalar: ValidationError[]): BadRequestException {
    const iletiler = (h: ValidationError, ust?: number): string[] => {
        const sira = /^\d+$/.test(h.property) ? Number(h.property) + 1 : ust;
        if (h.children?.length) return h.children.flatMap(c => iletiler(c, sira));
        const [kural, ileti] = Object.entries(h.constraints ?? {}).sort(([a], [b]) => Number(b === 'isNotEmpty') - Number(a === 'isNotEmpty'))[0] ?? ['', ''];
        const metin = VARSAYILAN_ILETI.test(ileti) || !ileti ? `${ALAN_ADLARI[h.property] ?? h.property} ${KURAL[kural] ?? 'geçersiz'}.` : ileti;
        return [sira ? `${sira}. satır: ${metin}` : metin];
    };
    return new BadRequestException([...new Set(hatalar.flatMap(h => iletiler(h)))].slice(0, 5).join(' '));
}
