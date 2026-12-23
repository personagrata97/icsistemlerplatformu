import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { WorkpaperService } from './workpaper.service';

describe('WorkpaperService', () => {
    let service: WorkpaperService;
    let mockPrisma: any;
    let mockAuditLog: any;

    beforeEach(() => {
        mockPrisma = {
            auditWorkpaper: {
                findMany: jest.fn().mockResolvedValue([]),
                count: jest.fn().mockResolvedValue(0),
                findUnique: jest.fn(),
                update: jest.fn(),
            },
        };
        mockAuditLog = { createLog: jest.fn().mockResolvedValue({}) };
        service = new WorkpaperService(mockPrisma, mockAuditLog);
    });

    it('should return paginated workpapers list cleanly', async () => {
        const res = await service.getWorkpapers('audit-1', { page: 1, pageSize: 10 });
        expect(res.items).toEqual([]);
        expect(res.total).toBe(0);
    });

    it('should correctly recognize supervisor and manager roles including audit supervisorId', () => {
        const onaylar = (rol: string, gozetimSorumlusu?: string) => (service as any).hasSupervisorOrManagerRole(rolKullanicisi(rol, { id: 'u3' }), gozetimSorumlusu);
        expect([ROL.TEFTIS_MUDURU, ROL.GOZETIM].map(r => onaylar(r))).toEqual([true, true]);
        expect(onaylar(ROL.MUFETTIS, 'u3')).toBe(true);
        expect(onaylar(ROL.MUFETTIS, 'u9')).toBe(false);
        expect([ROL.BIRIM, ROL.SISTEM_YONETICISI].map(r => onaylar(r))).toEqual([false, false]);
    });

    describe('hazırlayan kendi çalışma kâğıdını onaylayamaz', () => {
        const kagit = (ek = {}) => ({ id: 'w1', title: 'K', auditId: 'a1', status: 'Taslak', preparerId: 'u1', reviewerId: null, isDeleted: false, audit: { supervisorId: null }, ...ek });
        const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'u1' });
        beforeEach(() => {
            mockPrisma.auditTeamMember = { count: jest.fn().mockResolvedValue(3) };
            mockPrisma.audit = { findUnique: jest.fn().mockResolvedValue({ id: 'a1', status: 'Devam Ediyor' }) };
        });

        it('gözden geçiremez, gözetim onayı veremez, revizyon isteyemez', async () => {
            mockPrisma.auditWorkpaper.findUnique.mockResolvedValue(kagit());
            await expect(service.signOffWorkpaper('w1', 'u1', 'REVIEWER', mudur)).rejects.toThrow('gözden geçiremezsiniz');
            await expect(service.requestRevision('w1', 'u1', 'not', mudur)).rejects.toThrow('revizyon isteyemezsiniz');
            mockPrisma.auditWorkpaper.findUnique.mockResolvedValue(kagit({ status: 'Gözden Geçirildi', reviewerId: 'u2' }));
            await expect(service.signOffWorkpaper('w1', 'u1', 'SUPERVISOR', mudur)).rejects.toThrow('gözetim onayı veremezsiniz');
            expect(mockPrisma.auditWorkpaper.update).not.toHaveBeenCalled();
        });

        it('üç kişilik ekipte gözden geçiren ayrıca gözetim onayı veremez', async () => {
            mockPrisma.auditWorkpaper.findUnique.mockResolvedValue(kagit({ status: 'Gözden Geçirildi', preparerId: 'u5', reviewerId: 'u1' }));
            await expect(service.signOffWorkpaper('w1', 'u1', 'SUPERVISOR', mudur)).rejects.toThrow('Üç ve daha fazla');
        });
    });
});
