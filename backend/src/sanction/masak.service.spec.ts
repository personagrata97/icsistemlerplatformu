import { MasakService } from './masak.service';
import { AyarDegerleri, TARAMA_AYARLARI } from './tarama-ayarlari';
import { acikSenaryolar, cokluSozlesmeTara, hareketleriTara, SENARYOLAR, sozlesmeleriTara, TarananHareket, TarananSozlesme, uyruklariTara } from './vaka/senaryolar';

const ayar = (degisen: Record<string, string> = {}): AyarDegerleri => {
    const metin = (kod: string) => degisen[kod] ?? TARAMA_AYARLARI.find(a => a.kod === kod)!.varsayilan;
    return { metin, sayi: kod => Number(metin(kod)) };
};
const gun = (g: string) => new Date(`${g}T09:00:00Z`);
const odeme = (id: string, tarih: string, tutar: number, ek: Partial<TarananHareket> = {}): TarananHareket => ({
    hareket_id: id, tarih: gun(tarih), tutar, tip: 'TAKSIT_ODEMESI', alacakliTuru: 'MUSTERI', alacakliAdSoyad: null, alacakliIban: null, ibanSahipligiDogrulandi: true, sozlesme: { musteri_id: 'M-1', musteri: { musteriTuru: 'GERCEK' } }, ...ek,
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

    it('Üçüncü kişiye ve sahibi doğrulanmamış IBAN’a ödeme', () => {
        const u = hareketleriTara([odeme('X', '2026-12-05', 1000, { alacakliTuru: 'UCUNCU_TARAF', alacakliAdSoyad: 'Ali Can', alacakliIban: 'TR', ibanSahipligiDogrulandi: false })], ayar(), BAS);
        expect(u).toMatchObject([{ senaryo: 'UCUNCU_KISI', anahtar: 'IBAN-X' }]);
        expect(u[0].aciklama).toBe('Ali Can için 1.000 TL: alacaklı sözleşmenin tarafı değil, IBAN’ın alacaklıya ait olduğu doğrulanmamış.');
    });

    it('Hem devir hem fesih olan sözleşme iki ayrı uyarı üretir; süresi geçen üretmez', () => {
        const s: TarananSozlesme = { sozlesme_id: 'S-1', musteri_id: 'M-1', toplam_tutar: 900000, baslangic_tarihi: gun('2026-10-01'), devirVarMi: true, devirTarihi: gun('2026-11-30'), devralanAdSoyad: 'Veli Er', fesihTalepTarihi: gun('2026-12-30') };
        expect(sozlesmeleriTara([s], ayar()).map(x => x.anahtar)).toEqual(['DEVIR-S-1', 'FESIH-S-1']);
        expect(sozlesmeleriTara([{ ...s, devirTarihi: gun('2026-12-01'), fesihTalepTarihi: gun('2026-12-31') }], ayar())).toHaveLength(0);
        expect(sozlesmeleriTara([{ ...s, devirVarMi: false, toplam_tutar: 400000 }], ayar())).toHaveLength(0);
    });

    it('Çok sayıda sözleşme ve riskli ülke', () => {
        expect(cokluSozlesmeTara([{ musteri_id: 'M-1', adet: 3, tutar: 1500000 }, { musteri_id: 'M-2', adet: 3, tutar: 1499999 }, { musteri_id: 'M-3', adet: 2, tutar: 9e6 }], ayar(), BAS).map(x => x.musteriId)).toEqual(['M-1']);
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
