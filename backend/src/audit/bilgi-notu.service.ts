import { Injectable } from '@nestjs/common';
import { belgeKur } from '../common/belge/belge';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { generateReportNumber } from '../common/report-types';
import { belgeyiSakla } from '../common/yuklenen-dosya';
import type { BilgiNotuDto } from './dto/bilgi-notu.dto';

@Injectable()
export class BilgiNotuService {
    constructor(private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService) { }

    async olustur(dto: BilgiNotuDto, user: any) {
        const yil = new Date().getFullYear();
        const no = generateReportNumber('BN', (await this.prisma.generatedReport.count({ where: { type: 'BILGI_NOTU', period: String(yil) } })) + 1, yil);
        const b = belgeKur({ ad: 'Bilgi Notu', kayit: no, hazirlayan: dto.hazirlayanAd });
        b.belgeBasligi(dto.konu, 'Bilgi Notu');
        b.bilgi([['Belge No', no], ['Tarih', (dto.tarih ? new Date(dto.tarih) : new Date()).toLocaleDateString('tr-TR')], ['İlgi', dto.ilgi]]);
        for (const [baslik, metin] of [['Konu', dto.konuAciklama], ['Açıklama ve Değerlendirme', dto.aciklamaVeDegerlendirme], ['Sonuç, Kanaat ve Öneri', dto.sonucKanaatOneri]]) { b.baslik(baslik); b.paragraf(metin); }
        b.imza([{ ad: dto.hazirlayanAd, unvan: dto.hazirlayanUnvan }, ...(dto.gozdenGecirenAd ? [{ ad: dto.gozdenGecirenAd, unvan: dto.gozdenGecirenUnvan || 'Gözetim Sorumlusu' }] : [])]);
        const icerik = await b.bitir();
        const dosya = await belgeyiSakla(icerik, 'reports', '.pdf');
        const kayit = await this.prisma.generatedReport.create({
            data: { title: `Bilgi Notu - ${dto.konu}`, type: 'BILGI_NOTU', period: String(yil), filePath: dosya, generatedBy: user.id, parameters: JSON.stringify({ reportNo: no, konu: dto.konu }) },
        });
        await this.kayitlar.createLog({ action: 'BILGI_NOTU_URETILDI', details: `${no} ${dto.konu}`, targetType: 'GeneratedReport', targetId: kayit.id });
        return { icerik, ad: `${no} - ${dto.konu}`, bicim: 'pdf' as const };
    }
}
