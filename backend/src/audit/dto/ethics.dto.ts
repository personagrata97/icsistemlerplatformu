import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { Listeden } from '../../common/listeler/listeden';

export class EtikBildirimDto {
    @Listeden('Bildirimin konusunu', 'ETIK_KONU', { zorunlu: true, yeni: true }) type: string;
    @IsString({ message: 'Bu alan metin olmalı.' }) @IsNotEmpty({ message: 'Bildirimi açıklayın.' }) @MaxLength(20000, { message: 'Açıklama çok uzun.' })
    description: string;
    @IsOptional() @IsBoolean() anonymous?: boolean;
    @IsOptional() @IsIn(['Kritik', 'Yüksek', 'Orta', 'Düşük'], { message: 'Öncelik geçerli değil.' }) priority?: string;
    @IsOptional() @IsString({ message: 'Metin alanı geçerli değil.' }) @MaxLength(200, { message: 'Metin çok uzun.' }) name?: string;
    @ValidateIf(o => Boolean(o.email)) @IsEmail({}, { message: 'E-posta adresi geçerli değil.' }) @MaxLength(200) email?: string;
    @IsOptional() @IsString({ message: 'Metin alanı geçerli değil.' }) @MaxLength(50, { message: 'Metin çok uzun.' }) phone?: string;
}

/** Etik Hat dışından gelip kurumun elle kaydettiği bildirimlerin geliş yolu */
export const ELLE_KAYIT_KAYNAKLARI = ['Telefon', 'E-posta', 'Yüz Yüze', 'Dilekçe'];
export class ElleEtikBildirimDto extends EtikBildirimDto {
    @IsIn(ELLE_KAYIT_KAYNAKLARI, { message: 'Bildirimin nasıl geldiğini seçin.' }) source: string;
}
