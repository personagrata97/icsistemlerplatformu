import { Transform, Type } from 'class-transformer';
import {
    IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';

const GUVEN_DUZEYLERI = [90, 95, 99];

export class CalculateSampleSizeDto {
    @IsOptional() @IsIn(['NITELIK', 'PARASAL'], { message: 'Hesap türü geçersiz.' })
    yontem?: 'NITELIK' | 'PARASAL';

    @Type(() => Number) @IsIn(GUVEN_DUZEYLERI, { message: 'Güven düzeyi %90, %95 veya %99 olmalıdır.' })
    guvenDuzeyi: number;

    @ValidateIf(o => o.yontem !== 'PARASAL') @IsNumber({}, { message: 'Tolere edilebilir sapma oranı sayı olmalıdır.' })
    tolereEdilebilirOran?: number;

    @IsOptional() @IsNumber({}, { message: 'Beklenen sapma oranı sayı olmalıdır.' })
    beklenenOran?: number;

    @IsOptional() @IsInt({ message: 'Evren büyüklüğü tam sayı olmalıdır.' }) @Min(1, { message: 'Evren büyüklüğü en az 1 olmalıdır.' })
    evren?: number;

    @ValidateIf(o => o.yontem === 'PARASAL') @IsNumber({}, { message: 'Evren tutarı sayı olmalıdır.' })
    defterDegeri?: number;

    @ValidateIf(o => o.yontem === 'PARASAL') @IsNumber({}, { message: 'Tolere edilebilir tutar sayı olmalıdır.' })
    tolereEdilebilirTutar?: number;

    @IsOptional() @IsNumber({}, { message: 'Beklenen hata tutarı sayı olmalıdır.' })
    beklenenTutar?: number;
}

export class SecimKuraliDto {
    @IsIn(['filter', 'sort']) type: 'filter' | 'sort';
    @IsString() @IsNotEmpty({ message: 'Kural kolonu seçilmelidir.' }) column: string;
    @IsOptional() @IsIn(['>', '<', '=', '!=', 'contains', 'between'], { message: 'Filtre işlemi geçersiz.' }) operator?: string;
    @IsOptional() value?: string | string[];
    @IsOptional() @IsIn(['asc', 'desc']) direction?: 'asc' | 'desc';
}

class OrneklemParametreleriDto {
    @IsString() @IsNotEmpty({ message: 'Örneklem oluşturmak için bir denetim seçilmelidir.' })
    auditId: string;

    @IsString() @IsNotEmpty({ message: 'Örnekleme yöntemi seçilmelidir.' })
    method: string;

    @Type(() => Number) @IsInt({ message: 'Örneklem büyüklüğü tam sayı olmalıdır.' })
    @Min(1, { message: 'Örneklem büyüklüğü en az 1 olmalıdır.' }) @Max(5000, { message: 'Örneklem büyüklüğü en fazla 5.000 olabilir.' })
    sampleSize: number;

    @IsOptional() @Type(() => Number) @IsIn(GUVEN_DUZEYLERI, { message: 'Güven düzeyi %90, %95 veya %99 olmalıdır.' })
    confidenceLevel?: number;

    @IsOptional() @Type(() => Number) @IsNumber() @Min(0.1, { message: 'Tolere edilebilir sapma oranı en az %0,1 olmalıdır.' })
    @Max(50, { message: 'Tolere edilebilir sapma oranı en fazla %50 olabilir.' })
    errorRate?: number;

    @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(50)
    expectedErrorRate?: number;

    @IsOptional() @IsString()
    stratifiedColumn?: string;

    @IsOptional() @IsString()
    monetaryColumn?: string;
}

export class FileSampleConfigDto extends OrneklemParametreleriDto {
    @IsString() @IsNotEmpty({ message: 'Evren adı zorunludur.' }) @MaxLength(250)
    title: string;

    @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => SecimKuraliDto)
    rules?: SecimKuraliDto[];
}

export class DatabaseSampleDto extends OrneklemParametreleriDto {
    @IsIn(['SOZLESME', 'TESLIMAT', 'ODEME'], { message: 'Veri kaynağı geçersiz.' })
    sourceTable: 'SOZLESME' | 'TESLIMAT' | 'ODEME';

    @IsOptional() @IsString() statusFilter?: string;
    @IsOptional() @IsString() ruleId?: string;
    @IsOptional() @IsIn(['AUTO', 'PRE_2025', 'POST_2025']) periodMode?: 'AUTO' | 'PRE_2025' | 'POST_2025';
    @IsOptional() @IsBoolean() onlyViolations?: boolean;
}

export class RecordSampleResultsDto {
    @IsInt({ message: 'Sapma sayısı tam sayı olmalıdır.' }) @Min(0, { message: 'Sapma sayısı negatif olamaz.' })
    deviationsFound: number;

    @IsOptional() @IsIn(['', 'Kabul', 'Red', 'Şartlı Kabul'], { message: 'Kanaat geçersiz.' })
    conclusions?: string;

    @IsOptional() @IsString() @MaxLength(4000) @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    testResult?: string;
}
