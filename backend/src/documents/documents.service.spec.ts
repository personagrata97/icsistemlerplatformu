import { DocumentsService } from './documents.service';
import { NotFoundException, UnauthorizedException, ForbiddenException } from '@nestjs/common';

describe('DocumentsService Security', () => {
    let service: DocumentsService;
    let prismaService: any;
    let auditronService: any;
    let auditLogService: any;

    beforeEach(() => {
        prismaService = {
            aiDocument: {
                findUnique: jest.fn(),
                findMany: jest.fn(),
                create: jest.fn(),
                update: jest.fn(),
                delete: jest.fn(),
            },
        };
        auditronService = {
            processDocument: jest.fn(),
            deleteDocumentChunks: jest.fn(),
        };
        auditLogService = {
            createAuditLog: jest.fn().mockResolvedValue(true),
        };
        service = new DocumentsService(prismaService, auditronService, auditLogService);
    });

    it('should throw UnauthorizedException when serveFile is invoked without authenticated user', async () => {
        await expect(service.serveFile('doc-123', 'download', null)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw NotFoundException when requested document does not exist', async () => {
        prismaService.aiDocument.findUnique.mockResolvedValue(null);
        const authenticatedUser = { id: 'user-1', roles: [{ code: 'AUDITOR' }] };

        await expect(service.serveFile('non-existent-doc', 'view', authenticatedUser)).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when user lacks permissions for TEFTIS_KURULU documents', async () => {
        const privateDoc = {
            id: 'doc-private',
            title: 'Gizli Teftiş Raporu',
            category: 'TEFTIS_KURULU',
            filePath: '/tmp/fake.pdf',
            fileName: 'fake.pdf',
            mimeType: 'application/pdf',
        };
        prismaService.aiDocument.findUnique.mockResolvedValue(privateDoc);

        const unauthorizedUser = {
            id: 'unauth-user',
            username: 'external_user',
            roles: [{ code: 'AUDITEE' }],
        };

        await expect(service.serveFile('doc-private', 'view', unauthorizedUser)).rejects.toThrow(ForbiddenException);
    });

    it('should sanitize dangerous XSS vectors in DOCX HTML preview', () => {
        const dirty = '<p>Merhaba</p><script>alert(1)</script><img src="x" onerror="alert(2)" /><a href="javascript:evil()">Link</a>';
        const clean = (service as any).sanitizePreviewHtml(dirty);
        expect(clean).toContain('<p>Merhaba</p>');
        expect(clean).not.toContain('<script');
        expect(clean).not.toContain('onerror');
        expect(clean).not.toContain('javascript:');
    });

    it('should repair Latin-1 mojibake Turkish filenames and normalize uploadedAt dates', () => {
        const mojibake = Buffer.from('İç Denetim Metodolojisi Prosedürü.docx', 'utf8').toString('latin1');
        const normalized = (service as any).normalizeDoc({
            id: 'd1',
            title: mojibake,
            fileName: mojibake,
            uploadedAt: new Date('2026-11-16T10:00:00.000Z'),
        });
        expect(normalized.fileName).toBe('İç Denetim Metodolojisi Prosedürü.docx');
        expect(normalized.createdAt).toEqual(new Date('2026-11-16T10:00:00.000Z'));
        expect(normalized.uploadDate).toEqual(new Date('2026-11-16T10:00:00.000Z'));
    });

    it('should authorize all Teftiş Kurulu Müdürlüğü roles while blocking AUDITEE', () => {
        expect((service as any).hasAuditAccess({ roles: ['MUFETTIS'] })).toBe(true);
        expect((service as any).hasAuditAccess({ roles: ['KURUL_BASKANI'] })).toBe(true);
        expect((service as any).hasAuditAccess({ roles: ['GOZETIM_SORUMLUSU'] })).toBe(true);
        expect((service as any).hasAuditAccess({ roles: ['SUPER_ADMIN'] })).toBe(true);
        expect((service as any).hasAuditAccess({ roles: ['AUDITEE'], username: 'birim1' })).toBe(false);
    });
});
