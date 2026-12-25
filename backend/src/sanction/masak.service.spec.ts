import { MasakService } from './masak.service';
import { AyarDegerleri, TARAMA_AYARLARI } from './tarama-ayarlari';
import {
    acikSenaryolar, cokluSozlesmeTara, devirleriTara, fesihleriTara, gelirleriTara, hareketleriTara, ortakBilgileriTara, SENARYOLAR, tahsisatlariTara, TarananDevir, TarananHareket, uyruklariTara,
} from './vaka/senaryolar';

const ayar = (degisen: Record<string, string> = {}): AyarDegerleri => {
    const metin = (kod: string) => degisen[kod] ?? TARAMA_AYARLARI.find(a => a.kod === kod)!.varsayilan;
    return { metin, sayi: kod => Number(metin(kod)) };
};
const gun = (g: string) => new Date(`${g}T09:00:00Z`);
const odeme = (id: string, tarih: string, tutar: number, ek: Partial<TarananHareket> = {}): TarananHareket => ({
    hareket_id: id, tarih: gun(tarih), tutar, tip: 'TAKSIT_ODEMESI', alacakliTuru: 'MUSTERI', alacakliAdSoyad: null, alacakliIban: null, ibanSahipligiDogrulandi: true,
    kanal: null, odeyenAdSoyad: null, odeyenOzeti: null, sozlesme: { musteri_id: 'M-1', musteri: { musteriTuru: 'GERCEK', ad_soyad: 'Işık Çelik', kimlikOzeti: 'K-1', uyruk: 'TR' } }, ...ek,
});
const devir = (id: string, tarih: string, ek: Partial<TarananDevir> = {}, sozlesme: Partial<TarananDevir['sozlesme']> = {}): TarananDevir => ({
    id, sozlesme_id: 'S-1', tarih: gun(tarih), devredenAd: 'Ali Can', devredenOzeti: null, devralanAd: 'Veli Er', devralanOzeti: null, yakinlik: null, ...ek,
    sozlesme: { musteri_id: 'M-1', toplam_tutar: 900000, baslangic_tarihi: gun('2026-01-01'), tahsisat_hakedis_tarihi: null, teslim_tarihi_planlanan: null, teslim_tarihi_gerceklesen: null, ...sozlesme },
});
const BAS = gun('2026-12-01');

