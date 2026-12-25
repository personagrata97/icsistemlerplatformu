import { plainToInstance, Transform } from 'class-transformer';
import { EvetHayir, Kimlik, Liste, Metin, Metinler, Sayi, Secenek } from '../../common/alanlar';
import { INCELEME_SONUCU, IncelemeSonucu, Kanaat, KANAATLER, Kapsam } from './orneklem-sonucu';
import { OrneklemeYontemi, YONTEMLER } from './yontemler';

const GUVEN = { zorunlu: true, enAz: 80, enCok: 99.9 };
const ORAN = { enAz: 0.1, enCok: 50 };

export class SecimKuraliDto {
    @Secenek('Kural türü', ['filter', 'sort'], { zorunlu: true }) type: 'filter' | 'sort';
    @Metin('Filtre sütunu', { zorunlu: true, enFazla: 500 }) column: string;
    @Secenek('Filtre işlemi', ['>', '<', '=', '!=', 'contains', 'between']) operator?: string;
    @Metin('Filtre değeri', { enFazla: 500 }) value?: string | null;
    @Metinler('Filtre değerleri', { enCok: 200, enFazla: 500 }) degerler?: string[];
    @Metin('En az', { enFazla: 50 }) enAz?: string | null;
    @Metin('En çok', { enFazla: 50 }) enCok?: string | null;
    @Secenek('Sıralama yönü', ['asc', 'desc']) direction?: 'asc' | 'desc';
}

/** Dosyayla birlikte gelen formda liste JSON metnidir. */
const formdanListe = () => Transform(({ obj }) => {
    if (typeof obj.rules !== 'string') return obj.rules && plainToInstance(SecimKuraliDto, obj.rules);
    try { return plainToInstance(SecimKuraliDto, JSON.parse(obj.rules)); } catch { return ''; }
});

/** Örneklemin seçileceği kayıtlar: yüklenen dosya ya da sistemdeki sözleşme, teslimat ve ödemeler */
export class EvrenDto {
    @Secenek('Kayıtların kaynağı', ['DOSYA', 'SISTEM'], { zorunlu: true }) kaynak: 'DOSYA' | 'SISTEM';
    @Liste('Filtreler', () => SecimKuraliDto, { enCok: 20 }) @formdanListe() rules?: SecimKuraliDto[];
    @Secenek('Kayıt türü', ['SOZLESME', 'TESLIMAT', 'ODEME']) sourceTable?: 'SOZLESME' | 'TESLIMAT' | 'ODEME';
    /** Sözleşmenin durumu ya da ödemenin türü */
    @Metin('Durum', { enFazla: 50 }) statusFilter?: string | null;
    @Kimlik('Mevzuat kuralı') ruleId?: string | null;
    @Secenek('Kural dönemi', ['AUTO', 'PRE_2025', 'POST_2025']) periodMode?: 'AUTO' | 'PRE_2025' | 'POST_2025';
    @Secenek('İncelenecek kayıtlar', ['TUMU', 'AYKIRI', 'AYKIRI_EKSIK']) kapsam?: Kapsam;
}

export class OrneklemDto extends EvrenDto {
    @Kimlik('Denetim', { zorunlu: true }) auditId: string;
    @Metin('Örneklem adı', { zorunlu: true, enFazla: 250 }) title: string;
    @Secenek('Örnekleme yöntemi', Object.keys(YONTEMLER), { zorunlu: true }) method: OrneklemeYontemi;
    @Sayi('Örneklem büyüklüğü', { zorunlu: true, tam: true, enAz: 1, enCok: 5000 }) sampleSize: number;
    @Sayi('Güven düzeyi', { ...GUVEN, zorunlu: false }) confidenceLevel?: number;
    @Sayi('Kabul sınırı', ORAN) errorRate?: number;
    @Sayi('Beklenen aykırılık', { enCok: 50 }) expectedErrorRate?: number;
    @Sayi('Kabul sınırı') tolereTutar?: number;
    @Sayi('Beklenen hata') beklenenTutar?: number;
    @Metin('Gruplama sütunu', { enFazla: 500 }) grupKolonu?: string | null;
    @Metin('Tutar sütunu', { enFazla: 500 }) tutarKolonu?: string | null;
    @Metin('Kontrol sıklığı', { enFazla: 50 }) siklik?: string | null;
}

export class BuyuklukDto {
    @EvetHayir('Tutara göre') parasal?: boolean;
    @Sayi('Güven düzeyi', GUVEN) guvenDuzeyi: number;
    @Sayi('Kayıt sayısı', { tam: true, enAz: 1 }) evren?: number;
    @Sayi('Kabul sınırı', ORAN) kabulSiniri?: number;
    @Sayi('Beklenen aykırılık', { enCok: 50 }) beklenen?: number;
    @Sayi('Toplam tutar') evrenTutari?: number;
    @Sayi('Kabul sınırı') tolereTutar?: number;
    @Sayi('Beklenen hata') beklenenTutar?: number;
    @Metin('Kontrol sıklığı', { enFazla: 50 }) siklik?: string | null;
}

export class KayitIncelemesiDto {
    @Sayi('Kayıt sırası', { zorunlu: true, tam: true, enAz: 1, enCok: 1000000 }) sira: number;
    /** Boş gelirse işaret kaldırılır */
    @Secenek('İnceleme sonucu', Object.keys(INCELEME_SONUCU)) sonuc?: IncelemeSonucu | null;
    @Metin('Açıklama', { enFazla: 2000 }) aciklama?: string | null;
    @Sayi('Hatalı tutar') hataliTutar?: number | null;
}
export class IncelemeDto {
    @Liste('Kayıtlar', () => KayitIncelemesiDto, { zorunlu: true, enCok: 5000 }) kayitlar: KayitIncelemesiDto[];
}

export class OrneklemSonucuDto {
    @Secenek('Kanaat', KANAATLER, { zorunlu: true }) kanaat: Kanaat;
    @Metin('Değerlendirme', { enFazla: 4000 }) degerlendirme?: string | null;
}
export class OrneklemIslemDto {
    @Secenek('İşlem', ['BULGU_OLUSTUR', 'YENIDEN_AC', 'SIL'], { zorunlu: true }) islem: 'BULGU_OLUSTUR' | 'YENIDEN_AC' | 'SIL';
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string | null;
}
export class OrneklemListesiDto {
    @Sayi('Sayfa', { tam: true, enAz: 1 }) page?: number;
    @Sayi('Sayfa boyu', { tam: true, enAz: 1, enCok: 1000 }) pageSize?: number;
    @Metin('Sıralama') sortBy?: string;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    @Kimlik('Denetim') auditId?: string | null;
    @Metin('Yöntem', { enFazla: 500 }) method?: string | null;
    @Metin('Durum', { enFazla: 500 }) status?: string | null;
    @Metin('Kanaat', { enFazla: 500 }) conclusions?: string | null;
    @Metin('Arama') search?: string | null;
}
