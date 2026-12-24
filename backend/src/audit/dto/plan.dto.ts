import { Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { DENETIM_TURLERI } from '../denetim-turleri';
import { PLAN_ISLEMLERI, PLAN_TURU, PlanIslemi } from '../plan/plan-akisi';

const yil = { message: 'Yıl geçersiz.' };
const tarih = { message: 'Tarih geçersiz.' };

export class PlanOlusturDto {
    @IsIn(Object.values(PLAN_TURU), { message: 'Plan türü geçersiz.' })
    kind: string;

    @IsInt(yil) @Min(2000, yil) @Max(2100, yil)
    startYear: number;

    @IsInt(yil) @Min(2000, yil) @Max(2100, yil)
    endYear: number;

    @IsString() @IsOptional() @MaxLength(4000, { message: 'Açıklama en fazla 4000 karakter olabilir.' })
    description?: string;
}

export class PlanGuncelleDto {
    @IsString() @IsOptional() @MaxLength(4000, { message: 'Açıklama en fazla 4000 karakter olabilir.' })
    description?: string;
}

class PlanSatiriAlanlari {
    @IsString() @IsOptional() @MaxLength(300, { message: 'Denetim başlığı en fazla 300 karakter olabilir.' })
    title?: string;

    @IsOptional() @IsIn(DENETIM_TURLERI, { message: 'Denetim türü geçersiz.' })
    auditType?: string;

    @IsOptional() @IsInt(yil)
    year?: number;

    @IsOptional() @ValidateIf((_o, d) => d !== '') @IsISO8601({}, tarih)
    startDate?: string | null;

    @IsOptional() @ValidateIf((_o, d) => d !== '') @IsISO8601({}, tarih)
    endDate?: string | null;

    @IsOptional() @IsInt({ message: 'Planlanan gün için tam sayı girin.' }) @Min(0, { message: 'Planlanan gün sıfırdan küçük olamaz.' })
    @Max(5000, { message: 'Planlanan gün en fazla 5000 olabilir.' })
    plannedDays?: number;

    @IsString() @IsOptional() @MaxLength(2000, { message: 'Gerekçe en fazla 2000 karakter olabilir.' })
    rationale?: string;
}

export class PlanSatiriDto extends PlanSatiriAlanlari {
    @ValidateIf(o => !o.auditId) @IsString({ message: 'Denetlenecek birim zorunludur.' }) @IsNotEmpty({ message: 'Denetlenecek birim zorunludur.' })
    auditableUnitId?: string;

    /** Verilirse plan dışı açılmış denetim, bilgileriyle plana alınır */
    @IsOptional() @IsString()
    auditId?: string;
}

export class PlanSatirlariEkleDto {
    @IsArray() @ArrayMinSize(1, { message: 'Eklenecek denetimi seçin.' }) @ArrayMaxSize(200, { message: 'Bir seferde en fazla 200 denetim eklenebilir.' })
    @ValidateNested({ each: true }) @Type(() => PlanSatiriDto)
    satirlar: PlanSatiriDto[];
}

export class PlanSatiriGuncelleDto extends PlanSatiriAlanlari {
    @IsOptional() @IsString() @IsNotEmpty({ message: 'Denetlenecek birim zorunludur.' })
    auditableUnitId?: string;
}

export class PlanIslemDto {
    @IsIn(Object.keys(PLAN_ISLEMLERI), { message: 'Tanımsız işlem.' })
    islem: PlanIslemi;

    @IsString() @IsOptional() @MaxLength(4000, { message: 'Not en fazla 4000 karakter olabilir.' })
    not?: string;

    @ValidateIf(o => o.islem === 'ONAYLA') @IsString({ message: 'Karar numarası zorunludur.' }) @IsNotEmpty({ message: 'Karar numarası zorunludur.' })
    @MaxLength(60, { message: 'Karar numarası en fazla 60 karakter olabilir.' })
    kararNo?: string;

    @ValidateIf(o => o.islem === 'ONAYLA') @IsISO8601({}, { message: 'Karar tarihi zorunludur.' })
    kararTarihi?: string;
}
