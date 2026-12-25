import type { AksiyonKaydi, AksiyonKurallari } from '@/components/shared/aksiyon/AksiyonPenceresi';
import { kontrolApi } from './control-api';
import { EKSIKLIK_BITTI } from './kontrol';

/** Belgeyi birim, Birim Portalı'ndan ekler. */
export const KONTROL_AKSIYON_KURALLARI: AksiyonKurallari = {
    kararYetkisi: 'CONTROL:DEFICIENCY_DECIDE',
    kararVer: kontrolApi.aksiyonKarari,
    duzelt: kontrolApi.aksiyonDuzelt,
    yenidenAcma: 'Aksiyon yeniden açılır ve birime bildirilir.',
};

export const eksiklikKaydi = (e: { id: string; code: string; title: string; status: string; responsibleUnit: string }): AksiyonKaydi => ({
    tur: 'Eksiklik', ad: `${e.code} ${e.title}`, birim: e.responsibleUnit, sonuclandi: EKSIKLIK_BITTI.includes(e.status), adres: `/control/deficiencies/${e.id}`,
});
