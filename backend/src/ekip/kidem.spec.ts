import { kidem } from './kidem';

describe('Kıdem', () => {
    const bugun = new Date(2026, 11, 24), g = (y: number, a: number, d = 1) => new Date(y, a - 1, d);

    it('kurumdaki süreyi tamamlanan aya göre hesaplar, tarih yoksa ya da ileri tarihliyse göstermez', () => {
        const kurumda = (jobStartDate: string | null) => kidem({ jobStartDate }, bugun).kurumda;
        expect([kurumda('2018-01-24'), kurumda('2021-12-25'), kurumda('2024-12-24'), kurumda('2026-12-01'), kurumda(null), kurumda('2027-02-01')]).toEqual(['8 yıl 11 ay', '4 yıl 11 ay', '2 yıl', '0 ay', null, null]);
    });

    it('toplam deneyimde üst üste binen işleri bir kez sayar', () => {
        const deneyimler = [{ startDate: g(2016, 1), endDate: g(2020, 1) }, { startDate: g(2018, 1), endDate: g(2022, 1) }];
        expect(kidem({ jobStartDate: g(2024, 12, 24), deneyimler }, bugun)).toEqual({ kurumda: '2 yıl', toplam: '8 yıl' });
    });

    it('kişi bu kurumdaki işini deneyimlerine de yazdıysa toplam ayrıca gösterilmez', () => {
        expect(kidem({ jobStartDate: g(2020, 1), deneyimler: [{ startDate: g(2020, 1), endDate: null }] }, bugun).toplam).toBeNull();
    });

    it('ayrılan kişide süre ayrıldığı gün durur', () => {
        expect(kidem({ jobStartDate: g(2020, 1), departureDate: g(2023, 1) }, bugun).kurumda).toBe('3 yıl');
    });
});
