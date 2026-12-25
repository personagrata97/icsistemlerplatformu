import { ADIM } from '../program/program-akisi';
import { onaylariYaz, testAdiminiYaz } from './calisma-kagidi';

/** Belgeye yazılanları sırayla tutar */
const kaydedici = () => {
    const satirlar: [string, any][] = [];
    return { satirlar, b: new Proxy({}, { get: (_, ad: string) => (...g: any[]) => { satirlar.push([ad, g[0]]); } }) as any };
};
const adim = (ek: any = {}): any => ({
    title: 'Komite kararı', status: ADIM.ONAYDA, control: null, sample: null, sampleSize: 25, procedure: 'Dosyalar incelenir.', testResult: 'Başarısız', conclusion: '4 dosyada karar yok.',
    designEffectiveness: null, operatingEffectiveness: null, kanitlar: [], findings: [], testDate: new Date('2026-12-24T05:32:00Z'), reviewedAt: new Date('2026-12-24T06:00:00Z'),
    testedBy: { displayName: 'Mert', title: 'Müfettiş' }, reviewer: { displayName: 'Elif', title: 'Başmüfettiş' }, ...ek,
});
const onay = (a: any) => { const { satirlar, b } = kaydedici(); testAdiminiYaz(b, a); return satirlar.filter(([t]) => t === 'tablo').at(-1)![1].satirlar; };

describe('test adımının çalışma kâğıdı', () => {
    it('onaylanmamış adımda onaylayan yazılmaz', () => {
        expect(onay(adim())).toEqual([['Çalışmayı Yapan', 'Mert', 'Müfettiş', '24.12.2026 08:32'], ['Onaylayan', 'Bekliyor', null, null]]);
        expect(onay(adim({ status: ADIM.ONAYLANDI }))[1]).toEqual(['Onaylayan', 'Elif', 'Başmüfettiş', '24.12.2026 09:00']);
    });

    it('boş bölüm açılmaz', () => {
        const { satirlar, b } = kaydedici();
        testAdiminiYaz(b, adim());
        expect(satirlar.filter(([t]) => t === 'baslik').map(([, m]) => m)).toEqual(['Yapılacak Çalışma', 'Yapılan Çalışma ve Sonuç', 'Hazırlama ve Onay']);
    });

    it('bütün adımların dosyasında bölümler alt başlık olur', () => {
        const { satirlar, b } = kaydedici();
        testAdiminiYaz(b, adim(), true);
        expect(satirlar.some(([t]) => t === 'baslik')).toBe(false);
        onaylariYaz(b, [['Hazırlayan', null, null]]);
        expect(satirlar.at(-1)![1].satirlar).toEqual([['Hazırlayan', 'Bekliyor', null, null]]);
    });
});
