import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AKSIYON } from '../finding-action';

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
    @IsIn([AKSIYON.TAMAMLANDI, AKSIYON.ACIK], { message: 'Geçersiz aksiyon durumu.' })
    durum: string;

    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString() @MinLength(10, { message: 'Açıklama en az 10 karakter olmalıdır.' }) @MaxLength(2000)
    aciklama: string;
}
