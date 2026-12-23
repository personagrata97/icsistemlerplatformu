import { Controller, Get, Param, Query, Res, UseGuards, Request, NotFoundException, ForbiddenException, StreamableFile } from '@nestjs/common';
import { yalnizBirimMi } from '../auth/unit-role';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { createReadStream, existsSync } from 'fs';
import { join, basename, resolve, sep } from 'path';
import { Response } from 'express';
import { PrismaService } from '../common/prisma.service';
import { Public } from '../auth/decorators/public.decorator';

@Controller('secure-files')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SecureFileController {
    constructor(private prisma: PrismaService) { }

    private getRoleCodes(user: any): string[] {
        const roles = user?.roles || [];
        if (!Array.isArray(roles)) return [];
        return roles.map((r: any) => (typeof r === 'string' ? r : r?.code || r?.role?.code || '')).filter(Boolean);
    }

    private isPlatformOrAuditAdmin(user: any): boolean {
        const codes = this.getRoleCodes(user);
        return codes.some((c) => ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN', 'AUDIT_ADMIN', 'AUDIT_MANAGER', 'KURUL_BASKANI'].includes(c));
    }

    private isUnitOnlyUser(user: any): boolean {
        return yalnizBirimMi(user);
    }

    private isEthicsAuthorized(user: any): boolean {
        const codes = this.getRoleCodes(user);
        return codes.some((c) => [
            'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN',
            'AUDIT_ADMIN', 'AUDIT_MANAGER', 'KURUL_BASKANI', 'ETIK_KURULU', 'ETIK_DANISMANI',
        ].includes(c));
    }

    private async assertAuditFileAccess(auditId: string, user: any): Promise<void> {
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı. (IDOR BLOCK)');
        if (this.isPlatformOrAuditAdmin(user)) return;

        if (this.prisma?.audit?.findUnique) {
            const audit = await this.prisma.audit.findUnique({
                where: { id: auditId },
                select: {
                    id: true,
                    department: true,
                    isConfidential: true,
                    creatorId: true,
                    supervisorId: true,
                    team: true,
                    teamMembers: { where: { aktif: true }, select: { userId: true } },
                },
            });
            if (!audit) {
                throw new NotFoundException('İlgili denetim kaydı bulunamadı.');
            }
            if (this.isUnitOnlyUser(user)) {
                if (audit.isConfidential) {
                    throw new ForbiddenException('Gizli denetime ait dosyalara erişim yetkiniz bulunmamaktadır.');
                }
                if (!user.department || (audit.department && audit.department !== user.department)) {
                    throw new ForbiddenException('Yalnızca kendi biriminize ait denetim dosyalarına erişebilirsiniz.');
                }
                return;
            }
            if (audit.isConfidential) {
                const uid = String(user.id || user.userId || user.sub || '');
                let parsedTeamIds: string[] = [];
                if (Array.isArray(audit.team)) {
                    parsedTeamIds = audit.team.map((m: any) => String(typeof m === 'string' ? m : m?.id || ''));
                } else if (typeof audit.team === 'string' && audit.team.trim()) {
                    try {
                        const arr = JSON.parse(audit.team);
                        if (Array.isArray(arr)) parsedTeamIds = arr.map((m: any) => String(typeof m === 'string' ? m : m?.id || ''));
                    } catch {
                        // ignore non-JSON
                    }
                }
                const relationalIds = (audit.teamMembers || []).map((tm) => String(tm.userId));
                const isMember =
                    String(audit.creatorId || '') === uid ||
                    String(audit.supervisorId || '') === uid ||
                    parsedTeamIds.includes(uid) ||
                    relationalIds.includes(uid);
                if (!isMember) {
                    throw new ForbiddenException('Bu gizli denetime ait dosyalara erişim yetkiniz bulunmamaktadır.');
                }
            }
        }
    }

    @Get('ethics/staff/:filename')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    async getEthicsFileAuthenticated(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        if (!req.user || !this.isEthicsAuthorized(req.user)) {
            throw new ForbiddenException('Etik bildirim eklerine yalnızca yetkili Etik Kurulu / Teftiş Kurulu yöneticileri erişebilir.');
        }
        return this.serveFile('ethics', filename, res);
    }

    @Public()
    @Get('ethics/:filename')
    async getEthicsFile(
        @Param('filename') filename: string,
        @Query('trackingCode') trackingCode: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        // 1. If authenticated & explicitly ethics-authorized
        if (req.user && this.isEthicsAuthorized(req.user)) {
            return this.serveFile('ethics', filename, res);
        }

        // 2. Public/anonymous access MUST provide valid trackingCode matching this exact file
        if (!trackingCode) {
            throw new ForbiddenException('Bu dosyaya erişim yetkiniz yok (Yetkili oturum veya geçerli Takip Kodu gereklidir).');
        }

        const report = await this.prisma.ethicsReport.findUnique({
            where: { trackingCode },
            include: { evidences: true }
        });

        if (!report) {
            throw new ForbiddenException('Geçersiz takip kodu.');
        }

        const safeName = basename(filename.replace(/\\/g, '/'));
        const hasAccess = report.evidences.some(ev => {
            const storedName = basename(ev.fileUrl.replace(/\\/g, '/'));
            return storedName === safeName;
        });

        if (!hasAccess) {
            throw new ForbiddenException('Bu dosyaya erişim yetkiniz yok.');
        }

        return this.serveFile('ethics', filename, res);
    }

    // Internal Method to serve file
    private async serveFile(folder: string, filename: string, res: Response, subfolder?: string) {
        // Sanitize filename to prevent directory traversal
        const safeFilename = basename(filename.replace(/\\/g, '/'));
        if (!safeFilename || safeFilename === '.' || safeFilename === '..') {
            throw new ForbiddenException('Geçersiz dosya adı.');
        }
        const safeSubfolder = subfolder ? basename(subfolder.replace(/\\/g, '/')) : undefined;
        if (safeSubfolder === '.' || safeSubfolder === '..') {
            throw new ForbiddenException('Geçersiz klasör adı.');
        }
        const targetDir = safeSubfolder ? join(folder, safeSubfolder) : folder;
        const privateBase = resolve(process.cwd(), 'private_uploads', folder);
        const publicBase = resolve(process.cwd(), 'uploads', folder);

        // Check both private_uploads and regular uploads for backward compatibility, but secure them
        let filePath = resolve(process.cwd(), 'private_uploads', targetDir, safeFilename);
        if (!filePath.startsWith(privateBase + sep)) {
            throw new ForbiddenException('Geçersiz dosya yolu.');
        }

        if (!existsSync(filePath)) {
            // Fallback to standard uploads folder (which should no longer be statically served)
            filePath = resolve(process.cwd(), 'uploads', targetDir, safeFilename);
            if (!filePath.startsWith(publicBase + sep)) {
                throw new ForbiddenException('Geçersiz dosya yolu.');
            }
        }

        if (!existsSync(filePath)) {
            throw new NotFoundException('Dosya bulunamadı veya erişim engellendi');
        }

        const file = createReadStream(filePath);

        // Determine content type & prevent MIME sniffing
        res.set({ 'X-Content-Type-Options': 'nosniff' });
        const lower = safeFilename.toLowerCase();
        if (lower.endsWith('.pdf')) res.set({ 'Content-Type': 'application/pdf' });
        else if (lower.endsWith('.png')) res.set({ 'Content-Type': 'image/png' });
        else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) res.set({ 'Content-Type': 'image/jpeg' });
        else if (lower.endsWith('.doc') || lower.endsWith('.docx')) res.set({ 'Content-Type': 'application/msword' });
        else if (lower.endsWith('.xls') || lower.endsWith('.xlsx')) res.set({ 'Content-Type': 'application/vnd.ms-excel' });
        else res.set({ 'Content-Type': 'application/octet-stream' });

        return new StreamableFile(file);
    }

    // --- 11. İŞ KURALI: IDOR KORUMALI DOSYA ERİŞİMİ ---
    @Get('workpapers/:auditId/:filename')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    async getWorkpaperFile(
        @Param('auditId') auditId: string,
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const user = req.user;
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı.');
        if (this.isUnitOnlyUser(user)) {
            throw new ForbiddenException('Denetlenen birim kullanıcıları iç denetim çalışma kağıtlarına erişemez.');
        }
        await this.assertAuditFileAccess(auditId, user);

        return this.serveFile('workpapers', filename, res, auditId);
    }

    @Get('evidence/:filename')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'FINDINGS', action: 'VIEW' })
    async getEvidenceFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const user = req.user;
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı.');
        if (!this.isPlatformOrAuditAdmin(user) && this.prisma?.evidence?.findFirst) {
            const safeName = basename(filename.replace(/\\/g, '/'));
            const ev = await this.prisma.evidence.findFirst({
                where: { OR: [{ dosyaId: { contains: safeName } }, { ad: { contains: safeName } }] },
                select: { kaynakTuru: true, kaynakId: true },
            });
            if (ev?.kaynakTuru === 'BULGU' && ev.kaynakId && this.prisma?.finding?.findUnique) {
                const finding = await this.prisma.finding.findUnique({
                    where: { id: ev.kaynakId },
                    select: { auditId: true, department: true, isConfidential: true },
                });
                if (finding) {
                    if (this.isUnitOnlyUser(user)) {
                        if (finding.isConfidential || !user.department || (finding.department && finding.department !== user.department)) {
                            throw new ForbiddenException('Bu kanıt dosyasına erişim yetkiniz bulunmamaktadır.');
                        }
                    } else if (finding.auditId) {
                        await this.assertAuditFileAccess(finding.auditId, user);
                    }
                }
            }
        }

        return this.serveFile('evidence', filename, res);
    }

    @Get('control-evidence/:filename')
    @RequirePermissions({ module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    getControlEvidenceFile(@Param('filename') filename: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
        return this.serveFile('control-evidence', filename, res);
    }

    @Get('risk-evidence/:filename')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    getRiskEvidenceFile(@Param('filename') filename: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
        return this.serveFile('risk-evidence', filename, res);
    }

    @Get('audits/:auditId/:filename')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    async getAuditReportFile(
        @Param('auditId') auditId: string,
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const user = req.user;
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı. (IDOR BLOCK)');
        await this.assertAuditFileAccess(auditId, user);

        return this.serveFile('audits', filename, res, auditId);
    }

    @Get('independence/:filename')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' })
    async getIndependenceFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const user = req.user;
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı. (IDOR BLOCK)');
        if (this.isUnitOnlyUser(user)) {
            throw new ForbiddenException('Bağımsızlık beyanlarına erişim yetkiniz bulunmamaktadır.');
        }
        if (!this.isPlatformOrAuditAdmin(user) && this.prisma?.independenceDeclaration?.findFirst) {
            const safeName = basename(filename.replace(/\\/g, '/'));
            const decl = await this.prisma.independenceDeclaration.findFirst({
                where: { signaturePath: { contains: safeName } },
                select: { userId: true },
            });
            const uid = user.id || user.userId || user.sub;
            if (decl && decl.userId !== uid) {
                throw new ForbiddenException('Yalnızca kendi bağımsızlık beyanınıza ait dosyaya erişebilirsiniz.');
            }
        }

        return this.serveFile('independence', filename, res);
    }

    // --- Personel Fotoğrafları (Staff Photos) ---
    @Get('photos/:filename')
    async getPhotoFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const user = req.user;
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı.');

        return this.serveFile('photos', filename, res);
    }

    // --- Üretilen Raporlar (Generated Reports) ---
    @Get('reports/:filename')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'REPORTS', action: 'VIEW' })
    async getReportFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const user = req.user;
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı.');

        return this.serveFile('reports', filename, res);
    }

    // --- Statik Varlıklar (Logo, Fontlar vb.) ---
    @Get('assets/:filename')
    async getAssetFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const user = req.user;
        if (!user) throw new ForbiddenException('Kimlik doğrulanamadı.');

        return this.serveFile('assets', filename, res);
    }
    // -------------------------------------------------------------
}
