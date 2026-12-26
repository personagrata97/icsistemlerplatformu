import { NotificationService } from './notification.service';

describe('Bildirimler', () => {
    const kur = () => {
        const notification = { createMany: jest.fn(async ({ data }: any) => ({ count: data.length })), findMany: jest.fn(async () => []), count: jest.fn(async (_: any) => 3), updateMany: jest.fn(async () => ({ count: 1 })), groupBy: jest.fn(async () => [{ category: 'İzin' }, { category: 'Bulgu' }]) };
        const user = { findMany: jest.fn(async () => [{ id: 'a' }, { id: 'b' }]) };
        return { notification, user, servis: new NotificationService({ notification, user } as any) };
    };

    it('konusu verilmeyen bildirim modülünün adını alır', async () => {
        const { servis, notification } = kur();
        const ver = async (ek: object) => { await servis.create({ userId: 'a', title: 'T', description: 'D', ...ek }); return (notification.createMany.mock.calls.at(-1) as any)[0].data[0]; };
        expect(await ver({ module: 'control' })).toMatchObject({ category: 'İç Kontrol', type: 'info', module: 'control' });
        expect(await ver({})).toMatchObject({ category: 'Genel', module: 'audit' });
        expect(await ver({ type: 'warning' })).toMatchObject({ epostaBekliyor: true });
        expect(await ver({ type: 'warning', epostasiz: true })).toMatchObject({ epostaBekliyor: false });
        expect(await ver({ category: 'İzin' })).toMatchObject({ category: 'İzin' });
    });

    it('yetkiyi taşıyan herkese gönderilir; yetkili yoksa sessizce geçilir', async () => {
        const { servis, notification, user } = kur();
        await servis.notifyByPermission('RISK:EDIT', { title: 'T', description: 'D' });
        expect((notification.createMany.mock.calls as any)[0][0].data.map((n: any) => n.userId)).toEqual(['a', 'b']);
        user.findMany.mockResolvedValue([]);
        await servis.notifyByPermission('RISK:EDIT', { title: 'T', description: 'D' });
        expect(notification.createMany).toHaveBeenCalledTimes(1);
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
