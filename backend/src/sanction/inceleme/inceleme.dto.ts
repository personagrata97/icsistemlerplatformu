import { Kimlik, Liste, Metin, Nesne, Sayi, Secenek, Tarih } from '../../common/alanlar';
import { BILGI, IncelemeIslemi, KAYNAK, KAYNAK_SONUCU, NEDEN, SONUC } from './inceleme-akisi';

const zorunlu = true;
/** Sistemin kendi açtığı incelemelerin nedeni elle seçilmez. */
const ELLE_SECILEN = Object.keys(NEDEN).filter(n => n !== 'DONEMLIK');

export class IncelemeAcDto {
    @Metin('Müşteri no', { zorunlu, enFazla: 60 }) musteriNo: string;
    @Secenek('Neden', ELLE_SECILEN, { zorunlu }) neden: string;
    @Metin('Açıklama', { zorunlu, enAz: 10, enFazla: 4000 }) aciklama: string;
}

class BilgilerDto {
    @Metin(BILGI.amac, { enFazla: 1000 }) amac?: string;
    @Metin(BILGI.faaliyet, { enFazla: 1000 }) faaliyet?: string;
    @Metin(BILGI.fonKaynagi, { enFazla: 2000 }) fonKaynagi?: string;
}
class KaynakDto {
    @Secenek('Kaynak', Object.keys(KAYNAK), { zorunlu }) kod: string;
    @Secenek('Sonuç', Object.keys(KAYNAK_SONUCU)) sonuc?: string | null;
    @Metin('Kaynak notu', { enFazla: 2000 }) not?: string;
}
export class IncelemeDto {
    @Secenek('Neden', Object.keys(NEDEN), { zorunlu }) neden: string;
    @Kimlik('Sorumlu') sorumluId?: string | null;
    @Nesne('Bilgiler', () => BilgilerDto, { zorunlu }) bilgiler: BilgilerDto;
    @Liste('Kaynaklar', () => KaynakDto, { zorunlu, enCok: 20 }) kaynaklar: KaynakDto[];
    @Tarih('Sürüm', { zorunlu }) surum: string;
}

export class IncelemeSonucuDto {
    @Secenek('Sonuç', Object.keys(SONUC), { zorunlu }) sonuc: string;
    @Tarih('Yeniden inceleme günü') sonrakiTarih?: string | null;
    @Metin('Gerekçe', { zorunlu, enAz: 20, enFazla: 4000 }) gerekce: string;
}

export class IncelemeIslemDto {
    @Secenek('İşlem', ['GERI_CEK', 'IADE_ET', 'ONAYLA', 'YENIDEN_AC'], { zorunlu }) islem: IncelemeIslemi;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
}

class ListeSorgusu {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 200, tam: true }) pageSize?: number;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    @Metin('Arama', { enFazla: 200 }) ara?: string;
}
export class IncelemeListesiDto extends ListeSorgusu {
    @Secenek('Sıralama', ['no', 'neden', 'durum', 'created_at', 'sonrakiTarih']) sortBy?: string;
    @Metin('Durum', { enFazla: 200 }) durum?: string;
    @Metin('Neden', { enFazla: 200 }) neden?: string;
    @Metin('Sonuç', { enFazla: 200 }) sonuc?: string;
    @Metin('Sorumlu', { enFazla: 2000 }) sorumlu?: string;
}
export class MusteriRiskiListesiDto extends ListeSorgusu {
    @Secenek('Sıralama', ['puan', 'hesapTarihi']) sortBy?: string;
    @Metin('Seviye', { enFazla: 50 }) seviye?: string;
}
