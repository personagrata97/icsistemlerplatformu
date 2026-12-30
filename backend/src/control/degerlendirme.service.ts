import { ekDurumu } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { gelecekTermin, terminSiniri } from '../common/aksiyon';
import { aramaKosulu } from '../common/arama';
import { birimeBildir, yanitBirimiDenetle } from '../common/birim-yanit';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationPayload, NotificationService } from '../common/notification/notification.service';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { DEGERLENDIRME, DEGERLENDIRME_ISLEMLERI, degerlendirmeAkisi, DegerlendirmeIslemi } from './degerlendirme-akisi';
import { EKSIKLIK } from './eksiklik-akisi';
import { AKTIF, bol, kisi, SONUC } from './kontrol';
import { DegerlendirmeBaslatDto, DegerlendirmeIslemDto, DegerlendirmeListesiDto, DegerlendirmeYanitiDto, SureDto } from './kontrol.dto';
import { tarihYaz } from '../common/tarih';

const ALANLAR = {
    requestedBy: kisi, respondedBy: kisi, reviewer: kisi,
    items: {
        orderBy: { control: { code: 'asc' } },
        include: {
            control: { select: { id: true, code: true, title: true, description: true, riskTitle: true, likelihood: true, impact: true, sonTestSonucu: true } },
            deficiencies: { where: { status: { not: EKSIKLIK.IPTAL } }, select: { id: true, code: true } },
        },
    },
} satisfies Prisma.ControlAssessmentInclude;
type Degerlendirme = Prisma.ControlAssessmentGetPayload<{ include: typeof ALANLAR }>;

