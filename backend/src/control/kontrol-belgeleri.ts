import { Controller, Get, Injectable, Module, NotFoundException, Param, Query, Request, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Secenek } from '../common/alanlar';
import { belgeKur, durumRengi, riskRengi, type Kolon, type Renk } from '../common/belge/belge';
import { belgeyiGonder } from '../common/belge/gonder';
import { wordKur, type BelgeYazici } from '../common/belge/word';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { DocumentsModule } from '../documents/documents.module';
import { DocumentsService } from '../documents/documents.service';

type Bicim = 'pdf' | 'docx';
export class KontrolBelgesiDto {
    @Secenek('Dosya biçimi', ['pdf', 'docx']) bicim?: Bicim;
}

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const SONUC: Record<string, [ad: string, renk: Renk]> = { ETKIN: ['Etkin', 'yesil'], KISMEN_ETKIN: ['Kısmen Etkin', 'turuncu'], ETKIN_DEGIL: ['Etkin Değil', 'kirmizi'] };
const sonucAdi = (s: string) => SONUC[s]?.[0] ?? s;
const DURUM: Kolon = { ad: 'Durum', etiket: durumRengi };
const tarih = (d?: Date | string | null) => { const t = d ? new Date(d) : null; return t && !isNaN(t.getTime()) ? t.toLocaleDateString('tr-TR') : null; };
const kapali = (d: { status: string }) => ['Kapalı', 'Kapatıldı', 'İptal'].includes(d.status);

/** İç kontrol raporları; sayılar ve listeler raporun alındığı andaki kayıtlardan yazılır. */
@Injectable()
export class KontrolBelgeleriService {
    constructor(private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly dokumanlar: DocumentsService) { }

    /** Ekranda kaydedilmiş rapor: başlığı ve yönetici özeti kullanıcının, kalan bölümler dönemin kayıtlarınındır. */
    async rapor(id: string, bicim: Bicim, user: any) {
        const d: any = await this.dokumanlar.findOne(id, user);
        if (d.category !== 'IC_KONTROL_RAPOR') throw new NotFoundException('Rapor bulunamadı.');
        let icerik: any = {};
        try { icerik = JSON.parse(d.content || '{}'); } catch { /* içerik metin olarak kaydedilmiş eski rapor */ }
        return this.hazirla({ baslik: d.title, no: icerik.code, bas: icerik.bas, son: icerik.son, ozet: icerik.ozet ?? icerik.icerik, hazirlayan: d.uploadedBy, kimlik: id, taslak: icerik.durum !== 'KURULA SUNULDU' }, bicim);
    }

