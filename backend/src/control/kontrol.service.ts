import { ekDurumu } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { yanitVerenBirimler } from '../common/birim-yanit';
import { AuditLogService } from '../common/logs/audit-log.service';
import { aramaKosulu } from '../common/arama';
import { terminSiniri } from '../common/aksiyon';
import { NumaraService } from '../common/numara/numara.service';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { DEGERLENDIRME } from './degerlendirme-akisi';
import { EKSIKLIK_ACIK } from './eksiklik-akisi';
import { AKTIF, ayEkle, BILESENLER, bol, kisi, PASIF, SONUC } from './kontrol';
import { KONTROL_ISLEMLERI, kontrolAkisi, KontrolIslemi } from './kontrol-akisi';
import { KontrolDto, KontrolGuncelleDto, KontrolIslemDto, KontrolListesiDto, KutuphaneDto } from './kontrol.dto';
import { KONTROL_KUTUPHANESI } from './kontrol-kutuphanesi';
import { TEST } from './test-akisi';

const SAYILAR = { owner: kisi, _count: { select: { tests: true, deficiencies: true, assessments: true, evren: true } } } satisfies Prisma.ControlItemInclude;
type Kontrol = Prisma.ControlItemGetPayload<{ include: typeof SAYILAR }>;

/** Test durumu süzgeci; tarihler kontrolde saklandığı için liste sayfalanırken veritabanında süzülür. */
export const TEST_DURUMU: Record<string, () => Prisma.ControlItemWhereInput> = {
    GECIKEN: () => ({ status: AKTIF, sonrakiTest: { lt: terminSiniri() } }),
    YAKLASAN: () => ({ status: AKTIF, sonrakiTest: { gte: terminSiniri(), lt: terminSiniri(31) } }),
    HIC: () => ({ status: AKTIF, sonTestTarihi: null }),
    ETKIN: () => ({ sonTestSonucu: SONUC.ETKIN }),
    KISMEN_ETKIN: () => ({ sonTestSonucu: SONUC.KISMEN }),
    ETKIN_DEGIL: () => ({ sonTestSonucu: SONUC.ETKIN_DEGIL }),
};

