import { BadRequestException } from '@nestjs/common';
import { GovernanceConfigService } from './governance-config.service';
import { DEFAULT_GOVERNANCE_CONFIG } from './governance-config.types';

describe('GovernanceConfigService', () => {
    let service: GovernanceConfigService;
    let mockPrisma: any;

    beforeEach(() => {
        mockPrisma = {
            governanceConfigVersion: {
                findFirst: jest.fn().mockResolvedValue(null),
                findMany: jest.fn().mockResolvedValue([]),
                create: jest.fn(),
                update: jest.fn(),
                updateMany: jest.fn(),
            },
            auditLog: {
                create: jest.fn(),
            },
        };
        service = new GovernanceConfigService(mockPrisma, { verifyLogIntegrity: jest.fn().mockResolvedValue({ valid: true, totalChecked: 0, brokenCount: 0 }) } as any);
    });

    it('should enforce corporate identity defaults (AŞ and Teftiş Kurulu Müdürlüğü)', () => {
        expect(DEFAULT_GOVERNANCE_CONFIG.identity.companyFullName).toBe('Emlak Katılım Tasarruf Finansman AŞ');
        expect(DEFAULT_GOVERNANCE_CONFIG.identity.departmentName).toBe('Teftiş Kurulu Müdürlüğü');
        expect(DEFAULT_GOVERNANCE_CONFIG.identity.companyFullName).not.toContain('A.Ş.');
    });

    it('should reject invalid font sizes and negative cooling-off periods in validateConfig', () => {
        const badFont = JSON.parse(JSON.stringify(DEFAULT_GOVERNANCE_CONFIG));
        badFont.identity.bodyFontSizePt = 20;
        expect(() => (service as any).validateConfig(badFont)).toThrow(BadRequestException);

        const badCool = JSON.parse(JSON.stringify(DEFAULT_GOVERNANCE_CONFIG));
        badCool.workflow.coolingOffAssignmentYears = -1;
        expect(() => (service as any).validateConfig(badCool)).toThrow(BadRequestException);
    });

    it('should deterministically analyze procedure text for governance rule diffs', () => {
        const sampleProcedure = `
            Teftiş Kurulu Müdürlüğü Bulgu Takip Prosedürü:
            Yıl sonu raporlama dönemi olması sebebiyle 1 Aralık - 15 Ocak tarihleri arasına aksiyon tarihi verilemez.
            Bağımsızlık gereği son 2 yıl içinde ilgili birimde görev alan müfettişler o birimde denetim yapamaz.
        `;
        const analysis = service.analyzeProcedureTextDeterministically(sampleProcedure);
        expect(analysis).toBeDefined();
        expect(Array.isArray(analysis.diffs)).toBe(true);
    });
});
