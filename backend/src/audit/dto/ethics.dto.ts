import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class EtikBildirimDto {
    @IsString({ message: 'Bu alan metin olmalı.' }) @IsNotEmpty({ message: 'Bildirim türünü seçin.' }) @MaxLength(100)
    type: string;
    @IsString({ message: 'Bu alan metin olmalı.' }) @IsNotEmpty({ message: 'Bildirimi açıklayın.' }) @MaxLength(20000, { message: 'Açıklama çok uzun.' })
    description: string;
    @IsOptional() @IsBoolean() anonymous?: boolean;
    @IsOptional() @IsIn(['Kritik', 'Yüksek', 'Orta', 'Düşük'], { message: 'Öncelik geçerli değil.' }) priority?: string;
    @IsOptional() @IsString({ message: 'Metin alanı geçerli değil.' }) @MaxLength(200, { message: 'Metin çok uzun.' }) name?: string;
    @ValidateIf(o => Boolean(o.email)) @IsEmail({}, { message: 'E-posta adresi geçerli değil.' }) @MaxLength(200) email?: string;
    @IsOptional() @IsString({ message: 'Metin alanı geçerli değil.' }) @MaxLength(50, { message: 'Metin çok uzun.' }) phone?: string;
    @IsOptional() @IsString({ message: 'Metin alanı geçerli değil.' }) @MaxLength(50, { message: 'Metin çok uzun.' }) source?: string;
}
