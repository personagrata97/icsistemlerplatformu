import { Test, TestingModule } from '@nestjs/testing';
import { SanctionController } from './sanction.controller';
import { SanctionService } from './sanction.service';
import { MasakService } from './masak.service';
import { SanctionImportService } from './sanction-import.service';
import { SanctionCronService } from './sanction-cron.service';
import { ReputationSignalService } from './reputation-signal.service';
import { AuditLogService } from '../common/logs/audit-log.service';

describe('SanctionController', () => {
    let controller: SanctionController;
    let sanctionService: SanctionService;
    let masakService: MasakService;

    const mockSanctionService = {
        getDashboardStats: jest.fn(),
        getMatches: jest.fn(),
    };

    const mockMasakService = {
        scanForSuspiciousTransactions: jest.fn(),
    };

    const mockImportService = {
        importList: jest.fn(),
    };

    const mockCronService = {
        triggerSync: jest.fn(),
    };

    const mockSignalService = {
        getSignals: jest.fn(),
    };

    const mockAuditLogService = {
        log: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [SanctionController],
            providers: [
                { provide: SanctionService, useValue: mockSanctionService },
                { provide: MasakService, useValue: mockMasakService },
                { provide: SanctionImportService, useValue: mockImportService },
                { provide: SanctionCronService, useValue: mockCronService },
                { provide: ReputationSignalService, useValue: mockSignalService },
                { provide: AuditLogService, useValue: mockAuditLogService },
            ],
        }).compile();

        controller = module.get<SanctionController>(SanctionController);
        sanctionService = module.get<SanctionService>(SanctionService);
        masakService = module.get<MasakService>(MasakService);
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    describe('scanMasak', () => {
        it('should call masakService.scanForSuspiciousTransactions and return value', async () => {
            const mockResult = { scanned: 100, matches: 2 };
            mockMasakService.scanForSuspiciousTransactions.mockResolvedValue(mockResult);

            const result = await controller.scanMasak();

            expect(masakService.scanForSuspiciousTransactions).toHaveBeenCalledTimes(1);
            expect(result).toBe(mockResult);
        });
    });
});
