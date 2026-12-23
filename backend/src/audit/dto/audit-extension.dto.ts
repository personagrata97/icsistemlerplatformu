import { IsString, IsNotEmpty, IsOptional, IsDateString, IsIn } from 'class-validator';

/**
 * Denetim Süresi Uzatma Talebi DTO'su
 * (Denetimin kendisi için – bulgu süre uzatması ayrı modülde)
 */
export class CreateAuditExtensionDto {
    @IsString()
    @IsNotEmpty({ message: 'Denetim ID zorunludur.' })
    auditId: string;

    @IsString()
    @IsNotEmpty({ message: 'Mevcut bitiş tarihi zorunludur.' })
    currentEndDate: string;

    @IsString()
    @IsNotEmpty({ message: 'Talep edilen yeni bitiş tarihi zorunludur.' })
    requestedEndDate: string;

    @IsString()
    @IsNotEmpty({ message: 'Uzatma gerekçesi zorunludur.' })
    reason: string;

    @IsString()
    @IsOptional()
    notes?: string;
}

/**
 * Denetim Süresi Uzatma Talep Cevabı DTO'su
 */
export class HandleAuditExtensionDto {
    @IsIn(['Onaylandı', 'Reddedildi'], { message: 'Karar "Onaylandı" ya da "Reddedildi" olmalıdır.' })
    status: 'Onaylandı' | 'Reddedildi';

    @IsString()
    @IsOptional()
    notes?: string;
}
