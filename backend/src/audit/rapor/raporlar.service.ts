import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import * as fs from 'fs';
import { yetkiliMi } from '../../auth/permission.util';
import type { BelgeAyari } from '../../common/belge/belge';
import { belgeKaydet } from '../../common/belge/belge-kaydi';
import type { BelgeYazici } from '../../common/belge/word';
import { ImzaService, type ImzaciTanimi } from '../../imza/imza.service';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { ORG } from '../../common/org-config';
import { PrismaService } from '../../common/prisma.service';
import { generateReportNumber, REPORT_TYPES } from '../../common/report-types';
import { saklananDosya } from '../../common/yuklenen-dosya';
import { donemRaporu } from './donem-raporu';
import type { BilgiNotuDto, DonemRaporuDto } from './rapor.dto';
import { DONEM_RAPORLARI, donemAdi, donemAraligi, RAPOR_KODLARI, raporAdi } from './rapor-turleri';

const KLASOR = 'reports';
const bugun = () => new Date().toLocaleDateString('tr-TR');

/** Dönem raporları ve bilgi notları. Rapor bir kez hazırlanır; sonradan indirildiğinde içeriği değişmez. */
@Injectable()
export class RaporlarService {
    constructor(private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly imzalar: ImzaService) { }

    /** Dönem raporu bütün denetimleri içerir; yetkisi olmayan kişi yalnızca kendi bilgi notlarını görür. */
    private gorulebilir(user: any): Prisma.GeneratedReportWhereInput {
        return yetkiliMi(user, 'AUDIT:PERIOD_REPORT') ? {} : { type: 'BILGI_NOTU', generatedById: user.id };
    }

    async liste(user: any) {
        const kayitlar = await this.prisma.generatedReport.findMany({
            where: { AND: [this.gorulebilir(user), yetkiliMi(user, 'AUDIT:DELETE_APPROVE') ? {} : { isDeleted: false }] }, orderBy: { generatedAt: 'desc' },
        });
        const imzalar = await this.imzalar.gorunumler('GeneratedReport', kayitlar.map(r => r.id), user);
        return kayitlar.map(({ filePath: _, wordFilePath, ...r }) => ({ ...r, imza: imzalar.get(r.id) ?? null, typeName: raporAdi(r.type), periodName: r.period ? donemAdi(r.period) : null, word: !!wordFilePath || imzalar.has(r.id) }));
    }

    /** Yeni rapor penceresinin seçenekleri; yıllar ilk denetimin yılından bugüne kadardır. */
    async secenekler() {
        const { _min } = await this.prisma.audit.aggregate({ _min: { created_at: true, plannedStartDate: true, actualStartDate: true }, where: { isDeleted: false } });
        const buYil = new Date().getFullYear(), ilk = Math.min(buYil, ...[_min.created_at, _min.plannedStartDate, _min.actualStartDate].filter(Boolean).map(d => d!.getFullYear()));
        return {
            turler: RAPOR_KODLARI.map(kod => ({ kod, ad: raporAdi(kod), donem: DONEM_RAPORLARI[kod].donem, aciklama: DONEM_RAPORLARI[kod].aciklama })),
            yillar: Array.from({ length: buYil - ilk + 1 }, (_, i) => buYil - i),
        };
    }

    async hazirla({ tur, donem, ozet }: DonemRaporuDto, user: any) {
        const t = DONEM_RAPORLARI[tur], ad = raporAdi(tur);
        if (t.donem !== 'GUN' && !donem) throw new BadRequestException('Dönem seçin.');
        if (t.donem === 'YIL' && donem!.includes('-')) throw new BadRequestException('Bu rapor yıllık hazırlanır; yıl seçin.');
        const secilen = t.donem === 'GUN' ? null : donem!;
        const { bas, son } = donemAraligi(secilen ?? String(new Date().getFullYear()));
        if (secilen && bas > new Date()) throw new BadRequestException('Henüz başlamamış dönem için rapor hazırlanamaz.');
        const hazirlayan = user.displayName || user.username, konu = secilen ? donemAdi(secilen) : null;
        const ayar: BelgeAyari = {
            ad, kayit: konu ?? bugun(), hazirlayan,
            kapak: { ...(konu ? { konu: ad, baslik: konu } : { baslik: ad }), bilgiler: [['Hazırlayan', hazirlayan], ['Rapor Tarihi', bugun()]] },
        };
        const yaz = async (b: BelgeYazici) => {
            if (ozet) { b.baslik('Yönetici Özeti'); b.paragraf(ozet); }
            await donemRaporu(this.prisma, t.icerik, b, { bas, son, bilgiSistemleri: tur === 'BILGI_SISTEMLERI_DONEM' });
        };
        const benim: ImzaciTanimi = { userId: user.id, ad: hazirlayan, unvan: await this.unvani(user) };
        // Raporu yönetici kendisi hazırladıysa tek imza yeter.
        const imzacilar: ImzaciTanimi[] = yetkiliMi(user, 'AUDIT:AUDIT_APPROVE') ? [benim] : [benim, { yetki: 'AUDIT:AUDIT_APPROVE', unvan: ORG.headTitle, sira: 2 }];
        return this.kaydet(ayar, yaz, imzacilar, { type: tur, title: ad, period: secilen, summary: ozet || null }, user);
    }

