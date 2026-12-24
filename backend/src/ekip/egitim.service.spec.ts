import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { EgitimService } from './egitim.service';

describe('Ekip eğitimleri', () => {
    const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'm1' }), mufettis = rolKullanicisi(ROL.MUFETTIS, { id: 'u1' });
    const kisi = (id: string) => ({ id, displayName: id, title: null, photoUrl: null, sertifikalar: [], isActive: true });
    const egitim = (id: string, userId: string, ek = {}) => ({
        id, userId, batchId: 'b1', name: 'Eğitim', provider: null, startDate: new Date('2026-03-02'), endDate: new Date('2026-03-03'), hours: 16, status: 'Tamamlandı', user: kisi(userId), batch: { modul: 'AUDIT' }, ...ek,
    });
    const girdi = { name: 'Eğitim', startDate: '2026-03-02', endDate: '2026-03-03', hours: 16, status: 'Tamamlandı' as const, katilimcilar: ['u1', 'u1'] };
    let prisma: any, bildirim: any, servis: EgitimService;
    beforeEach(() => {
        prisma = {
            userTraining: { findMany: jest.fn(async () => []), updateMany: jest.fn(), createMany: jest.fn() },
            trainingBatch: { create: jest.fn(async () => ({ id: 'b1' })), update: jest.fn(), findFirst: jest.fn(async () => ({ name: 'Eğitim', status: 'Planlandı', startDate: new Date(), endDate: new Date(), trainings: [{ userId: 'u1' }] })) },
            $transaction: jest.fn(),
        };
        bildirim = { create: jest.fn() };
        servis = new EgitimService(prisma, { liste: jest.fn(async () => [kisi('u1'), kisi('u2'), { ...kisi('ayrilan'), isActive: false }]) } as any, bildirim);
    });

    it('birlikte verilen eğitim tek satırdır, saat her kişiye bittiği yılda yazılır', async () => {
        prisma.userTraining.findMany.mockResolvedValue([egitim('1', 'u1'), egitim('2', 'u2'), egitim('3', 'u1', { batchId: null, batch: null, startDate: new Date('2025-12-30'), endDate: new Date('2025-12-31'), hours: 4 })]);
        const s = await servis.oku('AUDIT', 2026, mudur);
        expect(s.egitimler).toHaveLength(1);
        expect(s.egitimler[0].katilimcilar.map((k: any) => k.id)).toEqual(['u1', 'u2']);
        expect(s.kisiler.map(k => [k.id, k.tamamlanan, k.oncekiYil])).toEqual([['u1', 16, 4], ['u2', 16, 0]]);
    });

    it('müfettiş yalnızca kendi eğitimlerini görür ve değiştiremez', async () => {
        prisma.userTraining.findMany.mockResolvedValue([egitim('1', 'u1')]);
        const s = await servis.oku('AUDIT', 2026, mufettis);
        expect(prisma.userTraining.findMany.mock.calls[0][0].where.userId).toEqual({ in: ['u1'] });
        expect([s.kisiler.length, s.egitimler[0].duzenlenebilir]).toEqual([1, false]);
    });

    it('ekip dışındaki ya da ayrılmış kişiye eğitim atanmaz', async () => {
        for (const k of ['yabanci', 'ayrilan']) await expect(servis.ata('AUDIT', { ...girdi, katilimcilar: ['u1', k] })).rejects.toThrow('aktif personelinden');
        expect(prisma.trainingBatch.create).not.toHaveBeenCalled();
    });

    it('aynı kişi iki kez yazılmaz ve bildirim alır', async () => {
        await servis.ata('AUDIT', girdi);
        expect(prisma.trainingBatch.create.mock.calls[0][0].data.trainings.create).toHaveLength(1);
        expect(bildirim.create).toHaveBeenCalledTimes(1);
    });

    it('iptal gerekçeyle yapılır, iptal edilen eğitim bir daha değişmez', async () => {
        await expect(servis.iptal('AUDIT', 'b1', ' ')).rejects.toThrow('gerekçesini');
        prisma.trainingBatch.findFirst.mockResolvedValue({ status: 'İptal Edildi', trainings: [] });
        await expect(servis.duzenle('AUDIT', 'b1', girdi, mudur)).rejects.toThrow('İptal edilen');
    });
});
