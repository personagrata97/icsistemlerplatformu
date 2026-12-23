import { Test, TestingModule } from '@nestjs/testing';
import { QualityService } from './quality.service';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';

describe('QualityService IIA QAIP', () => {
    let service: QualityService;

    const mockPrisma = {
        qualityMetric: {
            findMany: jest.fn(),
            findFirst: jest.fn(),
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
        },
        qualityAssessment: {
            findMany: jest.fn(),
            findFirst: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
        },
        qualityAction: {
            findMany: jest.fn(),
            findFirst: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
        },
        audit: {
            findMany: jest.fn(),
        },
        finding: {
            findMany: jest.fn(),
        },
        auditPlan: {
            findMany: jest.fn(),
        },
    };

    const mockAuditLog = {
        createLog: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                QualityService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: AuditLogService, useValue: mockAuditLog },
            ],
        }).compile();

        service = module.get<QualityService>(QualityService);
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('should calculate auto metrics for IIA quality dashboard', async () => {
        mockPrisma.audit.findMany.mockResolvedValue([
            { id: 'a1', status: 'Tamamlandı', startDate: new Date('2026-01-01'), endDate: new Date('2026-01-20'), isDeleted: false }
        ]);
        mockPrisma.finding.findMany.mockResolvedValue([
            { id: 'f1', status: 'Tamamlandı', risk: 'Orta', isDeleted: false }
        ]);
        mockPrisma.auditPlan.findMany.mockResolvedValue([
            { id: 'p1', status: 'Onaylandı' }
        ]);

        const metrics = await service.calculateAutoMetrics();
        expect(metrics).toHaveLength(6);
        expect(metrics[0].id).toBe('auto-completion-rate');
        expect(metrics[0].actual).toBe(100);
    });

    it('should seed all 15 IIA GIAS 2024 principles idempotently and compute annual assurance summary', async () => {
        (mockPrisma as any).qualityChecklist = {
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn().mockResolvedValue({ id: 'qc-1' }),
        };

        const seedRes = await service.seedGias2024Checklist({ displayName: 'Teftiş Müdürü' });
        expect(seedRes.total).toBe(15);
        expect(seedRes.inserted).toBe(15);
        expect((mockPrisma as any).qualityChecklist.create).toHaveBeenCalledTimes(15);

        mockPrisma.audit.findMany.mockResolvedValue([
            { id: 'a1', status: 'Tamamlandı' },
            { id: 'a2', status: 'Raporlandı' },
        ]);
        mockPrisma.finding.findMany.mockResolvedValue([
            { id: 'f1', risk: 'Orta', status: 'Açık', isRecurring: true },
        ]);
        (mockPrisma as any).qualityReview = {
            findMany: jest.fn().mockResolvedValue([
                { id: 'qr-1', durum: 'Tamamlandı', genelSonuc: 'Yeterli' },
            ]),
        };
        mockPrisma.qualityAssessment.findMany.mockResolvedValue([{ id: 'qa-1', type: 'İç', result: 'Uyumlu', score: 95 }]);
        (mockPrisma as any).qualityChecklist.findMany.mockResolvedValue([
            { kategori: 'Alan II: Etik', kontrolMetni: '[GIAS İlke 1] Dürüstlük' },
        ]);

        const summary = await service.getAnnualAssuranceSummary(2026);
        expect(summary.year).toBe(2026);
        expect(summary.assuranceOpinion).toBe('Tam Güvence');
        expect(summary.metrics.recurringFindings).toBe(1);
        expect(summary.domains).toHaveLength(5);
    });
});
