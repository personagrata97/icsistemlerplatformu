import { Metin, Secenek } from '../alanlar';

export const KANIT_TURLERI = ['Belge', 'Ekran Görüntüsü', 'Sistem Çıktısı', 'Mülakat Notu', 'Fotoğraf', 'Video'];

/** Kanıt dosyasıyla birlikte gelen bilgiler */
export class KanitBilgisiDto {
    @Metin('Kanıt adı', { enFazla: 200 }) ad?: string;
    @Metin('Açıklama', { enFazla: 2000 }) aciklama?: string;
    @Secenek('Kanıt türü', KANIT_TURLERI) kanitTuru?: string;
    @Metin('Elde edilme yöntemi') eldeEdilmeYontemi?: string;
    @Metin('Kaynağı') kaynagi?: string;
}

export class KanitGecersizDto {
    @Metin('Gerekçe', { zorunlu: true, enFazla: 2000 }) gerekce: string;
}
