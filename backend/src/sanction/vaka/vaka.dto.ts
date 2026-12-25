import { Transform } from 'class-transformer';
import { IsObject } from 'class-validator';
import { Kimlik, Metin, Metinler, Sayi, Secenek, Tarih } from '../../common/alanlar';
import { ISLEM_TIPLERI } from './masak-kodlari';
import { KARAR_ADI, VAKA_ISLEMLERI } from './vaka-akisi';

const zorunlu = true;
const KARARLAR = Object.keys(KARAR_ADI);

export class VakaListesiDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 200, tam: true }) pageSize?: number;
    @Secenek('Sıralama', ['no', 'konu', 'durum', 'created_at']) sortBy?: string;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    @Metin('Arama', { enFazla: 200 }) ara?: string;
    @Metin('Durum', { enFazla: 200 }) durum?: string;
    @Metin('Kaynak', { enFazla: 200 }) kaynak?: string;
    @Metin('Süre', { enFazla: 50 }) sure?: string;
    @Metin('Sorumlu', { enFazla: 2000 }) sorumlu?: string;
}

/** Şüpheli işlem kaydı elle açılırken ya da bir çalışan bildirirken yazılanlar */
export class SupheDto {
    @Metin('Kişi ya da kuruluş', { zorunlu, enAz: 3, enFazla: 200 }) konu: string;
    @Metin('Müşteri no', { enFazla: 60 }) musteriNo?: string | null;
    @Tarih('İşlem tarihi') islemTarihi?: string | null;
    @Sayi('Tutar') tutar?: number | null;
    @Metin('Şüphenin nedeni', { zorunlu, enAz: 20, enFazla: 4000 }) aciklama: string;
}

export class VakaBilgisiDto {
    @Metin('Kişi ya da kuruluş', { zorunlu, enAz: 3, enFazla: 200 }) konu: string;
    @Kimlik('Sorumlu') sorumluId?: string | null;
    @Tarih('Şüphenin oluştuğu gün') supheTarihi?: string | null;
    @Metinler('Şüpheli işlem tipleri', { enCok: 30, enFazla: 20 }) tipler?: string[];
}

export class OneriDto {
    @Secenek('Öneri', KARARLAR, { zorunlu }) oneri: string;
    @Tarih('Şüphenin oluştuğu gün', { zorunlu }) supheTarihi: string;
    @Metinler('Şüpheli işlem tipleri', { enCok: 30, enFazla: 20 }) tipler?: string[];
    @Metin('Gerekçe', { zorunlu, enAz: 20, enFazla: 10000 }) gerekce: string;
}

export class VakaKarariDto {
    @Secenek('Karar', KARARLAR, { zorunlu }) karar: string;
    @Metin('Gerekçe', { zorunlu, enAz: 20, enFazla: 10000 }) gerekce: string;
}

export class VakaIslemDto {
    @Secenek('İşlem', Object.keys(VAKA_ISLEMLERI), { zorunlu }) islem: string;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}

export class VakaNotuDto {
    @Metin('Not', { zorunlu, enAz: 3, enFazla: 10000 }) metin: string;
}

/** Alanlarını bildirim formunun tanımı denetler (dosyayiTemizle). */
export class DosyaDto {
    @Transform(({ obj }) => obj.dosya) @IsObject({ message: 'Bildirim dosyası okunamadı.' }) dosya: Record<string, unknown>;
    @Tarih('Son kayıt zamanı', { zorunlu }) surum: string;
}

export class BildirimDto {
    @Tarih('Bildirim tarihi', { zorunlu }) tarih: string;
    @Metin('MASAK kayıt numarası', { zorunlu, enFazla: 60 }) bildirimNo: string;
}
export class BildirimDuzeltmeDto extends BildirimDto {
    @Metin('Gerekçe', { zorunlu, enAz: 10, enFazla: 1000 }) gerekce: string;
}

export const gecerliTipler = (tipler?: string[]) => [...new Set((tipler ?? []).filter(t => ISLEM_TIPLERI.some(x => x.kod === t)))];
