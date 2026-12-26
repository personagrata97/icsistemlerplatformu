import { Metin } from '../../common/alanlar';
import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsArray, IsIn, IsISO8601, MaxLength, MinLength } from 'class-validator';
import { BULGU_ISLEMLERI, BulguIslemi } from '../finding-workflow';

/**
 * Bulgu Oluşturma DTO'su
 */
export class CreateFindingDto {
    @IsString()
    @IsNotEmpty({ message: 'Denetim ID zorunludur.' })
    auditId: string;

    @IsString()
    @IsNotEmpty({ message: 'Bulgu başlığı zorunludur.' })
    title: string;

    @IsString()
    @IsOptional()
    description?: string;

    @IsString()
    @IsOptional()
    criteria?: string;

    @IsString()
    @IsOptional()
    risk?: string;

    @IsString()
    @IsOptional()
    department?: string;

    @IsOptional()
    category?: string | string[];

    @IsString()
    @IsOptional()
    rootCause?: string;

    @IsString()
    @IsOptional()
    recommendation?: string;

    @IsString()
    @IsOptional()
    actionPlan?: string;

    @IsString()
    @IsOptional()
    dueDate?: string;

    @IsString()
    @IsOptional()
    assignedUserId?: string;

    @IsString()
    @IsOptional()
    processId?: string;

    @IsString()
    @IsOptional()
    riskId?: string;

    @IsString()
    @IsOptional()
    controlId?: string;

    @IsString()
    @IsOptional()
    auditTestId?: string;

    @IsString()
    @IsOptional()
    workpaperId?: string;

    @IsString()
    @IsOptional()
    workingPaperRef?: string;

    @IsString()
    @IsOptional()
    reviewerId?: string;

    @IsOptional()
    financialImpact?: number | string;

    @IsBoolean()
    @IsOptional()
    isRecurring?: boolean;

    @IsBoolean()
    @IsOptional()
    isRepeatFinding?: boolean;

    @IsString()
    @IsOptional()
    recurringFindingId?: string;

    @IsString()
    @IsOptional()
    relatedFindingId?: string;

    @IsString()
    @IsOptional()
    recurringNote?: string;

    /** Bulgu denetim bitmeden giderildi; onaydan sonra tebliğ edilmeden sonuçlanır. */
    @IsBoolean()
    @IsOptional()
    resolvedDuringAudit?: boolean;

    @IsBoolean()
    @IsOptional()
    regulatoryRisk?: boolean;

    @IsBoolean()
    @IsOptional()
    isConfidential?: boolean;

    @IsString()
    @IsOptional()
    confidentialityNote?: string;

    @IsString()
    @IsOptional()
    effect?: string;

    @IsString()
    @IsOptional()
    solutionCategory?: string;

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    tags?: string[];

}

/**
 * Bulgu Güncelleme DTO'su – Tüm alanlar opsiyonel
 */
export class UpdateFindingDto {
    @IsString()
    @IsOptional()
    auditId?: string;

    @IsString()
    @IsOptional()
    title?: string;

    @IsString()
    @IsOptional()
    description?: string;

    @IsString()
    @IsOptional()
    criteria?: string;

    @IsString()
    @IsOptional()
    risk?: string;

    @IsString()
    @IsOptional()
    department?: string;

    @IsOptional()
    category?: string | string[];

    @IsString()
    @IsOptional()
    rootCause?: string;

    @IsString()
    @IsOptional()
    recommendation?: string;

    @IsString()
    @IsOptional()
    actionPlan?: string;

    @IsString()
    @IsOptional()
    dueDate?: string;

    @IsString()
    @IsOptional()
    assignedUserId?: string;

    @IsString()
    @IsOptional()
    processId?: string;

    @IsString()
    @IsOptional()
    riskId?: string;

    @IsString()
    @IsOptional()
    controlId?: string;

    @IsString()
    @IsOptional()
    auditTestId?: string;

    @IsString()
    @IsOptional()
    workpaperId?: string;

    @IsString()
    @IsOptional()
    workingPaperRef?: string;

    @IsString()
    @IsOptional()
    reviewerId?: string;

    @IsOptional()
    financialImpact?: number | string;

    @IsBoolean()
    @IsOptional()
    isRecurring?: boolean;

    @IsBoolean()
    @IsOptional()
    isRepeatFinding?: boolean;

    @IsString()
    @IsOptional()
    recurringFindingId?: string;

    @IsString()
    @IsOptional()
    relatedFindingId?: string;

    @IsString()
    @IsOptional()
    recurringNote?: string;

    /** Bulgu denetim bitmeden giderildi; onaydan sonra tebliğ edilmeden sonuçlanır. */
    @IsBoolean()
    @IsOptional()
    resolvedDuringAudit?: boolean;

    @IsBoolean()
    @IsOptional()
    regulatoryRisk?: boolean;

    @IsBoolean()
    @IsOptional()
    isConfidential?: boolean;

    @IsString()
    @IsOptional()
    confidentialityNote?: string;

    @IsString()
    @IsOptional()
    effect?: string;

    @IsString()
    @IsOptional()
    solutionCategory?: string;

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    tags?: string[];

}

export class BulguIslemDto {
    @IsIn(Object.keys(BULGU_ISLEMLERI), { message: 'Tanımsız işlem.' })
    islem: BulguIslemi;

    @IsString()
    @IsOptional()
    @MaxLength(4000, { message: 'Not en fazla 4000 karakter olabilir.' })
    not?: string;
}

export class SureUzatmaTalebiDto {
    @IsString()
    findingId: string;

    @IsISO8601({}, { message: 'Yeni termin tarihi geçersiz.' })
    requestedDeadline: string;

    @IsString()
    @MinLength(20, { message: 'Uzatma gerekçesi için en az 20 karakter yazın.' })
    reason: string;

    /** İlkinden sonraki uzatmayı onaylayan Genel Müdür Yardımcısı */
    @IsString()
    @IsOptional()
    @MaxLength(200)
    ustOnaylayan?: string;
}

export class SureUzatmaKarariDto {
    @IsIn(['Onaylandı', 'Reddedildi'], { message: 'Karar geçersiz.' })
    status: 'Onaylandı' | 'Reddedildi';

    @IsString()
    @IsOptional()
    notes?: string;
}

export class BirimeMesajDto {
    @IsString()
    @IsNotEmpty({ message: 'Mesaj boş olamaz.' })
    @MaxLength(4000, { message: 'Mesaj en fazla 4000 karakter olabilir.' })
    message: string;
}
