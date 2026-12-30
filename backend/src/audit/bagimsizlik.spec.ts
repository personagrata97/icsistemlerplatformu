import { ayEkle, calismaDonemleri, engelleyenDonem, ilgiliBirimler } from './bagimsizlik';
import { GECICI_GOREV } from '../ekip/ozluk.dto';

const g = (s: string) => new Date(s);
const SEMA = [
    { id: 'gm', name: 'Genel Müdürlük', parentId: null }, { id: 'gmy', name: 'Hazine ve Mali İşler Genel Müdür Yardımcılığı', parentId: 'gm' },
    { id: 'mali', name: 'Mali İşler Direktörlüğü', parentId: 'gmy' }, { id: 'muh', name: 'Muhasebe Servisi', parentId: 'mali' }, { id: 'but', name: 'Bütçe Servisi', parentId: 'mali' },
];
const denetim = { bas: g('2026-06-01'), son: g('2026-07-01') };
const engel = (birim: string, ...p: Parameters<typeof calismaDonemleri>) => engelleyenDonem(calismaDonemleri(...p), ilgiliBirimler(birim, SEMA), denetim, 24)?.birim ?? null;
const gorev = (type: string, department: string | null, bas: string, son: string | null = null, previousDepartment: string | null = null) => ({ type, department, previousDepartment, promotionDate: g(bas), endDate: son ? g(son) : null });

describe('Eski birimini denetleme yasağı', () => {
    it('özlük ekranının yazdığı geçici görevlendirme türünü tanır', () => {
        expect(engel('Muhasebe Servisi', [gorev(GECICI_GOREV, 'Muhasebe Servisi', '2025-01-01', '2025-06-01')], [], [])).toBe('Muhasebe Servisi');
    });
    it('süre denetimin başlangıcına göre hesaplanır; tam dolduğu gün engel kalkar', () => {
        expect(engel('Muhasebe Servisi', [gorev(GECICI_GOREV, 'Muhasebe Servisi', '2024-01-01', '2024-06-02')], [], [])).toBe('Muhasebe Servisi');
        expect(engel('Muhasebe Servisi', [gorev(GECICI_GOREV, 'Muhasebe Servisi', '2024-01-01', '2024-06-01')], [], [])).toBeNull();
    });
    it('atamadan önceki birim de sayılır; sonraki atama öncekini bitirir', () => {
        expect(engel('Muhasebe Servisi', [gorev('Atama', 'Teftiş Kurulu', '2025-09-01', null, 'Muhasebe Servisi')], [], [])).toBe('Muhasebe Servisi');
        expect(engel('Muhasebe Servisi', [gorev('Atama', 'Muhasebe Servisi', '2020-01-01'), gorev('Atama', 'Teftiş Kurulu', '2023-01-01')], [], [])).toBeNull();
        expect(engel('Muhasebe Servisi', [gorev('Atama', 'Muhasebe Servisi', '2020-01-01'), gorev('Terfi', null, '2021-01-01')], [], [])).toBe('Muhasebe Servisi');
    });
    it('üst ve alt birimde çalışmış olmak da engeldir, kardeş birim ve şemanın tepesi değildir', () => {
        const calisti = (birim: string) => [gorev(GECICI_GOREV, birim, '2025-01-01', '2025-06-01')];
        expect(engel('Mali İşler Direktörlüğü', calisti('Muhasebe Servisi'), [], [])).toBe('Muhasebe Servisi');
        expect(engel('Muhasebe Servisi', calisti('Mali İşler Direktörlüğü'), [], [])).toBe('Mali İşler Direktörlüğü');
        expect(engel('Muhasebe Servisi', calisti('Bütçe Servisi'), [], [])).toBeNull();
        expect(engel('Muhasebe Servisi', calisti('Genel Müdürlük'), [], [])).toBeNull();
    });
    it('özgeçmişteki kurum içi deneyim sayılır, başka kurumdaki aynı adlı birim sayılmaz', () => {
        const d = (companyName: string) => [{ companyName, department: 'muhasebe  servisi', startDate: g('2020-01-01'), endDate: g('2025-01-01') }];
        expect(engel('Muhasebe Servisi', [], d('Örnek Tasarruf Finansman AŞ'), ['Örnek Tasarruf Finansman'])).toBe('muhasebe  servisi');
        expect(engel('Muhasebe Servisi', [], d('Başka Banka AŞ'), ['Örnek Tasarruf Finansman'])).toBeNull();
    });
    it('denetim bittikten sonra başlayacak görev engel değildir; bugünkü birim her zaman engeldir', () => {
        expect(engel('Muhasebe Servisi', [gorev(GECICI_GOREV, 'Muhasebe Servisi', '2026-08-01', '2026-09-01')], [], [])).toBeNull();
        expect(engel('Muhasebe Servisi', [], [], [], 'Muhasebe Servisi')).toBe('Muhasebe Servisi');
    });

    it('yasak ay olarak uygulanır, sıfırsa yalnızca hâlâ o birimde çalışan engellenir', () => {
        const t = (s: string) => new Date(`${s}T00:00:00`), kural = (son: Date | null, ay: number) => !!engelleyenDonem([{ birim: 'X', bas: null, son }], new Set(['x']), { bas: t('2026-08-01'), son: null }, ay);
        expect(kural(t('2026-03-01'), 6)).toBe(true);
        expect(kural(t('2026-02-01'), 6)).toBe(false);
        expect(kural(t('2026-07-31'), 0)).toBe(false);
        expect(kural(null, 0)).toBe(true);
        expect(ayEkle(t('2026-08-31'), 6)).toEqual(t('2027-02-28'));
    });
});
