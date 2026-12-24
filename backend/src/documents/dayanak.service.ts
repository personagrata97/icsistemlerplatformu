import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as mammoth from 'mammoth';
import * as path from 'path';
import { PDFParse } from 'pdf-parse';
import { PrismaService } from '../common/prisma.service';
import { bolumlereAyir, enUygunlar } from './dayanak';

/** Bulguya dayanak olabilecek belgeler. Rapor, şablon ve Teftiş Kurulu'nun kendi belgeleri aranmaz. */
export const DAYANAK_KATEGORILERI = ['MEVZUAT', 'DIGER_BIRIMLER', 'IC_KONTROL', 'RISK_YONETIMI'];
const KLASOR = path.join(process.cwd(), 'uploads', 'documents');

@Injectable()
export class DayanakService {
    private readonly logger = new Logger(DayanakService.name);
    private suren: Promise<void> | null = null;

    constructor(private readonly prisma: PrismaService) { }

    /** Metinle en çok örtüşen mevzuat ve prosedür maddeleri */
    async ara(metin: string) {
        await this.hazirla();
        const belge = { category: { in: DAYANAK_KATEGORILERI }, isLatest: true };
        const [bolumler, okunamayan] = await Promise.all([
            this.prisma.documentChunk.findMany({ where: { document: belge }, select: { id: true, baslik: true, text: true, document: { select: { id: true, title: true } } } }),
            this.prisma.aiDocument.findMany({ where: { ...belge, isIndexed: true, chunkCount: 0 }, select: { title: true }, orderBy: { title: 'asc' } }),
        ]);
        return {
            belgeSayisi: new Set(bolumler.map(b => b.document.id)).size,
            okunamayan: okunamayan.map(b => b.title),
            sonuclar: enUygunlar(metin, bolumler.map(b => ({ id: b.id, belge: b.document.title, baslik: b.baslik, metin: b.text }))),
        };
    }

    /** Yeni yüklenen ya da değişen belgeleri aramaya hazırlar; aynı anda gelen istekler tek işi bekler. */
    hazirla() {
        return this.suren ??= this.bekleyenleriOku().finally(() => { this.suren = null; });
    }

    private async bekleyenleriOku() {
        const belgeler = await this.prisma.aiDocument.findMany({ where: { category: { in: DAYANAK_KATEGORILERI }, isLatest: true, isIndexed: false }, select: { id: true, fileName: true, storedFileName: true } });
        for (const b of belgeler) {
            const metin = await this.metniOku(b.fileName, b.storedFileName).catch(e => { this.logger.warn(`Belge okunamadı (${b.id}): ${e.message}`); return ''; });
            const bolumler = bolumlereAyir(metin);
            await this.prisma.$transaction([
                this.prisma.documentChunk.deleteMany({ where: { documentId: b.id } }),
                this.prisma.documentChunk.createMany({ data: bolumler.map((x, sira) => ({ documentId: b.id, chunkIndex: sira, baslik: x.baslik, text: x.metin })) }),
                // Belge bu sırada değiştiyse işaretlenmez, sonraki aramada yeniden okunur.
                this.prisma.aiDocument.updateMany({ where: { id: b.id, storedFileName: b.storedFileName }, data: { isIndexed: true, indexedAt: new Date(), chunkCount: bolumler.length } }),
            ]);
        }
    }

    private async metniOku(ad: string, dosya: string | null): Promise<string> {
        const icerik = await fs.promises.readFile(path.join(KLASOR, path.basename(dosya ?? '')));
        switch (path.extname(ad).toLowerCase()) {
            case '.pdf': { const okuyucu = new PDFParse({ data: new Uint8Array(icerik) }); try { return (await okuyucu.getText({ pageJoiner: '' })).text; } finally { await okuyucu.destroy(); } }
            case '.docx': return (await mammoth.extractRawText({ buffer: icerik })).value;
            case '.txt': return icerik.toString('utf8');
            default: return '';
        }
    }
}
