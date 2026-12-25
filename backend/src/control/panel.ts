import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Sayi } from '../common/alanlar';
import { PrismaService } from '../common/prisma.service';
import { EkipService } from '../ekip/ekip.service';
import { AKSIYON, gecikmis, yaklasan } from '../common/aksiyon';
import { DEGERLENDIRME } from './degerlendirme-akisi';
import { EKSIKLIK, EKSIKLIK_ACIK } from './eksiklik-akisi';
import { RISKLER, SONUC } from './kontrol';
import { TEST_DURUMU } from './kontrol.service';
import { TEST } from './test-akisi';

const yilAraligi = (yil: number) => ({ gte: new Date(`${yil}-01-01T00:00:00+03:00`), lt: new Date(`${yil + 1}-01-01T00:00:00+03:00`) });
const yili = (t: Date) => new Date(t.getTime() + 3 * 3600_000).getUTCFullYear();

/** Sayılar yalnızca onaylanmış testlerden ve değerlendirmelerden hesaplanır. */
@Injectable()
export class KontrolPaneliService {
    constructor(private prisma: PrismaService, private ekip: EkipService) { }

    async panel(yil?: number) {
        const aralik = yil && yilAraligi(yil);
        const acik: Prisma.ControlDeficiencyWhereInput = { status: { in: EKSIKLIK_ACIK } };
        const onayli: Prisma.ControlTestWhereInput = { status: TEST.ONAYLANDI };
        const eksik = (kosul: Prisma.ControlDeficiencyWhereInput) => this.prisma.controlDeficiency.count({ where: kosul });
        const degerlendirme = (kosul: Prisma.ControlAssessmentWhereInput) => this.prisma.controlAssessment.count({ where: kosul });
        const aksiyon = (kosul: Prisma.ControlActionWhereInput) => this.prisma.controlAction.count({ where: { AND: [kosul, { eksiklik: { status: EKSIKLIK.AKSIYONDA } }] } });

        const [testiGeciken, onaydakiTest, yanitlanan, ozDegerlendirme, geciken, yaklasanlar, kanit, sonuclar, istenen, onaylanan, riskler, sonTestler, sonEksiklikler, ilkTest, ilkEksiklik] = await Promise.all([
            this.prisma.controlItem.count({ where: TEST_DURUMU.GECIKEN() }), this.prisma.controlTest.count({ where: { status: TEST.ONAYDA } }),
            eksik({ status: { in: [EKSIKLIK.YANITLANDI, EKSIKLIK.UST_YONETIMDE] } }), degerlendirme({ status: DEGERLENDIRME.YANITLANDI }),
            aksiyon(gecikmis()), aksiyon(yaklasan()), aksiyon({ durum: AKSIYON.KANIT_INCELEMEDE }),
            this.prisma.controlTest.groupBy({ by: ['result'], where: { ...onayli, ...(aralik && { testDate: aralik }) }, _count: true }),
            degerlendirme({ status: { not: DEGERLENDIRME.IPTAL }, ...(aralik && { created_at: aralik }) }), degerlendirme({ status: DEGERLENDIRME.ONAYLANDI, ...(aralik && { created_at: aralik }) }),
            this.prisma.controlDeficiency.groupBy({ by: ['severity'], where: { ...acik, ...(aralik && { created_at: aralik }) }, _count: true }),
            this.prisma.controlTest.findMany({ where: onayli, orderBy: { testDate: 'desc' }, take: 5, select: { id: true, testDate: true, result: true, control: { select: { code: true, title: true } } } }),
            this.prisma.controlDeficiency.findMany({ where: acik, orderBy: { created_at: 'desc' }, take: 5, select: { id: true, code: true, title: true, status: true, severity: true, responsibleUnit: true } }),
            this.prisma.controlTest.aggregate({ where: onayli, _min: { testDate: true } }), this.prisma.controlDeficiency.aggregate({ _min: { created_at: true } }),
        ]);
        const bugunYil = yili(new Date());
        const ilk = Math.min(bugunYil, ...[ilkTest._min.testDate, ilkEksiklik._min.created_at].filter((t): t is Date => !!t).map(yili));
        return {
            aksiyonlar: { testiGeciken, onaydakiTest, yanitlanan, ozDegerlendirme, geciken, yaklasan: yaklasanlar, kanit },
            gostergeler: {
                test: sonuclar.reduce((t, s) => t + s._count, 0), etkin: sonuclar.find(s => s.result === SONUC.ETKIN)?._count ?? 0, degerlendirme: istenen, onaylanan,
                risk: Object.fromEntries(RISKLER.map(r => [r, riskler.find(x => x.severity === r)?._count ?? 0])),
            },
            yillar: Array.from({ length: bugunYil - ilk + 1 }, (_, i) => bugunYil - i),
            sonTestler: sonTestler.map(({ control, ...t }) => ({ ...t, kod: control.code, baslik: control.title })),
            sonEksiklikler: sonEksiklikler.map(({ responsibleUnit, ...e }) => ({ ...e, birim: responsibleUnit })),
        };
    }

    /** Birimlerin kontrol sonuçları ile ekibin yıl içindeki testleri */
    async yonetici(yil: number) {
        const [testler, eksiklikler, uyeler] = await Promise.all([
            this.prisma.controlTest.findMany({ where: { status: TEST.ONAYLANDI, testDate: yilAraligi(yil) }, select: { result: true, testerId: true, control: { select: { department: true } } } }),
            this.prisma.controlDeficiency.findMany({ where: { status: { in: EKSIKLIK_ACIK } }, select: { responsibleUnit: true } }),
            this.ekip.liste('CONTROL'),
        ]);
        const egitimler = await this.prisma.userTraining.groupBy({ by: ['userId'], where: { isDeleted: false, status: 'Tamamlandı', endDate: yilAraligi(yil), userId: { in: uyeler.map(u => u.id) } }, _sum: { hours: true } });
        const birimler = new Map<string, { test: number; etkin: number; acikEksiklik: number }>();
        const birim = (ad: string) => birimler.get(ad) ?? birimler.set(ad, { test: 0, etkin: 0, acikEksiklik: 0 }).get(ad)!;
        for (const t of testler) { const b = birim(t.control.department); b.test++; if (t.result === SONUC.ETKIN) b.etkin++; }
        for (const e of eksiklikler) birim(e.responsibleUnit).acikEksiklik++;
        return {
            yil, birimler: [...birimler].map(([ad, b]) => ({ ad, ...b })).sort((a, b) => b.acikEksiklik - a.acikEksiklik || a.ad.localeCompare(b.ad, 'tr')),
            ekip: uyeler.filter(u => u.isActive).map(u => ({ id: u.id, displayName: u.displayName, title: u.title, test: testler.filter(t => t.testerId === u.id).length, egitimSaati: egitimler.find(e => e.userId === u.id)?._sum.hours ?? 0 })),
        };
    }
}

export class KontrolPaneliDto {
    @Sayi('Yıl', { enAz: 2000, enCok: 2100, tam: true }) yil?: number;
}

@Controller('control/panel')
export class KontrolPaneliController {
    constructor(private readonly paneller: KontrolPaneliService) { }

    @Get()
    @RequirePermissions('CONTROL:VIEW')
    panel(@Query() { yil }: KontrolPaneliDto) { return this.paneller.panel(yil); }

    @Get('yonetici')
    @RequirePermissions('CONTROL:DEFICIENCY_DECIDE')
    yonetici(@Query() { yil }: KontrolPaneliDto) { return this.paneller.yonetici(yil ?? yili(new Date())); }
}
