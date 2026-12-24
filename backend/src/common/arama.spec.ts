import { aramaBicimleri, aramaKosulu } from './arama';

describe('Liste araması', () => {
    it('büyük küçük harf farkını Türkçe kurallarla kapatır', () => {
        expect(aramaBicimleri('KADIKÖY ŞUBESİ')).toEqual(expect.arrayContaining(['kadıköy şubesi', 'Kadıköy şubesi', 'Kadıköy Şubesi']));
        expect(aramaBicimleri('istanbul')).toEqual(expect.arrayContaining(['İSTANBUL', 'İstanbul']));
    });

    it('ilişkili kaydın alanında arar', () => {
        expect(aramaKosulu('a1', ['code', 'finding.title']).OR).toEqual(expect.arrayContaining([{ code: { contains: 'A1' } }, { finding: { title: { contains: 'a1' } } }]));
    });

    it('boş arama hiçbir kaydı elemez', () => {
        expect(aramaKosulu('  ', ['code'])).toEqual({});
        expect(aramaKosulu(undefined, ['code'])).toEqual({});
    });
});
