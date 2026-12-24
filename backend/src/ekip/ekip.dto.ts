import { applyDecorators } from '@nestjs/common';
import { Matches } from 'class-validator';
import { Eposta, EvetHayir, Liste, Metin, Metinler, Sayi, Tarih } from '../common/alanlar';

const KullaniciAdi = () => applyDecorators(
    Metin('Kullanıcı adı', { zorunlu: true, enAz: 3, enFazla: 60 }),
    Matches(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, { message: 'Kullanıcı adında yalnızca harf (Türkçe karakter olmadan), rakam, nokta, tire ve alt çizgi kullanılabilir.' }),
);

export class EkipUyesiDto {
    @Metin('Ad soyad', { zorunlu: true, enAz: 3, enFazla: 150 }) displayName: string;
    @Metin('Ünvan', { enFazla: 150 }) title?: string;
    @Metin('Sicil no', { enFazla: 40 }) registerNumber?: string;
    @Eposta('E-posta') email?: string;
    @Metin('Telefon', { enFazla: 30 }) phoneNumber?: string;
    @Tarih('İşe başlama tarihi') jobStartDate?: string;
    @Metinler('Sertifikalar', { enCok: 30, enFazla: 100 }) certifications?: string[];
}
export class YeniEkipUyesiDto extends EkipUyesiDto {
    /** Kişinin bilgisayarını açarken kullandığı ad; oturum bu adla açılır, bu yüzden sistem tahmin etmez. */
    @KullaniciAdi() username: string;
}
export class EkipDurumuDto {
    @EvetHayir('Durum', { zorunlu: true }) aktif: boolean;
}

export class EkipTakvimiDto {
    @Sayi('Yıl', { zorunlu: true, enAz: 2000, enCok: 2100, tam: true }) yil: number;
    @Sayi('Ay', { zorunlu: true, enAz: 1, enCok: 12, tam: true }) ay: number;
}

/** Personelin değerlendirildiği yetkinlik alanları */
export const YETKINLIKLER = {
    AUDIT: [
        { alan: 'RISK_KONTROL', ad: 'Risk ve İç Kontrol', aciklama: 'Süreç analizi, risk değerlendirmesi, iç kontrolün ve suistimal riskinin incelenmesi' },
        { alan: 'BILGI_SISTEMLERI', ad: 'Bilgi Sistemleri', aciklama: 'Genel ve uygulama kontrolleri, bilgi güvenliği ve siber güvenlik denetimi' },
        { alan: 'FINANSAL_UYUM', ad: 'Finansal ve Uyum', aciklama: 'Finansal tablo analizi, tasarruf finansman süreçleri ve mevzuata uyum denetimi' },
        { alan: 'VERI_ANALIZI', ad: 'Veri Analizi', aciklama: 'Veri sorgulama, bilgisayar destekli denetim teknikleri ve sonuçların sunumu' },
        { alan: 'RAPORLAMA', ad: 'Raporlama', aciklama: 'Bulgu ve rapor yazımı, denetlenen birimle ve üst yönetimle iletişim' },
    ],
    CONTROL: [
        { alan: 'KONTROL_CERCEVESI', ad: 'İç Kontrol Çerçevesi', aciklama: 'Kontrol ortamı, risk değerlendirmesi, kontrol faaliyetleri, bilgi ve iletişim, izleme' },
        { alan: 'RISK_KONTROL', ad: 'Risk ve Kontrol', aciklama: 'Süreçteki riski belirleme, kontrol tasarlama ve etkinliğini değerlendirme' },
        { alan: 'KONTROL_TESTI', ad: 'Kontrol Testi', aciklama: 'Tasarım ve işleyiş testleri, süreci adım adım izleme, örneklem belirleme' },
        { alan: 'VERI_ANALIZI', ad: 'Veri Analizi', aciklama: 'Veri sorgulama, analiz araçları ve tekrarlayan işlerin otomatikleştirilmesi' },
        { alan: 'RAPORLAMA', ad: 'Raporlama', aciklama: 'Dönem raporları, mevzuat bilgisi ve üst yönetime sunum' },
    ],
};
export type YetkinlikModulu = keyof typeof YETKINLIKLER;

export class YetkinlikPuaniDto {
    @Metin('Yetkinlik', { zorunlu: true, enFazla: 40 }) alan: string;
    @Sayi('Puan', { zorunlu: true, enAz: 0, enCok: 4, tam: true }) puan: number;
}
export class YetkinlikDegerlendirmesiDto {
    @Liste('Puanlar', () => YetkinlikPuaniDto, { zorunlu: true }) puanlar: YetkinlikPuaniDto[];
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
}