    async bilgiNotu({ konu, ilgi, aciklama, sonuc }: BilgiNotuDto, user: any) {
        const yil = new Date().getFullYear(), hazirlayan = user.displayName || user.username;
        // Silinen bilgi notunun numarası yeniden verilmez.
        const oncekiler = await this.prisma.generatedReport.findMany({ where: { type: 'BILGI_NOTU', period: String(yil) }, select: { reportNo: true } });
        const no = generateReportNumber(REPORT_TYPES.BILGI_NOTU?.prefix ?? 'BLG', Math.max(0, ...oncekiler.map(k => Number(k.reportNo?.split('-').pop()) || 0)) + 1, yil);
        return this.kaydet({ ad: 'Bilgi Notu', kayit: no, hazirlayan }, async b => {
            b.belgeBasligi(konu, 'Bilgi Notu');
            b.bilgi([['Bilgi Notu No', no], ['Tarih', bugun()], ['İlgi', ilgi]]);
            b.baslik('Açıklama ve Değerlendirme'); b.paragraf(aciklama);
            b.baslik('Sonuç ve Öneri'); b.paragraf(sonuc);
        }, [{ userId: user.id, ad: hazirlayan, unvan: await this.unvani(user) }], { type: 'BILGI_NOTU', reportNo: no, title: konu, period: String(yil), summary: null }, user);
    }

    private async unvani(user: any) { return (await this.prisma.user.findUnique({ where: { id: user.id }, select: { title: true } }))?.title || 'Hazırlayan'; }

    private async kaydet(ayar: BelgeAyari, yaz: (b: BelgeYazici) => Promise<void>, imzacilar: ImzaciTanimi[], kayit: Pick<Prisma.GeneratedReportCreateInput, 'type' | 'title' | 'period' | 'summary' | 'reportNo'>, user: any) {
        const { yazici, metin } = belgeKaydet(ayar);
        await yaz(yazici);
        const r = await this.prisma.generatedReport.create({ data: { ...kayit, generatedById: user.id, generatedBy: ayar.hazirlayan! } });
        await this.imzalar.imzayaAc('GeneratedReport', r.id, this.dosyaAdi(r), metin(), imzacilar);
        return { id: r.id };
    }

    private dosyaAdi = (r: { reportNo: string | null; title: string; period: string | null; type: string; generatedAt: Date }) =>
        [r.reportNo, r.title, r.type === 'BILGI_NOTU' ? null : r.period ? donemAdi(r.period) : r.generatedAt.toLocaleDateString('tr-TR')].filter(Boolean).join(' - ');

    private async bul(id: string, user: any) {
        const r = await this.prisma.generatedReport.findFirst({ where: { AND: [{ id }, this.gorulebilir(user)] } });
        if (!r) throw new NotFoundException('Rapor bulunamadı.');
        return r;
    }

    async indir(id: string, bicim: 'pdf' | 'docx' = 'pdf', user: any) {
        const r = await this.bul(id, user);
        if (r.isDeleted && !yetkiliMi(user, 'AUDIT:DELETE_APPROVE')) throw new NotFoundException('Rapor bulunamadı.');
        const belge = await this.imzalar.aktif('GeneratedReport', id), yol = belge ? null : saklananDosya(KLASOR, bicim === 'docx' ? r.wordFilePath : r.filePath);
        if (!belge && !yol) throw new NotFoundException('Raporun dosyası sunucuda bulunamadı.');
        const icerik = belge ? await this.imzalar.ciz(belge, bicim) : await fs.promises.readFile(yol!), ad = this.dosyaAdi(r);
        await this.kayitlar.createLog({ action: 'RAPOR_İNDİRİLDİ', details: ad, targetType: 'GeneratedReport', targetId: id });
        return { icerik, ad, bicim };
    }

    async sil(id: string, user: any) {
        const r = await this.bul(id, user);
        if (r.isDeleted) throw new ConflictException('Rapor daha önce silinmiş.');
        if (!yetkiliMi(user, 'AUDIT:DELETE_APPROVE') && r.generatedById !== user.id) throw new ForbiddenException('Yalnızca hazırladığınız raporu silebilirsiniz.');
        await this.prisma.generatedReport.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date(), deletedBy: user.displayName || user.username } });
        return { id };
    }

    async geriYukle(id: string, user: any) {
        const r = await this.bul(id, user);
        if (!r.isDeleted) throw new ConflictException('Rapor silinmiş değil.');
        await this.prisma.generatedReport.update({ where: { id }, data: { isDeleted: false, deletedAt: null, deletedBy: null } });
        return { id };
    }
}
