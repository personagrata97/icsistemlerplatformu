import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ProfileService, kidem } from './profile.service';

describe('ProfileService', () => {
    let service: ProfileService;
    let prisma: any;
    let auditLogService: any;
    let notificationService: any;

    const mockUser = {
        id: 'user-1',
        username: 'mufettis',
        displayName: 'Kıdemli Müfettiş',
        department: 'Teftiş Kurulu Müdürlüğü',
        email: 'mufettis@emlakkatilimtfs.com.tr',
        title: 'Müfettiş',
        registerNumber: '1002',
        jobStartDate: '2020-01-01',
        skills: JSON.stringify(['İç Denetim', 'CISA']),
        roles: [{ role: { code: 'AUDIT_INSPECTOR', name: 'Müfettiş' } }],
        promotions: [],
        experiences: [],
        education: [],
        certificates: [],
        trainings: [{ id: 'tr-1', name: 'IIA 2024', hours: 16, status: 'Tamamlandı', startDate: new Date() }],
        leaves: [],
        proxyLeaves: [],
        declarations: [],
        timesheets: [],
    };

    beforeEach(() => {
        prisma = {
            user: {
                findUnique: jest.fn().mockResolvedValue(mockUser),
                findMany: jest.fn().mockResolvedValue([]),
                update: jest.fn().mockResolvedValue(mockUser),
            },
            auditTeamMember: { findMany: jest.fn().mockResolvedValue([]) },
            audit: { findMany: jest.fn().mockResolvedValue([]) },
            finding: { findMany: jest.fn().mockResolvedValue([]) },
            auditWorkpaper: { findMany: jest.fn().mockResolvedValue([]) },
            auditProgram: { findMany: jest.fn().mockResolvedValue([]) },
            findingAction: { findMany: jest.fn().mockResolvedValue([]) },
            ethicsReport: { findMany: jest.fn().mockResolvedValue([]) },
            auditExtensionRequest: { findMany: jest.fn().mockResolvedValue([]) },
            controlItem: { findMany: jest.fn().mockResolvedValue([]) },
            controlTest: { findMany: jest.fn().mockResolvedValue([]) },
            controlDeficiency: { findMany: jest.fn().mockResolvedValue([]) },
            controlActionEvidence: { findMany: jest.fn().mockResolvedValue([]) },
            uyari: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
            riskAction: { findMany: jest.fn().mockResolvedValue([]) },
            sanctionMatch: { findMany: jest.fn().mockResolvedValue([]) },
            enhancedDueDiligence: { findMany: jest.fn().mockResolvedValue([]) },
            sanctionScreening: { findMany: jest.fn().mockResolvedValue([]) },
            userLeave: {
                create: jest.fn(),
                findFirst: jest.fn(),
                update: jest.fn(),
            },
            auditTimesheet: {
                create: jest.fn(),
                findFirst: jest.fn(),
                delete: jest.fn(),
            },
        };
        auditLogService = { createLog: jest.fn().mockResolvedValue(undefined) };
        notificationService = { create: jest.fn().mockResolvedValue(undefined) };
        service = new ProfileService(prisma, auditLogService, notificationService, { create: jest.fn() } as any);
    });

    it('kıdemi tamamlanan aya göre hesaplar, tarih yoksa uydurmaz', () => {
        const bugun = new Date(2026, 11, 24);
        expect(kidem('2018-01-24', bugun)).toBe('8 yıl 11 ay');
        expect(kidem('2021-12-25', bugun)).toBe('4 yıl 11 ay');
        expect(kidem('2024-12-24', bugun)).toBe('2 yıl');
        expect(kidem('2026-12-01', bugun)).toBe('0 ay');
        expect(kidem(null, bugun)).toBeNull();
    });

    it('modülü görmeyen kişiye o modülün iş kuyruğu verilmez', async () => {
        for (const [rol, modul] of [[ROL.MUFETTIS, 'sanction'], [ROL.MUFETTIS, 'risk'], [ROL.RISK_YONETICISI, 'audit'], [ROL.MUFETTIS, 'portal']]) {
            await expect(service.getWorkspace({ ...rolKullanicisi(rol), id: 'user-1' }, modul)).rejects.toThrow('görme yetkiniz yok');
        }
    });

    it('modül izolasyonunu korur: control workspace çağrısında audit sorgulanmaz', async () => {
        const res = await service.getWorkspace({ ...rolKullanicisi(ROL.IC_KONTROL_YONETICISI), id: 'user-1' }, 'control');
        expect(res.module).toBe('control');
        expect(prisma.controlItem.findMany).toHaveBeenCalled();
        expect(prisma.auditTeamMember.findMany).not.toHaveBeenCalled();
        expect(prisma.sanctionMatch.findMany).not.toHaveBeenCalled();
    });

    it('oturum kimliği olmadan workspace erişimini reddeder', async () => {
        await expect(service.getWorkspace({}, 'audit')).rejects.toThrow(ForbiddenException);
    });

    it('onaylanmış efor kaydının silinmesini engeller', async () => {
        prisma.auditTimesheet.findFirst.mockResolvedValue({ id: 'ts-1', userId: 'user-1', status: 'Onaylandı' });
        await expect(service.deleteMyTimesheet({ id: 'user-1' }, 'ts-1')).rejects.toThrow(BadRequestException);
    });
});
