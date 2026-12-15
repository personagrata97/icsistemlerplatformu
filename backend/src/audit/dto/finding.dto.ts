import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsNumber, IsArray } from 'class-validator';

/**
 * Bulgu Oluşturma DTO'su
 */
export class CreateFindingDto {
    @IsString()
    @IsNotEmpty({ message: 'Denetim ID zorunludur.' })
    auditId: string;

    @IsString()
    @IsOptional()
    code?: string;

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
    effect?: string;

    @IsString()
    @IsOptional()
    risk?: string;

    @IsString()
    @IsOptional()
    status?: string;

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
    rootCauseCategory?: string;

    @IsString()
    @IsOptional()
    rootCauseSubCategory?: string;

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
    responsiblePersonId?: string;

    @IsString()
    @IsOptional()
    evidence?: string;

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
    isAgreed?: boolean;

    @IsString()
    @IsOptional()
    disagreementReason?: string;

    @IsString()
    @IsOptional()
    finalInspectorOpinion?: string;

    @IsString()
    @IsOptional()
    closingRemarks?: string;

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

    @IsBoolean()
    @IsOptional()
    regulatoryRisk?: boolean;

    @IsBoolean()
    @IsOptional()
    isConfidential?: boolean;

    @IsString()
    @IsOptional()
    confidentialityNote?: string;

    @IsOptional()
    @IsArray()
    tags?: string[];

    @IsOptional()
    @IsArray()
    actions?: any[];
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
    code?: string;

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
    effect?: string;

    @IsString()
    @IsOptional()
    risk?: string;

    @IsString()
    @IsOptional()
    status?: string;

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
    rootCauseCategory?: string;

    @IsString()
    @IsOptional()
    rootCauseSubCategory?: string;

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
    responsiblePersonId?: string;

    @IsString()
    @IsOptional()
    evidence?: string;

    @IsString()
    @IsOptional()
    response?: string;

    @IsString()
    @IsOptional()
    departmentResponse?: string;

    @IsString()
    @IsOptional()
    responseDate?: string;

    @IsString()
    @IsOptional()
    notificationDate?: string;

    @IsString()
    @IsOptional()
    lastEditedAt?: string;

    @IsString()
    @IsOptional()
    verificationNote?: string;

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
    isAgreed?: boolean;

    @IsString()
    @IsOptional()
    disagreementReason?: string;

    @IsString()
    @IsOptional()
    finalInspectorOpinion?: string;

    @IsString()
    @IsOptional()
    closingRemarks?: string;

    @IsBoolean()
    @IsOptional()
    isRiskAccepted?: boolean;

    @IsString()
    @IsOptional()
    riskAcceptanceJustification?: string;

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

    @IsBoolean()
    @IsOptional()
    regulatoryRisk?: boolean;

    @IsBoolean()
    @IsOptional()
    isConfidential?: boolean;

    @IsString()
    @IsOptional()
    confidentialityNote?: string;

    @IsOptional()
    @IsArray()
    tags?: string[];

    @IsOptional()
    @IsArray()
    actions?: any[];
}
