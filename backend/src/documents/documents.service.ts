import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import type { AiDocument } from '@prisma/client';
import * as path from 'path';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { bozukAdiDuzelt, dosyayiSakla, onekiyleBul, saklananDosya, saklananDosyayiSil } from '../common/yuklenen-dosya';
import { BELGE_TURU, BELGE_UZANTILARI, bolumuGorur, bolumuYonetir, type Bolum } from './bilgi-bankasi';
import { DayanakService } from './dayanak.service';

const KLASOR = 'documents';
const YOK = 'Doküman bulunamadı.';

/** Bilgi bankası: birimlerin prosedür, mevzuat ve şablon belgeleri. Eski sürümler saklanır, dosyaları indirilebilir. */
@Injectable()
export class DocumentsService implements OnApplicationBootstrap {
    private readonly logger = new Logger(DocumentsService.name);

    constructor(private readonly prisma: PrismaService, private readonly dayanak: DayanakService, private readonly kayitlar: AuditLogService) { }

    /** Eski yüklemelerin bozuk Türkçe adlarını ve dosya eşleşmesini onarır; onarılacak kayıt yoksa bir şey yapmaz. */
    async onApplicationBootstrap() {
        const dosyaAdi = (ad: string | null) => ad && !saklananDosya(KLASOR, ad) ? onekiyleBul(KLASOR, ad) ?? ad : ad;
        for (const b of await this.prisma.aiDocument.findMany({ select: { id: true, title: true, fileName: true, storedFileName: true } })) {
            const yeni = { title: bozukAdiDuzelt(b.title), fileName: bozukAdiDuzelt(b.fileName), storedFileName: dosyaAdi(b.storedFileName) };
            if (yeni.title !== b.title || yeni.fileName !== b.fileName || yeni.storedFileName !== b.storedFileName) await this.prisma.aiDocument.update({ where: { id: b.id }, data: yeni });
        }
        for (const b of await this.prisma.documentHistory.findMany({ select: { id: true, fileName: true, storedFileName: true } })) {
            const yeni = { fileName: bozukAdiDuzelt(b.fileName), storedFileName: dosyaAdi(b.storedFileName) };
            if (yeni.fileName !== b.fileName || yeni.storedFileName !== b.storedFileName) await this.prisma.documentHistory.update({ where: { id: b.id }, data: yeni });
        }
    }

    async liste(bolum: Bolum, user: any) {
        if (!bolumuGorur(bolum, user)) throw new ForbiddenException('Bu bölümün dokümanlarını görme yetkiniz yok.');
        const belgeler = await this.prisma.aiDocument.findMany({ where: { category: bolum }, orderBy: { uploadedAt: 'desc' } });
        return { yonetir: bolumuYonetir(bolum, user), belgeler: belgeler.map(b => this.ozet(b)) };
    }

    async surumler(id: string, user: any) {
        const b = await this.belge(id, user);
        const eski = await this.prisma.documentHistory.findMany({ where: { documentId: id }, orderBy: { version: 'desc' } });
        // Değişiklik notu, yerine geçilen sürümün satırında durur; ekranda yeni sürümün yanında gösterilir.
        return [b, ...eski].map((s, i) => ({
            surum: s.version, dosyaAdi: s.fileName, boyut: s.fileSize, yukleyen: s.uploadedBy, yuklenme: s.uploadedAt, not: eski[i]?.changeReason ?? null,
        }));
    }

    async dosya(id: string, surum: number | undefined, ac: boolean, user: any) {
        const b = await this.belge(id, user);
        const s = !surum || surum === b.version ? b : await this.prisma.documentHistory.findFirst({ where: { documentId: id, version: surum } });
        const yol = saklananDosya(KLASOR, s?.storedFileName);
        if (!s || !yol) throw new NotFoundException('Dokümanın dosyası bulunamadı.');
        const uzanti = path.extname(s.fileName).toLowerCase();
        await this.kayitlar.createLog({
            action: ac ? 'BELGE_GÖRÜNTÜLENDİ' : 'BELGE_İNDİRİLDİ', details: `${b.title}${s === b ? '' : `, sürüm ${s.version}`}`, targetType: 'AiDocument', targetId: id,
        });
        return { yol, tur: BELGE_TURU[uzanti] ?? 'application/octet-stream', ad: `${b.title.replace(new RegExp(`\\${uzanti || '.'}$`, 'i'), '')}${uzanti}` };
    }

