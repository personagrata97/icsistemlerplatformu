import { diniBayramlar } from './dini-bayram';

// Diyanet takviminde ilan edilen ilk günler: [Ramazan Bayramı, Kurban Bayramı]
const ILAN: Record<number, [string, string]> = {
    2016: ['07-05', '09-12'], 2017: ['06-25', '09-01'], 2018: ['06-15', '08-21'], 2019: ['06-04', '08-11'], 2020: ['05-24', '07-31'], 2021: ['05-13', '07-20'],
    2022: ['05-02', '07-09'], 2023: ['04-21', '06-28'], 2024: ['04-10', '06-16'], 2025: ['03-30', '06-06'], 2026: ['03-20', '05-27'], 2027: ['03-09', '05-16'],
};

describe('dini bayram hesabı', () => {
    it.each(Object.entries(ILAN))('%s yılı ilan edilen günlerle aynıdır', (yil, [ramazan, kurban]) => {
        const [r, k] = diniBayramlar(Number(yil));
        expect(r.map(g => g.gun)[0]).toBe(`${yil}-${ramazan}`);
        expect(k.map(g => g.gun)[0]).toBe(`${yil}-${kurban}`);
        expect([r.length, k.length]).toEqual([3, 4]);
    });

    it('ileri yıllarda her bayram bulunur ve ardışık bayramlar arası bir kameri yıldır', () => {
        const ilkler: number[] = [];
        for (let yil = 2028; yil <= 2075; yil++) {
            for (const b of diniBayramlar(yil)) if (b[0].ad.startsWith('Ramazan') && b[0].gun.startsWith(String(yil))) ilkler.push(Date.parse(b[0].gun) / 86400000);
        }
        const farklar = ilkler.slice(1).map((g, i) => g - ilkler[i]);
        expect(farklar.every(f => f >= 353 && f <= 356)).toBe(true);
        expect(ilkler.length).toBeGreaterThan(48);
    });

    it('aynı yıla iki Ramazan Bayramı düşebilir', () => {
        expect(diniBayramlar(2033).filter(b => b[0].ad.startsWith('Ramazan')).map(b => b[0].gun)).toEqual(['2033-01-02', '2033-12-23']);
    });
});
