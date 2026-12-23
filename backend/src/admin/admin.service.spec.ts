import { AdminService } from './admin.service';

describe('AdminService', () => {
    const kur = (rol: any = {}, sayilar: { kendiRolu?: number; baskaYonetici?: number; rolYonetimi?: number } = {}) => {
        const prisma: any = {
            role: {
                findUnique: jest.fn().mockResolvedValue({ id: 'r1', name: 'Uzman', code: 'UZMAN', isSystem: false, isDeleted: false, ...rol }),
                update: jest.fn().mockImplementation(({ data }) => data),
                findMany: jest.fn().mockResolvedValue([{ id: 'r1', code: 'UZMAN', name: 'Uzman' }]),
            },
            permission: { findMany: jest.fn().mockResolvedValue([{ id: 'p1', module: 'AUDIT', action: 'VIEW' }]) },
            userRole: {
                count: jest.fn().mockImplementation(({ where }) => (where.roleId ? sayilar.kendiRolu ?? 0 : sayilar.baskaYonetici ?? 1)),
            },
            rolePermission: { count: jest.fn().mockResolvedValue(sayilar.rolYonetimi ?? 0) },
            user: { findUnique: jest.fn().mockResolvedValue({ id: 'k2', displayName: 'Kişi', roles: [] }) },
            $transaction: jest.fn().mockResolvedValue({ count: 1 }),
        };
        const log = { createLog: jest.fn() };
        return { servis: new AdminService(prisma, log as any), prisma, log };
    };
    const ben = { id: 'k1', displayName: 'Yönetici' };
    const yetki = [{ permissionId: 'p1', scope: 'ALL' }];

    it('rol gerekçesiz silinemez, gerekçe kayda geçer', async () => {
        const { servis, prisma } = kur();
        await expect(servis.deleteRole('r1', ben, '  ')).rejects.toThrow('gerekçe');
        await servis.deleteRole('r1', ben, ' Birim kapandı ');
        expect(prisma.role.update.mock.calls[0][0].data).toMatchObject({ isDeleted: true, deleteReason: 'Birim kapandı' });
    });

    it('sistem rolü silinemez', async () => {
        await expect(kur({ isSystem: true }).servis.deleteRole('r1', ben, 'x')).rejects.toThrow('Sistem rolleri silinemez');
    });

    it('kişi kendi rolünün yetkilerini ve kendi rollerini değiştiremez', async () => {
        await expect(kur({}, { kendiRolu: 1 }).servis.updateRolePermissions('r1', yetki, ben)).rejects.toThrow('Kendi rolünüzün');
        await expect(kur().servis.updateUserRoles('k1', ['r1'], ben)).rejects.toThrow('Kendi rollerinizi');
    });

    it('sistemde rol yönetebilen kimse kalmayacaksa değişiklik reddedilir', async () => {
        const durum = { baskaYonetici: 0 };
        await expect(kur({}, durum).servis.updateRolePermissions('r1', yetki, ben)).rejects.toThrow('kimse kalmıyor');
        await expect(kur({}, durum).servis.updateUserRoles('k2', ['r1'], ben)).rejects.toThrow('en az bir etkin kullanıcı');
        await expect(kur({}, { ...durum, rolYonetimi: 1 }).servis.updateUserRoles('k2', ['r1'], ben)).resolves.toBeDefined();
    });

    it('katalogda olmayan yetki ve geçersiz kapsam reddedilir', async () => {
        const { servis } = kur();
        await expect(servis.updateRolePermissions('r1', [{ permissionId: 'p1', scope: 'HEPSI' }], ben)).rejects.toThrow('kapsamı geçersiz');
        await expect(servis.updateRolePermissions('r1', [...yetki, { permissionId: 'yok', scope: 'ALL' }], ben)).rejects.toThrow('bulunamadı');
    });

    it('yetki matrisi katalog sırası ve Türkçe adlarla döner', async () => {
        const [ilk] = await kur().servis.getAllPermissions();
        expect(ilk).toEqual({ id: 'p1', module: 'AUDIT', moduleName: 'Teftiş', action: 'VIEW', description: 'Teftiş kayıtlarını görüntüleme' });
    });
});
