import { Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf,
} from 'class-validator';
import { Kimlik, Metin, Tarih } from '../../common/alanlar';
import { DENETIM_ISLEMLERI, DenetimIslemi } from '../denetim-akisi';
import { Listeden } from '../../common/listeler/listeden';
import { EKIP_ROLU, EkipRolu } from '../denetim-ekibi';

const METIN = 10000;
const TARIH = { message: 'Tarih geçersiz.' };
const UZUN = { message: `Metin en fazla ${METIN} karakter olabilir.` };

/** Denetim penceresindeki alanlar. Durum ve ilerleme buradan değişmez; onları denetim akışı yazar. */
class DenetimAlanlari {
    @IsString() @IsOptional() @MaxLength(40, { message: 'Denetim numarası en fazla 40 karakter olabilir.' })
    auditCode?: string;

    @IsString() @IsOptional()
    processId?: string | null;

    @IsString() @IsOptional() @MaxLength(METIN, UZUN)
    scope?: string;

    @IsString() @IsOptional() @MaxLength(METIN, UZUN)
    objective?: string;

    @IsString() @IsOptional() @MaxLength(METIN, UZUN)
    methodology?: string;

    @IsString() @IsOptional() @MaxLength(METIN, UZUN)
    criteria?: string;

    @IsOptional() @Matches(/^(\d{2}\.\d{2}\.\d{4} - \d{2}\.\d{2}\.\d{4})?$/, { message: 'Denetim dönemi geçersiz.' })
    period?: string;

    @IsOptional() @IsIn(['Düşük', 'Orta', 'Yüksek', 'Kritik'], { message: 'Risk seviyesi geçersiz.' })
    riskLevel?: string;

    @IsOptional() @ValidateIf((_o, d) => d !== '') @IsISO8601({}, TARIH)
    plannedStartDate?: string | null;

    @IsOptional() @ValidateIf((_o, d) => d !== '') @IsISO8601({}, TARIH)
    plannedEndDate?: string | null;

    @IsString() @IsOptional()
    supervisorId?: string | null;

    @IsArray() @IsOptional() @ArrayMaxSize(50, { message: 'Ekipte en fazla 50 kişi olabilir.' }) @IsString({ each: true })
    auditors?: string[];

    @IsBoolean() @IsOptional()
    isConfidential?: boolean;

    @IsString() @IsOptional() @MaxLength(1000, { message: 'Gizlilik gerekçesi en fazla 1000 karakter olabilir.' })
    confidentialityNote?: string;

    /** Aynı birimde süren başka denetim olduğu bilinerek kaydedildi */
    @IsBoolean() @IsOptional()
    allowParallel?: boolean;

    /** Ekipteki kişilerin aynı tarihlerde başka görevi olduğu bilinerek kaydedildi */
    @IsBoolean() @IsOptional()
    allowCapacityOverlap?: boolean;
}

export class CreateAuditDto extends DenetimAlanlari {
    @IsString() @IsNotEmpty({ message: 'Denetim başlığı zorunludur.' }) @MaxLength(300, { message: 'Denetim başlığı en fazla 300 karakter olabilir.' })
    title: string;

    @Listeden('Denetim türü', 'DENETIM_TURU', { zorunlu: true, yeni: true })
    type: string;

    @IsString() @IsNotEmpty({ message: 'Denetlenecek birim zorunludur.' })
    auditableUnitId: string;

    /** Denetimin açıldığı yıllık plan satırı */
    @IsString() @IsOptional()
    planItemId?: string;

    /** Bilgileri tamamlanmadan taslak olarak kaydedilir */
    @IsBoolean() @IsOptional()
    taslak?: boolean;
}

export class UpdateAuditDto extends DenetimAlanlari {
    @IsString() @IsOptional() @IsNotEmpty({ message: 'Denetim başlığı zorunludur.' }) @MaxLength(300, { message: 'Denetim başlığı en fazla 300 karakter olabilir.' })
    title?: string;

    @IsString() @IsOptional() @MaxLength(60)
    type?: string;

