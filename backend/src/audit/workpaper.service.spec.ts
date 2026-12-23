import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { WorkpaperService } from './workpaper.service';

describe('WorkpaperService (SoD & Role Checks)', () => {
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
});
