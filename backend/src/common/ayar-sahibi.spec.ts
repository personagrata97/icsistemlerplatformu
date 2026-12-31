import { METINLER } from '../eposta/sablonlar';
import { sayfaYetkisi } from '../../../frontend/lib/navigation';
import { LISTE_SAHIPLERI, METIN_SAHIPLERI, NUMARA_SAHIPLERI, SAHIP } from './ayar-sahibi';
import { LISTELER } from './listeler/listeler';
import { numaraTurleri } from './numara/numara';

/** Bir modülün listesi, numarası ya da metni eklenince ya da kalkınca ekranı açabilenler de değişir; boş ekran açılmaz. */
describe('ayar sahipleri', () => {
    const sahipleri = (kayitlar: { modul: keyof typeof SAHIP }[]) => [...new Set([SAHIP.settings, ...kayitlar.map(k => SAHIP[k.modul])])].sort();

    it.each([
        ['listeler', Object.values(LISTELER), LISTE_SAHIPLERI, '/settings/lists'],
        ['kayıt numaraları', numaraTurleri(), NUMARA_SAHIPLERI, '/settings/numbering'],
        ['e-posta metinleri', Object.values(METINLER), METIN_SAHIPLERI, '/settings/emails'],
    ])('%s ekranını yalnızca kaydı olan modüllerin yöneticileri açar', (_ad, kayitlar, sahipler, yol) => {
        expect([...sahipler].sort()).toEqual(sahipleri(kayitlar as any));
        expect([...sayfaYetkisi('settings', yol)].sort()).toEqual([...sahipler].sort());
    });
});
