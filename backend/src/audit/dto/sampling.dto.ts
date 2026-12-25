import { Metin } from '../../common/alanlar';
import { Transform, Type } from 'class-transformer';
import {
    IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';

const GUVEN_DUZEYLERI = [90, 95, 99];

export class CalculateSampleSizeDto {
    @IsOptional() @IsIn(['NITELIK', 'PARASAL'], { message: 'Hesap türü geçersiz.' })
    yontem?: 'NITELIK' | 'PARASAL';

    @Type(() => Number) @IsIn(GUVEN_DUZEYLERI, { message: 'Güven düzeyi %90, %95 ya da %99 olabilir.' })
    guvenDuzeyi: number;

    @ValidateIf(o => o.yontem !== 'PARASAL') @IsNumber({}, { message: 'Tolere edilebilir sapma oranı için sayı girin.' })
    tolereEdilebilirOran?: number;

    @IsOptional() @IsNumber({}, { message: 'Beklenen sapma oranı için sayı girin.' })
    beklenenOran?: number;

    @IsOptional() @IsInt({ message: 'Evren büyüklüğü için tam sayı girin.' }) @Min(1, { message: 'Evren büyüklüğü en az 1 olabilir.' })
    evren?: number;

    @ValidateIf(o => o.yontem === 'PARASAL') @IsNumber({}, { message: 'Evren tutarı için sayı girin.' })
    defterDegeri?: number;

    @ValidateIf(o => o.yontem === 'PARASAL') @IsNumber({}, { message: 'Tolere edilebilir tutar için sayı girin.' })
    tolereEdilebilirTutar?: number;

    @IsOptional() @IsNumber({}, { message: 'Beklenen hata tutarı için sayı girin.' })
    beklenenTutar?: number;
}

export class SecimKuraliDto {
    @IsIn(['filter', 'sort']) type: 'filter' | 'sort';
    @IsString() @IsNotEmpty({ message: 'Kuralın sütununu seçin.' }) column: string;
    @IsOptional() @IsIn(['>', '<', '=', '!=', 'contains', 'between'], { message: 'Filtre işlemi geçersiz.' }) operator?: string;
    @IsOptional() value?: string | string[];
    @IsOptional() @IsIn(['asc', 'desc']) direction?: 'asc' | 'desc';
}

class OrneklemParametreleriDto {
    @IsString() @IsNotEmpty({ message: 'Örneklemin denetimini seçin.' })
    auditId: string;

    @IsString() @IsNotEmpty({ message: 'Örnekleme yöntemini seçin.' })
    method: string;

    @Type(() => Number) @IsInt({ message: 'Örneklem büyüklüğü için tam sayı girin.' })
    @Min(1, { message: 'Örneklem büyüklüğü en az 1 olabilir.' }) @Max(5000, { message: 'Örneklem büyüklüğü en fazla 5.000 olabilir.' })
    sampleSize: number;

    @IsOptional() @Type(() => Number) @IsIn(GUVEN_DUZEYLERI, { message: 'Güven düzeyi %90, %95 ya da %99 olabilir.' })
    confidenceLevel?: number;

    @IsOptional() @Type(() => Number) @IsNumber() @Min(0.1, { message: 'Tolere edilebilir sapma oranı en az %0,1 olabilir.' })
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
    @IsInt({ message: 'Sapma sayısı için tam sayı girin.' }) @Min(0, { message: 'Sapma sayısı negatif olamaz.' })
    deviationsFound: number;

    @IsOptional() @IsIn(['', 'Kabul', 'Red', 'Şartlı Kabul'], { message: 'Kanaat geçersiz.' })
    conclusions?: string;

    @IsOptional() @IsString() @MaxLength(4000) @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    testResult?: string;

    /** Kaydedilmiş sonuç değişiyorsa */
    @Metin('Düzeltme gerekçesi', { enFazla: 1000 })
    gerekce?: string | null;
}
