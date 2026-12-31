import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuditLogService } from './audit-log.service';
import { LogsController } from './logs.controller';

const kayit = (ek: any) => ({ id: 'k1', sequence: 1, date: new Date('2026-01-01T00:00:00Z'), user: 'Ayşe', userId: 'u1', action: 'VIEW', kind: 'view', targetType: 'Finding', targetId: 'b1', details: '', changeData: null, hash: 'h', previousHash: 'p', ...ek });

describe('AuditLogService', () => {
    const prisma: any = {
        auditLog: { findMany: jest.fn(), count: jest.fn().mockResolvedValue(3), create: jest.fn() },
        finding: { findUnique: jest.fn().mockResolvedValue({ auditId: 'd1' }) },
        user: { findMany: jest.fn().mockResolvedValue([{ id: 'u7', displayName: 'Mehmet Kaya' }]) },
        ...Object.fromEntries(['orgUnit', 'auditableUnit', 'role'].map(m => [m, { findMany: jest.fn().mockResolvedValue([]) }])),
    };
    const servis = new AuditLogService(prisma);
    beforeEach(() => jest.clearAllMocks());

    describe('getLogs', () => {
        const kosul = async (...girdi: Parameters<AuditLogService['getLogs']>) => {
            prisma.auditLog.findMany.mockResolvedValue([kayit({})]);
            const sonuc = await servis.getLogs(...girdi);
            return { sonuc, sorgu: prisma.auditLog.findMany.mock.calls[0][0] };
        };

        it('görüntülemeler öteki işlemlerden ayrı listelenir', async () => {
            const islem = await kosul('audit', { grup: 'islem' });
            prisma.auditLog.findMany.mockClear();
            const goruntuleme = await kosul('audit', { grup: 'goruntuleme' });
            expect(islem.sorgu.where.AND[0].AND[1]).toEqual({ kind: { not: 'view' } });
            expect(goruntuleme.sorgu.where.AND[0].AND[1]).toEqual({ kind: 'view' });
            expect(islem.sonuc.kinds.map((k: any) => k.value)).not.toContain('view');
            expect(goruntuleme.sonuc.kinds.map((k: any) => k.value)).toEqual(['view']);
        });

        it('sayfalama veritabanında yapılır, özet değerler dışarı verilmez, adlar Türkçedir', async () => {
            const { sonuc, sorgu } = await kosul('audit', { page: 3, pageSize: 10 });
            expect(sorgu).toMatchObject({ skip: 20, take: 10, orderBy: { sequence: 'desc' } });
            expect(sonuc.items[0]).toMatchObject({ actionLabel: 'Görüntülendi', targetLabel: 'Bulgu' });
            expect(sonuc.items[0]).not.toHaveProperty('hash');
            expect(sonuc.summary).toEqual({ total: 3, today: 3, critical: 3 });
        });

        it('risk kayıtları istendiğinde başka modülün kayıt türü sorgulanmaz', async () => {
            const { sorgu } = await kosul('risk');
            const [kendi, ortak] = sorgu.where.AND[0].OR;
            expect(kendi.targetType.in).toContain('RiskLimit');
            expect([...kendi.targetType.in, ...ortak.targetType.in]).not.toContain('Finding');
            expect(kendi.targetType.in).not.toContain('AiDocument');
            expect(ortak).toMatchObject({ targetType: { in: expect.arrayContaining(['AiDocument', 'UserTraining', 'AuditTimesheet']) }, moduller: { contains: 'risk' } });
        });

        it('süzgeç modül koşulunu genişletmez, ona eklenir', async () => {
            const { sorgu } = await kosul('risk', { targetType: 'Finding' });
            expect(sorgu.where.AND).toHaveLength(2);
        });

        it('işlemin ekrandaki adı aranabilir', async () => {
            const { sorgu } = await kosul('audit', { search: 'görüntülendi' });
            expect(JSON.stringify(sorgu.where)).toContain('"VIEW"');
        });

        it('bitiş günü dahildir, geçersiz tarih reddedilir', async () => {
            const { sorgu } = await kosul('audit', { from: '2026-05-01', to: '2026-05-01' });
            expect(sorgu.where.AND[1].date.gte.toISOString()).toBe('2026-04-30T21:00:00.000Z');
            expect(sorgu.where.AND[2].date.lt.toISOString()).toBe('2026-05-01T21:00:00.000Z');
            await expect(servis.getLogs('audit', { from: '01.05.2026' })).rejects.toBeInstanceOf(BadRequestException);
        });
    });

    it('geçmişte adlandırılmış işlem ile veri değişikliği tek satırda birleşir', async () => {
        const an = new Date('2026-01-01T10:00:00Z');
        prisma.auditLog.findMany.mockResolvedValue([
            kayit({ id: '3', action: 'Durum Güncellendi', date: new Date(an.getTime() + 50) }),
            kayit({ id: '2', action: 'GÜNCELLEME', date: an, changeData: '{"status":{"old":"Taslak","new":"Açık"}}' }),
            kayit({ id: '1', action: 'YENİ KAYIT', date: new Date(an.getTime() - 60_000) }),
        ]);
        const gecmis = await servis.getHistory({});
        expect(gecmis.map(k => k.id)).toEqual(['3', '1']);
        expect(gecmis[0].changes).toEqual([{ alan: 'Durum', once: 'Taslak', sonra: 'Açık' }]);
    });

    it('değişiklik, arada başka işlem varsa sonraki işleme yazılmaz', async () => {
        const an = Date.parse('2026-01-01T10:00:00Z');
        prisma.auditLog.findMany.mockResolvedValue([
            kayit({ id: '4', action: 'Bulgu kapatıldı', date: new Date(an + 90) }),
            kayit({ id: '3', action: 'TOPLU GÜNCELLEME', date: new Date(an + 80), changeData: '{"status":"Tamamlandı"}' }),
            kayit({ id: '2', action: 'Süre uzatma onaylandı', date: new Date(an + 50) }),
            kayit({ id: '1', action: 'GÜNCELLEME', date: new Date(an), changeData: '{"title":{"old":"a","new":"b"}}' }),
        ]);
        const gecmis = await servis.getHistory({});
        expect(gecmis.map(k => k.id)).toEqual(['4', '2']);
        expect(gecmis[0].changes.some((s: any) => s.sonra === 'b')).toBe(false);
        expect(gecmis[1].changes[0]).toMatchObject({ once: 'a', sonra: 'b' });
    });

    it('kişi kimlikleri adlarıyla, alanlar Türkçe adlarıyla gösterilir', async () => {
        prisma.auditLog.findMany.mockResolvedValue([kayit({
            kind: 'update',
            changeData: JSON.stringify({ supervisorId: { old: null, new: 'u7' }, dueDate: { old: null, new: '2026-03-01T21:00:00.000Z' }, isRecurring: { old: false, new: true }, phoneNumber: { old: '***', new: '***' }, team: '[{"id":"u7","name":"Mehmet Kaya"}]' }),
        })]);
        const [k] = await servis.getHistory({});
        expect(k).not.toHaveProperty('changeData');
        expect(k.changes).toEqual([
            { alan: 'Gözetim sorumlusu', once: '-', sonra: 'Mehmet Kaya' },
            { alan: 'Termin tarihi', once: '-', sonra: '02.03.2026' },
            { alan: 'Tekrar eden bulgu mu', once: 'Hayır', sonra: 'Evet' },
            { alan: 'Telefon', once: 'Gizli', sonra: 'Gizli' },
            { alan: 'Denetim ekibi', sonra: 'Mehmet Kaya' },
        ]);
    });

    it('bulgu kaydı bağlı olduğu denetimin geçmişine de girer; yazma hatası işlemi durdurmaz', async () => {
        await servis.createLog({ action: 'Bulgu Silindi', targetType: 'Finding', targetId: 'b1' });
        expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ auditId: 'd1' });
        prisma.auditLog.create.mockRejectedValueOnce(new Error('kilitli'));
        jest.spyOn((servis as any).logger, 'error').mockImplementation();
        await expect(servis.createLog({ action: 'x' })).resolves.toBeNull();
    });
});

