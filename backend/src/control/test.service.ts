import { ekDurumu, ekOnayIster } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { aramaKosulu } from '../common/arama';
import { KanitBilgisiDto } from '../common/kanit/kanit.dto';
import { KanitService } from '../common/kanit/kanit.service';
import { gunAnahtari } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationPayload, NotificationService } from '../common/notification/notification.service';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { EKSIKLIK } from './eksiklik-akisi';
import { AKTIF, bol, kisi, kontrolOzeti, SONUC, SONUC_ADI, TEST_TURU } from './kontrol';
import { KontrolService } from './kontrol.service';
import { TestDto, TestIslemDto, TestListesiDto, YeniTestDto } from './kontrol.dto';
import { TEST, TEST_ISLEMLERI, testAkisi, TestBaglami, TestIslemi } from './test-akisi';

export const TEST_KANITI = 'KONTROL_TESTI';
const ALANLAR = {
    control: { select: { ...kontrolOzeti.select, ownerId: true, processName: true, riskTitle: true } }, tester: kisi, reviewer: kisi,
    deficiencies: { select: { id: true, code: true, title: true, status: true } },
} satisfies Prisma.ControlTestInclude;
type Test = Prisma.ControlTestGetPayload<{ include: typeof ALANLAR }>;

/** Kontrol testleri: yapan kişi kaydeder ve kanıtını ekler, başka bir yetkili onaylar. */
@Injectable()
export class KontrolTestiService implements OnModuleInit {
    constructor(
        private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService, private kanitlar: KanitService, private kontroller: KontrolService,
    ) { }

