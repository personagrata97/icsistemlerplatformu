import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

import { NOKTA_ADI, type Nokta } from '../../common/birim-gorusu';

const kirp = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class AksiyonDto {
    @Transform(kirp) @IsString() @IsNotEmpty({ message: 'Aksiyon açıklaması zorunludur.' }) @MaxLength(2000)
    tanim: string;

    @IsDateString({}, { message: 'Aksiyon için geçerli bir termin tarihi seçin.' })
    termin: string;

    @Transform(kirp) @IsString() @IsNotEmpty({ message: 'Aksiyonun sorumlusunu yazın.' }) @MaxLength(200)
    sorumlu: string;
}

export class KatilmamaDto {
    @IsIn(Object.keys(NOKTA_ADI), { message: 'Geçerli bir nokta seçin.' })
    nokta: Nokta;

    @Transform(kirp) @IsString() @MaxLength(2000)
    gerekce: string;
}

export class YanitDto {
    @IsIn(['KATILIYOR', 'KISMEN_KATILIYOR', 'KATILMIYOR'], { message: 'Görüşünüzü seçin.' })
    gorus: 'KATILIYOR' | 'KISMEN_KATILIYOR' | 'KATILMIYOR';

    @IsOptional() @Transform(kirp) @IsString() @MaxLength(4000)
    aciklama?: string;

    @IsOptional() @IsArray() @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => KatilmamaDto)
    noktalar?: KatilmamaDto[];

    @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => AksiyonDto)
    aksiyonlar?: AksiyonDto[];
}

export class TamamlaDto {
    @Transform(kirp) @IsString() @MinLength(10, { message: 'Yapılan işi en az 10 karakterle açıklayın.' }) @MaxLength(4000)
    aciklama: string;
}

export class SureUzatmaDto {
    @IsDateString({}, { message: 'Geçerli bir tarih seçin.' })
    yeniTarih: string;

    @Transform(kirp) @IsString() @MinLength(20, { message: 'Gerekçe için en az 20 karakter yazın.' }) @MaxLength(2000)
    gerekce: string;

    @IsOptional() @Transform(kirp) @IsString() @MaxLength(200)
    ustOnaylayan?: string;
}

export class KanitDto {
    @IsOptional() @Transform(kirp) @IsString() @MaxLength(1000)
    aciklama?: string;

    @IsOptional() @IsString()
    aksiyonId?: string;
}
