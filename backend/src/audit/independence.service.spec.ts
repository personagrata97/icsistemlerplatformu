import { IndependenceService } from './independence.service';

describe('IndependenceService', () => {
    let kayitlar: any[];
    const prisma: any = {
        independenceDeclaration: {
            findFirst: async ({ where }: any) => kayitlar.find(k => k.userId === where.userId && k.auditId === where.auditId && (where.year === undefined || k.year === where.year)) ?? null,
            findUnique: async ({ where }: any) => kayitlar.find(k => k.id === where.id) ?? null,
            create: async ({ data }: any) => { const k = { id: `b${kayitlar.length + 1}`, ...data }; kayitlar.push(k); return k; },
            update: async ({ where, data }: any) => Object.assign(kayitlar.find(k => k.id === where.id), data),
            delete: jest.fn(),
        },
        audit: { findFirst: async ({ where }: any) => (where.id === 'd1' ? { id: 'd1' } : null) },
        user: { findMany: async () => [{ id: 'mudur' }] },
        notification: { createMany: jest.fn(), create: jest.fn() },
    };
    const servis = new IndependenceService(prisma, { createLog: jest.fn() } as any);
    const ben = { id: 'u1', username: 'm' };
    const yil = new Date().getFullYear();

    beforeEach(() => { kayitlar = []; jest.clearAllMocks(); });

    it('çatışmasız beyan yürürlüğe girer, ikincisi verilemez', async () => {
        const b: any = await servis.create(ben, {});
        expect([b.status, b.year, b.declarationType]).toEqual(['Onaylandı', yil, 'Yıllık']);
        await expect(servis.create(ben, {})).rejects.toThrow('daha önce verdiniz');
    });
    it('kısıt kararından sonra temiz beyanla engel aşılamaz', async () => {
        const b: any = await servis.create(ben, { hasFamilyLink: true, conflictDetails: 'Kardeşim şubede çalışıyor.' });
        expect(b.status).toBe('İnceleme Bekliyor');
        expect(prisma.notification.createMany).toHaveBeenCalled();
        await servis.review(b.id, { id: 'mudur' }, { status: 'Sorun Var', reviewNotes: 'Atanamaz.' });
        await expect(servis.create(ben, {})).rejects.toThrow('daha önce verdiniz');
        await expect(servis.delete(b.id, ben, false)).rejects.toThrow('silinemez');
        const g: any = await servis.update(b.id, ben, { hasFamilyLink: false, hasConflict: false });
        expect(g.status).toBe('İnceleme Bekliyor');
    });
    it('açıklamasız çatışma, denetimsiz görev beyanı ve olmayan denetim reddedilir', async () => {
        await expect(servis.create(ben, { hasConflict: true, conflictDetails: '  ' })).rejects.toThrow('açıklayın');
        await expect(servis.create(ben, { declarationType: 'Görev Bazlı' })).rejects.toThrow('denetim seçin');
        await expect(servis.create(ben, { auditId: 'yok' })).rejects.toThrow('bulunamadı');
    });
    it('denetim ekranından gelen beyan görev bazlı sayılır ve yıllık beyanı engellemez', async () => {
        const b: any = await servis.create(ben, { auditId: 'd1', hasConflict: false });
        expect(b.declarationType).toBe('Görev Bazlı');
        await expect(servis.create(ben, {})).resolves.toBeDefined();
    });
    it('kişi kendi beyanını inceleyemez, başkasının beyanına belge yükleyemez', async () => {
        const b: any = await servis.create(ben, { hasConflict: true, conflictDetails: 'x' });
        await expect(servis.review(b.id, ben, { status: 'Onaylandı' })).rejects.toThrow('Kendi beyanınızı');
        await expect(servis.uploadSignedDocument(b.id, { id: 'u2' }, '/x.pdf')).rejects.toThrow('beyan sahibi');
    });
});
