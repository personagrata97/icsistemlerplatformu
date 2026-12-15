import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../common/prisma.service';
import { GovernanceConfigService } from '../common/governance-config.service';

@Injectable()
export class CompanyDocumentService {
    constructor(
        private prisma: PrismaService,
        private governanceService: GovernanceConfigService,
    ) {}

    private decodeOriginalName(name: string): string {
        if (!name) return 'dokuman';
        try {
            if (/[ÃÄÅ]/.test(name)) {
                const decoded = Buffer.from(name, 'latin1').toString('utf8');
                if (!decoded.includes('\uFFFD')) return decoded;
            }
        } catch {}
        return name;
    }

    private saveLocalFile(file: Express.Multer.File, kod: string, versiyon: string) {
        const uploadDir = path.join(process.cwd(), 'uploads', 'company-documents');
        fs.mkdirSync(uploadDir, { recursive: true });
        const cleanOrig = this.decodeOriginalName(file.originalname);
        const ext = path.extname(cleanOrig).toLowerCase() || '.bin';
        const safeKod = (kod || 'DOC').replace(/[^a-zA-Z0-9_-]/g, '_');
        const storedName = `${safeKod}_v${String(versiyon || '1.0').replace(/[^a-zA-Z0-9._-]/g, '_')}_${Date.now()}${ext}`;
        const fullPath = path.join(uploadDir, storedName);
        fs.writeFileSync(fullPath, file.buffer);
        const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
        return { storedName, fullPath, sha256Hash, cleanOrig };
    }

    async uploadDocumentAndAnalyze(
        file: Express.Multer.File,
        body: {
            ad?: string;
            tur?: string;
            kod?: string;
            versiyon?: string;
            yururlukTarihi?: string;
            gozdenGecirmePeriyodu?: number | string;
        },
        user: any,
    ) {
        const cleanOrigName = this.decodeOriginalName(file.originalname);
        const kod = (body.kod || cleanOrigName.replace(/\.[^.]+$/, '')).trim().toLocaleUpperCase('tr-TR');
        const ad = (body.ad || cleanOrigName.replace(/\.[^.]+$/, '')).trim();
        const tur = body.tur || 'Prosedür';
        const versiyon = body.versiyon || '1.0';
        const yururlukTarihi = body.yururlukTarihi || new Date().toISOString();
        const gozdenGecirmePeriyodu = Number(body.gozdenGecirmePeriyodu) || 12;

        const existing = await this.prisma.companyDocument.findFirst({ where: { kod } });
        if (existing) {
            throw new BadRequestException(`"${kod}" kodlu şirket dokümanı zaten mevcut. Güncellemek için "Yeni Versiyon Yükle" seçeneğini kullanınız.`);
        }

        const { storedName, sha256Hash } = this.saveLocalFile(file, kod, versiyon);
        const plainText = await this.governanceService.extractPlainTextLocal(file.buffer, cleanOrigName);
        const analysis = this.governanceService.analyzeProcedureTextDeterministically(plainText);

        const doc = await this.prisma.companyDocument.create({
            data: {
                ad,
                tur,
                kod,
                versiyon,
                yururlukTarihi: new Date(yururlukTarihi),
                durum: 'Yürürlükte',
                sonGozdenGecirmeTarihi: new Date(yururlukTarihi),
                gozdenGecirmePeriyodu,
                storedFilePath: storedName,
                originalFileName: cleanOrigName,
                mimeType: file.mimetype,
                fileSize: file.size,
                sha256Hash,
                extractedRuleDiff: JSON.stringify(analysis.diffs),
                uploadedByName: user?.displayName || user?.username || 'Sistem',
            },
            include: { references: true },
        });

        await this.prisma.auditLog.create({
            data: {
                user: user?.displayName || user?.username || 'Yönetici',
                action: 'Mevzuat Dokümanı Yüklendi',
                details: `${doc.kod} - ${doc.ad} (v${doc.versiyon}) yerel sunucuya yüklendi. SHA256: ${sha256Hash.slice(0, 12)}... | Tespit edilen kural farkı: ${analysis.diffs.length}`,
                targetType: 'CompanyDocument',
                targetId: doc.id,
            },
        });

        return { document: doc, analysis };
    }

