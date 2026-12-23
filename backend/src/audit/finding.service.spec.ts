import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { Test, TestingModule } from '@nestjs/testing';
import { FindingService } from './finding.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { PrismaService } from '../common/prisma.service';
import { PharosService } from '../pharos/pharos.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { AuditRiskService } from './audit-risk.service';
import { EmailService } from '../email/email.service';
import { PdfReportService } from './pdf-report.service';

jest.mock('fs');
jest.mock('bcrypt', () => ({
    compare: jest.fn(),
    hash: jest.fn(),
}));

describe('FindingService', () => {
    let service: FindingService;

    const mockPrisma = {
        finding: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            findFirst: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            count: jest.fn(),
        },
        audit: {
            findFirst: jest.fn(),
            findUnique: jest.fn(),
        },
        auditLog: {
            findMany: jest.fn(),
        },
        auditFollowUp: {
            create: jest.fn(),
            count: jest.fn(),
            findMany: jest.fn(),
            update: jest.fn(),
            deleteMany: jest.fn(),
        },
        findingAction: {
            count: jest.fn().mockResolvedValue(0),
            findMany: jest.fn().mockResolvedValue([]),
            updateMany: jest.fn(),
        },
        extensionRequest: { findUnique: jest.fn(), updateMany: jest.fn() },
        evidence: { create: jest.fn() },
        notification: { create: jest.fn() },
        auditConciliation: {
            upsert: jest.fn(),
            findUnique: jest.fn(),
        }
    };

    const mockAuditron = {};
    const mockAuditLog = { createLog: jest.fn(), getHistoryOf: jest.fn() };
    const mockAuditRisk = { updateOpenFindingsCount: jest.fn() };
    const mockEmail = { sendGeneralEmail: jest.fn() };
    const mockWorkflow = { denetle: jest.fn(), yurut: jest.fn(), kendiliginden: jest.fn() };
    const mockPdfReport = { generatePdf: jest.fn() };

    const mockUser = {
        id: 'u1',
        displayName: 'Test User',
        permissions: [{ module: 'AUDIT', action: 'VIEW', scope: 'OWN' }]
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                FindingService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: PharosService, useValue: mockAuditron },
                { provide: AuditLogService, useValue: mockAuditLog },
                { provide: AuditRiskService, useValue: mockAuditRisk },
                { provide: EmailService, useValue: mockEmail },
                { provide: PdfReportService, useValue: mockPdfReport },
                { provide: FindingWorkflowService, useValue: mockWorkflow },
            ],
        }).compile();

        service = module.get<FindingService>(FindingService);
        jest.clearAllMocks();
        mockWorkflow.denetle.mockResolvedValue({ bulgu: { id: 'f1', code: 'C1', title: 'T' } });
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('getAllFindings', () => {
        it('should return findings with history for admin', async () => {
            mockPrisma.finding.findMany.mockResolvedValue([{ id: 'f1' }]);
            mockPrisma.finding.count.mockResolvedValue(1);
            mockAuditLog.getHistoryOf.mockResolvedValue(new Map([['f1', [{ action: 'Test' }]]]));
            
            const admin = rolKullanicisi(ROL.TEFTIS_MUDURU);
            const result = await service.getAllFindings(admin);
            
            expect(result.items[0].history).toEqual([{ action: 'Test' }]);
            expect(mockPrisma.finding.findMany).toHaveBeenCalled();
        });
    });

    describe('createFinding', () => {
        it('should block creation if audit is closed (Sealing)', async () => {
            mockPrisma.audit.findFirst.mockResolvedValue({ id: 'a1', status: 'Tamamlandı' });
            await expect(service.createFinding({ auditId: 'a1' }, mockUser))
                .rejects.toThrow('yeni bulgu eklenemez');
        });

        it('numara alınmışsa sıradaki numarayı verir', async () => {
            mockPrisma.audit.findFirst.mockResolvedValue({ id: 'a1', status: 'Devam Ediyor', AuditableUnit: { code: 'BNK' } });
            const yil = new Date().getFullYear();
            mockPrisma.finding.findMany.mockResolvedValue([{ code: `BNK-${yil}-004` }]);
            mockPrisma.finding.create.mockReset();
            mockPrisma.finding.create.mockRejectedValueOnce({ code: 'P2002' }).mockResolvedValueOnce({ id: 'f1', title: 'T' });
            await service.createFinding({ auditId: 'a1', title: 'T' }, mockUser);
            expect(mockPrisma.finding.create.mock.calls.map(([a]: any) => a.data.code)).toEqual([`BNK-${yil}-005`, `BNK-${yil}-006`]);
        });

        it('görevli olunmayan denetime bulgu açılamaz', async () => {
            mockPrisma.audit.findFirst.mockResolvedValue(null);
            await expect(service.createFinding({ auditId: 'a1', title: 'T' }, mockUser)).rejects.toThrow('görevli değilsiniz');
            expect(mockPrisma.finding.create).not.toHaveBeenCalled();
        });

        it('should create finding and actions successfully', async () => {
            mockPrisma.audit.findFirst.mockResolvedValue({ id: 'a1', status: 'Devam Ediyor', AuditableUnit: { code: 'BNK' } });
            mockPrisma.finding.findMany.mockResolvedValue([]);
            mockPrisma.finding.create.mockResolvedValue({ id: 'f1', code: 'BNK-2024-001', title: 'T' });

            const data = {
                auditId: 'a1',
                title: 'T',
                actions: [{ action: 'Act 1', dueDate: '2024-12-31' }]
            };

            const result = await service.createFinding(data, mockUser);
            
            expect(result.id).toBe('f1');
            expect(mockPrisma.auditFollowUp.create).toHaveBeenCalled();
            expect(mockAuditLog.createLog).toHaveBeenCalled();
        });
    });

    describe('updateFinding', () => {
        it('onaya giden bulgunun içeriğini değiştirmez', async () => {
            mockPrisma.finding.findFirst.mockResolvedValue({ id: 'f1', status: 'Müdür Onayında', risk: 'Kritik', notificationDate: null });
            await expect(service.updateFinding('f1', { risk: 'Düşük' }, mockUser)).rejects.toThrow('içeriği değiştirilemez');
            expect(mockPrisma.finding.update).not.toHaveBeenCalled();
        });

        it('form bütün alanları aynen gönderse de yalnızca gizliliği günceller', async () => {
            const bulgu = { id: 'f1', status: 'Takip Ediliyor', risk: 'Orta', title: 'T', criteria: null, financialImpact: null, dueDate: new Date('2027-03-10'), notificationDate: new Date() };
            mockPrisma.finding.findFirst.mockResolvedValue(bulgu);
            mockPrisma.finding.update.mockResolvedValue(bulgu);
            await service.updateFinding('f1', { risk: 'Orta', title: 'T', criteria: '', dueDate: '2027-03-10', isConfidential: true }, mockUser);
            const { data } = mockPrisma.finding.update.mock.calls[0][0];
            expect(Object.keys(data).sort()).toEqual(['isConfidential', 'lastEditedAt']);
        });

        it('durum, tebliğ tarihi ve risk kabulü güncellemeyle değişmez; düzenleyen kaydedilir', async () => {
            mockPrisma.finding.findFirst.mockResolvedValue({ id: 'f1', status: 'Taslak', notificationDate: null });
            mockPrisma.finding.update.mockResolvedValue({ id: 'f1' });
            await service.updateFinding('f1', { title: 'Yeni', status: 'Tamamlandı', isRiskAccepted: true, notificationDate: '2026-01-01' }, mockUser);
            const { data } = mockPrisma.finding.update.mock.calls[0][0];
            expect(data).toMatchObject({ title: 'Yeni', lastEditedById: 'u1' });
            for (const alan of ['status', 'isRiskAccepted', 'notificationDate']) expect(data).not.toHaveProperty(alan);
        });

        it('göremediği bulguyu güncelleyemez', async () => {
            mockPrisma.finding.findFirst.mockResolvedValue(null);
            await expect(service.updateFinding('f1', { title: 'x' }, mockUser)).rejects.toThrow('Bulgu bulunamadı');
        });
    });

    describe('acceptRisk', () => {
        it('belge yoksa risk kabulünü kaydetmez', async () => {
            await expect(service.acceptRisk('f1', 'Gerekçe', undefined, mockUser)).rejects.toThrow('karar belgesi');
            expect(mockWorkflow.yurut).not.toHaveBeenCalled();
        });

        it('işlem yapılamıyorsa belge de kaydedilmez', async () => {
            mockWorkflow.denetle.mockRejectedValueOnce(new Error('yetkisiz'));
            await expect(service.acceptRisk('f1', 'Gerekçe', { originalname: 'k.pdf', buffer: Buffer.from('x') }, mockUser)).rejects.toThrow('yetkisiz');
            expect(mockPrisma.evidence.create).not.toHaveBeenCalled();
        });
    });

    describe('notifyFinding', () => {
        it('kurum dışı adrese tebliğ etmez', async () => {
            await expect(service.notifyFinding('f1', 'test@gmail.com', mockUser)).rejects.toThrow('Sadece kurum içi');
            expect(mockWorkflow.yurut).not.toHaveBeenCalled();
        });

        it('kurum içi adrese tebliğ eder ve durumu iş akışına bırakır', async () => {
            await service.notifyFinding('f1', 'user@emlakkatilimtfs.com.tr', mockUser);
            expect(mockWorkflow.yurut).toHaveBeenCalledWith('f1', 'TEBLIG_ET', 'Bildirim user@emlakkatilimtfs.com.tr adresine gönderildi.', mockUser);
            expect(mockEmail.sendGeneralEmail).toHaveBeenCalled();
        });
    });

    describe('süre uzatma', () => {
        const talep = { id: 't1', findingId: 'f1', requestorId: 'u2', requestedDeadline: '2027-06-01T00:00:00.000Z', finding: { code: 'F-1' } };
        const mudur = { id: 'u1' };

        it('talebi açan karar veremez', async () => {
            mockPrisma.extensionRequest.findUnique.mockResolvedValue({ ...talep, requestorId: 'u1' });
            await expect(service.handleExtensionRequest('t1', 'Onaylandı', '', mudur)).rejects.toThrow('Kendi süre uzatma talebinize');
            expect(mockPrisma.finding.update).not.toHaveBeenCalled();
        });

        it('ikinci kez karara bağlanamaz', async () => {
            mockPrisma.extensionRequest.findUnique.mockResolvedValue(talep);
            mockPrisma.extensionRequest.updateMany.mockResolvedValue({ count: 0 });
            await expect(service.handleExtensionRequest('t1', 'Onaylandı', '', mudur)).rejects.toThrow('daha önce karara bağlanmış');
            expect(mockPrisma.finding.update).not.toHaveBeenCalled();
        });

        it('ret gerekçesiz olmaz, tanımsız karar kabul edilmez', async () => {
            await expect(service.handleExtensionRequest('t1', 'Reddedildi', ' ', mudur)).rejects.toThrow('Ret gerekçesi');
            await expect(service.handleExtensionRequest('t1', 'Olur', '', mudur)).rejects.toThrow('Karar');
        });

        it('onaylanınca termin değişir, tarihi geçmiş bulgu takibe döner', async () => {
            mockPrisma.extensionRequest.findUnique.mockResolvedValue(talep);
            mockPrisma.extensionRequest.updateMany.mockResolvedValue({ count: 1 });
            mockPrisma.auditFollowUp.findMany.mockResolvedValue([]);
            await service.handleExtensionRequest('t1', 'Onaylandı', '', mudur);
            expect(mockPrisma.finding.update.mock.calls[0][0].data.dueDate).toEqual(new Date(talep.requestedDeadline));
            expect(mockWorkflow.kendiliginden).toHaveBeenCalledWith('f1', ['Tarihi Geçmiş'], 'Takip Ediliyor', expect.any(String));
        });
    });
});
