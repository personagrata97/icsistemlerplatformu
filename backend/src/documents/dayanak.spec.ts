import { bolumlereAyir, enUygunlar } from './dayanak';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { DAYANAK_BOLUMLERI } from './bilgi-bankasi';
import { DayanakService } from './dayanak.service';

const YONETMELIK = `BİRİNCİ BÖLÜM
Amaç, kapsam ve dayanak hükümleri bu bölümde yer alır.
MADDE 5 – (1) Tahsisat tutarı müşteriye hak ediş tarihinden itibaren ödenir.
(2) Tahsisat ödemesinden önce teminat tesis edilir.
Madde 6- Sözleşmeden cayma hakkı on dört gün içinde kullanılır, organizasyon ücreti iade edilir.
GEÇİCİ MADDE 1 – Yürürlük tarihinden önceki sözleşmelere eski hükümler uygulanır.`;

describe('Dayanak arama', () => {
    it('metni maddelerine ayırır', () => {
        const b = bolumlereAyir(YONETMELIK);
        expect(b.map(x => x.baslik)).toEqual([null, 'Madde 5', 'Madde 6', 'Geçici Madde 1']);
        expect(b[1].metin).toContain('teminat tesis edilir');
    });
    it('cümle içindeki "madde 5 uyarınca" yeni bölüm açmaz; uzun metin bölünür, harf kaybolmaz', () => {
        expect(bolumlereAyir('madde 5 uyarınca yapılacak işlemlerin tamamı aşağıda sıralanmıştır')).toHaveLength(1);
        const uzun = 'Müşteriye bilgi verilir. '.repeat(300).trim(), b = bolumlereAyir(uzun);
        expect(b.length).toBeGreaterThan(3);
        expect(b.map(x => x.metin).join('').replace(/\s/g, '')).toBe(uzun.replace(/\s/g, ''));
    });
    it('ekleri farklı kelimeleri eşleştirir, ilgisiz metinde sonuç vermez', () => {
        const b = bolumlereAyir(YONETMELIK);
        expect(enUygunlar('Teminatı alınmadan tahsisatın ödenmesi', b)[0].baslik).toBe('Madde 5');
        expect(enUygunlar('cayan müşterinin organizasyon ücretinin iadesi', b)[0].baslik).toBe('Madde 6');
        expect(enUygunlar('sunucu odası sıcaklık sensörü', b)).toEqual([]);
        expect(enUygunlar('ve ile', b)).toEqual([]);
    });
    it('Teftiş Kurulu belgesi, rapor ve şablon aranmaz', async () => {
        expect(DAYANAK_BOLUMLERI).not.toEqual(expect.arrayContaining(['TEFTIS_KURULU']));
        const prisma: any = { aiDocument: { findMany: jest.fn().mockResolvedValue([]) }, documentChunk: { findMany: jest.fn().mockResolvedValue([]) } };
        expect(await new DayanakService(prisma).ara('teminat', rolKullanicisi(ROL.MUFETTIS))).toEqual({ belgeSayisi: 0, okunamayan: [], sonuclar: [] });
        for (const [s] of [...prisma.aiDocument.findMany.mock.calls]) expect(s.where.category).toEqual({ in: DAYANAK_BOLUMLERI });
        expect(prisma.documentChunk.findMany.mock.calls[0][0].where.document.category).toEqual({ in: DAYANAK_BOLUMLERI });
    });
});