    async uploadNewVersion(
        id: string,
        file: Express.Multer.File,
        body: { versiyon?: string; durum?: string; ad?: string },
        user: any,
    ) {
        const doc = await this.prisma.companyDocument.findUnique({ where: { id } });
        if (!doc) throw new NotFoundException('Şirket dokümanı bulunamadı.');

        const cleanOrigName = this.decodeOriginalName(file.originalname);
        const nextVer = body.versiyon?.trim() || `${(parseFloat(doc.versiyon || '1.0') + 0.1).toFixed(1)}`;
        const { storedName, sha256Hash } = this.saveLocalFile(file, doc.kod, nextVer);
        const plainText = await this.governanceService.extractPlainTextLocal(file.buffer, cleanOrigName);
        const analysis = this.governanceService.analyzeProcedureTextDeterministically(plainText);

        const updated = await this.prisma.companyDocument.update({
            where: { id },
            data: {
                versiyon: nextVer,
                ad: body.ad || doc.ad,
                durum: body.durum || 'Yürürlükte',
                sonGozdenGecirmeTarihi: new Date(),
                storedFilePath: storedName,
                originalFileName: cleanOrigName,
                mimeType: file.mimetype,
                fileSize: file.size,
                sha256Hash,
                extractedRuleDiff: JSON.stringify(analysis.diffs),
                uploadedByName: user?.displayName || user?.username || 'Sistem',
            },
            include: { references: true },
        });

        await this.prisma.auditLog.create({
            data: {
                user: user?.displayName || user?.username || 'Yönetici',
                action: 'Mevzuat Dokümanı Versiyonu Güncellendi',
                details: `${updated.kod}: v${doc.versiyon} (SHA256: ${(doc.sha256Hash || '-').slice(0, 12)}) → v${nextVer} (SHA256: ${sha256Hash.slice(0, 12)}) yüklendi | Kural farkı: ${analysis.diffs.length}`,
                targetType: 'CompanyDocument',
                targetId: updated.id,
            },
        });

        return { document: updated, analysis };
    }

    async getDownloadFilePath(id: string) {
        const doc = await this.prisma.companyDocument.findUnique({ where: { id } });
        if (!doc || !doc.storedFilePath) {
            throw new NotFoundException('Bu dokümana ait yüklenmiş bir dosya bulunamadı.');
        }
        const safeName = path.basename(doc.storedFilePath);
        const fullPath = path.join(process.cwd(), 'uploads', 'company-documents', safeName);
        if (!fs.existsSync(fullPath)) {
            throw new NotFoundException('Doküman dosyası disk üzerinde bulunamadı.');
        }
        return {
            fullPath,
            originalFileName: doc.originalFileName || safeName,
            mimeType: doc.mimeType || 'application/octet-stream',
        };
    }

    async createDocument(data: {
        ad: string;
        tur: string;
        kod: string;
        versiyon?: string;
        yururlukTarihi: Date | string;
        sorumluBirimId?: string;
        dosyaId?: string;
        durum?: string;
        sonGozdenGecirmeTarihi?: Date | string;
        gozdenGecirmePeriyodu?: number;
    }) {
        if (!data.ad || !data.tur || !data.kod || !data.yururlukTarihi) {
            throw new BadRequestException('Doküman adı, türü, kodu ve yürürlük tarihi zorunludur.');
        }

        // Check unique code
        const existing = await this.prisma.companyDocument.findFirst({
            where: { kod: data.kod }
        });
        if (existing) {
            throw new BadRequestException(`"${data.kod}" kodlu şirket dokümanı zaten mevcut.`);
        }

        return this.prisma.companyDocument.create({
            data: {
                ad: data.ad,
                tur: data.tur,
                kod: data.kod,
                versiyon: data.versiyon || '1.0',
                yururlukTarihi: new Date(data.yururlukTarihi),
                sorumluBirimId: data.sorumluBirimId,
                dosyaId: data.dosyaId,
                durum: data.durum || 'Yürürlükte',
                sonGozdenGecirmeTarihi: data.sonGozdenGecirmeTarihi ? new Date(data.sonGozdenGecirmeTarihi) : new Date(data.yururlukTarihi),
                gozdenGecirmePeriyodu: data.gozdenGecirmePeriyodu || 12
            },
            include: {
                references: true
            }
        });
    }

