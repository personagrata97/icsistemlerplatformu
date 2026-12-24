import { kanonik, sutunlariEslestir } from './sutun-tanima';

const SUTUNLAR = [
    { alan: 'no', ad: 'Sözleşme No' }, { alan: 'tutar', ad: 'Sözleşme Tutarı (TL)', esAdlar: ['Toplam Tutar'] }, { alan: 'baslangic', ad: 'Başlangıç Tarihi', esAdlar: ['Sözleşme Tarihi'] },
    { alan: 'planlanan', ad: 'Planlanan Teslim Tarihi' }, { alan: 'teslim', ad: 'Gerçekleşen Teslim Tarihi', esAdlar: ['Teslim Tarihi'] }, { alan: 'bolge', ad: 'Bölge' },
];
const dene = (baslik: string, ek: object = {}) => sutunlariEslestir(SUTUNLAR, [{ baslik, ornekler: [] }], { uyuyor: () => true, ...ek })[0];

describe('sütun tanıma', () => {
    it.each(['Sözleşme Numarası', 'SÖZLEŞME NO', 'sozlesme_no', 'SOZLESMENUMARASI', 'Sözleşme Nu.', 'SozlesmeNo', 'Sözleşme-ID', 'Kontrat No', '  sözleşme   numarası '])('"%s" sözleşme numarasıdır', b => {
        expect(dene(b)).toMatchObject({ alan: 'no', nasil: 'KESIN' });
    });

    it.each([['Sozlesme', 'no'], ['Sözleşem No', 'no'], ['Başlangç Tarihi', 'baslangic'], ['Sözlesme Tutrı', 'tutar']])('"%s" yalnızca önerilir', (b, alan) => {
        expect(dene(b)).toMatchObject({ alan, nasil: 'ONERI' });
    });

    it.each(['Tarih', 'Tutar', 'Müşteri', 'Açıklama', 'No', 'İl'])('"%s" için tahmin yürütülmez', b => {
        expect(dene(b)).toMatchObject({ alan: null });
    });

    it('teslim tarihleri birbirine karışmaz, bir alana iki sütun bağlanmaz', () => {
        const s = sutunlariEslestir(SUTUNLAR, ['Teslim Tarihi', 'Planlanan Teslim Tarihi', 'Gerçekleşen Teslim Tarihi'].map(baslik => ({ baslik, ornekler: [] })), { uyuyor: () => true });
        expect(s.map(x => x.alan)).toEqual(['teslim', 'planlanan', null]);
    });

    it('değerleri uymayan alan önerilmez', () => {
        expect(dene('Sozlesme', { uyuyor: (alan: string) => alan !== 'no' })).toMatchObject({ alan: null });
    });

    it('kullanıcının seçimi kesin addan, kaydedilmiş seçim tanımadan önce gelir; okunmasın denilen sütun boş kalır', () => {
        expect(dene('Bölge', { secilen: { Bölge: '' } })).toMatchObject({ alan: null, nasil: 'SECILEN' });
        expect(dene('Ref', { kayitli: { ref: 'no' } })).toMatchObject({ alan: 'no', nasil: 'KAYITLI' });
        expect(dene('Ref', { secilen: { Ref: 'olmayan' } })).toMatchObject({ alan: null, nasil: null });
    });

    it('boş ve yalnızca simgeden oluşan ad hiçbir şeye benzemez', () => {
        expect([kanonik(''), kanonik('***')]).toEqual(['', '']);
        expect(dene('***')).toMatchObject({ alan: null });
    });
});
