import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Injectable, Module, NotFoundException, OnApplicationBootstrap, Param, Post, Query, Request, Res } from '@nestjs/common';
import type { AiDocument } from '@prisma/client';
import type { Response } from 'express';
import { readFile } from 'fs/promises';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Metin, Secenek, Tarih, UZUN_METIN } from '../common/alanlar';
import { belgeKur, durumRengi, riskRengi, type Kolon, type Renk } from '../common/belge/belge';
import { belgeKaydet } from '../common/belge/belge-kaydi';
import { belgeyiGonder } from '../common/belge/gonder';
import { wordKur, type BelgeYazici } from '../common/belge/word';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NumaraService } from '../common/numara/numara.service';
import { PrismaService } from '../common/prisma.service';
import { belgedekiBirim } from '../common/modul-birimi';
import { saklananDosya } from '../common/yuklenen-dosya';
import { yetkiliMi } from '../auth/permission.util';
import { IMZA, ImzaService, type ImzaciTanimi } from '../imza/imza.service';
import { ImzaModule } from '../imza/imza.module';
import { bitmemis, gecikmis } from '../common/aksiyon';
import { DEGERLENDIRME } from './degerlendirme-akisi';
import { EKSIKLIK, EKSIKLIK_ACIK, EKSIKLIK_ADI } from './eksiklik-akisi';
import { AKTIF, RISKLER, SONUC_ADI, TEST_TURU_ADI } from './kontrol';
import { RISK_KABULU } from '../risk-kabulu/risk-kabulu-akisi';
import { TEST } from './test-akisi';
import { tarihYaz } from '../common/tarih';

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

export class RaporSilDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
}

const RAPOR = 'IC_KONTROL_RAPOR';
const SUNULDU = 'KURULA SUNULDU';
const SONUC_RENGI: Record<string, Renk> = { ETKIN: 'yesil', KISMEN_ETKIN: 'turuncu', ETKIN_DEGIL: 'kirmizi' };
const sonucRengi = (ad: string) => SONUC_RENGI[Object.keys(SONUC_ADI).find(k => SONUC_ADI[k] === ad) ?? ''] ?? 'gri';
const sonucSayilari = (degerler: (string | null)[]) => Object.entries(SONUC_ADI).map(([kod, ad]) => ({ ad, renk: SONUC_RENGI[kod], sayi: degerler.filter(d => d === kod).length }));
const DURUM: Kolon = { ad: 'Durum', etiket: durumRengi };

/** İç kontrol raporları; sayılar ve listeler raporun alındığı andaki kayıtlardan yazılır. */
@Injectable()
export class KontrolBelgeleriService implements OnApplicationBootstrap {
    constructor(private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly imzalar: ImzaService, private readonly numaralar: NumaraService) { }

    /** Eski sürümde dosyaya yazılan rapor içerikleri bir kez veritabanına alınır. */
    async onApplicationBootstrap() {
        const eski = await this.prisma.aiDocument.findMany({ where: { category: RAPOR, icerik: null, storedFileName: { not: null } }, select: { id: true, storedFileName: true } });
        for (const { id, storedFileName } of eski) {
            const yol = saklananDosya('documents', storedFileName);
            if (yol) await this.prisma.aiDocument.update({ where: { id }, data: { icerik: await readFile(yol, 'utf8'), storedFileName: null } });
        }
    }

    async olustur({ ad, bas, son, ozet }: KontrolRaporuDto, user: any) {
        if (bas > son) throw new BadRequestException('Dönemin bitişi başlangıcından önce olamaz.');
        const no = await this.numaralar.sonraki('IC_KONTROL_RAPORU', { yil: Number(son.slice(0, 4)) });
        const icerik = JSON.stringify({ code: no, bas: bas.slice(0, 10), son: son.slice(0, 10), ozet: ozet?.trim() ?? '', durum: 'TASLAK' });
        const { id } = await this.prisma.aiDocument.create({ data: { title: ad.trim(), category: RAPOR, fileName: `${no}.json`, fileSize: Buffer.byteLength(icerik), mimeType: 'application/json', icerik, uploadedBy: user.displayName } });
        return { id, no };
    }

