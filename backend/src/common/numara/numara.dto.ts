import { Metin, Sayi, Secenek } from '../alanlar';
import { BICIMLER, type Bicim } from './numara';

export class NumaraDuzeniDto {
    @Metin('Kısaltma', { zorunlu: true, enFazla: 5 }) onek: string;
    @Secenek('Biçim', [...BICIMLER], { zorunlu: true }) bicim: Bicim;
    @Sayi('Sıra hanesi', { zorunlu: true, tam: true, enAz: 2, enCok: 6 }) hane: number;
}
