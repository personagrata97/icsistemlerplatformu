import { Kimlik, Metin, Sayi, Secenek, Tarih } from '../common/alanlar';
import { UYARI_ISLEMLERI } from './uyari-akisi';

export class UyariListesiDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 200, tam: true }) pageSize?: number;
    @Secenek('Sıralama', ['tarih', 'risk_seviyesi', 'durum', 'birimId']) sortBy?: string;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    /** Virgülle ayrılmış durumlar */
    @Metin('Durum', { enFazla: 200 }) durum?: string;
    @Metin('Risk seviyesi', { enFazla: 50 }) seviye?: string;
    @Metin('Arama', { enFazla: 200 }) ara?: string;
}

export class UyariIslemDto {
    @Secenek('İşlem', Object.keys(UYARI_ISLEMLERI), { zorunlu: true }) islem: string;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}

export class UyariAtaDto {
    @Metin('Birim', { zorunlu: true, enFazla: 200 }) birim: string;
    @Kimlik('Sorumlu kişi') atananId?: string | null;
}

export class RiskAksiyonuDto {
    @Metin('Aksiyon açıklaması', { zorunlu: true, enFazla: 2000 }) tanim: string;
    @Tarih('Termin tarihi', { zorunlu: true }) termin: string;
    @Metin('Aksiyonun sorumlusu', { zorunlu: true, enFazla: 200 }) sorumlu: string;
}