/** Kontrol envanteri */
@Injectable()
export class KontrolService implements OnModuleInit {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private numaralar: NumaraService) { }

    onModuleInit() {
        akisBagla('KONTROL', {
            targetType: 'ControlItem',
            oku: async id => { const k = await this.bul(id); return { baglam: await this.baglam(k), ad: `${k.code} ${k.title}`, link: `/control/inventory/${id}` }; },
            bekleyenler: durumlar => this.prisma.controlItem.findMany({ where: { status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...k }) => ({ ...k, durum }))),
        });
    }

    async listele(f: KontrolListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const [durumlar, birimler, turler, testler] = [bol(f.durum), bol(f.birim), bol(f.tur), bol(f.test)];
        const where: Prisma.ControlItemWhereInput = {
            AND: [
                durumlar.length ? { status: { in: durumlar } } : {}, birimler.length ? { department: { in: birimler } } : {}, turler.length ? { type: { in: turler } } : {},
                testler.length ? { OR: testler.flatMap(t => (Object.prototype.hasOwnProperty.call(TEST_DURUMU, t) ? [TEST_DURUMU[t]()] : [])) } : {},
                aramaKosulu(f.ara, ['code', 'title', 'processName', 'riskTitle', 'department', 'owner.displayName']),
            ],
        };
        const say = (w: Prisma.ControlItemWhereInput) => this.prisma.controlItem.count({ where: w });
        const [items, total, aktif, geciken, hic, etkinDegil, tumBirimler] = await Promise.all([
            this.prisma.controlItem.findMany({ where, include: { owner: kisi }, skip, take, orderBy: [{ [f.sortBy ?? 'code']: f.sortDir ?? 'asc' }, { id: 'asc' }] }),
            say(where), say({ status: AKTIF }), say(TEST_DURUMU.GECIKEN()), say(TEST_DURUMU.HIC()), say({ status: AKTIF, ...TEST_DURUMU.ETKIN_DEGIL() }),
            this.prisma.controlItem.groupBy({ by: ['department'], orderBy: { department: 'asc' } }),
        ]);
        return { ...buildPaginatedResponse(items, total, page, pageSize), ozet: { aktif, geciken, hic, etkinDegil }, birimler: tumBirimler.map(b => b.department) };
    }

    async bul(id: string): Promise<Kontrol> {
        const k = await this.prisma.controlItem.findUnique({ where: { id }, include: SAYILAR });
        if (!k) throw new NotFoundException('Kontrol bulunamadı.');
        return k;
    }

    private async baglam(k: Kontrol) {
        return {
            durum: k.status, ek: await ekDurumu(this.prisma, 'KONTROL', k), bagliKayit: k._count.tests + k._count.deficiencies + k._count.assessments + k._count.evren,
            acikEksiklik: await this.prisma.controlDeficiency.count({ where: { controlId: k.id, status: { in: EKSIKLIK_ACIK } } }),
        };
    }

    async getir(id: string, user: any) {
        const k = await this.bul(id);
        const [testler, eksiklikler, degerlendirmeler, history, olusturan, baglam] = await Promise.all([
            this.prisma.controlTest.findMany({ where: { controlId: id }, include: { tester: kisi }, orderBy: { testDate: 'desc' } }),
            this.prisma.controlDeficiency.findMany({ where: { controlId: id }, select: { id: true, code: true, title: true, severity: true, status: true, created_at: true }, orderBy: { created_at: 'desc' } }),
            this.prisma.controlAssessmentItem.findMany({
                where: { controlId: id, assessment: { status: DEGERLENDIRME.ONAYLANDI } }, include: { assessment: { select: { id: true, donem: true, department: true, reviewedAt: true } } }, orderBy: { assessment: { reviewedAt: 'desc' } },
            }),
            this.kayitlar.getHistory({ targetType: 'ControlItem', targetId: id }),
            k.creatorId ? this.prisma.user.findUnique({ where: { id: k.creatorId }, select: { displayName: true } }) : null,
            this.baglam(k),
        ]);
        const { _count, ...kontrol } = k;
        return { ...kontrol, olusturan: olusturan?.displayName ?? null, testler, eksiklikler, degerlendirmeler, history, islemler: kontrolAkisi.sunulan(baglam, user, null) };
    }

    private async sahibiDenetle(ownerId: string | null | undefined, department: string) {
        if (!ownerId) return;
        const u = await this.prisma.user.findFirst({ where: { id: ownerId, isActive: true, isDeleted: false }, select: { department: true } });
        if (!u) throw new BadRequestException('Seçilen sorumlu bulunamadı.');
        if (u.department?.trim() !== department) throw new BadRequestException('Kontrol sorumlusu, seçilen birimde çalışan biri olmalı.');
    }

    async olustur(dto: KontrolDto, user: any) {
        await this.sahibiDenetle(dto.ownerId, dto.department);
        const code = await this.numaralar.sonraki('KONTROL');
        const k = await this.prisma.controlItem.create({ data: { ...dto, ownerId: dto.ownerId || null, code, creatorId: user.id, sonrakiTest: ayEkle(new Date(), dto.testAraligi) } });
        await this.kayitlar.createLog({ action: 'Kontrol eklendi', details: `${code} ${dto.title}`, targetType: 'ControlItem', targetId: k.id });
        return { id: k.id, code };
    }

    async guncelle(id: string, dto: KontrolGuncelleDto, user: any) {
        const k = await this.bul(id);
        kontrolAkisi.denetle('DUZENLE', await this.baglam(k), user, null, undefined, 'Kontrol');
        const birim = dto.department ?? k.department;
        const ownerId = dto.ownerId === undefined ? k.ownerId : dto.ownerId || null;
        // Birimi değişen kontrolün eski birimdeki sorumlusu kendiliğinden taşınmaz.
        if (ownerId !== k.ownerId || birim !== k.department) await this.sahibiDenetle(ownerId, birim);
        const aralik = dto.testAraligi ?? k.testAraligi;
        const yeni = await this.prisma.controlItem.update({ where: { id }, data: { ...dto, ownerId, ...(aralik !== k.testAraligi && { sonrakiTest: ayEkle(k.sonTestTarihi ?? k.created_at, aralik) }) }, include: { owner: kisi } });
        // Denetim evreninde bu kontrole bağlı kayıtlar aynı bilgiyi gösterir.
        await this.prisma.control.updateMany({ where: { controlItemId: id }, data: { name: yeni.title, description: yeni.description, type: yeni.type, frequency: yeni.frequency, method: yeni.method, owner: yeni.owner?.displayName ?? null } });
        await this.kayitlar.createLog({ action: KONTROL_ISLEMLERI.DUZENLE.kayit, details: `${k.code} ${k.title}`, targetType: 'ControlItem', targetId: id });
        return this.getir(id, user);
    }

    async islem(id: string, { islem, not }: KontrolIslemDto, user: any) {
        const k = await this.bul(id);
        const ad = islem as KontrolIslemi;
        const metin = kontrolAkisi.denetle(ad, await this.baglam(k), user, null, not, 'Kontrol');
        const { kayit } = KONTROL_ISLEMLERI[ad];
        const ayrinti = [`${k.code} ${k.title}.`, metin && `Gerekçe: ${metin}`].filter(Boolean).join(' ');
        if (ad === 'SIL') {
            await this.prisma.controlItem.delete({ where: { id } });
        } else if (ad === 'YURURLUKTEN_KALDIR' || ad === 'YURURLUGE_AL') {
            const { count } = await this.prisma.controlItem.updateMany({ where: { id, status: k.status }, data: { status: ad === 'YURURLUGE_AL' ? AKTIF : PASIF, statusReason: metin } });
            if (!count) throw new ConflictException('Kontrol bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        } else {
            throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        }
        await this.kayitlar.createLog({ action: kayit, details: ayrinti, targetType: 'ControlItem', targetId: id });
        await akisIlerledi('KONTROL', id);
        return { success: true };
    }

    /** Kontrol formundaki birimler ve çalışanları ile daha önce yazılmış süreç adları */
    async formBilgileri() {
        const [kisiler, birimler, surecler] = await Promise.all([
            this.prisma.user.findMany({ where: { isActive: true, isDeleted: false, department: { not: null } }, select: { id: true, displayName: true, title: true, department: true }, orderBy: { displayName: 'asc' } }),
            this.prisma.orgUnit.findMany({ where: { isActive: true }, select: { name: true } }),
            this.prisma.controlItem.groupBy({ by: ['processName'], where: { processName: { not: null } }, orderBy: { processName: 'asc' } }),
        ]);
        const adlar = [...new Set([...birimler.map(b => b.name), ...kisiler.map(k => k.department!.trim())].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
        return {
            birimler: adlar.map(birim => ({ birim, kisiler: kisiler.filter(k => k.department!.trim() === birim).map(k => ({ id: k.id, ad: k.displayName, unvan: k.title })) })),
            surecler: surecler.map(s => s.processName!),
        };
    }

    yanitBirimleri() {
        return yanitVerenBirimler(this.prisma, 'CONTROL:UNIT_RESPOND');
    }

    // ------------------------------------------------------------ Hazır kontroller

    async kutuphane() {
        const eklenenler = await this.prisma.controlItem.findMany({ where: { kutuphaneKodu: { not: null } }, select: { id: true, code: true, kutuphaneKodu: true, department: true } });
        return KONTROL_KUTUPHANESI.map(k => ({ ...k, eklenen: eklenenler.filter(e => e.kutuphaneKodu === k.kod).map(({ id, code, department }) => ({ id, code, department })) }));
    }

    async kutuphanedenEkle({ kontroller }: KutuphaneDto, user: any) {
        const secilenler = kontroller.map(({ kod, birim }) => {
            const tanim = KONTROL_KUTUPHANESI.find(k => k.kod === kod);
            if (!tanim) throw new BadRequestException('Seçilen kontrol kütüphanede yok.');
            return { tanim, birim };
        });
        const { birimler } = await this.formBilgileri();
        const eksik = secilenler.find(s => !birimler.some(b => b.birim === s.birim));
        if (eksik) throw new BadRequestException(`${eksik.birim} birimi organizasyon yapısında yok.`);
        const var_ = await this.prisma.controlItem.findFirst({ where: { OR: secilenler.map(s => ({ kutuphaneKodu: s.tanim.kod, department: s.birim })) }, select: { code: true, title: true, department: true } });
        if (var_) throw new ConflictException(`"${var_.title}" kontrolü ${var_.department} biriminde ${var_.code} numarasıyla kayıtlı.`);
        for (const { tanim: { kod, ...alanlar }, birim } of secilenler) {
            const code = await this.numaralar.sonraki('KONTROL');
            const k = await this.prisma.controlItem.create({ data: { ...alanlar, department: birim, kutuphaneKodu: kod, code, creatorId: user.id, sonrakiTest: ayEkle(new Date(), alanlar.testAraligi) } });
            await this.kayitlar.createLog({ action: 'Kontrol kütüphaneden eklendi', details: `${code} ${alanlar.title}`, targetType: 'ControlItem', targetId: k.id });
        }
        return { eklenen: secilenler.length };
    }

    // ------------------------------------------------------------ Toplu görünümler

    /** Kontrollerin iç kontrol bileşenlerine göre dağılımı ve son test sonuçları */
    async bilesenler() {
        const kontroller = await this.prisma.controlItem.findMany({ where: { status: AKTIF }, select: { component: true, sonTestSonucu: true, sonrakiTest: true } });
        const sinir = terminSiniri();
        return BILESENLER.map(ad => {
            const k = kontroller.filter(x => x.component === ad);
            const sonuc = (s: string) => k.filter(x => x.sonTestSonucu === s).length;
            return { ad, kontrol: k.length, etkin: sonuc(SONUC.ETKIN), kismen: sonuc(SONUC.KISMEN), etkinDegil: sonuc(SONUC.ETKIN_DEGIL), testEdilmeyen: k.filter(x => !x.sonTestSonucu).length, geciken: k.filter(x => x.sonrakiTest && x.sonrakiTest < sinir).length };
        });
    }

    /** Kontrolden önceki risk ile birimin son onaylı değerlendirmesindeki kalan risk */
    async riskHaritasi() {
        const kontroller = await this.prisma.controlItem.findMany({
            where: { status: AKTIF }, orderBy: { code: 'asc' },
            select: {
                id: true, code: true, title: true, department: true, riskTitle: true, likelihood: true, impact: true, sonTestSonucu: true,
                assessments: { where: { assessment: { status: DEGERLENDIRME.ONAYLANDI }, likelihood: { not: null }, impact: { not: null } }, orderBy: { assessment: { reviewedAt: 'desc' } }, take: 1, select: { likelihood: true, impact: true, assessment: { select: { donem: true } } } },
            },
        });
        return kontroller.map(({ assessments: [d], likelihood, impact, ...k }) => ({
            ...k, once: likelihood && impact ? { olasilik: likelihood, etki: impact } : null, kalan: d ? { olasilik: d.likelihood!, etki: d.impact!, donem: d.assessment.donem } : null,
        }));
    }

    /** Onaylanan testten sonra kontrolün test takvimini yeniler. Geriye dönük girilen test, daha yeni bir testin sonucunu ezmez. */
    async testTakvimi(controlId: string) {
        const [k, son] = await Promise.all([
            this.prisma.controlItem.findUniqueOrThrow({ where: { id: controlId }, select: { testAraligi: true, created_at: true } }),
            this.prisma.controlTest.findFirst({ where: { controlId, status: TEST.ONAYLANDI }, orderBy: [{ testDate: 'desc' }, { reviewedAt: 'desc' }], select: { testDate: true, result: true } }),
        ]);
        // Tek onaylı testi yeniden açılan kontrol, hiç test edilmemiş sayılır.
        await this.prisma.controlItem.update({ where: { id: controlId }, data: { sonTestTarihi: son?.testDate ?? null, sonTestSonucu: son?.result ?? null, sonrakiTest: ayEkle(son?.testDate ?? k.created_at, k.testAraligi) } });
    }
}
