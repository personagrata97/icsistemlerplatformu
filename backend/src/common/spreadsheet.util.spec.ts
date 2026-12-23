import * as XLSX from 'xlsx';
import { sayiCoz, tabloSatirlariniOku, tarihCoz } from './spreadsheet.util';

describe('Tablo okuma', () => {
    it.each([
        ['1.234.567,89', 1234567.89], ['1,234.56', 1234.56], ['1.234', 1234], ['1234.5', 1234.5],
        ['12,5', 12.5], ['-1.000', -1000], ['250.000 TL', 250000], ['%45', 45], [42, 42],
        ['', null], ['abc', null], ['01.02.2025', null], [null, null],
    ])('sayiCoz(%p) = %p', (g, b) => expect(sayiCoz(g)).toBe(b));

    it('tarihleri çözer, geçersizi reddeder', () => {
        expect(tarihCoz('05.03.2026')).toEqual(new Date(2026, 2, 5));
        expect(tarihCoz('31.02.2026')).toBeNull();
    });

    it('Excel sayılarını sayı, tarihleri GG.AA.YYYY olarak okur', () => {
        const s = XLSX.utils.aoa_to_sheet([['Tutar', 'Tarih'], [1234.5, new Date(2026, 0, 15)]], { cellDates: true });
        s['A2'].z = '#,##0.00';
        const b = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(b, s, 'S');
        const satir = tabloSatirlariniOku(XLSX.write(b, { type: 'buffer', bookType: 'xlsx' }), 'a.xlsx')[0];
        expect(satir).toEqual({ Tutar: 1234.5, Tarih: '15.01.2026' });
    });

    it('CSV hücrelerini Türkçe karakter ve sayı yazımını bozmadan okur', () => {
        const satir = tabloSatirlariniOku(Buffer.from('Şube;Tutar\nÇiğli;1.234\n'), 'a.csv')[0];
        expect(satir).toEqual({ 'Şube': 'Çiğli', Tutar: '1.234' });
    });
});
