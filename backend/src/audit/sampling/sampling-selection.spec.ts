import { rngOlustur } from './sampling-math';
import { kurallariUygula, kumeSec, ornekleSec, parasalBirimSec, sistematikSec, tabakaliSec, yargisalSec, yontemCoz } from './sampling-selection';

const evren = Array.from({ length: 100 }, (_, i) => ({ No: i, 'Şube': i < 70 ? 'A' : i < 95 ? 'B' : 'C', Tutar: (i + 1) * 10 }));

describe('Örneklem seçimi', () => {
    it('eski yöntem adlarını tanır, bilinmeyeni reddeder', () => {
        expect(yontemCoz('Katmanlı')).toBe('Tabakalı');
        expect(yontemCoz('MUS')).toBe('Parasal Birim');
        expect(() => yontemCoz('Bilinmeyen')).toThrow('Geçersiz');
    });

    it.each(['Rastgele', 'Sistematik', 'Tabakalı', 'Parasal Birim'] as const)('%s: istenen sayıda, tekrarsız ve tekrar üretilebilir', (y) => {
        const sec = () => ornekleSec(y, evren, 20, { grupKolonu: 'Şube', tutarKolonu: 'Tutar' }, rngOlustur(99)).secilen;
        expect(sec()).toHaveLength(20);
        expect(new Set(sec()).size).toBe(20);
        expect(sec()).toEqual(sec());
    });

    it('tabakalı seçim payları orantılıdır', () => {
        const s = tabakaliSec(evren, 20, 'Şube', rngOlustur(1)).secilen;
        expect(['A', 'B', 'C'].map(x => s.filter(r => r['Şube'] === x).length)).toEqual([14, 5, 1]);
    });

    it('küme seçimi kümenin tamamını alır', () => {
        const s = kumeSec(evren, 30, 'Şube', rngOlustur(3)).secilen;
        const sube = s[0]['Şube'];
        expect(s).toHaveLength(evren.filter(r => r['Şube'] === sube).length);
    });

    it('sistematik seçim tüm evrene yayılır', () => {
        const s = sistematikSec(evren, 10, rngOlustur(5)).secilen;
        s.forEach((r, i) => expect(Math.floor(r.No / 10)).toBe(i));
    });

    it('parasal birim: büyük kayıt kesin seçilir, sıfır ve negatifler bildirilir', () => {
        const satirlar = [{ T: '1.000.000,00' }, ...Array.from({ length: 50 }, () => ({ T: 100 })), { T: 0 }, { T: -5 }];
        const s = parasalBirimSec(satirlar, 5, 'T', rngOlustur(8));
        expect(s.secilen).toContain(satirlar[0]);
        expect(s.secilen).toHaveLength(5);
        expect(s.aciklama).toContain('2 kayıt bu yöntemin kapsamı dışındadır');
    });

    it('parasal birim: seçilme sıklığı tutarla orantılıdır', () => {
        const satirlar = [...Array.from({ length: 20 }, (_, i) => ({ i, T: 100 })), ...Array.from({ length: 20 }, (_, i) => ({ i: 20 + i, T: 300 }))];
        const rng = rngOlustur(11);
        let kucuk = 0, buyuk = 0;
        for (let t = 0; t < 3000; t++) for (const r of parasalBirimSec(satirlar, 8, 'T', rng).secilen) (r.T === 100 ? kucuk++ : buyuk++);
        expect(buyuk / kucuk).toBeGreaterThan(2.8);
        expect(buyuk / kucuk).toBeLessThan(3.2);
    });

    it('yargısal seçim sıralamanın başını alır; sıralama yoksa keyfi seçim yapmaz', () => {
        const sirali = kurallariUygula(evren, [{ type: 'sort', column: 'Tutar', direction: 'desc' }]);
        expect(yargisalSec(sirali, 3, true).secilen.map((r: any) => r.No)).toEqual([99, 98, 97]);
        expect(() => yargisalSec(evren, 3, false)).toThrow('sıralama kuralı');
    });

    it('filtreler Türkçe sayı ve tarihle çalışır', () => {
        const v = [{ T: '1.500,50', D: '01.03.2026' }, { T: 900, D: '15.01.2026' }, { T: '', D: '' }];
        const f = (column: string, operator: string, value: any) => kurallariUygula(v, [{ type: 'filter', column, operator, value }]).length;
        expect(f('T', '>', '1.000')).toBe(1);
        expect(f('T', '<', '1000,5')).toBe(1);
        expect(f('T', 'between', '900-1.500,5')).toBe(2);
        expect(f('D', 'between', '01.01.2026-31.01.2026')).toBe(1);
        expect(f('T', '=', ['900'])).toBe(1);
        expect(() => f('Yok', '=', '1')).toThrow('bulunmuyor');
    });
});
