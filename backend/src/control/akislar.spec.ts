import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { DEGERLENDIRME, degerlendirmeAkisi } from './degerlendirme-akisi';
import { EKSIKLIK, eksiklikAkisi, EksiklikBaglami } from './eksiklik-akisi';
import { ayEkle } from './kontrol';
import { kontrolAkisi } from './kontrol-akisi';
import { TEST, testAkisi, TestBaglami } from './test-akisi';

const yonetici = rolKullanicisi(ROL.IC_KONTROL_YONETICISI, { id: 'yonetici' });
const uzman = rolKullanicisi(ROL.IC_KONTROL_UZMANI, { id: 'uzman' });
const birim = rolKullanicisi(ROL.BIRIM, { id: 'birim' });
const adlar = (l: { islem: string }[]) => l.map(x => x.islem);
const GEREKCE = 'Yanlış dönem seçilmiş.';

describe('Kontrol', () => {
    const b = (ek = {}) => ({ durum: 'Aktif', bagliKayit: 0, acikEksiklik: 0, ...ek });
    it('testi ya da eksikliği olan kontrol silinmez, yürürlükten kaldırılır', () => {
        expect(adlar(kontrolAkisi.sunulan(b(), yonetici, null))).toContain('SIL');
        expect(adlar(kontrolAkisi.sunulan(b({ bagliKayit: 1 }), yonetici, null))).not.toContain('SIL');
        expect(() => kontrolAkisi.denetle('YURURLUKTEN_KALDIR', b({ bagliKayit: 2, acikEksiklik: 1 }), yonetici, null, GEREKCE, 'Kontrol')).toThrow('1 açık eksikliği');
        expect(() => kontrolAkisi.denetle('YURURLUKTEN_KALDIR', b(), yonetici, null, '', 'Kontrol')).toThrow('Gerekçe');
        expect(adlar(kontrolAkisi.sunulan(b({ durum: 'Pasif', bagliKayit: 1 }), yonetici, null))).toEqual(['YURURLUGE_AL']);
    });
    it('birim kullanıcısına hiçbir işlem sunulmaz', () => expect(kontrolAkisi.sunulan(b(), birim, null)).toEqual([]));
});

describe('Kontrol testi', () => {
    const b = (ek: Partial<TestBaglami> = {}): TestBaglami => ({ durum: TEST.TASLAK, testiYapanId: 'uzman', kontrolSahibiId: 'sahip', sonuc: 'ETKIN', eksikler: [], baskaOnayci: true, eksiklikVar: false, ...ek });
    it('eksik bilgiyle onaya gönderilmez; gönderilen test geri alınabilir', () => {
        expect(() => testAkisi.denetle('ONAYA_GONDER', b({ eksikler: ['sonuç', 'en az bir kanıt'] }), uzman, null, undefined, 'Test')).toThrow('sonuç, en az bir kanıt');
        expect(adlar(testAkisi.sunulan(b({ durum: TEST.ONAYDA }), uzman, null))).toEqual(['GERI_AL']);
    });
    it('kimse kendi testini onaylamaz; tek yetkili varsa istisna uygulanır', () => {
        const kendi = b({ durum: TEST.ONAYDA, testiYapanId: 'yonetici' });
        expect(() => testAkisi.denetle('ONAYLA', kendi, yonetici, null, undefined, 'Test')).toThrow('başka bir yetkili');
        expect(testAkisi.engel('ONAYLA', { ...kendi, baskaOnayci: false }, yonetici, null)).toBeNull();
    });
    it('kontrolün sorumlusu, tek yetkili de olsa kendi kontrolünün testini onaylamaz', () => {
        expect(() => testAkisi.denetle('ONAYLA', b({ durum: TEST.ONAYDA, kontrolSahibiId: 'yonetici', baskaOnayci: false }), yonetici, null, undefined, 'Test')).toThrow('Sorumlusu olduğunuz');
    });
    it('onaylı test gerekçeyle yeniden açılır; eksiklik açılmışsa önce o geri çekilir', () => {
        const onayli = b({ durum: TEST.ONAYLANDI, sonuc: 'ETKIN_DEGIL' });
        expect(adlar(testAkisi.sunulan(onayli, yonetici, null))).toEqual(['EKSIKLIK_AC', 'YENIDEN_AC']);
        expect(() => testAkisi.denetle('YENIDEN_AC', onayli, yonetici, null, 'kısa', 'Test')).toThrow('en az 10');
        expect(() => testAkisi.denetle('YENIDEN_AC', { ...onayli, eksiklikVar: true }, yonetici, null, GEREKCE, 'Test')).toThrow('geri çekin');
        expect(testAkisi.gecerli('YENIDEN_AC', onayli, uzman)).toBe(false);
    });
    it('başkasının taslağına dokunulmaz; yarım kalan testi yetkili gerekçeyle siler', () => {
        const baska = b({ testiYapanId: 'ayrilan' });
        expect(testAkisi.sunulan(baska, uzman, null)).toEqual([]);
        expect(adlar(testAkisi.sunulan(baska, yonetici, null))).toEqual(['SIL']);
    });
});

