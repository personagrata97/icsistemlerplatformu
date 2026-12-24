import { Metin, Metinler } from '../common/alanlar';

/** Kişinin kendi değiştirebildiği bilgiler; ünvan, sicil ve birim personel kaydındadır. */
export class ProfilimDto {
    @Metin('Telefon numarası', { enFazla: 30 }) phoneNumber?: string;
    @Metin('Mesleki özet', { enFazla: 2000 }) summary?: string;
    @Metinler('Uzmanlık alanları') skills?: string[];
    @Metinler('Yabancı diller') languages?: string[];
}
