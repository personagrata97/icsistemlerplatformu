import { Kimlik, Kismi, Liste, Metin, Sayi, Secenek, UZUN_METIN } from '../../common/alanlar';
import { ADIM_ISLEMLERI, AdimIslemi, ETKINLIK, PROGRAM_ISLEMLERI, ProgramIslemi, TEST_SONUCU } from '../program/program-akisi';

export class ProgramDto {
    @Metin('Program başlığı', { zorunlu: true })
    baslik: string;

    @Metin('Açıklama', { enFazla: UZUN_METIN })
    aciklama?: string | null;

    @Kimlik('Sorumlu')
    sorumluId?: string | null;

    @Sayi('Planlanan gün', { tam: true, enCok: 1000 })
    planlananGun?: number | null;
}
export class ProgramGuncelleDto extends Kismi(ProgramDto) { }

export class ProgramIslemDto {
    @Secenek('İşlem', Object.keys(PROGRAM_ISLEMLERI), { zorunlu: true })
    islem: ProgramIslemi;

    @Metin('Gerekçe', { enFazla: 4000 })
    not?: string;
}

export class AdimDto {
    /** Kontrol seçilmişse boş bırakılabilir; kontrolün adı kullanılır */
    @Metin('Test adımı', { enFazla: 500 })
    title?: string;

    @Metin('Yapılacak çalışma', { enFazla: UZUN_METIN })
    procedure?: string | null;

    @Metin('Beklenen kanıt', { enFazla: 1000 })
    expectedEvidence?: string | null;

    @Kimlik('Sorumlu')
    assigneeId?: string | null;

    @Kimlik('Kontrol')
    controlId?: string | null;
}
export class AdimlarEkleDto {
    @Liste('Test adımı', () => AdimDto, { zorunlu: true, enCok: 200 })
    adimlar: AdimDto[];
}
export class AdimGuncelleDto extends Kismi(AdimDto) { }

export class AdimSonucuDto {
    @Secenek('Tasarım etkinliği', Object.values(ETKINLIK))
    designEffectiveness?: string | null;

    @Secenek('İşleyiş etkinliği', Object.values(ETKINLIK))
    operatingEffectiveness?: string | null;

    @Secenek('Test sonucu', Object.values(TEST_SONUCU))
    testResult?: string | null;

    @Metin('Yapılan çalışma ve sonuç', { enFazla: UZUN_METIN })
    conclusion?: string | null;

    @Kimlik('Örneklem')
    sampleId?: string | null;

    @Sayi('Örneklem büyüklüğü', { tam: true, enCok: 100_000_000 })
    sampleSize?: number | null;
}

export class AdimIslemDto {
    @Secenek('İşlem', Object.keys(ADIM_ISLEMLERI), { zorunlu: true })
    islem: AdimIslemi;

    @Metin('Gerekçe', { enFazla: 4000 })
    not?: string;
}