describe('Tarama senaryoları', () => {
    it('Eşiğe ulaşan tek ödeme uyarı üretir, altındaki üretmez', () => {
        const u = hareketleriTara([odeme('H1', '2026-12-05', 500000), odeme('H2', '2026-12-20', 499999.99)], ayar(), BAS);
        expect(u.map(x => [x.senaryo, x.anahtar])).toEqual([['YUKSEK_TUTAR', 'H1']]);
        expect(hareketleriTara([odeme('H2', '2026-12-20', 499999.99)], ayar({ yuksekTutarEsigi: '400000' }), BAS)).toHaveLength(1);
    });

    it('Parçalı ödemede uyarıyı eşiği aşan ödeme üretir; dizinin sonraki ödemesi ikinci uyarı doğurmaz', () => {
        const dizi = [odeme('A', '2026-12-05', 200000), odeme('B', '2026-12-07', 200000), odeme('C', '2026-12-09', 200000), odeme('D', '2026-12-10', 200000)];
        const u = hareketleriTara(dizi, ayar(), BAS);
        expect(u).toMatchObject([{ senaryo: 'PARCALI_ODEME', anahtar: 'PARCALI-C', tutar: 600000 }]);
        expect(hareketleriTara([dizi[0], dizi[1], odeme('C', '2026-12-13', 200000)], ayar(), BAS)).toHaveLength(0);
    });

    it('Taranan dönemden önceki ödemeler toplama girer ama kendisi uyarı üretmez', () => {
        const u = hareketleriTara([odeme('A', '2026-11-26', 300000), odeme('B', '2026-11-28', 100000), odeme('C', '2026-12-02', 150000), odeme('E', '2026-11-20', 900000)], ayar(), BAS);
        expect(u.map(x => x.anahtar)).toEqual(['PARCALI-C']);
    });

    it('İade başkasına, tahsisat satıcı dışında birine ödenirse uyarı üretir; satıcıya ödenen tahsisat ve müşteriye ödenen iade üretmez', () => {
        const tara = (tip: string, alacakliTuru: string, ek: Partial<TarananHareket> = {}) => hareketleriTara([odeme('X', '2026-12-05', 1000, { tip, alacakliTuru, alacakliAdSoyad: 'Ali Can', ...ek })], ayar(), BAS).map(u => u.aciklama);
        expect(tara('FESIH_IADESI', 'UCUNCU_TARAF', { alacakliIban: 'TR', ibanSahipligiDogrulandi: false })).toEqual(['Ali Can için 1.000\u00a0TL fesih iadesi: alacaklı sözleşmenin tarafı değil, IBAN’ın alacaklıya ait olduğu doğrulanmamış.']);
        expect(tara('TAHSISAT_ODEMESI', 'MUSTERI')).toEqual(['Ali Can için 1.000\u00a0TL tahsisat ödemesi: tahsisat satıcıya değil müşteriye ödeniyor.']);
        expect(tara('TAHSISAT_ODEMESI', 'UCUNCU_TARAF')[0]).toContain('üçüncü bir kişiye');
        expect([...tara('TAHSISAT_ODEMESI', 'SATICI'), ...tara('TAHSISAT_ODEMESI', 'GERCEK_KISI'), ...tara('CAYMA_IADESI', 'MUSTERI')]).toEqual([]);
    });

    it('Satıcıya yapılan yüksek tutarlı tahsisat ödemesi müşterinin ödemesi sayılmaz', () => {
        expect(hareketleriTara([odeme('T', '2026-12-05', 3000000, { tip: 'TAHSISAT_ODEMESI', alacakliTuru: 'SATICI' })], ayar(), BAS)).toEqual([]);
    });

    it('Nakit ödemeler birikince uyarı üretir, öteki kanallar sayılmaz', () => {
        const nakit = { kanal: 'NAKIT' }, l = [odeme('A', '2026-11-20', 120000, nakit), odeme('B', '2026-12-10', 80000, nakit), odeme('C', '2026-12-11', 400000, { kanal: 'HAVALE_EFT' })];
        expect(hareketleriTara(l, ayar(), BAS).filter(u => u.senaryo === 'NAKIT')).toMatchObject([{ anahtar: 'NAKIT-B', tutar: 200000 }]);
        expect(hareketleriTara([l[0], odeme('B', '2026-12-25', 80000, nakit)], ayar(), BAS)).toEqual([]);
    });

    it('Müşteri dışında üç ayrı kişinin yatırması uyarı üretir; müşterinin kendisi, aynı kişi ve bildirilmeyen ödeyen sayılmaz', () => {
        const yatir = (id: string, odeyenAdSoyad: string | null, odeyenOzeti: string | null = null) => odeme(id, '2026-12-05', 1000, { odeyenAdSoyad, odeyenOzeti });
        const kisi = (l: TarananHareket[]) => hareketleriTara(l, ayar(), BAS).filter(u => u.senaryo === 'FARKLI_KISILER');
        const l = [yatir('A', 'IŞIK ÇELİK'), yatir('B', 'Işık Ç.', 'K-1'), yatir('C', null), yatir('D', 'Ali Can', 'K-2'), yatir('E', 'A. Can', 'K-2'), yatir('F', 'Veli Er')];
        expect(kisi(l)).toEqual([]);
        expect(kisi([...l, yatir('G', 'Ece Su')])).toMatchObject([{ anahtar: 'KISILER-G', tutar: 4000 }]);
    });

    it('Yabancı uyruklu müşterinin ödemesini başkası yaparsa uyarı üretir', () => {
        const yabanci = (odeyenAdSoyad: string) => hareketleriTara([odeme('A', '2026-12-05', 1000, { odeyenAdSoyad, sozlesme: { musteri_id: 'M-1', musteri: { musteriTuru: 'GERCEK', ad_soyad: 'John Doe', kimlikOzeti: null, uyruk: 'DE' } } })], ayar(), BAS);
        expect(yabanci('Ali Can')).toMatchObject([{ senaryo: 'YABANCI_ODEME', anahtar: 'YABANCI-A' }]);
        expect(yabanci('JOHN DOE')).toEqual([]);
    });

    describe('Devir', () => {
        const turler = (l: TarananDevir[], a = ayar()) => devirleriTara(l, a).map(u => u.senaryo);
        it.each([
            ['hakedişe 90 gün kala', { tahsisat_hakedis_tarihi: gun('2026-08-30') }, '90 gün kala'], ['hakedişten sonra, ödenmeden', { tahsisat_hakedis_tarihi: gun('2026-03-01') }, 'tahsisat hakkı doğduktan 92 gün sonra, tahsisat ödenmeden'],
            ['yalnız planlanan tarih', { teslim_tarihi_planlanan: gun('2026-07-01') }, 'planlanan tahsisata 30 gün kala'], ['tahsisattan hemen sonra', { teslim_tarihi_gerceklesen: gun('2026-05-22') }, 'tahsisattan 10 gün sonra'],
            ['tahsisat günü', { teslim_tarihi_gerceklesen: gun('2026-06-01') }, 'tahsisat günü'],
        ])('%s yakalanır', (_, s, metin) => {
            const u = devirleriTara([devir('D', '2026-06-01', {}, s)], ayar());
            expect(u).toMatchObject([{ senaryo: 'TAHSISAT_DEVRI', anahtar: 'TAHSISAT-DEVIR-D' }]);
            expect(u[0].aciklama).toContain(metin);
        });
        it('tahsisata uzak ya da tarihi bilinmeyen devir uyarı üretmez', () => {
            expect(turler([devir('A', '2026-06-01', {}, { tahsisat_hakedis_tarihi: gun('2026-08-31') }), devir('B', '2026-06-01', { sozlesme_id: 'S-2' }), devir('C', '2026-06-01', { sozlesme_id: 'S-3' }, { teslim_tarihi_gerceklesen: gun('2026-01-05') })])).toEqual([]);
        });
        it('başlangıçtan sonraki 60 gün içindeki devir uyarı üretir', () => {
            expect(turler([devir('A', '2026-03-02')])).toEqual(['ERKEN_DEVIR']);
            expect(turler([devir('A', '2026-03-03')])).toEqual([]);
        });
        it('aynı sözleşmenin, aynı devredenin ya da aynı devralanın bir yıldaki ikinci devri uyarı üretir; aynı devir iki nedenle tek uyarıdır', () => {
            expect(devirleriTara([devir('A', '2026-04-01'), devir('B', '2026-09-01')], ayar()).map(u => u.anahtar)).toEqual(['SIK-DEVIR-B']);
            expect(turler([devir('A', '2026-04-01', { devredenOzeti: 'K-1' }), devir('B', '2026-09-01', { sozlesme_id: 'S-2', devredenOzeti: 'K-1' })])).toEqual(['SIK_DEVIR']);
            const ikisi = devirleriTara([devir('A', '2026-04-01', { devralanOzeti: 'K-1' }), devir('B', '2026-09-01', { devralanOzeti: 'K-1' })], ayar());
            expect(ikisi).toHaveLength(1);
            expect(ikisi[0].aciklama).toMatch(/2 kez devredildi.*2 sözleşme devraldı/);
            expect(turler([devir('A', '2026-04-01'), devir('B', '2026-09-01', { sozlesme_id: 'S-2' })])).toEqual([]);
        });
    });

    describe('Tahsisat', () => {
        const s = { sozlesme_id: 'S-1', musteri_id: 'M-1', toplam_tutar: 1000000, tahsisat_hakedis_tarihi: null, teslim_tarihi_planlanan: null, teslim_tarihi_gerceklesen: gun('2026-06-01') };
        const tara = (odemeler: [string, number][], ek: object = {}) => tahsisatlariTara([{ ...s, ...ek, odeme_hareketleri: odemeler.map(([t, tutar]) => ({ tarih: gun(t), tutar })) }], ayar()).map(u => [u.senaryo, u.tutar]);
        it('tahsisattan önceki 60 günde tutarın dörtte biri yatırılırsa uyarı üretir', () => {
            expect(tara([['2026-04-02', 100000], ['2026-05-30', 150000]])).toEqual([['TOPLU_ODEME', 250000]]);
            expect(tara([['2026-04-01', 100000], ['2026-05-30', 150000]])).toEqual([]);
            expect(tara([['2026-05-30', 300000]], { teslim_tarihi_gerceklesen: null, tahsisat_hakedis_tarihi: gun('2026-06-01') })).toEqual([['TOPLU_ODEME', 300000]]);
        });
        it('tahsisattan sonraki 180 günde borcun büyük bölümü ödenirse uyarı üretir', () => {
            expect(tara([['2026-06-02', 200000], ['2026-11-28', 200000]])).toEqual([['ERKEN_KAPAMA', 400000]]);
            expect(tara([['2026-06-02', 200000], ['2026-11-29', 200000]])).toEqual([]);
        });
        it('tahsisat tarihi ya da tutarı olmayan sözleşme taranmaz', () => {
            expect([...tara([['2026-05-30', 900000]], { teslim_tarihi_gerceklesen: null }), ...tara([['2026-05-30', 900000]], { toplam_tutar: 0 })]).toEqual([]);
        });
    });

    it('Yüksek tutarlı sözleşmenin 90 gün içinde feshi ve bir yılda ikinci fesih', () => {
        const f = (id: string, talep: string | null, iptal: string | null = null, tutar = 900000, sube: string | null = null) => ({ sozlesme_id: id, musteri_id: 'M-1', toplam_tutar: tutar, baslangic_tarihi: gun('2026-10-01'), fesihTalepTarihi: talep ? gun(talep) : null, iptal_tarihi: iptal ? gun(iptal) : null, sube });
        expect(fesihleriTara([f('S-1', '2026-12-30')], ayar()).map(x => x.anahtar)).toEqual(['FESIH-S-1']);
        expect(fesihleriTara([f('S-1', '2026-12-31')], ayar())).toEqual([]);
        expect(fesihleriTara([f('S-1', null, '2026-10-05', 400000)], ayar())).toEqual([]);
        const iki = fesihleriTara([f('S-1', null, '2026-10-05', 400000, 'Kadıköy'), f('S-2', '2026-11-05', null, 400000, 'Aydın')], ayar());
        expect(iki).toMatchObject([{ senaryo: 'TEKRARLI_FESIH', anahtar: 'TEKRAR-FESIH-S-2', tutar: 800000 }]);
        expect(iki[0].aciklama).toBe('Bir yıl içinde 2 sözleşmesi feshedildi, hepsi aynı tutarda, 2 ayrı şubede: S-1, S-2.');
    });

    it('Kısa aralıklarla yapılan sözleşmeler; araya uzun süre girince uyarı üretmez', () => {
        const s = (id: string, t: string, tutar = 500000) => ({ sozlesme_id: id, musteri_id: 'M-1', toplam_tutar: tutar, baslangic_tarihi: gun(t), sube: null });
        expect(cokluSozlesmeTara([s('A', '2026-01-01'), s('B', '2026-02-01'), s('C', '2026-06-01'), s('D', '2026-06-05')], ayar()).map(x => x.anahtar)).toEqual(['HACIM-C']);
        expect(cokluSozlesmeTara([s('A', '2026-01-01'), s('B', '2026-02-01'), s('C', '2026-08-01')], ayar())).toEqual([]);
        expect(cokluSozlesmeTara([s('A', '2026-01-01'), s('B', '2026-02-01'), s('C', '2026-03-01', 499999)], ayar())).toEqual([]);
    });

    it('Beyan edilen geliri aşan ödeme', () => {
        const g = (odenen: number, oran = '100') => gelirleriTara([{ musteriId: 'M-1', aylikGelir: 10000, odenen }], ayar({ gelirOrani: oran }), BAS).map(x => x.anahtar);
        expect([g(120000), g(120001), g(120001, '200')]).toEqual([[], ['GELIR-M-1-2026'], []]);
    });

    it('Aynı telefonu bildiren bağımsız müşteriler; aynı risk grubu bir sayılır', () => {
        const m = (musteri_id: string, risk_grubu_kodu: string | null = null) => ({ musteri_id, risk_grubu_kodu, created_at: BAS });
        const tara = (...musteriler: ReturnType<typeof m>[]) => ortakBilgileriTara([{ alan: 'telefon', ozet: 'abc', musteriler }], ayar());
        expect(tara(m('A', 'AİLE'), m('B', 'AİLE'), m('C'))).toEqual([]);
        expect(tara(m('A'), m('B'), m('C'))).toMatchObject([{ senaryo: 'ORTAK_ILETISIM', musteriId: 'C', anahtar: 'ORTAK-telefon-abc-3' }]);
    });

    it('Riskli ülke uyruğu', () => {
        const m = [{ musteri_id: 'M-1', uyruk: ' ir ' }, { musteri_id: 'M-2', uyruk: 'DE' }, { musteri_id: 'M-3', uyruk: null }];
        expect(uyruklariTara(m, ayar(), BAS).map(x => x.anahtar)).toEqual(['UYRUK-M-1-IR']);
    });

    it('Kapatılan senaryo uyarı üretmez, ötekiler sürer', () => {
        const u = [...hareketleriTara([odeme('H1', '2026-12-05', 500000)], ayar(), BAS), ...uyruklariTara([{ musteri_id: 'M-1', uyruk: 'IR' }], ayar(), BAS)];
        expect(acikSenaryolar(u, ayar())).toHaveLength(2);
        expect(acikSenaryolar(u, ayar({ ulkeUyarisi: '0' })).map(x => x.senaryo)).toEqual(['YUKSEK_TUTAR']);
        expect(acikSenaryolar(u, ayar({ yuksekTutarUyarisi: '0' })).map(x => x.senaryo)).toEqual(['RISKLI_ULKE']);
        for (const s of Object.values(SENARYOLAR)) expect(TARAMA_AYARLARI.find(a => a.kod === s.ayar)).toMatchObject({ birim: 'EVET_HAYIR', grup: 'SENARYO' });
    });
});

describe('Süre hatırlatması', () => {
    it.each([[6, 0], [5, 1], [4, 0], [2, 1], [0, 1], [-3, 1]])('%i iş günü kala', async (kalan, sayi) => {
        const vakalar = { suresiIsleyenler: jest.fn().mockResolvedValue([{ id: 'v', sure: { kalan } }]), isBildir: jest.fn() };
        await new MasakService({} as any, vakalar as any).sureleriHatirlat();
        expect(vakalar.isBildir).toHaveBeenCalledTimes(sayi);
        // Bildirimde vakanın ne olduğu yazmaz.
        if (sayi) expect(vakalar.isBildir.mock.calls[0][3]).not.toMatch(/şüpheli|bildirim|vaka|müşteri/i);
    });
});
