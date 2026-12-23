import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { AuditService } from './audit.service';

describe('Denetim planı onayı', () => {
    const hazirlayan = { id: 'h', displayName: 'Hazırlayan', permissions: [{ module: 'AUDIT', action: 'PLAN_MANAGE', scope: 'ALL' }] };
    const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { displayName: 'Teftiş Müdürü' });

    const kur = (plan: any) => {
        const auditPlan = {
            findUnique: jest.fn().mockResolvedValue({ id: 'p', ...plan }),
            create: jest.fn(({ data }) => data), update: jest.fn(({ data }) => data), delete: jest.fn(),
        };
        const servis: AuditService = Object.assign(Object.create(AuditService.prototype), { prisma: { auditPlan } });
        return { servis, auditPlan };
    };

    it('hazırlayan taslağı düzenler ama onaylayamaz', async () => {
        const { servis } = kur({ status: 'Taslak', signedDocumentPath: 'a.pdf' });
        await expect(servis.updatePlan('p', { title: 'Yeni' }, hazirlayan)).resolves.toEqual({ title: 'Yeni' });
        await expect(servis.updatePlan('p', { status: 'Onaylandı' }, hazirlayan)).rejects.toThrow('onaylama yetkiniz');
    });

    it('imzalı belge yoksa plan onaylanamaz, onaylı olarak da oluşturulamaz', async () => {
        const { servis } = kur({ status: 'Taslak', signedDocumentPath: null });
        await expect(servis.updatePlan('p', { status: 'Onaylandı', signedDocumentPath: 'uydurma.pdf' }, mudur)).rejects.toThrow('imzalı plan belgesini');
        await expect(servis.createPlan({ status: 'Onaylandı' })).rejects.toThrow('imzalı belgesi');
    });

    it('onaylayanı ve onay zamanını sunucu yazar', async () => {
        const { servis } = kur({ status: 'Onay Bekliyor', signedDocumentPath: 'a.pdf' });
        const sonuc: any = await servis.updatePlan('p', { status: 'Onaylandı', approvedBy: 'Başkası', approvedAt: '2000-01-01' }, mudur);
        expect(sonuc.approvedBy).toBe('Teftiş Müdürü');
        expect(sonuc.approvedAt.getFullYear()).toBeGreaterThan(2000);
    });

    it('onaylı planı yalnızca onay yetkisi olan değiştirir ve siler; onay geri alınınca onay bilgisi silinir', async () => {
        const { servis, auditPlan } = kur({ status: 'Onaylandı', signedDocumentPath: 'a.pdf' });
        await expect(servis.updatePlan('p', { title: 'x' }, hazirlayan)).rejects.toThrow('Onaylanmış planı');
        await expect(servis.deletePlan('p', hazirlayan)).rejects.toThrow('Onaylanmış planı');
        expect(auditPlan.delete).not.toHaveBeenCalled();
        await expect(servis.updatePlan('p', { status: 'Taslak' }, mudur)).resolves.toEqual({ status: 'Taslak', approvedBy: null, approvedAt: null });
    });
});