/** Birimlerin kendi kontrollerini dönemlik değerlendirmesi */
@Injectable()
export class DegerlendirmeService implements OnModuleInit {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    onModuleInit() {
        akisBagla('OZ_DEGERLENDIRME', {
            targetType: 'ControlAssessment',
            oku: async id => { const d = await this.bul(id); return { baglam: await this.baglam(d), ad: `${d.department}, ${d.donem}`, link: `/control/rcsa/${id}` }; },
            bekleyenler: durumlar => this.prisma.controlAssessment.findMany({ where: { status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...d }) => ({ ...d, durum }))),
        });
    }

    private baglam = async (d: Degerlendirme) => ({
        durum: d.status, ek: await ekDurumu(this.prisma, 'OZ_DEGERLENDIRME', d), yanitlayanId: d.respondedById, eksiklik: d.items.reduce((n, i) => n + i.deficiencies.length, 0),
    });

    async listele(f: DegerlendirmeListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const [durumlar, donemler] = [bol(f.durum), bol(f.donem)];
        const geciken: Prisma.ControlAssessmentWhereInput = { status: DEGERLENDIRME.BIRIMDE, sonTarih: { lt: terminSiniri() } };
        const where: Prisma.ControlAssessmentWhereInput = {
            ...(durumlar.length && { status: { in: durumlar } }), ...(donemler.length && { donem: { in: donemler } }), ...aramaKosulu(f.ara, ['department', 'donem']),
        };
        if (f.geciken) where.AND = [geciken];
        const say = (w: Prisma.ControlAssessmentWhereInput) => this.prisma.controlAssessment.count({ where: w });
        const [kayitlar, total, birimde, onayBekleyen, onaylanan, gecikenSayisi, donemListesi] = await Promise.all([
            this.prisma.controlAssessment.findMany({ where, include: { items: { select: { rating: true } }, respondedBy: kisi }, skip, take, orderBy: [{ [f.sortBy ?? 'created_at']: f.sortDir ?? 'desc' }, { department: 'asc' }, { id: 'asc' }] }),
            say(where), say({ status: DEGERLENDIRME.BIRIMDE }), say({ status: DEGERLENDIRME.YANITLANDI }), say({ status: DEGERLENDIRME.ONAYLANDI }), say(geciken),
            this.prisma.controlAssessment.groupBy({ by: ['donem'], orderBy: { donem: 'desc' } }),
        ]);
        const items = kayitlar.map(({ items: s, ...k }) => ({ ...k, kontrol: s.length, etkinOlmayan: s.filter(x => x.rating && x.rating !== SONUC.ETKIN).length }));
        return { ...buildPaginatedResponse(items, total, page, pageSize), ozet: { birimde, onayBekleyen, onaylanan, geciken: gecikenSayisi }, donemler: donemListesi.map(d => d.donem) };
    }

    private async bul(id: string): Promise<Degerlendirme> {
        const d = await this.prisma.controlAssessment.findUnique({ where: { id }, include: ALANLAR });
        if (!d) throw new NotFoundException('Öz değerlendirme bulunamadı.');
        return d;
    }

    async getir(id: string, user: any) {
        const d = await this.bul(id);
        const history = await this.kayitlar.getHistory({ targetType: 'ControlAssessment', targetId: id });
        // Birim göndermeden önceki taslak cevaplar İç Kontrol'e gösterilmez.
        const items = d.status === DEGERLENDIRME.BIRIMDE && !d.respondedAt ? d.items.map(i => ({ ...i, rating: null, justification: null, likelihood: null, impact: null })) : d.items;
        return { ...d, items, history, islemler: degerlendirmeAkisi.sunulan(await this.baglam(d), user, null) };
    }

    /** Birimler ve değerlendirecekleri kontrol sayısı */
    async birimler() {
        const sayilar = await this.prisma.controlItem.groupBy({ by: ['department'], where: { status: AKTIF }, _count: { _all: true }, orderBy: { department: 'asc' } });
        return sayilar.map(s => ({ birim: s.department, kontrol: s._count._all }));
    }

    async baslat({ donem, birimler, sonTarih }: DegerlendirmeBaslatDto, user: any) {
        const termin = gelecekTermin(sonTarih);
        const adlar = [...new Set(birimler)];
        const kontroller = await this.prisma.controlItem.findMany({ where: { status: AKTIF, department: { in: adlar } }, select: { id: true, department: true } });
        for (const birim of adlar) {
            if (!kontroller.some(k => k.department === birim)) throw new BadRequestException(`${birim} biriminin yürürlükte kontrolü yok.`);
            await yanitBirimiDenetle(this.prisma, 'CONTROL:UNIT_RESPOND', birim);
        }
        const mevcut = await this.prisma.controlAssessment.findFirst({ where: { donem, department: { in: adlar }, status: { not: DEGERLENDIRME.IPTAL } }, select: { department: true } });
        if (mevcut) throw new ConflictException(`${mevcut.department} birimi için ${donem} değerlendirmesi zaten başlatılmış.`);
        for (const department of adlar) {
            const d = await this.prisma.controlAssessment.create({
                data: { donem, department, sonTarih: termin, requestedById: user.id, items: { create: kontroller.filter(k => k.department === department).map(k => ({ controlId: k.id })) } },
            });
            await this.kayitlar.createLog({ action: 'Öz değerlendirme başlatıldı', details: `${department}, ${donem}`, targetType: 'ControlAssessment', targetId: d.id });
            await this.birime(d, { title: 'Öz değerlendirme bekleniyor', description: `${donem}. Son tarih: ${tarihYaz(termin)}`, type: 'warning' });
        }
        return { baslatilan: adlar.length };
    }

    async islem(id: string, { islem, not }: DegerlendirmeIslemDto, user: any) {
        const d = await this.bul(id);
        const ad = islem as DegerlendirmeIslemi;
        const metin = degerlendirmeAkisi.denetle(ad, await this.baglam(d), user, null, not, 'Öz değerlendirme');
        const karar = { reviewerId: user.id, reviewedAt: new Date() };
        const sonuc = {
            ONAYLA: { data: { status: DEGERLENDIRME.ONAYLANDI, returnReason: null, ...karar }, baslik: 'Öz değerlendirmeniz onaylandı', tur: 'success' as const },
            IADE_ET: { data: { status: DEGERLENDIRME.BIRIMDE, returnReason: metin, ...karar }, baslik: 'Öz değerlendirmeniz iade edildi', tur: 'warning' as const },
            YENIDEN_AC: { data: { status: DEGERLENDIRME.BIRIMDE, returnReason: metin, ...karar }, baslik: 'Öz değerlendirmeniz yeniden açıldı', tur: 'warning' as const },
            SURE_DEGISTIR: null,
            IPTAL_ET: { data: { status: DEGERLENDIRME.IPTAL, returnReason: metin, ...karar }, baslik: 'Öz değerlendirme iptal edildi', tur: 'info' as const },
        }[ad];
        if (!sonuc) throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        await this.yaz(d, DEGERLENDIRME_ISLEMLERI[ad].kayit, sonuc.data, metin ? `Gerekçe: ${metin}` : undefined);
        await this.birime(d, { title: sonuc.baslik, description: [d.donem, metin && `Gerekçe: ${metin}`].filter(Boolean).join('. '), type: sonuc.tur });
        return { success: true };
    }

    async sureDegistir(id: string, { tarih, gerekce }: SureDto, user: any) {
        const d = await this.bul(id);
        degerlendirmeAkisi.denetle('SURE_DEGISTIR', await this.baglam(d), user, null, undefined, 'Öz değerlendirme');
        const sonTarih = gelecekTermin(tarih), gun = tarihYaz(sonTarih);
        await this.yaz(d, DEGERLENDIRME_ISLEMLERI.SURE_DEGISTIR.kayit, { sonTarih }, `Yeni tarih: ${gun}. Gerekçe: ${gerekce}`);
        await this.birime(d, { title: 'Öz değerlendirmenin son tarihi değişti', description: `${d.donem}: ${gun}`, type: 'info' });
        return this.getir(id, user);
    }

    private async yaz(d: Pick<Degerlendirme, 'id' | 'status' | 'department' | 'donem'>, kayit: string, data: Prisma.ControlAssessmentUncheckedUpdateManyInput, ayrinti?: string) {
        const { count } = await this.prisma.controlAssessment.updateMany({ where: { id: d.id, status: d.status }, data });
        if (!count) throw new ConflictException('Değerlendirme bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.kayitlar.createLog({ action: kayit, details: [`${d.department}, ${d.donem}.`, ayrinti].filter(Boolean).join(' '), targetType: 'ControlAssessment', targetId: d.id });
        await akisIlerledi('OZ_DEGERLENDIRME', d.id);
    }

    private birime(d: Pick<Degerlendirme, 'id' | 'department'>, veri: Omit<NotificationPayload, 'module' | 'link'>) {
        return birimeBildir(this.prisma, 'CONTROL:UNIT_RESPOND', d.department, null, { ...veri, module: 'control', link: `/portal/degerlendirme/${d.id}` }, veri.type === 'warning' ? 'DEGERLENDIRME_BIRIME' : undefined);
    }

    // ------------------------------------------------------------ Birim (kendi ekranından)

    async biriminListesi(birimler: string[]) {
        const liste = await this.prisma.controlAssessment.findMany({ where: { department: { in: birimler }, status: { not: DEGERLENDIRME.IPTAL } }, include: { _count: { select: { items: true } } }, orderBy: { created_at: 'desc' } });
        return liste.map(({ _count, ...d }) => ({ id: d.id, birim: d.department, donem: d.donem, sonTarih: d.sonTarih, status: d.status, returnReason: d.returnReason, respondedAt: d.respondedAt, kontrol: _count.items }));
    }

    async biriminDetayi(id: string, birimler: string[]) {
        const d = await this.biriminki(id, birimler);
        return {
            id: d.id, birim: d.department, donem: d.donem, sonTarih: d.sonTarih, status: d.status, returnReason: d.status === DEGERLENDIRME.BIRIMDE ? d.returnReason : null, respondedAt: d.respondedAt, respondedBy: d.respondedBy?.displayName ?? null,
            items: d.items.map(({ id: satir, rating, justification, likelihood, impact, control: { code, title, description, riskTitle } }) => ({ id: satir, rating, justification, likelihood, impact, control: { code, title, description, riskTitle } })),
        };
    }

    private async biriminki(id: string, birimler: string[]) {
        const d = await this.bul(id);
        if (!birimler.includes(d.department) || d.status === DEGERLENDIRME.IPTAL) throw new NotFoundException('Öz değerlendirme bulunamadı.');
        return d;
    }

    async yanitla(id: string, { satirlar, gonder }: DegerlendirmeYanitiDto, birimler: string[], userId: string) {
        const d = await this.biriminki(id, birimler);
        if (d.status !== DEGERLENDIRME.BIRIMDE) throw new ConflictException('Bu değerlendirme şu anda doldurulamaz. Sayfayı yenileyin.');
        const yeni = new Map(satirlar.map(s => [s.id, s]));
        if (satirlar.some(s => !d.items.some(i => i.id === s.id))) throw new BadRequestException('Değerlendirmede olmayan bir kontrol gönderildi.');
        const sonrasi = d.items.map(i => ({ ...i, ...yeni.get(i.id) }));
        if (gonder) {
            const eksik = sonrasi.filter(i => !i.rating || !i.likelihood || !i.impact || (i.rating !== SONUC.ETKIN && !i.justification?.trim()));
            if (eksik.length) throw new BadRequestException(`Eksik bırakılan kontroller: ${eksik.map(i => i.control.code).join(', ')}. Her kontrol için değerlendirme, olasılık ve etki seçin. Etkin olmayanları açıklayın.`);
        }
        await this.yaz(d, gonder ? 'Birim öz değerlendirmeyi gönderdi' : 'Birim öz değerlendirmeyi kaydetti', gonder ? { status: DEGERLENDIRME.YANITLANDI, respondedById: userId, respondedAt: new Date(), returnReason: null } : { updated_at: new Date() });
        await this.prisma.$transaction(satirlar.map(({ id: satir, rating, justification, likelihood, impact }) => this.prisma.controlAssessmentItem.update({
            where: { id: satir }, data: { rating: rating || null, justification: justification?.trim() || null, likelihood: likelihood ?? null, impact: impact ?? null },
        })));
        if (gonder) await this.bildirimler.notifyByPermission('CONTROL:ASSESSMENT_REVIEW', { title: 'Öz değerlendirme onayınızı bekliyor', description: `${d.department}, ${d.donem}`, type: 'info', module: 'control', link: `/control/rcsa/${id}` });
        return { success: true };
    }
}
