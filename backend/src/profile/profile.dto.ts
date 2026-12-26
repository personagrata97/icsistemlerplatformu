import { EvetHayir, Metin, Metinler, Secenek } from '../common/alanlar';

/** Kişinin kendi değiştirebildiği bilgiler; ünvan, sicil ve birim personel kaydındadır. */
export class ProfilimDto {
    @Metin('Telefon numarası', { enFazla: 30 }) phoneNumber?: string;
    @Metin('Mesleki özet', { enFazla: 2000 }) summary?: string;
    @Metinler('Uzmanlık alanları') skills?: string[];
    @Metinler('Yabancı diller') languages?: string[];
    /** Yalnızca ay ve gün ("12-24"); boş gelirse silinir */
    @Metin('Doğum günü', { enFazla: 5 }) birthDay?: string;
    @EvetHayir('Kutlama görünürlüğü') celebrationsHidden?: boolean;
    @EvetHayir('E-posta bildirimi') epostaBildirimi?: boolean;
}
export class KutlamaDto {
    @Metin('Kutlama', { zorunlu: true, enFazla: 100 }) anahtar: string;
}

export class TebrikDto extends KutlamaDto {
    @Metin('Mesaj', { zorunlu: true, enFazla: 300 }) mesaj: string;
    @Secenek('Modül', ['audit', 'control', 'risk', 'sanction', 'ethics', 'portal', 'settings']) modul?: string;
}