    /** Ekranda kaydedilmiş rapor: başlığı ve yönetici özeti kullanıcının, kalan bölümler dönemin kayıtlarınındır. */
    async rapor(id: string, bicim: Bicim, user: any) {
        const d = await this.kayit(id);
        const belge = await this.imzalar.aktif('AiDocument', id), t = belge ? null : await this.taslak(this.oku(d));
        const cizilen = async () => { const b: BelgeYazici = bicim === 'docx' ? wordKur(t!.ayar) : belgeKur(t!.ayar); await t!.yaz(b); return b.bitir(); };
        const icerik = belge ? await this.imzalar.ciz(belge, bicim) : await cizilen(), ad = belge?.ad ?? t!.ad;
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: ad, targetType: 'AiDocument', targetId: id });
        return { icerik, ad, bicim };
    }

    private async kayit(id: string) {
        const d = await this.prisma.aiDocument.findFirst({ where: { id, category: RAPOR } });
        if (!d) throw new NotFoundException('Rapor bulunamadı.');
        return d;
    }

    async liste() {
        const raporlar = await this.prisma.aiDocument.findMany({ where: { category: RAPOR }, orderBy: { uploadedAt: 'desc' } });
        return raporlar.map(r => { const { baslik, taslak, ...kalan } = this.oku(r); return { id: r.id, ad: baslik, ...kalan, tarih: r.uploadedAt, sunuldu: !taslak }; });
    }

    /** İmzaya gönderilmiş rapor silinmez. */
    async sil(id: string, gerekce: string) {
        const d = await this.kayit(id);
        if (await this.imzalar.aktif('AiDocument', id)) throw new ConflictException('İmzaya gönderilmiş rapor silinemez.');
        await this.prisma.aiDocument.delete({ where: { id } });
        await this.kayitlar.createLog({ action: 'Belge Sildi', details: `${d.title}. Gerekçe: ${gerekce.trim()}`, targetType: 'AiDocument', targetId: id });
        return { success: true };
    }

    private oku(d: AiDocument) {
        let icerik: any = {};
        try { icerik = JSON.parse(d.icerik || '{}'); } catch { /* içerik metin olarak kaydedilmiş eski rapor */ }
        return { baslik: d.title, no: icerik.code, bas: icerik.bas, son: icerik.son, ozet: icerik.ozet ?? icerik.icerik, hazirlayan: d.uploadedBy, taslak: icerik.durum !== SUNULDU };
    }

    /** Hazırlayan kişi raporu imzaya gönderir; dönemin sayıları o anda dondurulur. Sonra İç Kontrol yöneticisi imzalar. */
    async imzayaAc(id: string, user: any) {
        const d = await this.kayit(id);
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
        const d = await this.kayit(id), belge = await this.imzalar.aktif('AiDocument', id);
        if (!belge || (belge.yontem === 'SISTEM' && belge.durum !== IMZA.TAMAM)) throw new ConflictException('Rapor, imzaları tamamlanınca komiteye gönderilir.');
        const { durum, ...icerik } = JSON.parse(d.icerik || '{}');
        if (durum === SUNULDU) throw new ConflictException('Rapor daha önce komiteye gönderilmiş.');
        await this.prisma.aiDocument.update({ where: { id }, data: { icerik: JSON.stringify({ ...icerik, durum: SUNULDU }) } });
        return { success: true };
    }

    async imzaDurumlari(user: any) {
        const raporlar = await this.prisma.aiDocument.findMany({ where: { category: RAPOR }, select: { id: true } });
        return Object.fromEntries(await this.imzalar.gorunumler('AiDocument', raporlar.map(r => r.id), user));
    }

    private async taslak({ baslik, no, bas, son, ozet, hazirlayan, taslak }: { baslik: string; no?: string; bas?: string; son?: string; ozet?: string; hazirlayan?: string; taslak: boolean }) {
        const birim = await belgedekiBirim(this.prisma, 'control');
        const donem = [tarihYaz(bas), tarihYaz(son)].filter(Boolean).join(' - ') || null;
        const ayar = {
            ad: baslik, kayit: [no, donem].filter(Boolean).join(' · ') || undefined, birim, hazirlayan, filigran: taslak && 'TASLAK' as const,
            kapak: { konu: baslik, baslik: donem ?? 'İç Kontrol Raporu', no, bilgiler: [['Hazırlayan', hazirlayan], ['Rapor Tarihi', tarihYaz(new Date())]] as [string, string | null | undefined][] },
        };
        const yaz = async (b: BelgeYazici) => {
            if (ozet) { b.baslik('Yönetici Özeti'); b.paragraf(ozet); }
            if (bas && son) await this.donemBolumleri(b, new Date(bas), new Date(new Date(son).getTime() + 21 * 3600_000 - 1));
        };
        return { baslik, ayar, yaz, ad: [no, baslik].filter(Boolean).join(' - ') };
    }

    /** Yalnızca onaylanmış testler ve birime iletilmiş eksiklikler yazılır; taslaklar rapora girmez. */
    private async donemBolumleri(b: BelgeYazici, bas: Date, son: Date) {
        const aralik = { gte: bas, lte: son };
        const suren = EKSIKLIK_ACIK.filter(d => d !== EKSIKLIK.TASLAK);
        const [aktif, testler, eksikler, aksiyonlar, degerlendirmeler] = await Promise.all([
            this.prisma.controlItem.count({ where: { status: AKTIF } }),
            this.prisma.controlTest.findMany({ where: { status: TEST.ONAYLANDI, testDate: aralik }, include: { control: { select: { code: true, title: true, department: true } } }, orderBy: { testDate: 'asc' } }),
            this.prisma.controlDeficiency.findMany({
                where: { status: { notIn: [EKSIKLIK.TASLAK, EKSIKLIK.IPTAL] }, sentToUnitAt: { lte: son }, OR: [{ sentToUnitAt: aralik }, { closedAt: aralik }, { status: { in: suren } }] },
                include: { aksiyonlar: { where: bitmemis(), select: { terminTarihi: true }, orderBy: { terminTarihi: 'asc' }, take: 1 } }, orderBy: { sentToUnitAt: 'asc' },
            }),
            this.prisma.controlAction.findMany({ where: { ...gecikmis(), eksiklik: { status: EKSIKLIK.AKSIYONDA } }, include: { eksiklik: { select: { code: true, responsibleUnit: true } } }, orderBy: { terminTarihi: 'asc' } }),
            this.prisma.controlAssessment.findMany({ where: { status: DEGERLENDIRME.ONAYLANDI, reviewedAt: aralik }, include: { items: { select: { rating: true } } }, orderBy: { department: 'asc' } }),
        ]);
        const acik = eksikler.filter(e => suren.includes(e.status));
        b.baslik('Dönemin Özeti');
        b.sayilar([
            { ad: 'Yürürlükteki kontrol', deger: aktif, renk: 'mavi' }, { ad: 'Yapılan test', deger: testler.length, renk: 'mavi' },
            { ad: 'Açık eksiklik', deger: acik.length, renk: 'turuncu' }, { ad: 'Termini geçen aksiyon', deger: aksiyonlar.length, renk: 'kirmizi' },
        ]);
        b.dagilim(sonucSayilari(testler.map(t => t.result)), 'Test sonuçları');
        b.dagilim(RISKLER.map(ad => ({ ad, sayi: acik.filter(e => e.severity === ad).length, renk: riskRengi(ad) })), 'Açık eksikliklerin risk dağılımı');
        b.baslik('Kontrol Testleri');
        b.tablo({
            kolonlar: ['Kontrol No', { ad: 'Kontrol', hiza: 'left' }, 'Test', 'Test Tarihi', 'Örnek', 'Sapma', { ad: 'Sonuç', etiket: sonucRengi }],
            satirlar: testler.map(t => [t.control.code, [t.control.title, t.control.department], TEST_TURU_ADI[t.testType], tarihYaz(t.testDate), t.sampleSize, t.deviationCount, SONUC_ADI[t.result!]]), bos: 'Bu dönemde kontrol testi yapılmadı.',
        });
        b.baslik('Kontrol Eksiklikleri');
        b.tablo({
            kolonlar: ['Eksiklik No', { ad: 'Eksiklik', hiza: 'left' }, { ad: 'Risk', etiket: riskRengi }, DURUM, 'Termin'],
            satirlar: [...eksikler].sort((x, y) => RISKLER.indexOf(x.severity) - RISKLER.indexOf(y.severity)).map(e => [e.code, [e.title, e.responsibleUnit], e.severity, EKSIKLIK_ADI[e.status], tarihYaz(e.aksiyonlar[0]?.terminTarihi)]),
            bos: 'Bu dönemde kontrol eksikliği yok.',
        });
        const kabuller = await this.prisma.riskKabulu.findMany({ where: { kaynak: 'KONTROL', durum: RISK_KABULU.KABUL, kayitId: { in: eksikler.map(e => e.id) } }, orderBy: { bitisTarihi: 'asc' } });
        if (kabuller.length) {
            b.baslik('Kabul Edilen Riskler');
            b.tablo({ kolonlar: ['Eksiklik No', { ad: 'Eksiklik', hiza: 'left' }, { ad: 'Gerekçe', hiza: 'left' }, 'Bitiş'], satirlar: kabuller.map(k => [k.kayitNo, [k.konu, k.birim], k.gerekce, tarihYaz(k.bitisTarihi)]) });
        }
        if (aksiyonlar.length) {
            b.baslik('Termini Geçen Aksiyonlar');
            b.tablo({ kolonlar: ['Eksiklik No', { ad: 'Aksiyon', hiza: 'left' }, 'Birim', 'Termin'], satirlar: aksiyonlar.map(a => [a.eksiklik.code, a.aksiyonTanimi, a.eksiklik.responsibleUnit, tarihYaz(a.terminTarihi)]) });
        }
        if (degerlendirmeler.length) {
            b.baslik('Birim Öz Değerlendirmeleri');
            b.tablo({
                kolonlar: [{ ad: 'Birim', hiza: 'left' }, 'Dönem', 'Kontrol', ...Object.values(SONUC_ADI)],
                satirlar: degerlendirmeler.map(d => [d.department, d.donem, d.items.length, ...Object.keys(SONUC_ADI).map(k => d.items.filter(i => i.rating === k).length)]),
            });
        }
    }
}

