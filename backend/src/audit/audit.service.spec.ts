import { NumaraService } from '../common/numara/numara.service';
import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { Test, TestingModule } from '@nestjs/testing';
import { AuditService } from './audit.service';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { AuditRiskService } from './audit-risk.service';
import { FindingService } from './finding.service';
import { AuditTrashService } from './audit-trash.service';
import { AuditTeamService } from './audit-team.service';
import { PlanService } from './plan/plan.service';
import { AuditWorkflowService } from './audit-workflow.service';
import { ForbiddenException } from '@nestjs/common';
import * as fs from 'fs';

jest.mock('fs');
jest.mock('bcrypt', () => ({
    hashSync: jest.fn(),
    compare: jest.fn(),
    hash: jest.fn(),
}));

describe('AuditService Core Logic & Controls', () => {
    let service: AuditService;

    const mockPrisma = {
        audit: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            findFirst: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
        },
        userPromotion: {
            findMany: jest.fn(),
        },
        independenceDeclaration: {
            findFirst: jest.fn(),
        },
        finding: {
            count: jest.fn(),
            findUnique: jest.fn(),
        },
        auditWorkpaper: {
            count: jest.fn(),
        },
        auditTeamMember: {
            findFirst: jest.fn().mockResolvedValue({ id: 'tm-1' }),
            findMany: jest.fn().mockResolvedValue([{ userId: 'user-admin-1' }]),
        },
    };

    const mockAuditron = {};
    const mockAuditLog = { createLog: jest.fn() };
    const mockAuditRisk = { updateOpenFindingsCount: jest.fn() };
    const mockFinding = {};
    const mockTrash = {};

    const mockUser = {
        id: 'user-admin-1',
        displayName: 'Selim Admin',
        permissions: rolKullanicisi(ROL.TEFTIS_MUDURU).permissions,
        department: 'Teftiş Kurulu',
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuditService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: NumaraService, useValue: { sonraki: jest.fn().mockResolvedValue('NO-2026-001') } },
                { provide: AuditLogService, useValue: mockAuditLog },
                { provide: AuditRiskService, useValue: mockAuditRisk },
                { provide: FindingService, useValue: mockFinding },
                { provide: AuditTrashService, useValue: mockTrash },
                { provide: AuditTeamService, useValue: {} },
                { provide: AuditWorkflowService, useValue: {} },
                { provide: PlanService, useValue: {} },
            ],
        }).compile();

        service = module.get<AuditService>(AuditService);
        (fs.existsSync as jest.Mock).mockReturnValue(true);
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('Finding Evidence IDOR & Path Traversal Protection', () => {
        it('should block directory traversal attempts in getFindingEvidencePath', async () => {
            await expect(service.getFindingEvidencePath('f1', '../secret.pdf'))
                .rejects.toThrow(ForbiddenException);
        });

        it('should block cross-finding IDOR when evidence belongs to a different finding', async () => {
            mockPrisma.finding.findUnique.mockResolvedValue({
                id: 'f1',
                conciliation: { evidencePath: 'f1_123_legit.pdf' },
                evidence: null,
            });
            await expect(service.getFindingEvidencePath('f1', 'f2_999_other_finding.pdf'))
                .rejects.toThrow(ForbiddenException);
        });
    });
});