    async hazirla({ baslik, no, bas, son, ozet, hazirlayan, kimlik, taslak }: { baslik: string; no?: string; bas?: string; son?: string; ozet?: string; hazirlayan?: string; kimlik: string; taslak: boolean }, bicim: Bicim = 'pdf') {
        const birim = (await this.prisma.orgUnit.findUnique({ where: { code: 'IC_KONTROL' }, select: { name: true } }))?.name ?? 'İç Kontrol';
        const donem = [tarih(bas), tarih(son)].filter(Boolean).join(' - ') || null;
        const ayar = {
            ad: baslik, kayit: [no, donem].filter(Boolean).join(' · ') || undefined, birim, hazirlayan, filigran: taslak && 'TASLAK' as const,
            kapak: { konu: donem, baslik, no, bilgiler: [['Hazırlayan', hazirlayan], ['Rapor Tarihi', tarih(new Date())]] as [string, string | null | undefined][] },
        };
        const b: BelgeYazici = bicim === 'docx' ? wordKur(ayar) : belgeKur(ayar);
        if (ozet) { b.baslik('Yönetici Özeti'); b.paragraf(ozet); }
        if (bas && son) await this.donemBolumleri(b, new Date(bas), new Date(new Date(son).setHours(23, 59, 59, 999)));
        b.imza([{ ad: hazirlayan, unvan: 'Hazırlayan' }, { unvan: 'Onaylayan' }]);
        const icerik = await b.bitir(), ad = [no, baslik].filter(Boolean).join(' - ');
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: ad, targetType: 'AiDocument', targetId: kimlik });
        return { icerik, ad, bicim };
    }

    private async donemBolumleri(b: BelgeYazici, bas: Date, son: Date) {
        const [aktif, testler, eksikler] = await Promise.all([
            this.prisma.controlItem.count({ where: { isDeleted: false, status: 'Aktif' } }),
            this.prisma.controlTest.findMany({ where: { isDeleted: false, testDate: { gte: bas, lte: son } }, include: { control: { select: { code: true, title: true, department: true } } }, orderBy: { testDate: 'asc' } }),
            this.prisma.controlDeficiency.findMany({
                where: { isDeleted: false, OR: [{ created_at: { gte: bas, lte: son } }, { created_at: { lte: son }, status: { notIn: ['Kapalı', 'Kapatıldı', 'İptal', 'Taslak'] } }] },
                include: { control: { select: { department: true } } }, orderBy: { created_at: 'asc' },
            }),
        ]);
        const acik = eksikler.filter(e => !kapali(e)), geciken = acik.filter(e => e.dueDate && e.dueDate < new Date());
        b.baslik('Dönemin Özeti');
        b.sayilar([
            { ad: 'Yürürlükteki kontrol', deger: aktif, renk: 'mavi' }, { ad: 'Yapılan test', deger: testler.length, renk: 'mavi' },
            { ad: 'Açık eksiklik', deger: acik.length, renk: 'turuncu' }, { ad: 'Termini geçen eksiklik', deger: geciken.length, renk: 'kirmizi' },
        ]);
        b.altBaslik('Test sonuçları');
        b.dagilim(Object.entries(SONUC).map(([kod, [ad, renk]]) => ({ ad, renk, sayi: testler.filter(t => t.result === kod || t.result === ad).length })));
        b.altBaslik('Açık eksikliklerin risk dağılımı');
        b.dagilim(RISKLER.map(ad => ({ ad, sayi: acik.filter(e => e.severity === ad).length, renk: riskRengi(ad) })));
        b.baslik('Kontrol Testleri');
        b.tablo({
            kolonlar: ['Kontrol No', { ad: 'Kontrol', hiza: 'left' }, 'Test Tarihi', 'Örneklem', 'Sapma', { ad: 'Sonuç', etiket: s => Object.values(SONUC).find(([ad]) => ad === s)?.[1] ?? 'gri' }],
            satirlar: testler.map(t => [t.control.code, [t.control.title, t.control.department], tarih(t.testDate), t.sampleSize, t.deviationCount, sonucAdi(t.result)]), bos: 'Bu dönemde kontrol testi yapılmadı.',
        });
        b.baslik('Kontrol Eksiklikleri');
        b.tablo({
            kolonlar: ['Eksiklik No', { ad: 'Eksiklik', hiza: 'left' }, { ad: 'Risk', etiket: riskRengi }, DURUM, 'Termin'],
            satirlar: [...eksikler].sort((x, y) => RISKLER.indexOf(x.severity) - RISKLER.indexOf(y.severity)).map(e => [e.code, [e.title, e.responsibleUnit || e.control.department], e.severity, e.status, tarih(e.dueDate)]),
            bos: 'Bu dönemde kontrol eksikliği yok.',
        });
    }
}

@Controller('control/belgeler')
export class KontrolBelgeleriController {
    constructor(private readonly belgeler: KontrolBelgeleriService) { }

    @Get('rapor/:id')
    @RequirePermissions('CONTROL:VIEW')
    async rapor(@Param('id') id: string, @Query() secim: KontrolBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.rapor(id, secim.bicim ?? 'pdf', req.user)); }
}

/** Doküman modülü teftişe, teftiş iç kontrole bağlı olduğu için ControlModule'ün dışında durur. */
@Module({ imports: [DocumentsModule], controllers: [KontrolBelgeleriController], providers: [KontrolBelgeleriService] })
export class KontrolBelgeleriModule { }
