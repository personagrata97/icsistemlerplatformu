import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

const kirp = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class AksiyonDto {
    @Transform(kirp) @IsString() @IsNotEmpty({ message: 'Aksiyon açıklaması zorunludur.' }) @MaxLength(2000)
    tanim: string;

    @IsDateString({}, { message: 'Aksiyon için geçerli bir termin tarihi seçin.' })
    termin: string;

    @IsOptional() @Transform(kirp) @IsString() @MaxLength(200)
    sorumlu?: string;
}

export class YanitDto {
    @IsIn(['KATILIYOR', 'KISMEN_KATILIYOR', 'KATILMIYOR'], { message: 'Görüşünüzü seçin.' })
    gorus: 'KATILIYOR' | 'KISMEN_KATILIYOR' | 'KATILMIYOR';

    @Transform(kirp) @IsString() @MinLength(10, { message: 'Açıklama için en az 10 karakter yazın.' }) @MaxLength(4000)
    aciklama: string;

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

    @IsOptional() @IsBoolean()
    gmyOnayi?: boolean;
}

export class KanitDto {
    @IsOptional() @Transform(kirp) @IsString() @MaxLength(1000)
    aciklama?: string;

    @IsOptional() @IsString()
    aksiyonId?: string;
}
