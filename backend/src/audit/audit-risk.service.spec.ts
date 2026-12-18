import { AuditRiskService } from './audit-risk.service';

describe('AuditRiskService - 3 Hatlı Model Birim Risk Skorlama', () => {
    let service: AuditRiskService;
    let mockPrisma: any;
    let mockControlService: any;

    beforeEach(() => {
        mockPrisma = {
            audit: {
                findUnique: jest.fn().mockResolvedValue({ unitId: 'u1', auditableUnitId: 'u1' }),
            },
            auditableUnit: {
                findUnique: jest.fn().mockResolvedValue({
                    id: 'u1',
                    name: 'Hazine ve Finansman Müdürlüğü',
                    financialImpact: 'Orta',
                    transactionVolume: 'Orta',
                    inherentRisk: 'Orta',
                    controlEffectiveness: 'Orta',
                    businessCriticality: 'Orta',
                    changeRisk: false,
                    mandatoryAudit: false,
                    employeeCount: 15,
                }),
                update: jest.fn().mockResolvedValue({}),
            },
            finding: {
                findMany: jest.fn().mockResolvedValue([]),
            },
            ethicsReport: {
                findMany: jest.fn().mockResolvedValue([]),
            },
            auditTest: {
                findMany: jest.fn().mockResolvedValue([]),
            },
            auditParameter: {
                findUnique: jest.fn().mockResolvedValue(null),
            },
            uyari: {
                findMany: jest.fn().mockResolvedValue([]),
            },
            auditLog: {
                findMany: jest.fn().mockResolvedValue([]),
            },
            sanctionMatch: {
                count: jest.fn().mockResolvedValue(0),
            },
            suspiciousTransaction: {
                count: jest.fn().mockResolvedValue(0),
            },
        };
        mockControlService = {
            getFailedTestsByDepartment: jest.fn().mockResolvedValue([]),
        };
        service = new AuditRiskService(mockPrisma, mockControlService);
    });

    it('Kırmızı Risk Uyarıları ve Başarısız 2. Hat Kontrol Testleri birim risk skorunu artırmalıdır', async () => {
        await service.updateOpenFindingsCount('a1');
        const baseScore = mockPrisma.auditableUnit.update.mock.calls[0][0].data.riskScore;

        mockPrisma.auditableUnit.update.mockClear();
        mockPrisma.uyari.findMany.mockResolvedValue([
            {
                uyari_id: 'al-1',
                kpi_kodu: 'LCR',
                birimId: null,
                mesaj: 'Haftalık LYO %100 asgari sınırının altında!',
                risk_seviyesi: 'RED',
            },
        ]);
        mockControlService.getFailedTestsByDepartment.mockResolvedValue([{ id: 'ct-1' }]);

        await service.updateOpenFindingsCount('a1');
        const boostedScore = mockPrisma.auditableUnit.update.mock.calls[0][0].data.riskScore;
        const boostedResidual = mockPrisma.auditableUnit.update.mock.calls[0][0].data.residualRiskScore;

        expect(boostedScore).toBeGreaterThan(baseScore);
        expect(boostedResidual).toBeGreaterThan(0);
    });
});