    @IsString() @IsOptional()
    auditableUnitId?: string;

    @IsString() @IsOptional() @MaxLength(200)
    opinion?: string;

    @IsString() @IsOptional() @MaxLength(METIN, UZUN)
    executiveSummary?: string;

    @IsString() @IsOptional() @MaxLength(200)
    fraudType?: string;

    @IsNumber({}, { message: 'Tutar geçersiz.' }) @IsOptional() @Min(0, { message: 'Tutar sıfırdan küçük olamaz.' })
    financialImpact?: number | null;

    @IsOptional() @Matches(/^[A-Z]{3}$/, { message: 'Para birimi geçersiz.' })
    currency?: string;

    @IsString() @IsOptional() @MaxLength(METIN, UZUN)
    disciplinaryAction?: string;

    /** İfade verenler ve ilgililer (JSON) */
    @IsString() @IsOptional() @MaxLength(100000)
    involvedParties?: string;

    @IsString() @IsOptional() @MaxLength(100000)
    investigationSummary?: string;

    @IsString() @IsOptional() @MaxLength(100000)
    investigationFindings?: string;

    @IsString() @IsOptional() @MaxLength(100000)
    investigationOpinion?: string;
}

/** Birden çok değer virgülle ayrılır. */
export class DenetimListesiDto {
    @IsOptional() @Type(() => Number) @IsInt() @Min(1)
    page?: number;

    @IsOptional() @Type(() => Number) @IsInt() @Min(1)
    pageSize?: number;

    @IsOptional() @IsString()
    sortBy?: string;

    @IsOptional() @IsIn(['asc', 'desc'])
    sortDir?: 'asc' | 'desc';

    @IsOptional() @IsString() @MaxLength(200)
    search?: string;

    @IsOptional() @IsString()
    status?: string;

    @IsOptional() @IsString()
    type?: string;

    /** Ekipte ya da gözetim sorumlusu olarak görevli kişi */
    @IsOptional() @IsString()
    kisi?: string;
}

export class DenetimIslemDto {
    @IsIn(Object.keys(DENETIM_ISLEMLERI), { message: 'Tanımsız işlem.' })
    islem: DenetimIslemi;

    @IsString() @IsOptional() @MaxLength(4000, { message: 'Not en fazla 4000 karakter olabilir.' })
    not?: string;
}

export class DenetimSureUzatDto {
    @IsISO8601({}, TARIH)
    yeniBitis: string;

    @IsString() @IsNotEmpty({ message: 'Gerekçe zorunludur.' }) @MaxLength(4000, { message: 'Gerekçe en fazla 4000 karakter olabilir.' })
    gerekce: string;
}

const ROLLER = Object.values(EKIP_ROLU);
const GUN = { message: 'Gün sayısı sıfırdan küçük olamaz.' };

/** Denetime seçilecek kişilerin bağımsızlık kontrolü */
export class UygunlukSorgusu {
    @Kimlik('Birim', { zorunlu: true }) birimId: string;
    @Metin('Denetim türü', { zorunlu: true, enFazla: 60 }) tur: string;
    @Tarih('Başlangıç') baslangic?: string;
    @Tarih('Bitiş') bitis?: string;
    @Kimlik('Denetim') auditId?: string;
}

export class EkipUyesiEkleDto {
    @IsString() @IsNotEmpty({ message: 'Kişi seçin.' })
    userId: string;

    @IsIn(ROLLER, { message: 'Ekip rolü geçersiz.' })
    rol: EkipRolu;

    @IsNumber() @IsOptional() @Min(0, GUN)
    planlananGun?: number;

    @IsBoolean() @IsOptional()
    allowCapacityOverlap?: boolean;
}

export class EkipUyesiGuncelleDto {
    @IsIn(ROLLER, { message: 'Ekip rolü geçersiz.' }) @IsOptional()
    rol?: EkipRolu;

    @IsNumber() @IsOptional() @Min(0, GUN)
    planlananGun?: number;
}