describe('Kontrol eksikliği', () => {
    const b = (ek: Partial<EksiklikBaglami> = {}): EksiklikBaglami => ({ durum: EKSIKLIK.TASLAK, acanId: 'uzman', baskaYetkili: true, gorus: null, bitmemisAksiyon: 0, tamamlananAksiyon: 0, kararVar: false, ...ek });
    const sunulan = (ek: Partial<EksiklikBaglami>, kim = yonetici) => adlar(eksiklikAkisi.sunulan(b(ek), kim, null));
    it('açan kişi kendi eksikliğini birime göndermez', () => {
        expect(() => eksiklikAkisi.denetle('BIRIME_GONDER', b({ acanId: 'yonetici' }), yonetici, null, undefined, 'Eksiklik')).toThrow('başka bir yetkili');
        expect(eksiklikAkisi.engel('BIRIME_GONDER', b({ acanId: 'yonetici', baskaYetkili: false }), yonetici, null)).toBeNull();
    });
    it('birim yanıtlamadan düzeltmeye alınır, yanıtladıktan sonra yanıt iade edilir', () => {
        expect(sunulan({ durum: EKSIKLIK.BIRIMDE })).toEqual(['GERI_CEK', 'DUZELTMEYE_AL', 'SURE_DEGISTIR', 'UST_YONETIME_SUN']);
        expect(sunulan({ durum: EKSIKLIK.BIRIMDE, gorus: 'KATILIYOR' })).toEqual(['GERI_CEK', 'SURE_DEGISTIR', 'UST_YONETIME_SUN']);
        expect(sunulan({ durum: EKSIKLIK.YANITLANDI, gorus: 'KATILMIYOR' })).toEqual(['GERI_CEK', 'YANITI_IADE_ET', 'UST_YONETIME_SUN']);
        expect(sunulan({ durum: EKSIKLIK.YANITLANDI, gorus: 'KATILIYOR', bitmemisAksiyon: 1 })).toEqual(['GERI_CEK', 'YANITI_IADE_ET', 'PLANI_KABUL_ET']);
    });
    it('birim yanıt vermezse eksiklik ancak süresi dolunca üst yönetime sunulur', () => {
        const sun = (ek: Partial<EksiklikBaglami>) => eksiklikAkisi.denetle('UST_YONETIME_SUN', b({ durum: EKSIKLIK.BIRIMDE, ...ek }), yonetici, null, GEREKCE, 'Eksiklik');
        expect(() => sun({ yanitBekleniyor: new Date('2027-01-06') })).toThrow('06.01.2027 tarihinde doluyor');
        expect(sun({ yanitBekleniyor: null })).toBe(GEREKCE);
        expect(() => sun({ bekleyenKabul: true })).toThrow();
    });
    it('aksiyonlar tamamlanmadan kapanmaz; kapanan eksiklik gerekçeyle yeniden açılır', () => {
        expect(() => eksiklikAkisi.denetle('KAPAT', b({ durum: EKSIKLIK.AKSIYONDA, bitmemisAksiyon: 2 }), yonetici, null, GEREKCE, 'Eksiklik')).toThrow('2 aksiyonun');
        expect(() => eksiklikAkisi.denetle('KAPAT', b({ durum: EKSIKLIK.AKSIYONDA }), yonetici, null, GEREKCE, 'Eksiklik')).toThrow('Tamamlanmış aksiyonu');
        expect(sunulan({ durum: EKSIKLIK.KAPANDI })).toEqual(['YENIDEN_AC']);
        expect(sunulan({ durum: EKSIKLIK.KAPANDI }, uzman)).toEqual([]);
    });
    it('üst yönetim kararı yalnız girilmişse düzeltilir', () => {
        expect(sunulan({ durum: EKSIKLIK.AKSIYONDA, kararVar: true })).toContain('KARARI_DUZELT');
        expect(sunulan({ durum: EKSIKLIK.AKSIYONDA })).not.toContain('KARARI_DUZELT');
    });
});

describe('Öz değerlendirme', () => {
    const b = (durum: string, ek = {}) => ({ durum, yanitlayanId: 'birim', eksiklik: 0, ...ek });
    it('dolduran kişi onaylamaz; onaylı değerlendirme gerekçeyle yeniden açılır', () => {
        expect(() => degerlendirmeAkisi.denetle('ONAYLA', b(DEGERLENDIRME.YANITLANDI, { yanitlayanId: 'yonetici' }), yonetici, null, undefined, 'Öz değerlendirme')).toThrow('Kendi doldurduğunuz');
        expect(degerlendirmeAkisi.denetle('YENIDEN_AC', b(DEGERLENDIRME.ONAYLANDI), yonetici, null, GEREKCE, 'Öz değerlendirme')).toBe(GEREKCE);
        expect(() => degerlendirmeAkisi.denetle('YENIDEN_AC', b(DEGERLENDIRME.ONAYLANDI, { eksiklik: 1 }), yonetici, null, GEREKCE, 'Öz değerlendirme')).toThrow('geri çekin');
    });
});

describe('Test takvimi', () => {
    it('ayın son gününden sonraki test, kısa ayın son gününe gelir', () => {
        expect(ayEkle(new Date('2026-01-31'), 1).toISOString().slice(0, 10)).toBe('2026-02-28');
        expect(ayEkle(new Date('2026-12-15'), 3).toISOString().slice(0, 10)).toBe('2027-03-15');
    });
});
