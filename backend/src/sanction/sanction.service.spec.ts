import { NumaraService } from '../common/numara/numara.service';
import { Test, TestingModule } from '@nestjs/testing';
import { SanctionService } from './sanction.service';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';

describe('SanctionService', () => {
    let service: SanctionService;

    const mockPrisma = {};

    const mockNotificationService = {
        create: jest.fn().mockResolvedValue({}),
        notifyByPermission: jest.fn().mockResolvedValue(undefined),
        notifyByDepartment: jest.fn().mockResolvedValue(undefined),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                SanctionService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: NumaraService, useValue: { sonraki: jest.fn().mockResolvedValue('NO-2026-001') } },
                { provide: NotificationService, useValue: mockNotificationService },
                { provide: AuditLogService, useValue: { createLog: jest.fn() } },
            ],
        }).compile();

        service = module.get<SanctionService>(SanctionService);
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('Müşteri risk puanı', () => {
        it('75 ve üstü puan yüksek risktir ve inceleme açar', async () => {
            (mockPrisma as any).musteri = {
                findMany: jest.fn().mockResolvedValue([
                    {
                        musteri_id: 'm-kyc-1',
                        ad_soyad: 'Riskli Müşteri A.Ş.',
                        musteriTuru: 'TUZEL',
                        uyruk: 'IR',
                        tckn: '12345678901',
                        vergiNo: '1234567890',
                        sozlesmeler: [{ toplam_tutar: '3000000', devirVarMi: true, fesihTalepTarihi: null }],
                        matches: [{ id: 'sm-1', durum: 'DOGRULANDI', skor: 100 }],
                    },
                ]),
            };
            (mockPrisma as any).reputationSignal = {
                findMany: jest.fn().mockResolvedValue([]),
                create: jest.fn().mockResolvedValue({ id: 'sig-auto-1' }),
            };
            (mockPrisma as any).sanctionParameter = { ...(mockPrisma as any).sanctionParameter, findMany: jest.fn().mockResolvedValue([]) };

            const res = await service.calculateCustomerKycRisks({ persistAutoEdd: true });
            expect(res.summary.yuksek).toBe(1);
            expect(res.summary.autoEddCreated).toBe(1);
            expect(res.items[0].score).toBeGreaterThanOrEqual(75);
            expect(res.items[0].riskTier).toBe('YUKSEK');
            expect((mockPrisma as any).reputationSignal.create).toHaveBeenCalledTimes(1);
        });
    });
});