    async updateVersion(id: string, data: {
        versiyon: string;
        ad?: string;
        durum?: string;
        sonGozdenGecirmeTarihi?: Date | string;
        dosyaId?: string;
        aciklama?: string;
    }) {
        const doc = await this.prisma.companyDocument.findUnique({ where: { id } });
        if (!doc) {
            throw new NotFoundException('Şirket dokümanı bulunamadı.');
        }

        return this.prisma.companyDocument.update({
            where: { id },
            data: {
                versiyon: data.versiyon,
                ad: data.ad || doc.ad,
                durum: data.durum || doc.durum,
                sonGozdenGecirmeTarihi: data.sonGozdenGecirmeTarihi ? new Date(data.sonGozdenGecirmeTarihi) : new Date(),
                dosyaId: data.dosyaId || doc.dosyaId
            },
            include: {
                references: true
            }
        });
    }

    async linkToFinding(data: {
        dokumanId: string;
        kaynakTuru: string; // BULGU, DENETIM, KONTROL
        kaynakId: string;
        aciklama?: string;
    }) {
        const doc = await this.prisma.companyDocument.findUnique({ where: { id: data.dokumanId } });
        if (!doc) {
            throw new NotFoundException('Atıf yapılacak şirket dokümanı bulunamadı.');
        }

        return this.prisma.documentReference.create({
            data: {
                dokumanId: data.dokumanId,
                kaynakTuru: data.kaynakTuru || 'BULGU',
                kaynakId: data.kaynakId,
                aciklama: data.aciklama
            },
            include: {
                dokuman: true
            }
        });
    }

    async getExpiringDocuments() {
        const allDocs = await this.prisma.companyDocument.findMany({
            where: { durum: 'Yürürlükte' },
            include: {
                references: true
            }
        });

        const now = new Date();
        const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

        return allDocs.filter(doc => {
            const baseDate = doc.sonGozdenGecirmeTarihi || doc.yururlukTarihi;
            const periodMonths = doc.gozdenGecirmePeriyodu || 12;
            const dueDate = new Date(baseDate);
            dueDate.setMonth(dueDate.getMonth() + periodMonths);

            return dueDate <= thirtyDaysLater;
        });
    }

    async getDocumentsByUnit(sorumluBirimId?: string) {
        const where: any = {};
        if (sorumluBirimId) {
            where.sorumluBirimId = sorumluBirimId;
        }

        return this.prisma.companyDocument.findMany({
            where,
            include: {
                references: true
            },
            orderBy: { updatedAt: 'desc' }
        });
    }

    async getDocuments(params?: { tur?: string; durum?: string; search?: string }) {
        const where: any = {};
        if (params?.tur) where.tur = params.tur;
        if (params?.durum) where.durum = params.durum;
        if (params?.search) {
            where.OR = [
                { ad: { contains: params.search } },
                { kod: { contains: params.search } }
            ];
        }

        return this.prisma.companyDocument.findMany({
            where,
            include: {
                references: true
            },
            orderBy: { createdAt: 'desc' }
        });
    }

    async getDocumentById(id: string) {
        const doc = await this.prisma.companyDocument.findUnique({
            where: { id },
            include: {
                references: true
            }
        });

        if (!doc) {
            throw new NotFoundException('Şirket dokümanı bulunamadı.');
        }

        return doc;
    }

    async getReferencesByEntity(kaynakTuru: string, kaynakId: string) {
        return this.prisma.documentReference.findMany({
            where: { kaynakTuru, kaynakId },
            include: {
                dokuman: true
            }
        });
    }
}
