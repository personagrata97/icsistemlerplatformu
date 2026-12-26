import * as ekran from '../../../frontend/lib/kontrol-sabitleri';
import * as degerlendirme from './degerlendirme-akisi';
import * as eksiklik from './eksiklik-akisi';
import { TEST_DURUMU } from './kontrol.service';
import * as sunucu from './kontrol';
import { TEST_ADI } from './test-akisi';

describe('İç kontrol sabitleri', () => {
    it.each(['KONTROL_TURLERI', 'UYGULAMA_BICIMLERI', 'SIKLIKLAR', 'BILESENLER', 'TEST_ARALIKLARI', 'TEST_YONTEMLERI', 'SONUC_ADI', 'TEST_TURU_ADI'] as const)('%s ekranda ve sunucuda aynıdır', ad => {
        expect(ekran[ad]).toEqual(sunucu[ad]);
    });

    it('durum adları ekranda ve sunucuda aynıdır', () => {
        expect(ekran.TEST_ADI).toEqual(TEST_ADI);
        expect(ekran.EKSIKLIK_ADI).toEqual(eksiklik.EKSIKLIK_ADI);
        expect(ekran.EKSIKLIK_BITTI).toEqual(eksiklik.EKSIKLIK_BITTI);
        expect(ekran.DEGERLENDIRME_ADI).toEqual(degerlendirme.DEGERLENDIRME_ADI);
    });

    it('riskin seviyesi ekranda ve belgede aynı hesaplanır', () => {
        const puanlar = [1, 2, 3, 4, 5], hepsi = (f: (o: number, e: number) => unknown) => puanlar.flatMap(o => puanlar.map(e => f(o, e)));
        expect(hepsi(ekran.riskSeviyesi)).toEqual(hepsi(sunucu.riskSeviyesi));
    });

    it('ekrandaki her test süzgecinin sunucuda karşılığı vardır', () => expect(Object.keys(ekran.TEST_DURUMU).sort()).toEqual(Object.keys(TEST_DURUMU).sort()));
});
