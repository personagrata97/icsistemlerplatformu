import { ayGunGecerli, kutlamalari } from './kutlama';
import { KutlamaService } from './kutlama.service';

const g = (s: string) => new Date(`${s}T09:00:00`);
const kisi = (ek: object = {}) => ({ id: 'u1', birthDay: null, jobStartDate: null, promotions: [], ...ek });
const tur = (ek: object, gun: string) => kutlamalari(kisi(ek), g(gun)).map(k => [k.tur, k.yil ?? k.unvan ?? null, k.gun]);

describe('Kutlamalar', () => {
    it('doğum günü o gün ve izleyen üç gün kutlanır, yıl sonundan sarkanı da yakalar', () => {
        expect(tur({ birthDay: '12-24' }, '2026-12-24')).toEqual([['DOGUM_GUNU', null, '2026-12-24']]);
        expect(tur({ birthDay: '12-24' }, '2026-12-23')).toEqual([]);
        expect(tur({ birthDay: '12-24' }, '2026-12-28')).toEqual([]);
        expect(tur({ birthDay: '12-31' }, '2027-01-02')).toEqual([['DOGUM_GUNU', null, '2026-12-31']]);
    });
    it('29 Şubat, artık olmayan yılda 28 Şubat sayılır', () => {
        expect(tur({ birthDay: '02-29' }, '2027-02-28')).toHaveLength(1);
        expect(tur({ birthDay: '02-29' }, '2028-02-28')).toEqual([]);
        expect(tur({ birthDay: '02-29' }, '2028-02-29')).toHaveLength(1);
    });
    it('kıdem yılı işe başlangıçtan hesaplanır; ilk gün, ileri tarih ve bozuk tarih kutlanmaz', () => {
        expect(tur({ jobStartDate: '2021-12-24' }, '2026-12-24')).toEqual([['KIDEM', 5, '2026-12-24']]);
        expect(tur({ jobStartDate: '2021-12-24T00:00:00.000Z' }, '2026-12-25')).toEqual([['KIDEM', 5, '2026-12-24']]);
        for (const d of ['2026-12-24', '2027-12-24', 'yok', '']) expect(tur({ jobStartDate: d }, '2026-12-24')).toEqual([]);
    });
    it('terfi bir hafta kutlanır, ileri tarihli terfi önceden duyurulmaz', () => {
        const promotions = [{ id: 'p1', title: 'Başmüfettiş', promotionDate: g('2026-12-20') }];
        expect(tur({ promotions }, '2026-12-24')).toEqual([['TERFI', 'Başmüfettiş', '2026-12-20']]);
        expect(tur({ promotions }, '2026-12-28')).toEqual([]);
        expect(tur({ promotions }, '2026-12-19')).toEqual([]);
    });
    it('takvimde olmayan gün kabul edilmez', () => {
        expect(['02-29', '12-31', '02-30', '13-01', '00-10', '1-1'].map(ayGunGecerli)).toEqual([true, true, false, false, false, false]);
    });

    describe('servis', () => {
        const bugun = new Date(), ayGun = `${String(bugun.getMonth() + 1).padStart(2, '0')}-${String(bugun.getDate()).padStart(2, '0')}`;
        const kur = (kayitli: string[] = []) => {
            const prisma: any = {
                user: { findUnique: jest.fn().mockResolvedValue({ ...kisi({ id: 'ben', birthDay: ayGun }), department: 'Teftiş' }), findMany: jest.fn().mockResolvedValue([{ ...kisi({ id: 'o', birthDay: ayGun }), displayName: 'Ayşe', photoUrl: null }]) },
                kutlamaKaydi: { findMany: jest.fn().mockResolvedValue(kayitli.map(anahtar => ({ anahtar }))), upsert: jest.fn() },
            };
            const bildirim = { create: jest.fn() };
            return { prisma, bildirim, servis: new KutlamaService(prisma, bildirim as any) };
        };
        const anahtar = (id: string) => `DOGUM-${id}-${bugun.getFullYear()}`;

        it('görülen kutlama yeniden açılmaz, ekipten gizleyenler ve ayrılanlar okunmaz, doğum günü dışarı verilmez', async () => {
            const { servis, prisma } = kur([anahtar('ben')]);
            const { benim, ekip } = await servis.oku({ id: 'ben' });
            expect(benim).toEqual([]);
            expect(JSON.stringify(ekip)).not.toContain('birthDay');
            expect(prisma.user.findMany.mock.calls[0][0].where).toMatchObject({ department: 'Teftiş', isActive: true, celebrationsHidden: false });
        });
        it('tebrik bir kez gider; listede olmayan kişiye gitmez', async () => {
            const { servis, bildirim } = kur();
            await servis.tebrikEt({ id: 'ben', displayName: 'Mert' }, anahtar('o'));
            expect(bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'o' }));
            await expect(servis.tebrikEt({ id: 'ben' }, 'DOGUM-baska-2026')).rejects.toThrow('listede değil');
            await expect(kur([anahtar('o')]).servis.tebrikEt({ id: 'ben' }, anahtar('o'))).rejects.toThrow('daha önce');
        });
    });
});
