import { isGunuEkle, isGunuFarki, isGunuSayisi, tatilTakvimi } from './is-gunu';
import { diniBayramlar } from './takvim/dini-bayram';

const gun = (s: string) => new Date(`${s}T00:00:00.000Z`);
const takvim = tatilTakvimi([
    { date: gun('2017-07-15'), isRecurring: true },
    { date: gun('2026-01-01'), isRecurring: true },
    ...['2026-05-27', '2026-05-28', '2026-05-29', '2026-05-30'].map(d => ({ date: gun(d), isRecurring: false })),
]);

describe('iş günü takvimi', () => {
    it('her yıl yinelenen tatil başlangıç yılından itibaren geçerlidir', () => {
        expect([takvim.has('2016-07-15'), takvim.has('2017-07-15'), takvim.has('2030-07-15')]).toEqual([false, true, true]);
        expect([takvim.has('2026-05-27'), takvim.has('2027-05-27')]).toEqual([true, false]);
    });

    it('kaydı girilmemiş bayram hesaplanır, girilince kayıt geçerli olur', () => {
        const kayit = (d: string) => ({ date: gun(d), isRecurring: false, type: 'Dini' });
        const hesapli = tatilTakvimi([], diniBayramlar);
        const [bayram] = diniBayramlar(2035);
        expect(hesapli.has(bayram[0].gun)).toBe(true);
        expect(hesapli.hesaplanan(2035)).toHaveLength(diniBayramlar(2035).flat().length);
        // İlan edilen tarih hesaptan bir gün önceyse yalnızca ilan edilen günler tatildir.
        const ilan = ['2028-02-26', '2028-02-27', '2028-02-28'];
        const onayli = tatilTakvimi(ilan.map(kayit), () => [[{ gun: '2028-02-27', ad: '' }, { gun: '2028-02-28', ad: '' }, { gun: '2028-02-29', ad: '' }]]);
        expect([onayli.has('2028-02-26'), onayli.has('2028-02-29')]).toEqual([true, false]);
    });

    it('ilk ve son günü sayar, hafta sonu ve bayramı saymaz', () => {
        expect(isGunuSayisi(gun('2026-05-25'), gun('2026-05-31'), takvim)).toBe(2);
        expect(isGunuSayisi(gun('2026-06-06'), gun('2026-06-07'), takvim)).toBe(0);
        expect(isGunuSayisi(gun('2026-06-05'), gun('2026-06-01'), takvim)).toBe(0);
    });

    it('süreyi ertesi iş gününden başlatır, geçmişse eksi verir', () => {
        expect(isGunuFarki(gun('2026-05-26'), gun('2026-06-02'), takvim)).toBe(2);
        expect(isGunuFarki(gun('2026-06-02'), gun('2026-05-26'), takvim)).toBe(-2);
        expect(isGunuFarki(gun('2026-06-02'), gun('2026-06-02'), takvim)).toBe(0);
    });

    it('son günü bulurken araya giren bayramı atlar', () => {
        expect(isGunuEkle(gun('2026-12-07'), 10, takvim)).toBe('2026-12-21');
        expect(isGunuEkle(gun('2026-05-20'), 10, takvim)).toBe('2026-06-08');
    });

    it('gece yarısından sonraki kayıt Türkiye gününe yazılır', () => {
        expect(isGunuEkle(new Date('2026-12-06T22:30:00Z'), 1, takvim)).toBe('2026-12-08');
    });
});
