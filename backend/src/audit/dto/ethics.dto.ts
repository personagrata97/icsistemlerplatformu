import { Eposta, EvetHayir, Kimlik, Kimlikler, Metin, Sayi, Secenek, Tarih, UZUN_METIN } from '../../common/alanlar';
import { Listeden } from '../../common/listeler/listeden';
import { ETIK_ISLEMLERI, ETIK_SONUCLARI, INCELENMEME_NEDENLERI, ONCELIKLER } from '../etik-akisi';

const zorunlu = true;
const Konu = () => Listeden('Bildirimin konusunu', 'ETIK_KONU', { zorunlu, yeni: true });

/** Etik Hat sayfasından yapılan bildirim */
export class EtikBildirimDto {
    @Konu() type: string;
    @Metin('Açıklama', { zorunlu, enAz: 20, enFazla: 20000 }) description: string;
    @EvetHayir('Anonim bildirim') anonymous?: boolean;
    @Metin('Ad soyad', { enFazla: 200 }) name?: string;
    @Eposta('E-posta') email?: string | null;
    @Metin('Telefon', { enFazla: 50 }) phone?: string;
}

/** Etik Hat dışından gelip kurumun elle kaydettiği bildirimlerin geliş yolu */
export const ELLE_KAYIT_KAYNAKLARI = ['E-posta', 'Telefon', 'Yüz Yüze', 'Dilekçe'];
/** Dosyalarla birlikte form verisi olarak gelir. */
export class ElleEtikBildirimDto extends EtikBildirimDto {
    @Secenek('Geliş yolu', ELLE_KAYIT_KAYNAKLARI, { zorunlu }) source: string;
    @Tarih('Geliş tarihi', { zorunlu }) gelisTarihi: string;
    @Metin('Bildirimde adı geçenler', { enFazla: 1000 }) adiGecenler?: string;
    @EvetHayir('Takip kodunun gönderilmesi') koduGonder?: boolean;
}

export class EtikListesiDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 1000, tam: true }) pageSize?: number;
    @Secenek('Sıralama', ['recordNo', 'type', 'priority', 'status', 'source', 'slaDeadline', 'created_at']) sortBy?: string;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    @Metin('Arama', { enFazla: 200 }) ara?: string;
    @Metin('Durum', { enFazla: 200 }) durum?: string;
    @Metin('Öncelik', { enFazla: 100 }) oncelik?: string;
    @Metin('Konu', { enFazla: 2000 }) konu?: string;
    @Metin('Geliş yolu', { enFazla: 200 }) kaynak?: string;
    @Metin('Süre', { enFazla: 50 }) sure?: string;
    @Metin('İnceleyen', { enFazla: 2000 }) inceleyen?: string;
}

export class EtikIslemDto {
    @Secenek('İşlem', Object.keys(ETIK_ISLEMLERI), { zorunlu }) islem: string;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}

export class EtikAtamaDto {
    @Kimlik('İnceleyecek kişi', { zorunlu }) kisiId: string;
    /** Öncelik ilk atamada, gerekçe inceleyen değiştirilirken zorunludur. */
    @Secenek('Öncelik', ONCELIKLER) oncelik?: string | null;
    @Metin('Gerekçe', { enFazla: 4000 }) gerekce?: string;
}

export class EtikBeyanDto {
    @EvetHayir('Çıkar çatışması beyanı', { zorunlu }) catisma: boolean;
    @Metin('Açıklama', { enFazla: 4000 }) aciklama?: string;
}

export class EtikSonucuDto {
    @Secenek('İnceleme sonucu', ETIK_SONUCLARI, { zorunlu }) sonuc: string;
    @Metin('İnceleme özeti', { zorunlu, enAz: 50, enFazla: UZUN_METIN }) ozet: string;
    @Listeden('Disiplin önerisi', 'DISIPLIN_ONERISI', { yeni: true }) disiplin?: string | null;
    @Metin('Disiplin açıklaması', { enFazla: 4000 }) disiplinAciklamasi?: string;
    @Kimlikler('Bağlı denetimler', { enCok: 20 }) denetimler?: string[];
    @Kimlik('Bağlı bulgu') bulguId?: string | null;
}

export class IncelemedenKapatDto {
    @Secenek('Kapatma nedeni', INCELENMEME_NEDENLERI, { zorunlu }) neden: string;
    @Metin('Açıklama', { zorunlu, enAz: 20, enFazla: 4000 }) aciklama: string;
}

export class EtikKapatmaDto {
    @Metin('Bildirim sahibine yanıt', { enFazla: 2000 }) yanit?: string;
}

export class EtikBilgisiDto {
    @Konu() konu: string;
    @Secenek('Öncelik', ONCELIKLER, { zorunlu }) oncelik: string;
    @Metin('Bildirimde adı geçenler', { enFazla: 1000 }) adiGecenler?: string;
    /** Öncelik değişiyorsa zorunludur. */
    @Metin('Gerekçe', { enFazla: 4000 }) gerekce?: string;
}

export class EtikGizlemeDto {
    @Kimlikler('Kişiler', { enCok: 200 }) kisiler?: string[];
    @Metin('Gerekçe', { zorunlu, enAz: 10, enFazla: 4000 }) gerekce: string;
}

export class EtikMetniDto {
    @Metin('Metin', { zorunlu, enAz: 2, enFazla: UZUN_METIN }) metin: string;
}
/** Bildirim sahibine giden ve ondan gelen mesaj */
export class EtikMesajiDto {
    @Metin('Mesaj', { zorunlu, enAz: 2, enFazla: 2000 }) metin: string;
}
