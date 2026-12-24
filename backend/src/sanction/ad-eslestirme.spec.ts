import { AranacakKisi, ListeDizini, ListeKaydi, adiSadelestir, dogumUyumu, tcknGecerli } from './ad-eslestirme';

const kayit = (ad: string, ek: Partial<ListeKaydi> = {}): ListeKaydi => ({ id: ad, ad, digerAdlar: [], dogumTarihleri: [], kimlikler: [], ...ek });
const ara = (liste: ListeKaydi, kisi: AranacakKisi | string) => new ListeDizini([liste]).ara(typeof kisi === 'string' ? { ad: kisi } : kisi, 85)[0];
const gun = (t: string) => new Date(`${t}T00:00:00Z`);

describe('Ad eşleştirme', () => {
    it.each([
        ['YILMAZ AHMET', 'Ahmet Yılmaz'], ['MOHAMMAD AL HASAN', 'Muhammed Hasan'], ['Mohamed Salah Hussein', 'Mehmet Salah Hüseyin'], ['Usama BEN LADIN', 'Usame Bin Ladin'],
        ['Abd al-Rahman al-Nuaymi', 'Abdurrahman Nuaimi'], ['Abdul Karim Haddad', 'Abdülkerim Haddad'], ['Yousef Al-Jabri', 'Yusuf Jabri'], ['Khalid Shaikh Mahmoud', 'Halid Şeyh Mahmud'],
        ['Sergey Vladimirovich IVANOV', 'Sergei Vladimiroviç İvanov'], ['Müller GmbH Handel', 'Muller Handel'], ['José Ramírez Peña', 'Jose Ramirez Pena'], ['Muhsin Fadhil Ayed Ashour Al-Fadhli', 'Muhsin Fadıl Ayid Aşur Fadli'],
        ['ÖRNEK TİCARET LİMİTED ŞİRKETİ', 'Örnek Ticaret Ltd. Şti.'], ['Abdulkadir Demirtas', 'Abdul Kadir Demirtaş'],
    ])('%s ile %s aynı kişi olabilir', (liste, musteri) => expect(ara(kayit(liste), musteri)?.skor).toBeGreaterThanOrEqual(85));

    it.each([['MEHMET YILMAZ', 'Mehmet Yıldız'], ['MEHMET ALİ KAYA', 'Mehmet Ali Kara'], ['Hasan', 'Hasan Demir'], ['AHMET KAYA', 'Ayşe Kaya'], ['Ali Hassan Al-Majid', 'Hasan Demir'], ['Global Trading Company', 'Anadolu Trading Company']])(
        '%s ile %s ayrı kişidir', (liste, musteri) => expect(ara(kayit(liste), musteri)).toBeUndefined());

    it('adı ve sayısı aynı olan kayıt en yüksek puanı alır, diğer adla bulunan bunu belirtir', () => {
        expect(ara(kayit('Ahmet Örnekoğlu'), 'AHMET ÖRNEKOĞLU')).toMatchObject({ skor: 97, tur: 'TAM' });
        expect(ara(kayit('Başka Birisi', { digerAdlar: [{ ad: 'Ahmet Örnekoğlu' }] }), 'Ahmet Örnekoğlu')).toMatchObject({ skor: 95, tur: 'TAKMA_AD', eslesenAd: 'Ahmet Örnekoğlu' });
    });

    it('zayıf takma ad yalnızca bütünüyle aynıysa sayılır', () => {
        const k = kayit('Başka Birisi', { digerAdlar: [{ ad: 'Kara Kartal', zayif: true }, { ad: 'Hasan', zayif: true }] });
        expect(ara(k, 'Kara Kartal')).toMatchObject({ skor: 88 });
        expect(ara(k, 'Kara Kartal Demir')).toBeUndefined();
        expect(ara(k, 'Hasan')).toBeUndefined();
    });

    it('kimlik numarası tutan kayıt adı farklı olsa da bulunur, TCKN farklıysa adı aynı olan elenir', () => {
        const k = kayit('Ahmet Örnekoğlu', { kimlikler: ['10000000146'] });
        expect(ara(k, { ad: 'Bambaşka Ad', kimlikler: ['10000000146'] })).toMatchObject({ skor: 100, tur: 'KIMLIK' });
        expect(ara(k, { ad: 'Ahmet Örnekoğlu', kimlikler: ['11111111110'] })).toBeUndefined();
        expect(ara(k, 'Ahmet Örnekoğlu')?.skor).toBe(97);
        expect(ara(kayit('Ahmet Örnekoğlu', { kimlikler: ['U12345678'] }), { ad: 'Ahmet Örnekoğlu', kimlikler: ['10000000146'] })?.skor).toBe(97);
    });

    it('doğum tarihi tutmasa da adı aynı olan kayıt incelemede kalır, benzer olan elenir', () => {
        const k = kayit('Ahmet Örnekoğlu', { dogumTarihleri: ['1960-05-12'] });
        expect(ara(k, { ad: 'Ahmet Örnekoğlu', dogumTarihi: gun('1960-05-12') })?.skor).toBe(99);
        expect(ara(k, { ad: 'Ahmet Örnekoğlu', dogumTarihi: gun('1990-05-12') })?.skor).toBe(88);
        expect(ara(k, { ad: 'Ahmet Can Örnekoğlu', dogumTarihi: gun('1990-05-12') })).toBeUndefined();
    });

    it('listedeki doğum tarihi yıl, aralık ya da birden çok gün olabilir', () => {
        expect(dogumUyumu(gun('1960-05-12'), ['1960'])).toBe(0);
        expect(dogumUyumu(gun('1961-05-12'), ['1960'])).toBe(0);
        expect(dogumUyumu(gun('1938-01-01'), ['1935/1940'])).toBe(0);
        expect(dogumUyumu(gun('1950-01-01'), ['1935/1940'])).toBe(-1);
        expect(dogumUyumu(gun('1960-05-12'), ['1959-01-01', '1960-05-12'])).toBe(1);
        expect(dogumUyumu(null, ['1960'])).toBe(0);
    });

    it('gemi ve uçaklar kişilerle karşılaştırılmaz, şirketlerle karşılaştırılır', () => {
        const gemi = kayit('Deniz Yıldızı', { tur: 'DIGER' });
        expect(ara(gemi, { ad: 'Deniz Yıldızı', tuzel: false })).toBeUndefined();
        expect(ara(gemi, { ad: 'Deniz Yıldızı AŞ', tuzel: true })?.skor).toBe(97);
    });

    it('şirket türü adın her yazımında ayıklanır', () => {
        expect(ara(kayit(`Örnek Yapı ${['A.', 'Ş.'].join(' ')}`), 'ÖRNEK YAPI ANONİM ŞİRKETİ')?.skor).toBe(97);
        expect(adiSadelestir('ISIK, Çağrı-Öğüt')).toBe('ISIK CAGRI OGUT');
    });

    it('rakam ya da tek harfle ayrılan ünvanlar karışmaz', () => {
        expect(ara(kayit('Depo 1 Lojistik'), 'Depo 2 Lojistik')?.skor ?? 0).toBeLessThan(90);
        expect(ara(kayit('Kişi 1'), 'Kişi 2')).toBeUndefined();
        expect(ara(kayit('Kişi 1'), 'Kişi 11')).toBeUndefined();
        expect(ara(kayit('A Yapı'), 'B Yapı')).toBeUndefined();
        expect(ara(kayit('Ahmet Örnekoğlu'), 'Ahmet M. Örnekoğlu')?.skor).toBe(97);
    });

    it('TCKN denetim basamakları', () => {
        expect(tcknGecerli('10000000146')).toBe(true);
        expect(tcknGecerli('10000000147')).toBe(false);
    });
});
