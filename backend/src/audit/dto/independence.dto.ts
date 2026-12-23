import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const BEYAN_TURLERI = ['Yıllık', 'Görev Bazlı'] as const;

export class BeyanGuncelleDto {
    @IsOptional() @IsBoolean() hasConflict?: boolean;
    @IsOptional() @IsString() @MaxLength(4000) conflictDetails?: string;
    @IsOptional() @IsBoolean() hasFinancialLink?: boolean;
    @IsOptional() @IsString() @MaxLength(4000) financialDetails?: string;
    @IsOptional() @IsBoolean() hasFamilyLink?: boolean;
    @IsOptional() @IsString() @MaxLength(4000) familyDetails?: string;
    @IsOptional() @IsBoolean() hasPreviousRole?: boolean;
    @IsOptional() @IsString() @MaxLength(4000) previousRoleDetails?: string;
    @IsOptional() @IsBoolean() hasOtherIssue?: boolean;
    @IsOptional() @IsString() @MaxLength(4000) otherIssueDetails?: string;
}

export class BeyanOlusturDto extends BeyanGuncelleDto {
    @IsOptional() @IsIn(BEYAN_TURLERI, { message: 'Beyan türü Yıllık ya da Görev Bazlı olmalıdır.' })
    declarationType?: string;
    @IsOptional() @IsInt({ message: 'Yıl geçerli değil.' }) @Min(2000, { message: 'Yıl geçerli değil.' }) @Max(2100, { message: 'Yıl geçerli değil.' })
    year?: number;
    @IsOptional() @IsString() auditId?: string;
}

export class BeyanInceleDto {
    @IsIn(['Onaylandı', 'Sorun Var', 'Reddedildi'], { message: 'Karar geçerli değil.' })
    status: 'Onaylandı' | 'Sorun Var' | 'Reddedildi';
    @IsOptional() @IsString() @MaxLength(4000) reviewNotes?: string;
}
