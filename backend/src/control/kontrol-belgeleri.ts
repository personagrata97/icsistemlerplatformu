import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Injectable, Module, NotFoundException, Param, Post, Query, Request, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Metin, Secenek, Tarih, UZUN_METIN } from '../common/alanlar';
import { belgeKur, durumRengi, riskRengi, type Kolon, type Renk } from '../common/belge/belge';
import { belgeKaydet } from '../common/belge/belge-kaydi';
import { belgeyiGonder } from '../common/belge/gonder';
import { wordKur, type BelgeYazici } from '../common/belge/word';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NumaraService } from '../common/numara/numara.service';
import { PrismaService } from '../common/prisma.service';
import { yetkiliMi } from '../auth/permission.util';
import { IMZA, ImzaService, type ImzaciTanimi } from '../imza/imza.service';
import { ImzaModule } from '../imza/imza.module';
import { DocumentsModule } from '../documents/documents.module';
import { DocumentsService } from '../documents/documents.service';

type Bicim = 'pdf' | 'docx';
export class KontrolBelgesiDto {
    @Secenek('Dosya biçimi', ['pdf', 'docx']) bicim?: Bicim;
}

export class KontrolRaporuDto {
    @Metin('Raporun adı', { zorunlu: true, enFazla: 200 }) ad: string;
    @Tarih('Dönemin başlangıcı', { zorunlu: true }) bas: string;
    @Tarih('Dönemin bitişi', { zorunlu: true }) son: string;
    @Metin('Yönetici özeti', { enFazla: UZUN_METIN }) ozet?: string;
}

const SUNULDU = 'KURULA SUNULDU';
const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const SONUC: Record<string, [ad: string, renk: Renk]> = { ETKIN: ['Etkin', 'yesil'], KISMEN_ETKIN: ['Kısmen Etkin', 'turuncu'], ETKIN_DEGIL: ['Etkin Değil', 'kirmizi'] };
const sonucAdi = (s: string) => SONUC[s]?.[0] ?? s;
const DURUM: Kolon = { ad: 'Durum', etiket: durumRengi };
const tarih = (d?: Date | string | null) => { const t = d ? new Date(d) : null; return t && !isNaN(t.getTime()) ? t.toLocaleDateString('tr-TR') : null; };
const kapali = (d: { status: string }) => ['Kapalı', 'Kapatıldı', 'İptal'].includes(d.status);

/** İç kontrol raporları; sayılar ve listeler raporun alındığı andaki kayıtlardan yazılır. */
@Injectable()
export class KontrolBelgeleriService {
    constructor(private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly dokumanlar: DocumentsService, private readonly imzalar: ImzaService, private readonly numaralar: NumaraService) { }

    async olustur({ ad, bas, son, ozet }: KontrolRaporuDto, user: any) {
        if (bas > son) throw new BadRequestException('Dönemin bitişi başlangıcından önce olamaz.');
        const no = await this.numaralar.sonraki('IC_KONTROL_RAPORU', { yil: Number(son.slice(0, 4)) });
        const content = JSON.stringify({ code: no, bas: bas.slice(0, 10), son: son.slice(0, 10), ozet: ozet?.trim() ?? '', durum: 'TASLAK' });
        const { id } = await this.dokumanlar.create({ title: ad.trim(), category: 'IC_KONTROL_RAPOR', fileName: `${no}.json`, fileSize: Buffer.byteLength(content), mimeType: 'application/json', content, uploadedBy: user.displayName }, user);
        return { id, no };
    }

