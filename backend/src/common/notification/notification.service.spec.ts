import { NotificationService } from './notification.service';

describe('Bildirimler', () => {
    const kur = () => {
        const notification = { create: jest.fn(async ({ data }: any) => data), findMany: jest.fn(async () => []), count: jest.fn(async (_: any) => 3), updateMany: jest.fn(async () => ({ count: 1 })), groupBy: jest.fn(async () => [{ category: 'İzin' }, { category: 'Bulgu' }]) };
        const user = { findMany: jest.fn(async () => [{ id: 'a' }, { id: 'b' }]) };
        return { notification, user, servis: new NotificationService({ notification, user } as any) };
    };

    it('konusu verilmeyen bildirim modülünün adını alır', async () => {
        const { servis } = kur();
        expect(await servis.create({ userId: 'a', title: 'T', description: 'D', module: 'control' })).toMatchObject({ category: 'İç Kontrol', type: 'info', module: 'control' });
        expect(await servis.create({ userId: 'a', title: 'T', description: 'D' })).toMatchObject({ category: 'Genel', module: 'audit' });
        expect(await servis.create({ userId: 'a', title: 'T', description: 'D', category: 'İzin' })).toMatchObject({ category: 'İzin' });
    });

    it('yetkiyi taşıyan herkese gönderilir; yetkili yoksa sessizce geçilir', async () => {
        const { servis, notification, user } = kur();
        await servis.notifyByPermission('RISK:EDIT', { title: 'T', description: 'D' });
        expect(notification.create).toHaveBeenCalledTimes(2);
        user.findMany.mockResolvedValue([]);
        await servis.notifyByPermission('RISK:EDIT', { title: 'T', description: 'D' });
        expect(notification.create).toHaveBeenCalledTimes(2);
    });

    it('liste yalnızca kişinin kendi bildirimlerini sayfalar, sayılar süzgeçten etkilenmez', async () => {
        const { servis, notification } = kur();
        const sonuc = await servis.listele('a', { module: 'audit', durum: 'OKUNMADI,constructor', konu: 'Bulgu', page: 2, pageSize: 10 });
        const { where, skip, take } = (notification.findMany.mock.calls as any)[0][0];
        expect([skip, take]).toEqual([10, 10]);
        expect(where.AND.slice(0, 3)).toEqual([{ userId: 'a', module: { in: ['audit', 'settings'] } }, { OR: [{ isRead: false }] }, { category: { in: ['Bulgu'] } }]);
        for (const [{ where: w }] of notification.count.mock.calls) expect(w.AND[0]).toEqual({ userId: 'a', module: { in: ['audit', 'settings'] } });
        expect(sonuc.konular).toEqual(['Bulgu', 'İzin']);
    });

    it('okundu işareti başkasının bildirimine konamaz', async () => {
        const { servis, notification } = kur();
        await servis.oku('n1', 'a');
        expect(notification.updateMany).toHaveBeenCalledWith({ where: { id: 'n1', userId: 'a', isRead: false }, data: { isRead: true } });
        await servis.hepsiniOku('a', 'risk');
        expect(notification.updateMany).toHaveBeenLastCalledWith({ where: { userId: 'a', isRead: false, module: { in: ['risk', 'settings'] } }, data: { isRead: true } });
    });
});
