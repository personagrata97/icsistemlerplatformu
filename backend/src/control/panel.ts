import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Sayi } from '../common/alanlar';
import { PrismaService } from '../common/prisma.service';

/** Süreci bitmiş eksiklikler */
const BITEN = ['Kapalı', 'Kapatıldı', 'İptal'];
const UYUSMAZ = ['Uyuşmazlık', 'Üst Yönetim Değerlendirmesinde'];
const AKSIYON_BEKLEYEN = ['Taslak', 'Açık', 'Uzlaşıldı', 'Tebliğ Edildi'];
const ETKIN = ['ETKIN', 'Etkin'], KISMEN = ['KISMEN_ETKIN', 'Kısmen Etkin'];
const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const GUN = 86_400_000;
const yilAraligi = (yil: number) => ({ gte: new Date(`${yil}-01-01T00:00:00+03:00`), lt: new Date(`${yil + 1}-01-01T00:00:00+03:00`) });
const yili = (t: Date) => new Date(t.getTime() + 3 * 3600_000).getUTCFullYear();

@Injectable()
export class KontrolPaneliService {
    constructor(private prisma: PrismaService) { }

    async panel(yil?: number) {
        const acik: Prisma.ControlDeficiencyWhereInput = { isDeleted: false, status: { notIn: BITEN } };
        const testler: Prisma.ControlTestWhereInput = { isDeleted: false, ...(yil && { testDate: yilAraligi(yil) }) };
        const beyanlar: Prisma.ControlSelfAssessmentWhereInput = { isDeleted: false, ...(yil && { created_at: yilAraligi(yil) }) };
        const yilinAcigi: Prisma.ControlDeficiencyWhereInput = { ...acik, ...(yil && { created_at: yilAraligi(yil) }) };
        const bugun = new Date(`${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date())}T00:00:00+03:00`);
        const eksik = (kosul: Prisma.ControlDeficiencyWhereInput) => this.prisma.controlDeficiency.count({ where: { AND: [acik, kosul] } });

        const [uyusmaz, aksiyonBekleyen, kanit, geciken, yaklasan, ozDegerlendirme, denenmeyen, sonuclar, beyan, dogrulanan, riskler, sonTestler, sonEksiklikler, ilkTest, ilkEksiklik] = await Promise.all([
            eksik({ status: { in: UYUSMAZ } }), eksik({ status: { in: AKSIYON_BEKLEYEN } }), eksik({ evidences: { some: { approvalStatus: 'BEKLEMEDE' } } }),
            eksik({ dueDate: { lt: bugun } }), eksik({ dueDate: { gte: bugun, lte: new Date(bugun.getTime() + 15 * GUN) } }),
            this.prisma.controlSelfAssessment.count({ where: { isDeleted: false, OR: [{ verificationResult: null }, { verificationResult: 'BEKLEMEDE' }] } }),
            this.prisma.controlItem.count({ where: { isDeleted: false, status: 'Aktif', tests: { none: { isDeleted: false, testDate: yilAraligi(yili(new Date())) } } } }),
            this.prisma.controlTest.groupBy({ by: ['result'], where: testler, _count: true }),
            this.prisma.controlSelfAssessment.count({ where: beyanlar }),
            this.prisma.controlSelfAssessment.count({ where: { ...beyanlar, verificationResult: 'Onaylandı' } }),
            this.prisma.controlDeficiency.groupBy({ by: ['severity'], where: yilinAcigi, _count: true }),
            this.prisma.controlTest.findMany({ where: { isDeleted: false }, orderBy: { testDate: 'desc' }, take: 5, select: { id: true, testDate: true, result: true, control: { select: { code: true, title: true } } } }),
            this.prisma.controlDeficiency.findMany({ where: acik, orderBy: { created_at: 'desc' }, take: 5, select: { id: true, code: true, title: true, status: true, dueDate: true, responsibleUnit: true, control: { select: { department: true } } } }),
            this.prisma.controlTest.aggregate({ where: { isDeleted: false }, _min: { testDate: true } }),
            this.prisma.controlDeficiency.aggregate({ where: { isDeleted: false }, _min: { created_at: true } }),
        ]);
        const bugunYil = yili(new Date());
        const ilk = Math.min(bugunYil, ...[ilkTest._min.testDate, ilkEksiklik._min.created_at].filter((t): t is Date => !!t).map(yili));
        const say = (d: string[]) => sonuclar.filter(s => d.includes(s.result)).reduce((t, s) => t + s._count, 0);
        return {
            aksiyonlar: { denenmeyen, uyusmaz, ozDegerlendirme, aksiyonBekleyen, geciken, yaklasan, kanit },
            gostergeler: {
                test: sonuclar.reduce((t, s) => t + s._count, 0), etkin: say(ETKIN), beyan, dogrulanan,
                risk: Object.fromEntries(RISKLER.map(r => [r, riskler.find(x => x.severity === r)?._count ?? 0])),
            },
            yillar: Array.from({ length: bugunYil - ilk + 1 }, (_, i) => bugunYil - i),
            sonTestler: sonTestler.map(({ control, result, ...t }) => ({ ...t, kod: control.code, baslik: control.title, sonuc: ETKIN.includes(result) ? 'Etkin' : KISMEN.includes(result) ? 'Kısmen Etkin' : 'Etkin Değil' })),
            sonEksiklikler: sonEksiklikler.map(({ control, responsibleUnit, ...e }) => ({ ...e, birim: responsibleUnit || control.department })),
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
}
