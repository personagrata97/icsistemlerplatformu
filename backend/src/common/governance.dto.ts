import { Sayi, Secenek } from './alanlar';
import { YAZI_TIPLERI, type YaziTipi } from './belge/yazi-tipleri';

export class OrnekBelgeDto {
    @Secenek('Yazı tipi', Object.keys(YAZI_TIPLERI), { zorunlu: true }) fontFamily: YaziTipi;
    @Sayi('Metin boyutu', { zorunlu: true, enAz: 8, enCok: 14 }) bodyFontSizePt: number;
    @Secenek('Paragraf hizası', ['justify', 'left'], { zorunlu: true }) textAlign: 'justify' | 'left';
}
