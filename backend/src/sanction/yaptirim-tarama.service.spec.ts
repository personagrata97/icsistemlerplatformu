import { YaptirimTaramaService } from './yaptirim-tarama.service';

describe('Yaptırım taraması', () => {
    const musteri = { musteri_id: 'm1', ad_soyad: 'Ahmet Örnekoğlu', dogumTarihi: null, tckn: null, vergiNo: null, pasaportNo: null, musteriTuru: 'GERCEK' };
    const kur = (eskiler: object[] = [], kayitlar: object[] = [{ id: 'k1', tur: 'GERCEK', adSoyad: 'Ahmet Örnekoğlu', takmaAdlar: null, dogumTarihleri: null, kimlikler: null }]) => {
        const prisma = {
            sanctionParameter: { findMany: jest.fn().mockResolvedValue([]) },
            sanctionList: { findMany: jest.fn().mockResolvedValue([{ kod: 'A', sonGuncelleme: null }]) },
            sanctionEntity: { findMany: jest.fn().mockResolvedValue(kayitlar) },
            sanctionScreening: { create: jest.fn().mockResolvedValue({ id: 't1' }), update: jest.fn() },
            musteri: { findMany: jest.fn().mockResolvedValueOnce([musteri]).mockResolvedValue([]) },
            sanctionMatch: { findMany: jest.fn().mockResolvedValue(eskiler.map(e => ({ musteriId: 'm1', entityId: 'k1', skor: 97, kararTarihi: new Date('2026-06-01'), entity: { kimlikDegisimi: new Date('2026-01-01') }, ...e }))), createMany: jest.fn() },
        };
        const bildirim = { notifyByPermission: jest.fn() };
        return { prisma, bildirim, servis: new YaptirimTaramaService(prisma as any, bildirim as any, { createLog: jest.fn() } as any) };
    };

    it('eşleşmeleri bir kez yazar, tek bildirim gönderir', async () => {
        const { prisma, bildirim, servis } = kur();
        expect(await servis.tara('Deneme', 'MANUEL')).toEqual({ screeningId: 't1', tarananKayitSayisi: 1, eslesmeSayisi: 1, kesin: 1 });
        expect(prisma.sanctionMatch.createMany.mock.calls[0][0].data).toEqual([expect.objectContaining({ musteriId: 'm1', entityId: 'k1', durum: 'ACIK', eslesenAd: 'Ahmet Örnekoğlu' })]);
        expect(bildirim.notifyByPermission).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['açık eşleşme', { durum: 'ACIK' }, 0], ['doğrulanmış eşleşme', { durum: 'DOGRULANDI' }, 0], ['yanlış bulunan eşleşme', { durum: 'YANLIS_ESLESME' }, 0],
        ['karardan sonra liste kaydı değişmiş', { durum: 'YANLIS_ESLESME', entity: { kimlikDegisimi: new Date('2026-07-01') } }, 1], ['benzerlik artmış', { durum: 'YANLIS_ESLESME', skor: 88 }, 1],
    ])('%s: %#', async (_, eski, beklenen) => expect((await kur([eski]).servis.tara('Deneme', 'PERIYODIK')).eslesmeSayisi).toBe(beklenen));

    it('liste boşken tarama yapılmaz', () => expect(kur([], []).servis.tara('Deneme', 'MANUEL')).rejects.toThrow('kayıt yok'));
});