describe('GET /logs', () => {
    const servis: any = { getLogs: jest.fn().mockReturnValue('kayıtlar') };
    const uc = new LogsController(servis, {} as any, { ethicsReport: { findMany: async () => [{ id: 'gizli', messages: [], evidences: [], investigationNotes: [] }] } } as any);
    const kullanici = (...kodlar: string[]) => ({ user: { id: 'u', permissions: kodlar.map(k => ({ module: k.split(':')[0], action: k.split(':')[1], scope: 'ALL' })) } });

    it('her modül kendi yetkisini ister', async () => {
        await expect(uc.getLogs('risk', {}, kullanici('AUDIT:LOG_VIEW'))).rejects.toThrow(ForbiddenException);
        expect(await uc.getLogs('risk', {}, kullanici('RISK:LOG_VIEW'))).toBe('kayıtlar');
        await expect(uc.getLogs('etik', {}, kullanici('AUDIT:LOG_VIEW'))).rejects.toThrow(BadRequestException);
    });

    it('etik kayıtları yalnızca bütün bildirimleri görebilen kullanıcıya eklenir, adının geçtiği bildirimler çıkarılır', async () => {
        await uc.getLogs('audit', {}, kullanici('AUDIT:LOG_VIEW'));
        expect(servis.getLogs).toHaveBeenLastCalledWith('audit', {}, [], []);
        await uc.getLogs('audit', {}, kullanici('AUDIT:LOG_VIEW', 'ETHICS:VIEW_ALL'));
        expect(servis.getLogs).toHaveBeenLastCalledWith('audit', {}, ['ethics'], ['gizli']);
    });
});