    onModuleInit() {
        akisBagla('KONTROL_TESTI', {
            targetType: 'ControlTest',
            oku: async id => { const t = await this.bul(id); return { baglam: await this.baglam(t), ad: `${t.control.code} ${t.control.title}`, link: `/control/testing?id=${id}` }; },
            bekleyenler: durumlar => this.prisma.controlTest.findMany({ where: { status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...t }) => ({ ...t, durum }))),
        });
        const test = (id: string) => this.prisma.controlTest.findUnique({ where: { id }, include: { control: kontrolOzeti } });
        this.kanitlar.kaynakTanimla(TEST_KANITI, {
            klasor: 'control-evidence', kararYetkisi: 'CONTROL:TEST_APPROVE',
            gorur: async (id, user) => yetkiliMi(user, 'CONTROL:VIEW') && !!(await test(id)),
            kayit: async id => {
                const t = await test(id);
                return t && { tur: 'ControlTest', id, ad: `${t.control.code} testi`, module: 'control', adres: () => `/control/testing?id=${id}` };
            },
            kararEngeli: async id => ((await test(id))?.status === TEST.ONAYDA ? null : 'Kanıt hakkında karar, test onaydayken verilir.'),
            silinebilir: async id => ([TEST.TASLAK, TEST.IADE] as string[]).includes((await test(id))?.status ?? ''),
        });
    }

    async listele(f: TestListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const [durumlar, sonuclar, birimler] = [bol(f.durum), bol(f.sonuc), bol(f.birim)];
        const where: Prisma.ControlTestWhereInput = {
            ...(durumlar.length && { status: { in: durumlar } }), ...(sonuclar.length && { result: { in: sonuclar } }), ...(f.kontrolId && { controlId: f.kontrolId }),
            ...(birimler.length && { control: { department: { in: birimler } } }), ...aramaKosulu(f.ara, ['control.code', 'control.title', 'control.department', 'tester.displayName']),
        };
        const say = (w: Prisma.ControlTestWhereInput) => this.prisma.controlTest.count({ where: w });
        const [items, total, taslak, onayda, etkin, etkinDegil, tumBirimler] = await Promise.all([
            this.prisma.controlTest.findMany({ where, include: { control: kontrolOzeti, tester: kisi }, skip, take, orderBy: [{ [f.sortBy ?? 'testDate']: f.sortDir ?? 'desc' }, { id: 'asc' }] }),
            say(where), say({ status: { in: [TEST.TASLAK, TEST.IADE] } }), say({ status: TEST.ONAYDA }), say({ status: TEST.ONAYLANDI, result: SONUC.ETKIN }), say({ status: TEST.ONAYLANDI, result: { not: SONUC.ETKIN } }),
            this.prisma.controlItem.groupBy({ by: ['department'], where: { tests: { some: {} } }, orderBy: { department: 'asc' } }),
        ]);
        return { ...buildPaginatedResponse(items, total, page, pageSize), ozet: { taslak, onayda, etkin, etkinDegil }, birimler: tumBirimler.map(b => b.department) };
    }

    private async bul(id: string): Promise<Test> {
        const t = await this.prisma.controlTest.findUnique({ where: { id }, include: ALANLAR });
        if (!t) throw new NotFoundException('Kontrol testi bulunamadı.');
        return t;
    }

    private async baglam(t: Test): Promise<TestBaglami> {
        const [kanit, onayci] = await Promise.all([
            this.prisma.evidence.count({ where: { kaynakTuru: TEST_KANITI, kaynakId: t.id, gecersizMi: false } }),
            this.prisma.user.count({ where: { AND: [etkinYetkili('CONTROL:TEST_APPROVE'), { id: { notIn: [t.testerId, t.control.ownerId ?? ''] } }] } }),
        ]);
        const isleyis = t.testType === TEST_TURU.ISLEYIS;
        return {
            durum: t.status, ek: await ekDurumu(this.prisma, 'KONTROL_TESTI', t), testiYapanId: t.testerId, kontrolSahibiId: t.control.ownerId, sonuc: t.result, baskaOnayci: onayci > 0, eksiklikVar: t.deficiencies.some(d => d.status !== EKSIKLIK.IPTAL),
            eksikler: [!t.result && 'sonuç', isleyis && !t.sampleSize && 'incelenen örnek sayısı', !t.description && 'yapılan çalışma', !kanit && 'en az bir kanıt'].filter((x): x is string => !!x),
        };
    }

    async getir(id: string, user: any) {
        const t = await this.bul(id);
        const [kanitlar, baglam] = await Promise.all([this.kanitlar.kaynaginKanitlari(TEST_KANITI, [id]), this.baglam(t)]);
        return { ...t, evidences: kanitlar, kanitEklenebilir: this.calisilir(t, user), islemler: testAkisi.sunulan(baglam, user, null) };
    }

    private calisilir = (t: Pick<Test, 'status' | 'testerId'>, user: any) => t.testerId === user.id && ([TEST.TASLAK, TEST.IADE] as string[]).includes(t.status) && yetkiliMi(user, 'CONTROL:TEST_EXECUTE');

    private alanlar(dto: TestDto) {
        const { donemBas, donemSon, testDate, sampleSize, populationSize, deviationCount } = dto;
        const bugun = gunAnahtari(new Date());
        if (donemBas.slice(0, 10) > donemSon.slice(0, 10)) throw new BadRequestException('Dönemin bitişi başlangıcından önce olamaz.');
        if (testDate.slice(0, 10) > bugun) throw new BadRequestException('Test tarihi ileri bir gün olamaz.');
        if (donemSon.slice(0, 10) > testDate.slice(0, 10)) throw new BadRequestException('Test edilen dönem, test tarihinden sonra bitemez.');
        if (populationSize != null && sampleSize != null && sampleSize > populationSize) throw new BadRequestException('İncelenen örnek, dönemdeki işlem sayısından fazla olamaz.');
        if ((deviationCount ?? 0) > (sampleSize ?? 0)) throw new BadRequestException('Sapma sayısı, incelenen örnekten fazla olamaz.');
        return { ...dto, donemBas: new Date(donemBas), donemSon: new Date(donemSon), testDate: new Date(testDate), deviationCount: deviationCount ?? 0, result: dto.result || null };
    }

    async olustur({ controlId, ...dto }: YeniTestDto, user: any) {
        const k = await this.kontroller.bul(controlId);
        if (k.status !== AKTIF) throw new ConflictException('Yürürlükten kaldırılmış kontrol test edilmez.');
        if (k.ownerId === user.id) throw new ForbiddenException('Sorumlusu olduğunuz kontrolü siz test edemezsiniz.');
        const t = await this.prisma.controlTest.create({ data: { ...this.alanlar(dto), controlId, testerId: user.id } });
        await this.kayitlar.createLog({ action: 'Kontrol testi başlatıldı', details: `${k.code} ${k.title}`, targetType: 'ControlTest', targetId: t.id });
        return { id: t.id };
    }

    async guncelle(id: string, dto: TestDto, user: any) {
        const t = await this.bul(id);
        testAkisi.denetle('DUZENLE', await this.baglam(t), user, null, undefined, 'Test');
        await this.yaz(t, 'DUZENLE', this.alanlar(dto));
        return this.getir(id, user);
    }

    async kanitEkle(id: string, dosya: Express.Multer.File | undefined, bilgi: KanitBilgisiDto, user: any) {
        const t = await this.bul(id);
        if (!this.calisilir(t, user)) throw new ConflictException('Kanıtı, test onaya gönderilmeden önce testi yapan kişi ekler.');
        const kanit = await this.kanitlar.ekle(TEST_KANITI, id, dosya, bilgi, user);
        await this.kayitlar.createLog({ action: 'Kanıt eklendi', details: `${t.control.code} testine "${kanit.ad}" eklendi.`, targetType: 'ControlTest', targetId: id });
        return kanit;
    }

    async islem(id: string, { islem, not }: TestIslemDto, user: any) {
        const t = await this.bul(id);
        const ad = islem as TestIslemi;
        const metin = testAkisi.denetle(ad, await this.baglam(t), user, null, not, 'Test');
        const kontrol = `${t.control.code} ${t.control.title}`, link = `/control/testing?id=${id}`;
        if (ad === 'ONAYA_GONDER') {
            await this.yaz(t, ad, { status: TEST.ONAYDA, submittedAt: new Date(), returnReason: null });
            if (!ekOnayIster('KONTROL_TESTI', 'ONAYLA', t.created_at)) await this.bildir({ AND: [etkinYetkili('CONTROL:TEST_APPROVE'), { id: { not: user.id } }] }, { title: 'Kontrol testi onayınızı bekliyor', description: `${t.tester.displayName}: ${kontrol}`, type: 'info', module: 'control', link });
        } else if (ad === 'GERI_AL') {
            await this.yaz(t, ad, { status: TEST.TASLAK, submittedAt: null });
        } else if (ad === 'YENIDEN_AC') {
            await this.yaz(t, ad, { status: TEST.IADE, returnReason: metin, reviewerId: user.id, reviewedAt: new Date() }, `Gerekçe: ${metin}`);
            await this.prisma.evidence.updateMany({ where: { kaynakTuru: TEST_KANITI, kaynakId: id, gecersizMi: false }, data: { dogrulandiMi: false, dogrulayanId: null, dogrulamaTarihi: null } });
            await this.kontroller.testTakvimi(t.controlId);
            await this.bildir({ id: t.testerId }, { title: 'Onaylı testiniz yeniden açıldı', description: `${kontrol}. Gerekçe: ${metin}`, type: 'warning', module: 'control', link });
        } else if (ad === 'IADE_ET') {
            await this.yaz(t, ad, { status: TEST.IADE, returnReason: metin, reviewerId: user.id, reviewedAt: new Date() }, metin);
            await this.bildir({ id: t.testerId }, { title: 'Kontrol testiniz iade edildi', description: `${kontrol}. Gerekçe: ${metin}`, type: 'warning', module: 'control', link });
        } else if (ad === 'ONAYLA') {
            await this.yaz(t, ad, { status: TEST.ONAYLANDI, reviewerId: user.id, reviewedAt: new Date() }, `Sonuç: ${SONUC_ADI[t.result!]}`);
            // Testin onayı, dayandığı kanıtların da onayıdır.
            await this.prisma.evidence.updateMany({ where: { kaynakTuru: TEST_KANITI, kaynakId: id, gecersizMi: false, dogrulandiMi: false }, data: { dogrulandiMi: true, dogrulayanId: user.id, dogrulamaTarihi: new Date() } });
            await this.kontroller.testTakvimi(t.controlId);
            if (t.testerId !== user.id) await this.bildir({ id: t.testerId }, { title: 'Kontrol testiniz onaylandı', description: `${kontrol}. Sonuç: ${SONUC_ADI[t.result!]}`, type: 'success', module: 'control', link });
        } else if (ad === 'SIL') {
            const { count } = await this.prisma.controlTest.deleteMany({ where: { id, status: t.status } });
            if (!count) throw new ConflictException('Test bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            await this.kanitlar.kaynagiSil(TEST_KANITI, id);
            await this.kayitlar.createLog({ action: TEST_ISLEMLERI.SIL.kayit, details: `${kontrol}. Gerekçe: ${metin}`, targetType: 'ControlTest', targetId: id });
            await akisIlerledi('KONTROL_TESTI', id);
        } else {
            throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        }
        return { success: true };
    }

    private async yaz(t: Test, islem: TestIslemi, data: Prisma.ControlTestUncheckedUpdateManyInput, ayrinti?: string | null) {
        const { count } = await this.prisma.controlTest.updateMany({ where: { id: t.id, status: t.status }, data });
        if (!count) throw new ConflictException('Test bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.kayitlar.createLog({ action: TEST_ISLEMLERI[islem].kayit, details: [`${t.control.code} ${t.control.title}.`, ayrinti].filter(Boolean).join(' '), targetType: 'ControlTest', targetId: t.id });
        await akisIlerledi('KONTROL_TESTI', t.id);
    }

    private async bildir(kime: Prisma.UserWhereInput, veri: NotificationPayload) {
        const kisiler = await this.prisma.user.findMany({ where: kime, select: { id: true } });
        await Promise.allSettled(kisiler.map(k => this.bildirimler.create({ ...veri, userId: k.id })));
    }
}
