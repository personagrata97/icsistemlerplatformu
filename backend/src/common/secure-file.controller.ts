import { takipKoduOzeti } from '../audit/ethics-code.util';
import { Controller, Get, Headers, Param, Res, Request, NotFoundException, ForbiddenException, StreamableFile } from '@nestjs/common';
import { gorebilir } from '../audit/etik-gizlilik';
import { yetkiliMi } from '../auth/permission.util';
import { OturumYeterli, RequirePermissions } from '../auth/decorators/permissions.decorator';
import { createReadStream, existsSync } from 'fs';
import { basename, resolve, sep } from 'path';
import { Response } from 'express';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from './logs/audit-log.service';
import { Public } from '../auth/decorators/public.decorator';

@Controller('secure-files')
export class SecureFileController {
    constructor(private prisma: PrismaService, private readonly kayit: AuditLogService) { }

    /** Etik Kurulu bütün ekleri, inceleyici yalnızca kendisine atanan bildirimin eklerini açabilir. */
    private async assertEthicsFileAccess(filename: string, user: any): Promise<void> {
        const dosya = basename(filename.replace(/\\\\/g, '/'));
        const gorur = await this.prisma.ethicsReport.count({ where: { ...gorebilir(user.id), ...(!yetkiliMi(user, 'ETHICS:VIEW_ALL') && { assigneeId: user.id, assigneeConflictDeclared: true }), evidences: { some: { fileUrl: { endsWith: dosya } } } } });
        if (!gorur) throw new ForbiddenException('Bu eki açma yetkiniz yok.');
    }

    @Get('ethics/staff/:filename')
    @RequirePermissions('ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED')
    async getEthicsFileAuthenticated(
        @Param('filename') filename: string,
        @Res({ passthrough: true }) res: Response,
        @Request() req: any
    ): Promise<StreamableFile> {
        await this.assertEthicsFileAccess(filename, req.user);
        const ek = await this.prisma.ethicsEvidence.findFirst({ where: { fileUrl: { endsWith: basename(filename) } }, select: { reportId: true } });
        await this.kayit.createLog({ action: 'BELGE_GÖRÜNTÜLENDİ', details: 'Bildirimin eki açıldı.', targetType: 'ETHICS', targetId: ek?.reportId });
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
    private async serveFile(folder: string, filename: string, res: Response) {
        // Sanitize filename to prevent directory traversal
        const safeFilename = basename(filename.replace(/\\/g, '/'));
        if (!safeFilename || safeFilename === '.' || safeFilename === '..') {
            throw new ForbiddenException('Geçersiz dosya adı.');
        }
        const privateBase = resolve(process.cwd(), 'private_uploads', folder);
        const publicBase = resolve(process.cwd(), 'uploads', folder);

        // Check both private_uploads and regular uploads for backward compatibility, but secure them
        let filePath = resolve(process.cwd(), 'private_uploads', folder, safeFilename);
        if (!filePath.startsWith(privateBase + sep)) {
            throw new ForbiddenException('Geçersiz dosya yolu.');
        }

        if (!existsSync(filePath)) {
            // Fallback to standard uploads folder (which should no longer be statically served)
            filePath = resolve(process.cwd(), 'uploads', folder, safeFilename);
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
        else if (lower.endsWith('.webp')) res.set({ 'Content-Type': 'image/webp' });
        else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) res.set({ 'Content-Type': 'image/jpeg' });
        else if (lower.endsWith('.doc') || lower.endsWith('.docx')) res.set({ 'Content-Type': 'application/msword' });
        else if (lower.endsWith('.xls') || lower.endsWith('.xlsx')) res.set({ 'Content-Type': 'application/vnd.ms-excel' });
        else res.set({ 'Content-Type': 'application/octet-stream' });

        return new StreamableFile(file);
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
}
