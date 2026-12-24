import * as XLSX from 'xlsx';
import { sablonYaz, tabloSatirlariniOku } from '../common/spreadsheet.util';
import { baslikPuani, dosyayiCozumle, kimlikGecerli, sade, VERI_SETLERI } from './veri-setleri';

const oku = (satirlar: unknown[][]) => {
    const kitap = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(kitap, XLSX.utils.aoa_to_sheet(satirlar), 'S');
    return dosyayiCozumle(tabloSatirlariniOku(XLSX.write(kitap, { type: 'buffer', bookType: 'xlsx' }), 'a.xlsx', baslikPuani));
};
const BASLIK = ['Sözleşme No', 'Ad Soyad / Ünvan', 'TC Kimlik / VKN', 'Sözleşme Tutarı (TL)', 'Vade (Ay)', 'Başlangıç Tarihi', 'Durum', 'Gecikme Günü', 'Bölge'];
const satir = (ek: Partial<Record<string, unknown>> = {}) => BASLIK.map(b => ({
    'Sözleşme No': 'S-1', 'Ad Soyad / Ünvan': 'Çiğdem Işık', 'TC Kimlik / VKN': '10000000146', 'Sözleşme Tutarı (TL)': 1000, 'Vade (Ay)': 60, 'Başlangıç Tarihi': '01.02.2026', Durum: 'Aktif', 'Gecikme Günü': 0, Bölge: '', ...ek,
}[b]));

describe('Veri kümeleri', () => {
    it('her şablon kendi okuyucusundan hatasız geçer', () => {
        for (const set of VERI_SETLERI) {
            const { rapor } = dosyayiCozumle(tabloSatirlariniOku(sablonYaz(set.ad, set.sutunlar.map(s => ({ ad: s.ad, ornek: s.ornek, aciklama: s.aciklama }))), 'a.xlsx', baslikPuani));
            expect([rapor.tur, rapor.kabul, rapor.hatalar, rapor.kullanilmayanSutunlar]).toEqual([set.tur, 1, [], []]);
        }
    });

    it('bir başlık aynı kümede iki alana karşılık gelmez', () => {
        for (const set of VERI_SETLERI) {
            const adlar = set.sutunlar.flatMap(s => [...new Set([s.ad, ...(s.esAdlar ?? [])].map(sade))]);
            expect(adlar.filter((a, i) => adlar.indexOf(a) !== i)).toEqual([]);
        }
    });

    it('boş bölge yerine değer uydurulmaz, başlık ilk satırda olmasa da bulunur, satır numarası dosyadakidir', () => {
        const { rapor, kayitlar } = oku([['Portföy raporu'], [], BASLIK, satir(), satir({ 'Sözleşme No': 'S-2', 'Sözleşme Tutarı (TL)': 'yok' })]);
        expect(kayitlar).toHaveLength(1);
        expect(kayitlar[0]).toMatchObject({ sozlesmeNo: 'S-1', adSoyad: 'Çiğdem Işık', baslangic: '2026-02-01', durum: 'AKTIF', gecikmeGun: 0, bolge: null });
        expect(rapor.hatalar).toEqual([{ satir: 5, neden: 'Sözleşme Tutarı (TL) sayı değil.' }]);
    });

    it.each([
        [{ 'TC Kimlik / VKN': '10000000147' }, 'geçerli bir numara değil'], [{ 'TC Kimlik / VKN': 123456789 }, 'baştaki sıfır'], [{ Durum: 'Bilinmiyor' }, 'Seçenekler: '],
        [{ 'Başlangıç Tarihi': '31.02.2026' }, 'GG.AA.YYYY'], [{ 'Başlangıç Tarihi': '01.02.2099' }, 'ileri bir gün'], [{ 'Vade (Ay)': 12.5 }, 'tam sayı'], [{ 'Gecikme Günü': -1 }, 'eksi olamaz'], [{ 'Ad Soyad / Ünvan': ' ' }, 'boş'],
    ])('%p reddedilir', (ek, neden) => {
        const { rapor } = oku([BASLIK, satir(ek)]);
        expect([rapor.kabul, rapor.yuklenebilir]).toEqual([0, false]);
        expect(rapor.hatalar[0].neden).toContain(neden);
    });

    it('aynı sözleşme dosyada iki kez geçerse ikincisi reddedilir', () => {
        expect(oku([BASLIK, satir(), satir()]).rapor.hatalar).toEqual([{ satir: 3, neden: 'Sözleşme No 2. satırda da var.' }]);
    });

    it('zorunlu sütun yoksa adı bildirilir; tanınmayan dosya hiçbir kümeye benzetilmez', () => {
        expect(oku([BASLIK.filter(b => b !== 'Durum'), satir().filter((_, i) => BASLIK[i] !== 'Durum')]).rapor).toMatchObject({ tur: 'SOZLESME', eksikSutunlar: ['Durum'], yuklenebilir: false });
        expect(oku([['Ürün', 'Adet'], ['Kalem', 3]]).rapor).toMatchObject({ tur: null, yuklenebilir: false });
    });

    it('kimlik ve vergi numarasının denetim hanesine bakılır', () => {
        expect(['10000000146', '1234567890', '10000000145', '0123456780', '1234567891', '12345'].map(kimlikGecerli)).toEqual([true, true, false, false, false, false]);
    });
});
