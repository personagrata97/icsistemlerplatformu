import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Metin, Tarih } from './alanlar';
import { AKSIYON } from './aksiyon';

export class AksiyonListesiDto {
    @IsOptional() @Type(() => Number) @IsInt() @Min(1)
    page?: number;

    @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
    pageSize?: number;

    @IsOptional() @IsIn(['terminTarihi', 'aksiyonTanimi', 'durum'])
    sortBy?: string;

    @IsOptional() @IsIn(['asc', 'desc'])
    sortDir?: 'asc' | 'desc';

    /** Virgülle ayrılmış durumlar; GECIKMIS ve YAKLASAN termine göre seçer. */
    @IsOptional() @IsString() @MaxLength(200)
    durum?: string;

    @IsOptional() @IsString() @MaxLength(200)
    ara?: string;
}

export class AksiyonDurumuDto {
    /** KAPATILDI: gereği kalmayan ya da yanlış girilen aksiyon yapılmadan kapatılır */
    @IsIn([AKSIYON.TAMAMLANDI, AKSIYON.ACIK, AKSIYON.KAPATILDI], { message: 'Geçersiz aksiyon durumu.' })
    durum: string;

    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString() @MinLength(10, { message: 'Açıklama için en az 10 karakter yazın.' }) @MaxLength(2000)
    aciklama: string;
}

/** Girilmiş aksiyonun düzeltilmesi; eski değerler ve gerekçe işlem kayıtlarında kalır. */
export class AksiyonDuzeltDto {
    @Metin('Aksiyon açıklaması', { zorunlu: true, enFazla: 2000 }) tanim: string;
    @Tarih('Termin tarihi', { zorunlu: true }) termin: string;
    @Metin('Sorumlu', { enFazla: 200 }) sorumlu?: string | null;
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 2000 }) gerekce: string;
}
