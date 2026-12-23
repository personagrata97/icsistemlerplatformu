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

    describe('Batch 2 — Matching Engine, Whitelist & KYC Risk Scoring', () => {
        it('should score reversed word order (YILMAZ AHMET vs AHMET YILMAZ) at 100', () => {
            expect(service.calculateSimilarity('YILMAZ AHMET', 'AHMET YILMAZ')).toBe(100);
            expect(service.calculateTokenSetSimilarity('YILMAZ AHMET', 'AHMET YILMAZ')).toBe(100);
        });

        it('should match Turkish/Arabic transliteration variants (Muhammed Al-Hassan vs MOHAMMAD AL HASAN >= 88)', () => {
            const composite = service.computeCompositeNameMatch('Muhammed Al-Hassan', {
                adSoyad: 'MOHAMMAD AL HASAN',
                normalizedAd: service.normalizeName('MOHAMMAD AL HASAN'),
            });
            expect(composite.score).toBeGreaterThanOrEqual(88);
            expect(['FONETIK', 'TAM', 'BULANIK']).toContain(composite.eslesmeTuru);
        });

        it('should match partial typo via Jaro-Winkler fuzzy scoring', () => {
            const jw = service.calculateJaroWinkler('IBRAHIM KAYA', 'IBRAHIM KAAY');
            expect(jw).toBeGreaterThanOrEqual(88);
        });

        it('should skip whitelisted (YANLIS_ESLESME) entities when entity was not updated after decision', async () => {
            const decisionDate = new Date('2026-12-10T10:00:00Z');
            const olderEntityDate = new Date('2026-12-01T10:00:00Z');
            (mockPrisma as any).musteri = {
                findUnique: jest.fn().mockResolvedValue({
                    musteri_id: 'm-wl-1',
                    ad_soyad: 'AHMET YILMAZ',
                    tckn: null,
                    pasaportNo: null,
                    dogumTarihi: null,
                }),
            };
            (mockPrisma as any).sanctionEntity = {
                findMany: jest.fn().mockResolvedValue([
                    {
                        id: 'ent-1',
                        adSoyad: 'YILMAZ AHMET',
                        normalizedAd: 'YILMAZ AHMET',
                        takmaAdlar: null,
                        kimlikNo: null,
                        pasaportNo: null,
                        dogumTarihi: null,
                        created_at: olderEntityDate,
                        list: { aktif: true, ad: 'OFAC SDN' },
                    },
                ]),
            };
            (mockPrisma as any).sanctionMatch = {
                findMany: jest.fn().mockResolvedValue([
                    { entityId: 'ent-1', durum: 'YANLIS_ESLESME', kararTarihi: decisionDate },
                ]),
                create: jest.fn(),
            };

            const matches = await service.screenCustomer('m-wl-1');
            expect(matches).toHaveLength(0);
            expect((mockPrisma as any).sanctionMatch.create).not.toHaveBeenCalled();
        });

        it('should compute dynamic KYC risk score >= 75 as YUKSEK and trigger EDD', async () => {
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
            (mockPrisma as any).suspiciousTransaction = {
                findMany: jest.fn().mockResolvedValue([]),
            };

            const res = await service.calculateCustomerKycRisks({ persistAutoEdd: true });
            expect(res.summary.yuksek).toBe(1);
            expect(res.summary.autoEddCreated).toBe(1);
            expect(res.items[0].score).toBeGreaterThanOrEqual(75);
            expect(res.items[0].riskTier).toBe('YUKSEK');
            expect((mockPrisma as any).reputationSignal.create).toHaveBeenCalledTimes(1);
        });
    });
});
