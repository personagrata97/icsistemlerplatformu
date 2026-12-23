import { takipKoduOzeti } from '../audit/ethics-code.util';
import { Controller, Get, Headers, Param, Res, UseGuards, Request, NotFoundException, ForbiddenException, StreamableFile } from '@nestjs/common';
import { yetkiliMi } from '../auth/permission.util';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit/audit-access.util';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { OturumYeterli, RequirePermissions } from '../auth/decorators/permissions.decorator';
import { createReadStream, existsSync } from 'fs';
import { join, basename, resolve, sep } from 'path';
import { Response } from 'express';
import { PrismaService } from '../common/prisma.service';
import { Public } from '../auth/decorators/public.decorator';

@Controller('secure-files')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SecureFileController {
    constructor(private prisma: PrismaService) { }

    private async assertAuditFileAccess(auditId: string, user: any): Promise<void> {
        if (!(await this.prisma.audit.count({ where: { AND: [{ id: auditId, isDeleted: false }, gorulebilirDenetim(user)] } }))) {
            throw new ForbiddenException('Bu denetimin dosyalarına erişim yetkiniz yok.');
        }
    }

    /** Etik Kurulu bütün ekleri, inceleyici yalnızca kendisine atanan bildirimin eklerini açabilir. */
    private async assertEthicsFileAccess(filename: string, user: any): Promise<void> {
        if (yetkiliMi(user, 'ETHICS:VIEW_ALL')) return;
        const dosya = basename(filename.replace(/\\\\/g, '/'));
        const atanan = await this.prisma.ethicsReport.count({ where: { assigneeId: user.id, evidences: { some: { fileUrl: { endsWith: dosya } } } } });
        if (!atanan) throw new ForbiddenException('Yalnızca size atanan etik bildirimlerin eklerini açabilirsiniz.');
    }

    @Get('ethics/staff/:filename')
    @RequirePermissions('ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED')
    async getEthicsFileAuthenticated(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        await this.assertEthicsFileAccess(filename, req.user);
        return this.serveFile('ethics', filename, res);
    }

    @Public()
    @Get('ethics/:filename')
    async getEthicsFile(
        @Param('filename') filename: string,
        @Headers('x-takip-kodu') trackingCode: string,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile> {
        if (!trackingCode) {
            throw new ForbiddenException('Bu dosyayı açmak için takip kodu gerekir.');
        }

        const report = await this.prisma.ethicsReport.findUnique({
            where: { trackingCode: takipKoduOzeti(trackingCode) },
            select: { evidences: { where: { isInternal: false }, select: { fileUrl: true } } }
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
    @RequirePermissions('AUDIT:VIEW')
    async getWorkpaperFile(
        @Param('auditId') auditId: string,
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        await this.assertAuditFileAccess(auditId, req.user);

        return this.serveFile('workpapers', filename, res, auditId);
    }

    @Get('evidence/:filename')
    @RequirePermissions('AUDIT:VIEW')
    async getEvidenceFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        const safeName = basename(filename.replace(/\\\\/g, '/'));
        const ev = await this.prisma.evidence.findFirst({
            where: { OR: [{ dosyaId: { contains: safeName } }, { ad: { contains: safeName } }] },
            select: { kaynakTuru: true, kaynakId: true },
        });
        if (ev?.kaynakTuru === 'BULGU' && !(await this.prisma.finding.count({ where: { AND: [{ id: ev.kaynakId }, gorulebilirBulgu(req.user)] } }))) {
            throw new ForbiddenException('Bu kanıt dosyasına erişim yetkiniz yok.');
        }

        return this.serveFile('evidence', filename, res);
    }

    @Get('control-evidence/:filename')
    @RequirePermissions('CONTROL:VIEW')
    getControlEvidenceFile(@Param('filename') filename: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
        return this.serveFile('control-evidence', filename, res);
    }

    @Get('risk-evidence/:filename')
    @RequirePermissions('RISK:VIEW')
    getRiskEvidenceFile(@Param('filename') filename: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
        return this.serveFile('risk-evidence', filename, res);
    }

    @Get('audits/:auditId/:filename')
    @RequirePermissions('AUDIT:VIEW')
    async getAuditReportFile(
        @Param('auditId') auditId: string,
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        await this.assertAuditFileAccess(auditId, req.user);

        return this.serveFile('audits', filename, res, auditId);
    }

    @Get('independence/:filename')
    @RequirePermissions('AUDIT:VIEW')
    async getIndependenceFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        if (!yetkiliMi(req.user, 'AUDIT:INDEPENDENCE_REVIEW')) {
            const safeName = basename(filename.replace(/\\\\/g, '/'));
            const kendi = await this.prisma.independenceDeclaration.count({ where: { userId: req.user.id, signaturePath: { endsWith: safeName } } });
            if (!kendi) throw new ForbiddenException('Yalnızca kendi bağımsızlık beyanınızın dosyasını açabilirsiniz.');
        }

        return this.serveFile('independence', filename, res);
    }

    // --- Personel Fotoğrafları (Staff Photos) ---
    @Get('photos/:filename')
    @OturumYeterli()
    async getPhotoFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile> {
        return this.serveFile('photos', filename, res);
    }

    // --- Üretilen Raporlar (Generated Reports) ---
    @Get('reports/:filename')
    @RequirePermissions('AUDIT:VIEW')
    async getReportFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile> {
        return this.serveFile('reports', filename, res);
    }

    // --- Statik Varlıklar (Logo, Fontlar vb.) ---
    @Get('assets/:filename')
    @OturumYeterli()
    async getAssetFile(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile> {
        return this.serveFile('assets', filename, res);
    }
    // -------------------------------------------------------------
}
