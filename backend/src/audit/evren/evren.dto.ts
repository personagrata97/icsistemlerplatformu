import { EvetHayir, Kimlik, Kimlikler, Metin, Metinler, Sayi, Secenek, Tarih } from '../../common/alanlar';
import { KONTROL_TURLERI, SIKLIKLAR, UYGULAMA_BICIMLERI } from '../../control/kontrol';
import { DEGISIMLER, DUZEYLER, ETKINLIKLER, SEVIYELER } from './evren-hesabi';
import { EVREN_ISLEMLERI } from './evren-akisi';

export class BirimlerEkleDto {
    @Kimlikler('Birimler', { zorunlu: true, enCok: 200 }) birimler: string[];
}
export class KonuDto {
    @Metin('Denetim konusu', { zorunlu: true, enFazla: 200 }) name: string;
    @Metin('Açıklama', { enFazla: 2000 }) description?: string | null;
}
export class EvrenDuzenleDto {
    @Metin('Ad', { enFazla: 200 }) name?: string;
    @Kimlik('Organizasyondaki birim') orgUnitId?: string | null;
    @Metin('Bulgu kısaltması', { zorunlu: true, enFazla: 5 }) code: string;
    @Metin('Açıklama', { enFazla: 2000 }) description?: string | null;
    @Sayi('Denetim aralığı', { enAz: 1, enCok: 20, tam: true }) denetimAraligi?: number | null;
    @Sayi('Denetim süresi', { enAz: 1, enCok: 365, tam: true }) tahminiGun?: number | null;
    @Tarih('Son denetim') oncekiDenetim?: string | null;
    @EvetHayir('Zorunlu denetim', { zorunlu: true }) zorunluDenetim: boolean;
    @Metin('Dayanak', { enFazla: 300 }) zorunluDayanak?: string | null;
}
export class DegerlendirmeOnizlemeDto {
    @Secenek('Mali etki', DUZEYLER) maliEtki?: string | null;
    @Secenek('Suistimale açıklık', DUZEYLER) suistimal?: string | null;
    @Secenek('İşlem hacmi', DUZEYLER) islemHacmi?: string | null;
    @Secenek('İşin zorluğu', DUZEYLER) karmasiklik?: string | null;
    @Secenek('İş durursa etkisi', DUZEYLER) kritiklik?: string | null;
    @Secenek('Kontrol etkinliği', ETKINLIKLER) kontrolEtkinligi?: string | null;
    @Sayi('Çalışan sayısı', { enCok: 100000, tam: true }) calisanSayisi?: number | null;
    @Metinler('Değişenler', { enCok: DEGISIMLER.length, enFazla: 20 }) degisim?: string[];
}
export class DegerlendirmeDto {
    @Secenek('Mali etki', DUZEYLER, { zorunlu: true }) maliEtki: string;
    @Secenek('Suistimale açıklık', DUZEYLER, { zorunlu: true }) suistimal: string;
    @Secenek('İşlem hacmi', DUZEYLER, { zorunlu: true }) islemHacmi: string;
    @Secenek('İşin zorluğu', DUZEYLER, { zorunlu: true }) karmasiklik: string;
    @Secenek('İş durursa etkisi', DUZEYLER, { zorunlu: true }) kritiklik: string;
    @Secenek('Kontrol etkinliği', ETKINLIKLER, { zorunlu: true }) kontrolEtkinligi: string;
    @Sayi('Çalışan sayısı', { enCok: 100000, tam: true }) calisanSayisi?: number | null;
    @Metinler('Değişenler', { enCok: DEGISIMLER.length, enFazla: 20 }) degisim?: string[];
    @Metin('Değerlendirme notu', { enFazla: 4000 }) degerlendirmeNotu?: string | null;
    @Secenek('Risk seviyesi', SEVIYELER) elleSeviye?: string | null;
    @Metin('Gerekçe', { enFazla: 1000 }) elleGerekce?: string | null;
}
export class EvrenIslemDto {
    @Secenek('İşlem', Object.keys(EVREN_ISLEMLERI), { zorunlu: true }) islem: string;
    @Metin('Gerekçe', { enFazla: 1000 }) not?: string;
}

export class SurecDto {
    @Metin('Sürecin adı', { zorunlu: true, enFazla: 200 }) name: string;
    @Metin('Açıklama', { enFazla: 2000 }) description?: string | null;
    @Metin('Süreç sahibi', { enFazla: 200 }) owner?: string | null;
}
export class SurecRiskiDto {
    @Metin('Riskin adı', { zorunlu: true, enFazla: 300 }) name: string;
    @Metin('Açıklama', { enFazla: 2000 }) description?: string | null;
    @Sayi('Olasılık', { enAz: 1, enCok: 5, tam: true }) olasilik?: number | null;
    @Sayi('Etki', { enAz: 1, enCok: 5, tam: true }) etki?: number | null;
}
export class SurecKontroluDto {
    @Metin('Kontrolün adı', { zorunlu: true, enFazla: 250 }) name: string;
    @Metin('Açıklama', { enFazla: 4000 }) description?: string | null;
    @Metin('Sorumlu', { enFazla: 200 }) owner?: string | null;
    @Secenek('Tür', KONTROL_TURLERI) type?: string | null;
    @Secenek('Sıklık', SIKLIKLAR) frequency?: string | null;
    @Secenek('Uygulama biçimi', UYGULAMA_BICIMLERI) method?: string | null;
    /** Seçilirse öteki bilgiler İç Kontrol envanterinden okunur */
    @Kimlik('İç Kontrol envanterindeki kontrol') controlItemId?: string | null;
}
export const KAYNAKLAR = ['ENVANTER', 'HAZIR'] as const;
export class KontrolleriAlDto {
    @Secenek('Kaynak', KAYNAKLAR, { zorunlu: true }) kaynak: typeof KAYNAKLAR[number];
    /** Envanterden alınanın kimliği, hazır kontrolün kodu */
    @Metinler('Kontroller', { zorunlu: true, enCok: 200, enFazla: 40 }) secilenler: string[];
}
