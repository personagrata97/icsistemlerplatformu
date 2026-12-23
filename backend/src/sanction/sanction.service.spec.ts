import { Test, TestingModule } from '@nestjs/testing';
import { SanctionService } from './sanction.service';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';

describe('SanctionService', () => {
    let service: SanctionService;

    const mockPrisma = {
        sanctionLog: {
            create: jest.fn(),
            findMany: jest.fn(),
            count: jest.fn(),
        },
    };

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
            ],
        }).compile();

        service = module.get<SanctionService>(SanctionService);
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('createLog', () => {
        it('should encrypt the details and create a log entry', async () => {
            const mockData = {
                user: 'test_user',
                category: 'MASAK',
                action: 'SCAN',
                details: 'Hassas işlem detayları',
            };

            mockPrisma.sanctionLog.create.mockImplementation(({ data }) => Promise.resolve({ id: 1, ...data }));

            const result = await service.createLog(mockData);

            expect(result.user).toBe(mockData.user);
            expect(result.category).toBe(mockData.category);
            expect(result.action).toBe(mockData.action);
            expect(result.details).not.toBe(mockData.details);
            expect(result.details).toContain(':'); // should contain iv:encryptedText
            expect(mockPrisma.sanctionLog.create).toHaveBeenCalledTimes(1);
        });

        it('should handle null details gracefully', async () => {
            const mockData = {
                user: 'test_user',
                category: 'MASAK',
                action: 'SCAN',
                details: null,
            };

            mockPrisma.sanctionLog.create.mockImplementation(({ data }) => Promise.resolve({ id: 1, ...data }));

            const result = await service.createLog(mockData);
            expect(result.details).toBeNull();
        });

        it('should throw error when encryption fails', async () => {
            const mockData = {
                user: 'test_user',
                category: 'MASAK',
                action: 'SCAN',
                details: 'some details',
            };

            const crypto = require('crypto');
            const originalRandomBytes = crypto.randomBytes;
            jest.spyOn(crypto, 'randomBytes').mockImplementationOnce(() => {
                throw new Error('Random bytes generation failed');
            });

            await expect(service.createLog(mockData)).rejects.toThrow('Veri güvenliği ihlali: Şifreleme başarısız.');
        });
    });

    describe('getLogs', () => {
        it('should fetch logs and decrypt their details', async () => {
            // First let's encrypt a value so we can decrypt it correctly in the test
            const originalDetails = 'Gerçek Detay Verisi';
            const logData = {
                user: 'test_user',
                category: 'MASAK',
                action: 'SCAN',
                details: originalDetails,
            };

            mockPrisma.sanctionLog.create.mockImplementation(({ data }) => Promise.resolve({ id: 1, ...data }));
            const createdLog = await service.createLog(logData);

            mockPrisma.sanctionLog.findMany.mockResolvedValue([
                {
                    id: 1,
                    user: 'test_user',
                    category: 'MASAK',
                    action: 'SCAN',
                    details: createdLog.details,
                    timestamp: new Date(),
                },
                {
                    id: 2,
                    user: 'test_user',
                    category: 'MASAK',
                    action: 'SCAN',
                    details: null,
                    timestamp: new Date(),
                },
                {
                    id: 3,
                    user: 'test_user',
                    category: 'MASAK',
                    action: 'SCAN',
                    details: 'not-encrypted-text',
                    timestamp: new Date(),
                }
            ]);

            mockPrisma.sanctionLog.count.mockResolvedValue(3);
            const result = await service.getLogs();
            const logs = (result as any).items || result;
            expect(logs).toHaveLength(3);
            expect(logs[0].details).toBe(originalDetails);
            expect(logs[1].details).toBeNull();
            expect(logs[2].details).toBe('not-encrypted-text');
        });

        it('should return warning placeholder when decryption fails due to corrupted data', async () => {
            mockPrisma.sanctionLog.count.mockResolvedValue(1);
            mockPrisma.sanctionLog.findMany.mockResolvedValue([
                {
                    id: 1,
                    user: 'test_user',
                    category: 'MASAK',
                    action: 'SCAN',
                    details: 'badiv:corrupteddata',
                    timestamp: new Date(),
                }
            ]);

            const result = await service.getLogs();
            const logs = (result as any).items || result;
            expect(logs[0].details).toBe('*** ŞİFRELİ VERİ (DEŞİFRE EDİLEMEDİ) ***');
        });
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

        it('should encrypt new logs using AES-256-GCM (gcm: prefix) while preserving backward-compatible legacy AES-256-CBC decryption', async () => {
            const crypto = require('crypto');
            mockPrisma.sanctionLog.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 10, ...data }));
            const created = await service.createLog({
                user: 'sec_tester',
                category: 'MASAK',
                action: 'GCM_TEST',
                details: 'Hassas GCM ŞİB Detayı',
            });
            expect(created.details).toMatch(/^gcm:/);

            // Legacy CBC cipher generated with old ('salt') key
            const legacyKey = crypto.scryptSync((service as any).getEncryptionKey(), 'salt', 32);
            const iv = crypto.randomBytes(16);
            const cipher = crypto.createCipheriv('aes-256-cbc', legacyKey, iv);
            let legacyEnc = cipher.update('Eski CBC Log Verisi', 'utf8', 'hex');
            legacyEnc += cipher.final('hex');
            const legacyPayload = `${iv.toString('hex')}:${legacyEnc}`;

            mockPrisma.sanctionLog.count.mockResolvedValue(2);
            mockPrisma.sanctionLog.findMany.mockResolvedValue([
                { id: 10, user: 'sec_tester', category: 'MASAK', action: 'GCM_TEST', details: created.details, timestamp: new Date() },
                { id: 11, user: 'sec_tester', category: 'MASAK', action: 'CBC_LEGACY', details: legacyPayload, timestamp: new Date() },
            ]);

            const res = await service.getLogs();
            const logs = (res as any).items || res;
            expect(logs[0].details).toBe('Hassas GCM ŞİB Detayı');
            expect(logs[1].details).toBe('Eski CBC Log Verisi');
        });
    });
});