    /** Ekranda kaydedilmiş rapor: başlığı ve yönetici özeti kullanıcının, kalan bölümler dönemin kayıtlarınındır. */
    async rapor(id: string, bicim: Bicim, user: any) {
        const d: any = await this.dokumanlar.findOne(id, user);
        if (d.category !== 'IC_KONTROL_RAPOR') throw new NotFoundException('Rapor bulunamadı.');
        const belge = await this.imzalar.aktif('AiDocument', id), t = belge ? null : await this.taslak(this.oku(d));
        const cizilen = async () => { const b: BelgeYazici = bicim === 'docx' ? wordKur(t!.ayar) : belgeKur(t!.ayar); await t!.yaz(b); return b.bitir(); };
        const icerik = belge ? await this.imzalar.ciz(belge, bicim) : await cizilen(), ad = belge?.ad ?? t!.ad;
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: ad, targetType: 'AiDocument', targetId: id });
        return { icerik, ad, bicim };
    }

    private oku(d: any) {
        let icerik: any = {};
        try { icerik = JSON.parse(d.content || '{}'); } catch { /* içerik metin olarak kaydedilmiş eski rapor */ }
        return { baslik: d.title as string, no: icerik.code, bas: icerik.bas, son: icerik.son, ozet: icerik.ozet ?? icerik.icerik, hazirlayan: d.uploadedBy, taslak: icerik.durum !== SUNULDU };
    }

    /** Hazırlayan kişi raporu imzaya gönderir; dönemin sayıları o anda dondurulur. Sonra İç Kontrol yöneticisi imzalar. */
    async imzayaAc(id: string, user: any) {
        const d: any = await this.dokumanlar.findOne(id, user);
        if (d.category !== 'IC_KONTROL_RAPOR') throw new NotFoundException('Rapor bulunamadı.');
        if (d.uploadedBy !== user.displayName) throw new ForbiddenException('Raporu yalnızca hazırlayan kişi imzaya gönderir.');
        if (await this.imzalar.aktif('AiDocument', id)) throw new ConflictException('Rapor daha önce imzaya gönderilmiş.');
        const { baslik, ayar, yaz, ad } = await this.taslak({ ...this.oku(d), taslak: false });
        const { yazici, metin } = belgeKaydet(ayar);
        await yaz(yazici);
        const kisi = await this.prisma.user.findUnique({ where: { id: user.id }, select: { title: true } });
        const benim: ImzaciTanimi = { userId: user.id, ad: user.displayName, unvan: kisi?.title || 'Hazırlayan' };
        await this.imzalar.imzayaAc('AiDocument', id, ad || baslik, metin(), yetkiliMi(user, 'CONTROL:STAFF_MANAGE') ? [benim] : [benim, { yetki: 'CONTROL:STAFF_MANAGE', unvan: 'İç Kontrol Yöneticisi', sira: 2 }]);
        return { success: true };
    }

    /** İmzaları tamamlanan rapor komiteye gönderildi olarak işaretlenir. Sistem dışında imzalanan rapor için imza beklenmez. */
    async komiteyeGonder(id: string, user: any) {
        const d: any = await this.dokumanlar.findOne(id, user), belge = await this.imzalar.aktif('AiDocument', id);
        if (d.category !== 'IC_KONTROL_RAPOR') throw new NotFoundException('Rapor bulunamadı.');
        if (!belge || (belge.yontem === 'SISTEM' && belge.durum !== IMZA.TAMAM)) throw new ConflictException('Rapor, imzaları tamamlanınca komiteye gönderilir.');
        const { durum, ...icerik } = JSON.parse(d.content || '{}');
        if (durum === SUNULDU) throw new ConflictException('Rapor daha önce komiteye gönderilmiş.');
        await this.dokumanlar.updateMetadata(id, { content: JSON.stringify({ ...icerik, durum: SUNULDU }) }, user);
        return { success: true };
    }

    async imzaDurumlari(user: any) {
        const raporlar = await this.prisma.aiDocument.findMany({ where: { category: 'IC_KONTROL_RAPOR' }, select: { id: true } });
        return Object.fromEntries(await this.imzalar.gorunumler('AiDocument', raporlar.map(r => r.id), user));
    }

    private async taslak({ baslik, no, bas, son, ozet, hazirlayan, taslak }: { baslik: string; no?: string; bas?: string; son?: string; ozet?: string; hazirlayan?: string; taslak: boolean }) {
        const birim = (await this.prisma.orgUnit.findUnique({ where: { code: 'IC_KONTROL' }, select: { name: true } }))?.name ?? 'İç Kontrol';
        const donem = [tarih(bas), tarih(son)].filter(Boolean).join(' - ') || null;
        const ayar = {
            ad: baslik, kayit: [no, donem].filter(Boolean).join(' · ') || undefined, birim, hazirlayan, filigran: taslak && 'TASLAK' as const,
            kapak: { konu: baslik, baslik: donem ?? 'İç Kontrol Raporu', no, bilgiler: [['Hazırlayan', hazirlayan], ['Rapor Tarihi', tarih(new Date())]] as [string, string | null | undefined][] },
        };
        const yaz = async (b: BelgeYazici) => {
            if (ozet) { b.baslik('Yönetici Özeti'); b.paragraf(ozet); }
            if (bas && son) await this.donemBolumleri(b, new Date(bas), new Date(new Date(son).setHours(23, 59, 59, 999)));
        };
        return { baslik, ayar, yaz, ad: [no, baslik].filter(Boolean).join(' - ') };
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
        b.dagilim(Object.entries(SONUC).map(([kod, [ad, renk]]) => ({ ad, renk, sayi: testler.filter(t => t.result === kod || t.result === ad).length })), 'Test sonuçları');
        b.dagilim(RISKLER.map(ad => ({ ad, sayi: acik.filter(e => e.severity === ad).length, renk: riskRengi(ad) })), 'Açık eksikliklerin risk dağılımı');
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

    @Post('rapor')
    @RequirePermissions('DOCUMENT:MANAGE')
    olustur(@Body() dto: KontrolRaporuDto, @Request() req: any) { return this.belgeler.olustur(dto, req.user); }

    @Get('imzalar')
    @RequirePermissions('CONTROL:VIEW')
    imzalar(@Request() req: any) { return this.belgeler.imzaDurumlari(req.user); }

    @Post('rapor/:id/imza')
    @RequirePermissions('CONTROL:VIEW')
    imzayaAc(@Param('id') id: string, @Request() req: any) { return this.belgeler.imzayaAc(id, req.user); }

    @Post('rapor/:id/komite')
    @RequirePermissions('DOCUMENT:MANAGE')
    komiteyeGonder(@Param('id') id: string, @Request() req: any) { return this.belgeler.komiteyeGonder(id, req.user); }

    @Get('rapor/:id')
    @RequirePermissions('CONTROL:VIEW')
    async rapor(@Param('id') id: string, @Query() secim: KontrolBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.rapor(id, secim.bicim ?? 'pdf', req.user)); }
}

/** Doküman modülü teftişe, teftiş iç kontrole bağlı olduğu için ControlModule'ün dışında durur. */
@Module({ imports: [DocumentsModule, ImzaModule], controllers: [KontrolBelgeleriController], providers: [KontrolBelgeleriService] })
export class KontrolBelgeleriModule { }
