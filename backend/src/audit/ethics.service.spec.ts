import { NumaraService } from '../common/numara/numara.service';
import { sifrele, sifreCoz } from '../common/field-crypto';
import { TAKIP_KODU_BICIMI, takipKoduOzeti } from './ethics-code.util';
import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { AuditLogService } from '../common/logs/audit-log.service';
import { Test, TestingModule } from '@nestjs/testing';
import { EthicsService } from './ethics.service';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';
import { epostaEkle } from '../eposta/kuyruk';

jest.mock('../eposta/kuyruk', () => ({ epostaEkle: jest.fn() }));

describe('EthicsService Security & Encryption', () => {
    let service: EthicsService;

    const mockPrisma = {
        ethicsReport: {
            create: jest.fn(),
            findUnique: jest.fn(),
            findMany: jest.fn(),
            findFirst: jest.fn(),
            update: jest.fn(),
            updateMany: jest.fn(),
            findUniqueOrThrow: jest.fn(),
            count: jest.fn(),
            groupBy: jest.fn(),
        },
        auditLog: {
            create: jest.fn(),
        },
        ethicsInvestigationNote: { create: jest.fn(async ({ data }: any) => data) },
        notification: { createMany: jest.fn() },
        user: {
            findUnique: jest.fn(),
        },
    };

    const mockNotification = {
        notifyByPermission: jest.fn(),
        create: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                EthicsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: NumaraService, useValue: { sonraki: jest.fn().mockResolvedValue('ETK-2026-0008') } },
                { provide: AuditLogService, useValue: { getHistory: jest.fn().mockResolvedValue([]), createLog: jest.fn() } },
                { provide: NotificationService, useValue: mockNotification },
            ],
        }).compile();

        service = module.get<EthicsService>(EthicsService);
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('should mask reporter email for public queries (KVKK Compliance)', () => {
        const masked = (service as any).maskEmail('ahmet.yilmaz@emlakkatilim.com.tr');
        expect(masked).toContain('@emlakkatilim.com.tr');
        expect(masked).not.toBe('ahmet.yilmaz@emlakkatilim.com.tr');
        expect(masked).toContain('*');
    });

    const bildirim = { type: 'Yolsuzluk', name: 'Ali Can', email: 'ali@test.com', description: 'İlişkili taraf işlemi', priority: 'Yüksek' };
    beforeEach(() => {
        mockPrisma.ethicsReport.create.mockImplementation(async ({ data }: any) => ({ id: 'e1', ...data }));
    });

    it('bildirimi şifreli yazar; takip kodunun yalnızca özetini saklar, kodu bir kez döndürür', async () => {
        const sonuc = await service.createReport({ ...bildirim, anonymous: false } as any);
        const yazilan = mockPrisma.ethicsReport.create.mock.calls[0][0].data;
        expect(sonuc.trackingCode).toMatch(TAKIP_KODU_BICIMI);
        expect(JSON.stringify(yazilan)).not.toMatch(new RegExp(`${sonuc.trackingCode}|Ali Can|ali@test|İlişkili`));
        expect(yazilan.trackingCode).toBe(takipKoduOzeti(` ${sonuc.trackingCode.toLowerCase().replace(/-/g, '')} `));
        expect(sonuc.recordNo).toBe('ETK-2026-0008');
        expect(sifreCoz(yazilan.description)).toBe('İlişkili taraf işlemi');
        expect(epostaEkle).toHaveBeenCalledWith(mockPrisma, 'ETIK_ALINDI', expect.objectContaining({ kime: ['ali@test.com'], alanlar: { 'Takip Kodu': sonuc.trackingCode } }));
        expect(mockNotification.notifyByPermission).toHaveBeenCalledWith('ETHICS:ASSIGN', expect.anything());
    });

    it('anonim bildirimde gönderilmiş kimlik bilgisini saklamaz, e-posta göndermez', async () => {
        await service.createReport({ ...bildirim, anonymous: true } as any);
        expect(mockPrisma.ethicsReport.create.mock.calls[0][0].data).toMatchObject({ name: null, email: null, phone: null });
        expect(epostaEkle).not.toHaveBeenCalled();
    });

    it('formdan gelen bildirim kaynağını seçemez; elle kayıtta geliş yolu ve kaydeden kişi tutulur', async () => {
        await service.createReport({ ...bildirim, source: 'Yüz Yüze' } as any);
        expect(mockPrisma.ethicsReport.create.mock.calls[0][0].data.source).toBe('Etik Hat');
        await service.elleKaydet({ ...bildirim, name: '', source: 'Dilekçe' } as any, { displayName: 'Müdür' });
        expect(mockPrisma.ethicsReport.create.mock.calls[1][0].data).toMatchObject({ source: 'Dilekçe', anonymous: true, email: null });
        expect(mockPrisma.auditLog.create.mock.calls.at(-1)[0].data).toMatchObject({ user: 'Müdür', details: expect.stringContaining('Dilekçe') });
    });

    it('kayıt numarası çakışırsa yeniden dener', async () => {
        mockPrisma.ethicsReport.create.mockRejectedValueOnce({ code: 'P2002' });
        await expect(service.createReport(bildirim as any)).resolves.toHaveProperty('id', 'e1');
        expect(mockPrisma.ethicsReport.create).toHaveBeenCalledTimes(2);
    });

    it('çıkar çatışması beyanı vermeyen müfettiş bildirimde işlem yapamaz; liste takip kodunu vermez', async () => {
        const mufettis = rolKullanicisi(ROL.MUFETTIS, { id: 'u1' });
        mockPrisma.ethicsReport.findUnique.mockResolvedValue({ assigneeId: 'u1', assigneeConflictDeclared: false, status: 'İnceleniyor' });
        await expect(service.updateStatus('e1', 'Beklemede', mufettis)).rejects.toThrow('beyan');
        await expect(service.addMessage('e1', 'Merhaba', mufettis)).rejects.toThrow('beyan');
        mockPrisma.ethicsReport.findMany.mockResolvedValue([{ id: 'e1', recordNo: 'ETK-2026-0001', trackingCode: 'ozet', emailMessageId: 'm', name: sifrele('Ali') }]);
        const { items }: any = await service.getReports({}, mufettis);
        expect(items[0]).toEqual({ id: 'e1', recordNo: 'ETK-2026-0001', name: 'Ali' });
    });

    it('kapatılan bildirim gerekçeyle açılır, önceki sonuç şifreli nota yazılır; göremeyen kişi açamaz ve kapatamaz', async () => {
        const kayit = { id: 'e1', assigneeId: 'm1', assigneeConflictDeclared: true, status: 'Kapatıldı', investigationOutcome: 'Reddedildi', closingSummary: sifrele('Delil yok') };
        mockPrisma.ethicsReport.findUnique.mockResolvedValue(kayit);
        mockPrisma.ethicsReport.findUniqueOrThrow.mockResolvedValue(kayit);
        mockPrisma.ethicsReport.updateMany.mockResolvedValue({ count: 1 });
        const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur' });
        await service.yenidenAc('e1', 'Yeni belge geldi, inceleme sürecek.', mudur);
        expect(mockPrisma.ethicsReport.updateMany.mock.calls[0][0]).toMatchObject({ where: { status: 'Kapatıldı' }, data: { status: 'İnceleniyor', closedAt: null } });
        const not = mockPrisma.ethicsInvestigationNote.create.mock.calls[0][0].data.content;
        expect(not).not.toContain('Delil');
        expect(sifreCoz(not)).toContain('Delil yok');
        const baska = rolKullanicisi(ROL.MUFETTIS, { id: 'm2' });
        await expect(service.yenidenAc('e1', 'Yeni belge geldi, inceleme sürecek.', baska)).rejects.toMatchObject({ status: 403 });
        await expect(service.closeReport('e1', { investigationOutcome: 'x', closingSummary: 'y', disciplinaryAction: false }, baska)).rejects.toMatchObject({ status: 403 });
    });

    it('takip kodu sorgusu inceleme notunu, müfettişi ve kurum içi mesajı vermez', async () => {
        mockPrisma.ethicsReport.findUnique.mockImplementation(async ({ select }: any) => {
            expect(select.internalNotes || select.assignee || select.closingSummary).toBeUndefined();
            expect(select.messages.where).toEqual({ isInternal: false });
            return {
                id: 'e1', status: 'Yeni', description: 'metin', name: null, email: null, phone: null, created_at: 1, updated_at: 2,
                messages: [{ id: 'm', content: 'Belge var mı?', senderId: 'u9', created_at: 3 }],
                evidences: [{ id: 'k', fileName: 'a.pdf', fileUrl: 'private_uploads\\\\ethics\\\\x.pdf', created_at: 4 }],
            };
        });
        mockPrisma.auditLog.create.mockResolvedValue({});
        const sonuc: any = await service.queryReportByCode('K');
        expect(sonuc.id).toBeUndefined();
        expect(sonuc.messages[0]).toEqual({ id: 'm', content: 'Belge var mı?', createdAt: 3, isAdmin: true });
        expect(sonuc.evidences[0].fileUrl).toBe('x.pdf');
        const kayit = JSON.stringify(mockPrisma.auditLog.create.mock.calls);
        expect(kayit).not.toMatch(/IP Hash|UA:|ipAddress|"K"/);
    });
});
