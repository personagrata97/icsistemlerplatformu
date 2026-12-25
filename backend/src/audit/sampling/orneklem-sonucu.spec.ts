import { orneklemSonucu, SecimParametreleri } from './orneklem-sonucu';
import { parasalDegerlendir, poissonUstSinir } from './sampling-math';

const p = { kaynak: 'DOSYA', yontem: 'Rastgele', istenen: 60 } as SecimParametreleri;
const o = { method: 'Rastgele', populationSize: 10000, sampleSize: 60, incelenen: 60, deviationsFound: 0, confidenceLevel: 95, errorRate: 5 };

describe('Örneklem sonucu', () => {
    it('Poisson katsayıları yayımlanmış tabloyla aynıdır', () => {
        expect([0, 1, 2, 3].map(h => poissonUstSinir(h, 0.95).toFixed(2))).toEqual(['3.00', '4.74', '6.30', '7.75']);
        expect([0, 1, 2].map(h => poissonUstSinir(h, 0.9).toFixed(2))).toEqual(['2.30', '3.89', '5.32']);
        expect(poissonUstSinir(0, 0.99).toFixed(2)).toBe('4.61');
    });

    it('sınır aşılmazsa güvenilebilir, aşılırsa güvenilemez der', () => {
        const iyi = orneklemSonucu(o, p);
        expect(iyi.oneri).toBe('Kabul');
        expect(iyi.cumle).toMatch(/^10\.000 kayıttan 60 kayıt incelendi, aykırı kayıt bulunmadı\. %95 güvenle, bütün kayıtlar içindeki aykırı kayıt en çok \d+ \(%4,\d+\)\. Kabul sınırı %5 olduğu için kontrole güvenilebilir\.$/);
        const kotu = orneklemSonucu({ ...o, populationSize: 600, sampleSize: 54, incelenen: 54, deviationsFound: 2 }, p);
        expect(kotu.oneri).toBe('Red');
        expect(kotu.cumle).toContain('2 kayıt aykırı bulundu');
        expect(kotu.cumle).toContain('kontrole güvenilemez');
    });

    it('aykırı kayıt yokken örneklem küçükse kontrolü suçlamaz, kaç kayıt gerektiğini söyler', () => {
        const s = orneklemSonucu({ ...o, sampleSize: 20, incelenen: 20 }, p);
        expect(s.oneri).toBeNull();
        expect(s.cumle).toContain('en az 59 kayıt');
    });

    it('inceleme bitmeden genelleme yapmaz', () => {
        const s = orneklemSonucu({ ...o, incelenen: 32, deviationsFound: 1 }, p);
        expect(s.oneri).toBeNull();
        expect(s.cumle).toBe('60 kayıttan 32 kayıt incelendi, 1 kayıt aykırı bulundu. Sonuç, kalan 28 kayıt da incelenince hesaplanır.');
    });

    it('küme, yargısal ve yalnız aykırılardan seçimde sonuç incelenen kayıtlarla sınırlıdır', () => {
        for (const yontem of ['Küme', 'Yargısal']) expect(orneklemSonucu({ ...o, method: yontem }, p)).toMatchObject({ oneri: null, cumle: expect.stringContaining('geçerlidir') });
        expect(orneklemSonucu({ ...o, sampleSize: 10000, incelenen: 10000 }, { ...p, kapsam: 'AYKIRI' }).oneri).toBeNull();
    });

    it('evrenin tamamı incelendiyse tahmin değil gerçek oran karşılaştırılır', () => {
        const s = orneklemSonucu({ ...o, populationSize: 40, sampleSize: 40, incelenen: 40, deviationsFound: 2 }, p);
        expect(s.cumle).toBe('40 kaydın tamamı incelendi, 2 kayıt aykırı bulundu (%5). Kabul sınırı %5 olduğu için kontrole güvenilebilir.');
        expect(s.oneri).toBe('Kabul');
    });

    it('incelenemeyen kayıt aykırı sayılır ve ayrı yazılır', () => {
        const k = { sira: 1, tutar: null, hataliTutar: null };
        const s = orneklemSonucu({ ...o, deviationsFound: 2 }, p, [{ ...k, sonuc: 'AYKIRI' }, { ...k, sira: 2, sonuc: 'INCELENEMEDI' }]);
        expect(s.cumle).toContain('1 kayıt aykırı bulundu, 1 kayıt incelenemedi');
    });

    it('parasal birim: hata yokken üst sınır aralığın üç katı, doğrudan alınanın hatası olduğu gibi eklenir', () => {
        const temiz = Array.from({ length: 10 }, () => ({ tutar: 100, hata: 0, kesin: false }));
        expect(parasalDegerlendir(temiz, 1000, 0.95).ustSinir).toBeCloseTo(2995.73, 1);
        const s = parasalDegerlendir([{ tutar: 5000, hata: 500, kesin: true }, { tutar: 100, hata: 50, kesin: false }, ...temiz.slice(1)], 1000, 0.95);
        expect(s.bulunan).toBe(550);
        expect(s.tahmin).toBeCloseTo(1000, 6);
        // 500 + 1000 × (2,9957 + 0,5 × (4,7439 − 2,9957))
        expect(s.ustSinir).toBeCloseTo(4369.8, 0);
        expect(parasalDegerlendir([{ tutar: 5000, hata: 500, kesin: true }], 1000, 0.95).ustSinir).toBe(500);
    });

    it('parasal birim sonucu TL sınırıyla karşılaştırılır', () => {
        const kayitlar = Array.from({ length: 60 }, (_, i) => ({ sira: i + 1, sonuc: i ? 'UYGUN' : 'AYKIRI', tutar: 1000, hataliTutar: i ? null : 1000 }));
        const pp = { ...p, evrenTutari: 1_000_000, aralik: 1_000_000 / 60, kesin: 0, tolereTutar: 50_000 };
        const s = orneklemSonucu({ ...o, method: 'Parasal Birim', deviationsFound: 1 }, pp, kayitlar);
        expect(s.oneri).toBe('Red');
        expect(s.cumle).toContain('toplam 1.000.000 TL içindeki hata en çok 79.0');
        expect(s.cumle).toContain('tutarlara güvenilemez');
        expect(orneklemSonucu({ ...o, method: 'Parasal Birim', deviationsFound: 0 }, pp, kayitlar.map(k => ({ ...k, sonuc: 'UYGUN' }))).oneri).toBe('Kabul');
    });
});
