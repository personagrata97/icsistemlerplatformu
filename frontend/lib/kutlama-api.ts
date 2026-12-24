import { cagir } from './cagir';

export type KutlamaTuru = 'DOGUM_GUNU' | 'KIDEM' | 'TERFI';
export interface Kutlama { anahtar: string; tur: KutlamaTuru; gun: string; yil?: number; unvan?: string }
export interface EkipKutlamasi extends Kutlama { cumle: string; kisi: { id: string; displayName: string; photoUrl: string | null }; tebrikEdildi: boolean }

export const kutlamaApi = {
    oku: () => cagir<{ benim: Kutlama[]; ekip: EkipKutlamasi[] }>('profile/me/kutlamalar', 'Kutlamalar okunamadı.'),
    goruldu: (anahtar: string) => cagir('profile/me/kutlamalar/goruldu', 'İşlem kaydedilemedi.', 'POST', { anahtar }),
    tebrikEt: (anahtar: string, mesaj: string, modul: string) => cagir('profile/me/kutlamalar/tebrik', 'Tebriğiniz iletilemedi.', 'POST', { anahtar, mesaj, modul }),
};
