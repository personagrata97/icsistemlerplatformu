import { EvetHayir, Kimlik, Kismi, Liste, Metin, Metinler, Sayi, Secenek, Tarih, UZUN_METIN } from '../common/alanlar';
import { DEGERLENDIRME_ISLEMLERI } from './degerlendirme-akisi';
import { EKSIKLIK_ISLEMLERI } from './eksiklik-akisi';
import { BILESENLER, KONTROL_TURLERI, RISKLER, SIKLIKLAR, SONUC_ADI, TEST_TURU_ADI, TEST_YONTEMLERI, UYGULAMA_BICIMLERI } from './kontrol';
import { KONTROL_ISLEMLERI } from './kontrol-akisi';
import { TEST_ISLEMLERI } from './test-akisi';

class SayfaDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 200, tam: true }) pageSize?: number;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    @Metin('Arama', { enFazla: 200 }) ara?: string;
}

// ---------------------------------------------------------------- Kontrol
export class KontrolListesiDto extends SayfaDto {
    @Secenek('Sıralama', ['code', 'title', 'department', 'sonrakiTest', 'status']) sortBy?: string;
    @Metin('Durum', { enFazla: 100 }) durum?: string;
    @Metin('Birim', { enFazla: 4000 }) birim?: string;
    @Metin('Test durumu', { enFazla: 100 }) test?: string;
    @Metin('Tür', { enFazla: 100 }) tur?: string;
}
export class KontrolDto {
    @Metin('Kontrolün adı', { zorunlu: true, enFazla: 250 }) title: string;
    @Metin('Açıklama', { enFazla: 4000 }) description?: string | null;
    @Metin('Süreç', { zorunlu: true, enFazla: 200 }) processName: string;
    @Metin('Karşıladığı risk', { zorunlu: true, enFazla: 300 }) riskTitle: string;
    @Metin('Dayanak', { enFazla: 500 }) dayanak?: string | null;
    @Metin('Birim', { zorunlu: true, enFazla: 200 }) department: string;
    @Kimlik('Kontrol sorumlusu') ownerId?: string | null;
    @Secenek('Tür', KONTROL_TURLERI, { zorunlu: true }) type: string;
    @Secenek('Uygulama biçimi', UYGULAMA_BICIMLERI, { zorunlu: true }) method: string;
    @Secenek('Sıklık', SIKLIKLAR, { zorunlu: true }) frequency: string;
    @Secenek('İç kontrol bileşeni', BILESENLER, { zorunlu: true }) component: string;
    @EvetHayir('Anahtar kontrol') keyControl?: boolean;
    @Sayi('Olasılık', { enAz: 1, enCok: 5, tam: true }) likelihood?: number | null;
    @Sayi('Etki', { enAz: 1, enCok: 5, tam: true }) impact?: number | null;
    @Sayi('Test aralığı', { zorunlu: true, enAz: 1, enCok: 60, tam: true }) testAraligi: number;
}
export class KontrolGuncelleDto extends Kismi(KontrolDto) { }
export class KontrolIslemDto {
    @Secenek('İşlem', Object.keys(KONTROL_ISLEMLERI), { zorunlu: true }) islem: string;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}
class KutuphaneSecimi {
    @Metin('Kontrol', { zorunlu: true, enFazla: 20 }) kod: string;
    @Metin('Birim', { zorunlu: true, enFazla: 200 }) birim: string;
}
export class KutuphaneDto {
    @Liste('Kontroller', () => KutuphaneSecimi, { zorunlu: true, enCok: 100 }) kontroller: KutuphaneSecimi[];
}

// ---------------------------------------------------------------- Test
export class TestListesiDto extends SayfaDto {
    @Secenek('Sıralama', ['testDate', 'status', 'result']) sortBy?: string;
    @Metin('Durum', { enFazla: 100 }) durum?: string;
    @Metin('Sonuç', { enFazla: 100 }) sonuc?: string;
    @Metin('Birim', { enFazla: 4000 }) birim?: string;
    @Kimlik('Kontrol') kontrolId?: string;
}
export class TestDto {
    @Tarih('Dönemin başlangıcı', { zorunlu: true }) donemBas: string;
    @Tarih('Dönemin bitişi', { zorunlu: true }) donemSon: string;
    @Tarih('Test tarihi', { zorunlu: true }) testDate: string;
    @Secenek('Test türü', Object.keys(TEST_TURU_ADI), { zorunlu: true }) testType: string;
    @Secenek('Test yöntemi', TEST_YONTEMLERI, { zorunlu: true }) testMethod: string;
    @Sayi('İşlem sayısı', { enAz: 0, enCok: 1e9, tam: true }) populationSize?: number | null;
    @Sayi('İncelenen örnek', { enAz: 0, enCok: 1e6, tam: true }) sampleSize?: number | null;
    @Sayi('Sapma', { enAz: 0, enCok: 1e6, tam: true }) deviationCount?: number;
    @Secenek('Sonuç', Object.keys(SONUC_ADI)) result?: string | null;
    @Metin('Yapılan çalışma', { enFazla: UZUN_METIN }) description?: string | null;
}
export class YeniTestDto extends TestDto {
    @Kimlik('Kontrol', { zorunlu: true }) controlId: string;
}
export class TestIslemDto {
    @Secenek('İşlem', Object.keys(TEST_ISLEMLERI), { zorunlu: true }) islem: string;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}

