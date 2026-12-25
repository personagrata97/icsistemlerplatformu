import { Injectable, NotFoundException } from '@nestjs/common';
import * as path from 'path';
import { belgeyiSakla, dosyayiSakla, saklananDosya, saklananDosyayiKopyala, saklananDosyayiSil } from '../../common/yuklenen-dosya';
import { wordKur } from '../../common/belge/word';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { PrismaService } from '../../common/prisma.service';
import { SablonDto } from './kagit.dto';

const KLASOR = 'sablonlar';
const UZANTILAR = ['.docx', '.xlsx', '.doc', '.xls'];
/** Dosyası olmayan, denetimin bilgileriyle sistemin hazırladığı şablon */
/** Elle doldurulacak bölümde bırakılan boşluk; sıfır genişlikli karakter satırı boş metin saydırmaz. */
const BOS_SATIRLAR = '\u200b\n\n\u200b\n\n\u200b';
const STANDART = { id: 'standart', ad: 'Çalışma Kâğıdı', aciklama: 'Denetim bilgileri dolu gelir. Amaç, yapılan çalışma, tespit ve sonuç bölümleri vardır.', tur: 'Word' };

/** Yeni çalışma kâğıdına başlarken kullanılan hazır dosyalar */
@Injectable()
export class SablonService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService) { }

    async liste() {
        const sablonlar = await this.prisma.workpaperTemplate.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
        return [{ ...STANDART, degisebilir: false }, ...sablonlar.map(s => ({ id: s.id, ad: s.name, aciklama: s.description, tur: s.format, degisebilir: true }))];
    }

    async ekle(dosya: Express.Multer.File | undefined, dto: SablonDto) {
        const { dosya: saklanan } = dosyayiSakla(dosya, KLASOR, UZANTILAR);
        try {
            return await this.prisma.workpaperTemplate.create({
                data: { name: dto.ad, description: dto.aciklama || null, category: 'Genel', templatePath: saklanan, format: path.extname(saklanan).startsWith('.xls') ? 'Excel' : 'Word' }, select: { id: true },
            });
        } catch (hata) {
            saklananDosyayiSil(KLASOR, saklanan);
            throw hata;
        }
    }

    async duzenle(id: string, dosya: Express.Multer.File | undefined, dto: SablonDto) {
        const eski = await this.bul(id);
        const yeni = dosya ? dosyayiSakla(dosya, KLASOR, UZANTILAR).dosya : null;
        await this.prisma.workpaperTemplate.update({
            where: { id }, data: { name: dto.ad, description: dto.aciklama || null, ...(yeni && { templatePath: yeni, format: path.extname(yeni).startsWith('.xls') ? 'Excel' : 'Word' }) },
        });
        if (yeni) saklananDosyayiSil(KLASOR, eski.templatePath);
        return { success: true };
    }

    /** Şablondan daha önce açılan çalışma kâğıtları kendi dosyalarını taşır, silmeden etkilenmez. */
    async sil(id: string) {
        const sablon = await this.bul(id);
        await this.prisma.workpaperTemplate.delete({ where: { id } });
        saklananDosyayiSil(KLASOR, sablon.templatePath);
        return { success: true };
    }

    async dosya(id: string) {
        const sablon = await this.bul(id);
        const yol = saklananDosya(KLASOR, sablon.templatePath);
        if (!yol) throw new NotFoundException('Şablon dosyası bulunamadı.');
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: sablon.name, targetType: 'WorkpaperTemplate', targetId: id });
        return { yol, ad: sablon.name + path.extname(yol) };
    }

    async denetimeKopyala(id: string, klasor: string, baslik: string, d: { auditCode: string | null; title: string; department: string | null; period: string | null; objective: string | null; scope: string | null }, user: any): Promise<string> {
        if (id === STANDART.id) return belgeyiSakla(await this.standart(baslik, d, user), klasor, '.docx');
        const sablon = await this.bul(id);
        const dosya = await saklananDosyayiKopyala(KLASOR, sablon.templatePath, klasor);
        if (!dosya) throw new NotFoundException('Şablon dosyası bulunamadı.');
        return dosya;
    }

    private standart(baslik: string, d: Parameters<SablonService['denetimeKopyala']>[3], user: any): Promise<Buffer> {
        const b = wordKur({ ad: STANDART.ad, kayit: [d.auditCode, d.department].filter(Boolean).join(' · ') });
        b.belgeBasligi(baslik, STANDART.ad);
        b.alanlar([['Denetim', [d.auditCode, d.title].filter(Boolean).join(' · ')], ['Denetlenen Birim', d.department], ['Denetim Dönemi', d.period], ['Hazırlayan', user.displayName || user.username]]);
        const bolum = (ad: string, metin?: string | null) => { b.baslik(ad); b.paragraf(metin?.trim() || BOS_SATIRLAR); };
        bolum('Amaç', d.objective);
        bolum('Kapsam ve Örneklem', d.scope);
        for (const ad of ['Yapılan Çalışma', 'Tespitler', 'Sonuç']) bolum(ad);
        return b.bitir();
    }

    private async bul(id: string) {
        const sablon = await this.prisma.workpaperTemplate.findUnique({ where: { id } });
        if (!sablon?.isActive) throw new NotFoundException('Şablon bulunamadı.');
        return sablon;
    }
}
