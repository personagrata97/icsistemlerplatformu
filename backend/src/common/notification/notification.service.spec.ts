import { NotificationService } from './notification.service';

describe('Bildirimler', () => {
    const BIRIMDEN = { link: { startsWith: '/portal' } }, modulde = (m: string) => ({ AND: [{ module: { in: [m, 'settings'] } }, { OR: [{ link: null }, { NOT: BIRIMDEN }] }] });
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

    it('yetkiyi taşıyan herkese gönderilir, çıkarılan kişiye gitmez', async () => {
        const { servis, notification } = kur();
        await servis.notifyByPermission('RISK:EDIT', { title: 'T', description: 'D' }, ['b']);
        expect((notification.createMany.mock.calls as any)[0][0].data.map((n: any) => n.userId)).toEqual(['a']);
    });

    it('işi yapabilecek kimse kalmadıysa sistem yöneticisi bir kez haber alır, işin kendisi yazılmaz', async () => {
        const { servis, notification, user } = kur();
        user.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'yonetici' }]);
        await servis.notifyByPermission('RISK:EDIT', { title: 'Gizli iş', description: 'D' });
        const [uyari] = (notification.createMany.mock.calls as any)[0][0].data;
        expect(uyari).toMatchObject({ userId: 'yonetici', title: 'Yetkili kullanıcı yok', type: 'warning', link: '/settings/users' });
        expect(uyari.description).toContain('hiçbir etkin kullanıcıda yok');
        expect(uyari.description).not.toContain('Gizli iş');
        // Tek yetkili, işi yapamayacak kişiyse uyarı bunu söyler. Okunmamış uyarı yinelenmez.
        user.findMany.mockResolvedValueOnce([{ id: 'a' }]).mockResolvedValueOnce([{ id: 'yonetici' }]);
        await servis.notifyByPermission('RISK:EDIT', { title: 'T', description: 'D' }, ['a']);
        expect((notification.createMany.mock.calls as any)[1][0].data[0].description).toContain('yapamayacağı bir iş bekliyor');
        user.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'yonetici' }]);
        (notification.findMany as jest.Mock).mockResolvedValueOnce([{ userId: 'yonetici' }]);
        await servis.notifyByPermission('RISK:EDIT', { title: 'T', description: 'D' });
        expect(notification.createMany).toHaveBeenCalledTimes(2);
    });

    it('liste yalnızca kişinin kendi bildirimlerini sayfalar, sayılar süzgeçten etkilenmez', async () => {
        const { servis, notification } = kur();
        const sonuc = await servis.listele({ id: 'a' }, { module: 'audit', durum: 'OKUNMADI,constructor', konu: 'Bulgu', page: 2, pageSize: 10 });
        const { where, skip, take } = (notification.findMany.mock.calls as any)[0][0];
        expect([skip, take]).toEqual([10, 10]);
        expect(where.AND.slice(0, 3)).toEqual([{ userId: 'a', ...modulde('audit') }, { OR: [{ isRead: false }] }, { category: { in: ['Bulgu'] } }]);
        for (const [{ where: w }] of notification.count.mock.calls) expect(w.AND[0]).toEqual({ userId: 'a', ...modulde('audit') });
        expect(sonuc.konular).toEqual(['Bulgu', 'İzin']);
    });

    it('iç sistemler çalışanının birimine gelen kayıt bildirimi kendi modülünde çıkar', async () => {
        const { servis, notification } = kur(), user = { id: 'a', permissions: ['RISK:VIEW', 'AUDIT:UNIT_RESPOND'].map(k => { const [module, action] = k.split(':'); return { module, action }; }) };
        await servis.hepsiniOku(user, 'risk');
        expect(notification.updateMany).toHaveBeenLastCalledWith({ where: { userId: 'a', isRead: false, OR: [{ module: { in: ['risk', 'settings'] } }, BIRIMDEN] }, data: { isRead: true } });
    });

    it('okundu işareti başkasının bildirimine konamaz', async () => {
        const { servis, notification } = kur();
        await servis.oku('n1', 'a');
        expect(notification.updateMany).toHaveBeenCalledWith({ where: { id: 'n1', userId: 'a', isRead: false }, data: { isRead: true } });
        await servis.hepsiniOku({ id: 'a' }, 'risk');
        expect(notification.updateMany).toHaveBeenLastCalledWith({ where: { userId: 'a', isRead: false, ...modulde('risk') }, data: { isRead: true } });
    });
});
