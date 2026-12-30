import { EvetHayir, Metin, Sayi, Secenek, Tarih, UZUN_METIN } from '../common/alanlar';

/** frontend/lib/ozluk-api.ts ile aynı tutulur. */
export const DERECELER = ['Lise', 'Ön Lisans', 'Lisans', 'Yüksek Lisans', 'Doktora'] as const;

export const GECICI_GOREV = 'Geçici Görevlendirme';
export const GOREV_TURLERI = ['Terfi', 'Atama', GECICI_GOREV] as const;

export class EgitimDto {
    @Metin('Eğitim adı', { zorunlu: true }) name: string;
    @Metin('Eğitimi veren kurum') provider?: string | null;
    @Tarih('Başlangıç tarihi', { zorunlu: true }) startDate: string;
    @Tarih('Bitiş tarihi', { zorunlu: true }) endDate: string;
    @Sayi('Eğitim saati', { zorunlu: true, enAz: 1, enCok: 500, tam: true }) hours: number;
    /** Şirketin ödeyeceği ya da ödediği tutar, KDV dahil TL. Ücreti yoksa 0. */
    @Sayi('Eğitim ücreti', { zorunlu: true, enCok: 100_000_000 }) ucret: number;
    /** Belgesi olmayan katılımın nedeni */
    @Metin('Açıklama', { enFazla: 1000 }) aciklama?: string | null;
}
export class SertifikaDto {
    @Metin('Sertifika adı', { zorunlu: true }) name: string;
    @Metin('Veren kurum') provider?: string | null;
    @Tarih('Alındığı tarih') date?: string | null;
}
export class DeneyimDto {
    @Metin('Kurum adı', { zorunlu: true }) companyName: string;
    @Metin('Görev', { zorunlu: true }) position: string;
    @Metin('Birim') department?: string | null;
    @Tarih('Başlangıç tarihi', { zorunlu: true }) startDate: string;
    @Tarih('Bitiş tarihi') endDate?: string | null;
    @EvetHayir('Sürüyor') isCurrent?: boolean;
    @Metin('Açıklama', { enFazla: UZUN_METIN }) description?: string | null;
}
export class OgrenimDto {
    @Metin('Okul adı', { zorunlu: true }) schoolName: string;
    @Metin('Fakülte') faculty?: string | null;
    @Metin('Bölüm', { zorunlu: true }) department: string;
    @Secenek('Derece', DERECELER, { zorunlu: true }) degree: typeof DERECELER[number];
    @Sayi('Mezuniyet yılı', { enAz: 1950, enCok: 2100, tam: true }) graduationYear?: number | null;
}
/** Kişinin kurum içi görev değişikliği; yalnızca yönetici kaydeder. */
export class GorevDto {
    @Secenek('Tür', GOREV_TURLERI, { zorunlu: true }) type: typeof GOREV_TURLERI[number];
    @Metin('Ünvan', { zorunlu: true, enFazla: 150 }) title: string;
    @Metin('Birim') department?: string | null;
    @Metin('Önceki birim') previousDepartment?: string | null;
    @Tarih('Başlangıç tarihi', { zorunlu: true }) promotionDate: string;
    @Tarih('Bitiş tarihi') endDate?: string | null;
    @Metin('Not', { enFazla: 1000 }) notes?: string | null;
}
export class GerekceDto {
    @Metin('Gerekçe', { enFazla: 500 }) gerekce?: string;
}
export class OzgecmisDto {
    @Metin('Amaç', { zorunlu: true, enAz: 3, enFazla: 300 }) amac: string;
    @Secenek('Biçim', ['pdf', 'docx']) bicim?: 'pdf' | 'docx';
}
