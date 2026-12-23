import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ProfileService, calculateAnnualLeaveEntitlement } from './profile.service';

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
            uyari: { findMany: jest.fn().mockResolvedValue([]) },
            riskAction: { findMany: jest.fn().mockResolvedValue([]) },
            riskActionEvidence: { findMany: jest.fn().mockResolvedValue([]) },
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

    it('4857 İş Kanunu kıdem kademesine göre doğru yıllık izin hakkı hesaplar', () => {
        const y = new Date().getFullYear();
        expect(calculateAnnualLeaveEntitlement(`${y - 2}-01-01`).entitledDays).toBe(14);
        expect(calculateAnnualLeaveEntitlement(`${y - 6}-01-01`).entitledDays).toBe(20);
        expect(calculateAnnualLeaveEntitlement(`${y - 16}-01-01`).entitledDays).toBe(26);
    });

    it('modül izolasyonunu korur: control workspace çağrısında audit sorgulanmaz', async () => {
        const res = await service.getWorkspace({ id: 'user-1', displayName: 'Test' }, 'control');
        expect(res.module).toBe('control');
        expect(prisma.controlItem.findMany).toHaveBeenCalled();
        expect(prisma.auditTeamMember.findMany).not.toHaveBeenCalled();
        expect(prisma.sanctionMatch.findMany).not.toHaveBeenCalled();
    });

    it('oturum kimliği olmadan workspace erişimini reddeder', async () => {
        await expect(service.getWorkspace({}, 'audit')).rejects.toThrow(ForbiddenException);
    });

    it('kendini vekil olarak atamaya izin vermez', async () => {
        await expect(
            service.createMyLeave(
                { id: 'user-1', displayName: 'Test' },
                { type: 'Yıllık İzin', startDate: '2026-12-20', endDate: '2026-12-22', proxyUserId: 'user-1' },
            ),
        ).rejects.toThrow(BadRequestException);
    });

    it('onaylanmış izin kaydının self-service iptalini engeller', async () => {
        prisma.userLeave.findFirst.mockResolvedValue({ id: 'lv-1', userId: 'user-1', status: 'Onaylandı' });
        await expect(service.cancelMyLeave({ id: 'user-1' }, 'lv-1')).rejects.toThrow(BadRequestException);
    });

    it('onaylanmış efor kaydının silinmesini engeller', async () => {
        prisma.auditTimesheet.findFirst.mockResolvedValue({ id: 'ts-1', userId: 'user-1', status: 'Onaylandı' });
        await expect(service.deleteMyTimesheet({ id: 'user-1' }, 'ts-1')).rejects.toThrow(BadRequestException);
    });

    it('izin talebi oluşturulduğunda hem yöneticilere hem vekile canlı bildirim gönderir', async () => {
        prisma.userLeave.create.mockResolvedValue({
            id: 'lv-new',
            userId: 'user-1',
            type: 'Yıllık İzin',
            startDate: new Date('2026-12-20'),
            endDate: new Date('2026-12-22'),
            status: 'Beklemede',
        });
        prisma.user.findMany.mockResolvedValue([{ id: 'mgr-1' }]);

        await service.createMyLeave(
            { id: 'user-1', displayName: 'Kıdemli Müfettiş' },
            { type: 'Yıllık İzin', startDate: '2026-12-20', endDate: '2026-12-22', proxyUserId: 'colleague-1' },
        );

        expect(notificationService.create).toHaveBeenCalledWith(
            expect.objectContaining({ userId: 'mgr-1', category: 'İZİN ONAYI' }),
        );
        expect(notificationService.create).toHaveBeenCalledWith(
            expect.objectContaining({ userId: 'colleague-1', category: 'VEKALET' }),
        );
    });

    it('risk modülünden girilen izin talebinde bildirimi yalnızca risk modülüne ve risk yöneticilerine gönderir', async () => {
        prisma.userLeave.create.mockResolvedValue({
            id: 'lv-risk',
            userId: 'user-1',
            type: 'Yıllık İzin',
            startDate: new Date('2026-12-20'),
            endDate: new Date('2026-12-22'),
            status: 'Beklemede',
        });
        prisma.user.findMany.mockResolvedValue([{ id: 'risk-mgr-1' }]);

        await service.createMyLeave(
            { id: 'user-1', displayName: 'Risk Uzmanı' },
            { type: 'Yıllık İzin', startDate: '2026-12-20', endDate: '2026-12-22', module: 'risk' },
        );

        expect(prisma.user.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    roles: {
                        some: {
                            role: {
                                code: {
                                    in: ['ADMIN', 'SUPER_ADMIN', 'RISK_MANAGER', 'RISK_ADMIN'],
                                },
                            },
                        },
                    },
                }),
            }),
        );
        expect(notificationService.create).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'risk-mgr-1',
                module: 'risk',
                link: '/risk/staff',
            }),
        );
    });
});
