import { ayGunGecerli, ekipCumlesi, iyelik, kutlamalari } from './kutlama';
import { KutlamaService } from './kutlama.service';

const EKIP = { permissions: [{ module: 'AUDIT', action: 'VIEW', scope: 'ALL' }] };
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

    it('ekibe yazılan cümle ada ve güne göre kurulur', () => {
        expect(['Elif Kılıç', 'Ayşe', 'Selim Kaya', 'Burak Şahin', 'Umut Koç', 'Ali Gül', 'Ece Ülkü', 'Cem Doğu'].map(iyelik)).toEqual(["Elif Kılıç'ın", "Ayşe'nin", "Selim Kaya'nın", "Burak Şahin'in", "Umut Koç'un", "Ali Gül'ün", "Ece Ülkü'nün", "Cem Doğu'nun"]);
        const c = (k: object, gun: string) => ekipCumlesi({ anahtar: 'a', gun: '2026-12-22', ...k } as any, 'Selim Kaya', g(gun));
        expect(c({ tur: 'DOGUM_GUNU' }, '2026-12-22')).toBe("Bugün Selim Kaya'nın doğum günü");
        expect(c({ tur: 'DOGUM_GUNU' }, '2026-12-23')).toBe("Dün Selim Kaya'nın doğum günüydü");
        expect(c({ tur: 'DOGUM_GUNU' }, '2026-12-24')).toBe("Salı günü Selim Kaya'nın doğum günüydü");
        expect(c({ tur: 'KIDEM', yil: 5 }, '2026-12-22')).toBe('Selim Kaya bugün kurumda 5. yılını doldurdu');
        expect(c({ tur: 'TERFI', unvan: 'Başmüfettiş' }, '2026-12-24')).toBe('Selim Kaya terfi etti, yeni ünvanı Başmüfettiş');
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
            const { benim, ekip } = await servis.oku({ id: 'ben', ...EKIP });
            expect(benim).toEqual([]);
            expect(JSON.stringify(ekip)).not.toContain('birthDay');
            expect(prisma.user.findMany.mock.calls[0][0].where).toMatchObject({ department: 'Teftiş', isActive: true, celebrationsHidden: false });
        });
        it('birim çalışanına kutlama gösterilmez', async () => {
            const { servis, prisma } = kur();
            expect(await servis.oku({ id: 'ben', permissions: [{ module: 'AUDIT', action: 'UNIT_RESPOND', scope: 'DEPARTMENT' }] })).toEqual({ benim: [], ekip: [] });
            expect(prisma.user.findMany).not.toHaveBeenCalled();
        });
        it('tebrik bir kez gider; listede olmayan kişiye gitmez', async () => {
            const { servis, bildirim } = kur();
            await servis.tebrikEt({ id: 'ben', displayName: 'Mert', ...EKIP }, { anahtar: anahtar('o'), mesaj: ' İyi ki varsın ' });
            expect(bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'o', title: 'Mert sizi kutladı', description: 'İyi ki varsın' }));
            await expect(servis.tebrikEt({ id: 'ben', ...EKIP }, { anahtar: 'DOGUM-baska-2026', mesaj: 'x' })).rejects.toThrow('listede değil');
            await expect(kur([anahtar('o')]).servis.tebrikEt({ id: 'ben', ...EKIP }, { anahtar: anahtar('o'), mesaj: 'x' })).rejects.toThrow('daha önce');
        });
    });
});