@Controller('control/belgeler')
export class KontrolBelgeleriController {
    constructor(private readonly belgeler: KontrolBelgeleriService) { }

    @Post('rapor')
    @RequirePermissions('CONTROL:CREATE')
    olustur(@Body() dto: KontrolRaporuDto, @Request() req: any) { return this.belgeler.olustur(dto, req.user); }

    @Get('raporlar')
    @RequirePermissions('CONTROL:VIEW')
    liste() { return this.belgeler.liste(); }

    @Delete('rapor/:id')
    @RequirePermissions('CONTROL:DELETE')
    sil(@Param('id') id: string, @Body() dto: RaporSilDto) { return this.belgeler.sil(id, dto.gerekce); }

    @Get('imzalar')
    @RequirePermissions('CONTROL:VIEW')
    imzalar(@Request() req: any) { return this.belgeler.imzaDurumlari(req.user); }

    @Post('rapor/:id/imza')
    @RequirePermissions('CONTROL:VIEW')
    imzayaAc(@Param('id') id: string, @Request() req: any) { return this.belgeler.imzayaAc(id, req.user); }

    @Post('rapor/:id/komite')
    @RequirePermissions('CONTROL:EDIT')
    komiteyeGonder(@Param('id') id: string, @Request() req: any) { return this.belgeler.komiteyeGonder(id, req.user); }

    @Get('rapor/:id')
    @RequirePermissions('CONTROL:VIEW')
    async rapor(@Param('id') id: string, @Query() secim: KontrolBelgesiDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.rapor(id, secim.bicim ?? 'pdf', req.user)); }
}

/** İmza ortak altyapıda olduğu için ControlModule'ün dışında durur. */
@Module({ imports: [ImzaModule], controllers: [KontrolBelgeleriController], providers: [KontrolBelgeleriService] })
export class KontrolBelgeleriModule { }
