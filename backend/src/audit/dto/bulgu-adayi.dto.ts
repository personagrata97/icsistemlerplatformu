import { Kimlik, Metin, Sayi, Secenek } from '../../common/alanlar';
import { ADAY_KAYNAGI } from '../bulgu-adayi/bulgu-adayi';

export class AdayListesiDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 200, tam: true }) pageSize?: number;
    @Secenek('Sıralama', ['tarih', 'risk', 'birim', 'durum', 'baslik']) sortBy?: string;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    /** Virgülle ayrılmış değerler */
    @Metin('Kaynak', { enFazla: 100 }) kaynak?: string;
    @Metin('Durum', { enFazla: 100 }) durum?: string;
    @Metin('Arama', { enFazla: 200 }) ara?: string;
}

class AdayDto {
    @Secenek('Kaynak', Object.values(ADAY_KAYNAGI), { zorunlu: true }) kaynakTuru: string;
    @Kimlik('Kayıt', { zorunlu: true }) kaynakId: string;
}

export class AdaydanBulguDto extends AdayDto {
    @Kimlik('Denetim', { zorunlu: true }) denetimId: string;
    @Secenek('Risk seviyesi', ['Kritik', 'Yüksek', 'Orta', 'Düşük'], { zorunlu: true }) risk: string;
}

export class AdayGerekGorulmediDto extends AdayDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 20, enFazla: 2000 }) gerekce: string;
}
