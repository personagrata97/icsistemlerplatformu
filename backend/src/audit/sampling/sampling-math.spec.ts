import {
    binomCdf, hipergeometrikCdf, karistir, nitelikOrneklemBuyuklugu, nitelikUstSinir,
    parasalBirimOrneklemBuyuklugu, rngOlustur,
} from './sampling-math';

describe('Örneklem hesapları', () => {
    it.each([
        [0.95, 0.05, 0, 59, 0],
        [0.9, 0.05, 0, 45, 0],
        [0.95, 0.1, 0, 29, 0],
        [0.99, 0.05, 0, 90, 0],
        [0.95, 0.05, 0.01, 93, 1],
        [0.9, 0.1, 0, 22, 0],
        [0.95, 0.05, 0.02, 181, 4],
        [0.9, 0.05, 0.01, 77, 1],
    ])('güven %s, tolere %s, beklenen %s → n=%s, izin verilen sapma=%s', (g, t, b, n, k) => {
        expect(nitelikOrneklemBuyuklugu({ guvenDuzeyi: g, tolereEdilebilirOran: t, beklenenOran: b }))
            .toEqual({ orneklem: n, izinVerilenSapma: k });
    });

    it('küçük evrende daha az, çok büyük evrende binomla aynı sonucu verir', () => {
        const p = { guvenDuzeyi: 0.95, tolereEdilebilirOran: 0.05, beklenenOran: 0 };
        const kucuk = nitelikOrneklemBuyuklugu({ ...p, evren: 100 }).orneklem;
        expect(kucuk).toBeLessThan(59);
        expect(nitelikOrneklemBuyuklugu({ ...p, evren: 10_000_000 }).orneklem).toBe(59);
        expect(nitelikOrneklemBuyuklugu({ ...p, evren: 5 }).orneklem).toBeLessThanOrEqual(5);
    });

    it.each([20, 57, 100, 250, 1000, 2500, 40000])(
        'evren %s: hesaplanan büyüklükte izin verilen sapma kabul, bir fazlası ret verir', (evren) => {
            for (const beklenenOran of [0, 0.01]) {
                const { orneklem, izinVerilenSapma } = nitelikOrneklemBuyuklugu({
                    guvenDuzeyi: 0.95, tolereEdilebilirOran: 0.05, beklenenOran, evren,
                });
                const ust = (sapma: number) => nitelikUstSinir({ orneklem, sapma, guvenDuzeyi: 0.95, evren });
                expect(ust(izinVerilenSapma)).toBeLessThanOrEqual(0.05 + 1e-9);
                if (orneklem < evren) expect(ust(izinVerilenSapma + 1)).toBeGreaterThan(0.05);
            }
        });

    it('sapma bulunmasa da üst sınır sıfır değildir', () => {
        expect(nitelikUstSinir({ orneklem: 59, sapma: 0, guvenDuzeyi: 0.95 })).toBeCloseTo(0.04951, 4);
        expect(nitelikUstSinir({ orneklem: 59, sapma: 2, guvenDuzeyi: 0.95 })).toBeGreaterThan(0.05);
        expect(nitelikUstSinir({ orneklem: 10, sapma: 10, guvenDuzeyi: 0.95 })).toBe(1);
    });

    it('evrenin tamamı incelendiyse üst sınır gözlenen orandır', () => {
        expect(nitelikUstSinir({ orneklem: 40, sapma: 3, guvenDuzeyi: 0.95, evren: 40 })).toBeCloseTo(3 / 40, 10);
    });

    it('dağılım fonksiyonları bilinen değerleri verir', () => {
        expect(binomCdf(0, 10, 0.1)).toBeCloseTo(Math.pow(0.9, 10), 10);
        expect(binomCdf(2, 5, 0.5)).toBeCloseTo(0.5, 10);
        expect(hipergeometrikCdf(0, 10, 3, 2)).toBeCloseTo((7 * 6) / (10 * 9), 10);
    });

    it('geçersiz girdileri reddeder', () => {
        expect(() => nitelikOrneklemBuyuklugu({ guvenDuzeyi: 0.95, tolereEdilebilirOran: 0.05, beklenenOran: 0.05 })).toThrow('küçük olmalıdır');
        expect(() => nitelikOrneklemBuyuklugu({ guvenDuzeyi: 0.95, tolereEdilebilirOran: 0, beklenenOran: 0 })).toThrow();
        expect(() => nitelikOrneklemBuyuklugu({ guvenDuzeyi: 0.95, tolereEdilebilirOran: 0.05, beklenenOran: 0.0499 })).toThrow('5.000');
        expect(() => nitelikUstSinir({ orneklem: 10, sapma: 11, guvenDuzeyi: 0.95 })).toThrow('fazla olamaz');
    });

    it('parasal birim örneklem büyüklüğü', () => {
        const p = { defterDegeri: 1_000_000, tolereEdilebilirTutar: 50_000, guvenDuzeyi: 0.95 };
        expect(parasalBirimOrneklemBuyuklugu({ ...p, beklenenTutar: 0 })).toBe(60);
        expect(parasalBirimOrneklemBuyuklugu({ ...p, beklenenTutar: 10_000 })).toBe(89);
        expect(() => parasalBirimOrneklemBuyuklugu({ ...p, beklenenTutar: 40_000 })).toThrow('çok yüksek');
    });

    it('aynı tohum aynı sırayı üretir', () => {
        const dizi = Array.from({ length: 50 }, (_, i) => i);
        expect(karistir(dizi, rngOlustur(42))).toEqual(karistir(dizi, rngOlustur(42)));
        expect(karistir(dizi, rngOlustur(42))).not.toEqual(karistir(dizi, rngOlustur(43)));
    });

    it('karıştırma yansızdır: her kaydın ilk 5\'e girme sıklığı eşittir', () => {
        const dizi = Array.from({ length: 20 }, (_, i) => i);
        const sayac = new Array(20).fill(0);
        const rng = rngOlustur(7);
        const tekrar = 40000;
        for (let t = 0; t < tekrar; t++) karistir(dizi, rng).slice(0, 5).forEach(i => sayac[i]++);
        const beklenen = tekrar * 5 / 20;
        sayac.forEach(s => expect(Math.abs(s - beklenen) / beklenen).toBeLessThan(0.05));
    });
});