// ---------------------------------------------------------------- Eksiklik
export class EksiklikListesiDto extends SayfaDto {
    @Secenek('Sıralama', ['code', 'severity', 'responsibleUnit', 'status', 'created_at']) sortBy?: string;
    @Metin('Durum', { enFazla: 200 }) durum?: string;
    @Metin('Risk seviyesi', { enFazla: 100 }) risk?: string;
    @Metin('Birim', { enFazla: 4000 }) birim?: string;
    @Metin('Gecikme', { enFazla: 100 }) gecikme?: string;
}
export class EksiklikDto {
    @Metin('Başlık', { zorunlu: true, enFazla: 250 }) title: string;
    @Metin('Tespit', { zorunlu: true, enFazla: UZUN_METIN }) description: string;
    @Secenek('Risk seviyesi', RISKLER, { zorunlu: true }) severity: string;
    @Metin('Kök neden', { enFazla: UZUN_METIN }) rootCause?: string | null;
    @Metin('Öneri', { enFazla: UZUN_METIN }) recommendation?: string | null;
}
export class YeniEksiklikDto extends EksiklikDto {
    @Kimlik('Kontrol', { zorunlu: true }) controlId: string;
    @Kimlik('Kontrol testi') testId?: string | null;
    @Kimlik('Öz değerlendirme') assessmentItemId?: string | null;
}
export class EksiklikIslemDto {
    @Secenek('İşlem', Object.keys(EKSIKLIK_ISLEMLERI), { zorunlu: true }) islem: string;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}
export class EksiklikGonderDto {
    @Metin('Birim', { zorunlu: true, enFazla: 200 }) birim: string;
    @Kimlik('Sorumlu kişi') kisiId?: string | null;
    @Tarih('Son yanıt tarihi', { zorunlu: true }) sonYanit: string;
}
export class UstYonetimKarariDto {
    @Secenek('Karar', ['AKSIYON', 'RISK_KABUL'], { zorunlu: true }) karar: 'AKSIYON' | 'RISK_KABUL';
    @Metin('Kararı veren', { zorunlu: true, enFazla: 200 }) makam: string;
    @Tarih('Karar tarihi', { zorunlu: true }) tarih: string;
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 4000 }) gerekce: string;
}
export class SureDto {
    @Tarih('Son yanıt tarihi', { zorunlu: true }) tarih: string;
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 2000 }) gerekce: string;
}
export class KontrolAksiyonuDto {
    @Metin('Aksiyon açıklaması', { zorunlu: true, enFazla: 2000 }) tanim: string;
    @Tarih('Termin tarihi', { zorunlu: true }) termin: string;
    @Metin('Aksiyonun sorumlusu', { zorunlu: true, enFazla: 200 }) sorumlu: string;
}

// ---------------------------------------------------------------- Öz değerlendirme
export class DegerlendirmeListesiDto extends SayfaDto {
    @Secenek('Sıralama', ['donem', 'department', 'sonTarih', 'status', 'created_at']) sortBy?: string;
    @Metin('Durum', { enFazla: 100 }) durum?: string;
    @Metin('Dönem', { enFazla: 2000 }) donem?: string;
    @EvetHayir('Süresi geçen') geciken?: boolean;
}
export class DegerlendirmeBaslatDto {
    @Metin('Dönem', { zorunlu: true, enFazla: 60 }) donem: string;
    @Metinler('Birimler', { zorunlu: true, enCok: 500, enFazla: 200 }) birimler: string[];
    @Tarih('Son yanıt tarihi', { zorunlu: true }) sonTarih: string;
}
export class DegerlendirmeIslemDto {
    @Secenek('İşlem', Object.keys(DEGERLENDIRME_ISLEMLERI), { zorunlu: true }) islem: string;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}
class DegerlendirmeSatiri {
    @Kimlik('Kontrol', { zorunlu: true }) id: string;
    @Secenek('Değerlendirme', Object.keys(SONUC_ADI)) rating?: string | null;
    @Metin('Açıklama', { enFazla: 4000 }) justification?: string | null;
    @Sayi('Olasılık', { enAz: 1, enCok: 5, tam: true }) likelihood?: number | null;
    @Sayi('Etki', { enAz: 1, enCok: 5, tam: true }) impact?: number | null;
}
export class DegerlendirmeYanitiDto {
    @Liste('Kontroller', () => DegerlendirmeSatiri, { zorunlu: true, enCok: 1000 }) satirlar: DegerlendirmeSatiri[];
    /** Verilmezse taslak olarak kaydedilir */
    @EvetHayir('Gönder') gonder?: boolean;
}
