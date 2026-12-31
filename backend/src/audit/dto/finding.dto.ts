import { EvetHayir, Kimlik, Kismi, Metin, Metinler, Sayi, Secenek, Tarih, UZUN_METIN } from '../../common/alanlar';
import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsArray, IsIn, IsISO8601, MaxLength, MinLength } from 'class-validator';
import { BULGU_ISLEMLERI, BulguIslemi } from '../finding-workflow';

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];

export class BulguDto {
    @Metin('Bulgu başlığı', { zorunlu: true }) title: string;
    @Metin('Tespit', { enFazla: UZUN_METIN }) description?: string | null;
    @Metin('Dayanak', { enFazla: UZUN_METIN }) criteria?: string | null;
    @Metin('Kök neden', { enFazla: 2000 }) rootCause?: string | null;
    @Metin('Etki', { enFazla: UZUN_METIN }) effect?: string | null;
    @Metin('Öneri', { enFazla: UZUN_METIN }) recommendation?: string | null;
    @Secenek('Risk seviyesi', RISKLER, { zorunlu: true }) risk: string;
    @Metin('Kategoriler', { enFazla: 1000 }) category?: string | null;
    @Metin('Sorumlu birim') department?: string | null;
    @Metin('Çözüm kategorisi') solutionCategory?: string | null;
    @Tarih('Termin tarihi') dueDate?: string | null;
    @Sayi('Tahmini mali etki') financialImpact?: number | null;
    @EvetHayir('İdari yaptırım riski') regulatoryRisk?: boolean;
    @EvetHayir('Denetimde giderildi') resolvedDuringAudit?: boolean;
    @EvetHayir('Tekrar eden bulgu') isRecurring?: boolean;
    @Kimlik('Önceki bulgu') recurringFindingId?: string | null;
    @Metin('Tekrar açıklaması', { enFazla: 2000 }) recurringNote?: string | null;
    @Kimlik('Sorumlu müfettiş') assignedUserId?: string | null;
    @Kimlik('Süreç') processId?: string | null;
    @Kimlik('Risk') riskId?: string | null;
    @Kimlik('Kontrol') controlId?: string | null;
    @Kimlik('Çalışma kâğıdı') workpaperId?: string | null;
    @Kimlik('Test adımı') auditTestId?: string | null;
    @Metinler('Etiketler', { enCok: 20, enFazla: 50 }) tags?: string[];
}
export class CreateFindingDto extends BulguDto {
    @Kimlik('Denetim', { zorunlu: true }) auditId: string;
}
export class UpdateFindingDto extends Kismi(BulguDto) { }

export class BulguDayanagiDto {
    @Kimlik('Kurum içi düzenleme', { zorunlu: true }) dokumanId: string;
    @Metin('Madde ve not', { enFazla: 500 }) aciklama?: string | null;
}

export class OncekiBulguDto {
    @Kimlik('Denetim', { zorunlu: true }) auditId: string;
    @Metin('Birim') birim?: string;
    @Metin('Başlık') baslik?: string;
    @Kimlik('Bulgu') haric?: string | null;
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

    /** İlkinden sonraki uzatmayı onaylayan üst yönetici */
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
