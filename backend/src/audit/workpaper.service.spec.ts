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
        expect((service as any).hasSupervisorOrManagerRole({ id: 'u1', roles: ['KURUL_BASKANI'] })).toBe(true);
        expect((service as any).hasSupervisorOrManagerRole({ id: 'u2', roles: ['GOZETIM_SORUMLUSU'] })).toBe(true);
        expect((service as any).hasSupervisorOrManagerRole({ id: 'u3', roles: ['MUFETTIS'] }, 'u3')).toBe(true);
        expect((service as any).hasSupervisorOrManagerRole({ id: 'u4', roles: ['MUFETTIS'] }, 'u9')).toBe(false);
        expect((service as any).hasSupervisorOrManagerRole({ id: 'u5', roles: ['BIRIM_KULLANICISI'] })).toBe(false);
    });
});