    async ekle(dosya: Express.Multer.File | undefined, { bolum, ad }: { bolum: Bolum; ad?: string }, user: any) {
        this.yonetebilir(bolum, user);
        const yuklenen = this.sakla(dosya);
        const b = await this.prisma.aiDocument.create({ data: { ...yuklenen, title: ad?.trim() || path.parse(yuklenen.fileName).name, category: bolum, uploadedBy: this.kisi(user) } });
        await this.kayitlar.createLog({ action: 'Belge Yükledi', details: b.title, targetType: 'AiDocument', targetId: b.id });
        this.aramayaHazirla();
        return this.ozet(b);
    }

    async adiniDegistir(id: string, ad: string, user: any) {
        const b = await this.yonetilen(id, user);
        return this.ozet(await this.prisma.aiDocument.update({ where: { id: b.id }, data: { title: ad.trim() } }));
    }

    async yeniSurum(id: string, dosya: Express.Multer.File | undefined, not: string, user: any) {
        const b = await this.yonetilen(id, user), yuklenen = this.sakla(dosya);
        const [, yeni] = await this.prisma.$transaction([
            this.prisma.documentHistory.create({
                data: { documentId: id, version: b.version, fileName: b.fileName, storedFileName: b.storedFileName, fileSize: b.fileSize, mimeType: b.mimeType, uploadedBy: b.uploadedBy, uploadedAt: b.uploadedAt, changeReason: not.trim() },
            }),
            this.prisma.aiDocument.update({ where: { id, version: b.version }, data: { ...yuklenen, version: b.version + 1, uploadedBy: this.kisi(user), uploadedAt: new Date(), isIndexed: false } }),
        ]);
        await this.kayitlar.createLog({ action: 'Yeni sürüm yüklendi', details: `${b.title}, sürüm ${yeni.version}: ${not.trim()}`, targetType: 'AiDocument', targetId: id });
        this.aramayaHazirla();
        return this.ozet(yeni);
    }

    async sil(id: string, gerekce: string, user: any) {
        const b = await this.yonetilen(id, user);
        const eski = await this.prisma.documentHistory.findMany({ where: { documentId: id }, select: { storedFileName: true } });
        await this.prisma.aiDocument.delete({ where: { id } });
        for (const dosya of [b, ...eski]) saklananDosyayiSil(KLASOR, dosya.storedFileName);
        await this.kayitlar.createLog({ action: 'Belge Sildi', details: `${b.title}. Gerekçe: ${gerekce.trim()}`, targetType: 'AiDocument', targetId: id });
        return { success: true };
    }

    private async belge(id: string, user: any): Promise<AiDocument> {
        const b = await this.prisma.aiDocument.findUnique({ where: { id } });
        // Göremeyeceği belgenin varlığı da söylenmez.
        if (!b || !bolumuGorur(b.category, user)) throw new NotFoundException(YOK);
        return b;
    }

    private async yonetilen(id: string, user: any) {
        const b = await this.belge(id, user);
        this.yonetebilir(b.category, user);
        return b;
    }

    private yonetebilir(bolum: string, user: any) {
        if (!bolumuYonetir(bolum, user)) throw new ForbiddenException('Bu bölümün dokümanlarını ilgili birim yönetir.');
    }

    private sakla(dosya: Express.Multer.File | undefined) {
        if (!dosya?.size) throw new BadRequestException('Dolu bir dosya seçin.');
        const { dosya: storedFileName, ad: fileName } = dosyayiSakla(dosya, KLASOR, BELGE_UZANTILARI);
        return { storedFileName, fileName, fileSize: dosya.size, mimeType: BELGE_TURU[path.extname(fileName).toLowerCase()] ?? 'application/octet-stream' };
    }

    private ozet(b: AiDocument) {
        return { id: b.id, ad: b.title, dosyaAdi: b.fileName, boyut: b.fileSize, yukleyen: b.uploadedBy, yuklenme: b.uploadedAt, surum: b.version };
    }

    private kisi(user: any): string { return user.displayName || user.username; }

    /** Arkada yürür; yarım kalırsa ilk aramada tamamlanır. */
    private aramayaHazirla() {
        this.dayanak.hazirla().catch(e => this.logger.warn(`Belgeler aramaya hazırlanamadı: ${e.message}`));
    }
}
