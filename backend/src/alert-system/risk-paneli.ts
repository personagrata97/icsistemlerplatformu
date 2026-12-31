import { Controller, Get, Injectable } from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { bitmemis, gecikmis, terminSiniri } from '../common/aksiyon';
import { PrismaService } from '../common/prisma.service';
import { yilAraligi, yili } from '../common/tarih';
import { EkipService } from '../ekip/ekip.service';
import { RISK_KABULU } from '../risk-kabulu/risk-kabulu-akisi';
import { UYARI_BITTI } from './uyari-akisi';

const LISTEDE = 5;
/** Bitişine bu kadar gün kalan risk kabulü panelde görünür. */
const KABUL_YAKLASAN = 60;

/** Risk Yönetimi yöneticisinin paneli: geciken aksiyonlar, süresi dolacak kabuller, birimlerin durumu ve ekibin işleri */
@Injectable()
export class RiskPaneliService {
    constructor(private readonly prisma: PrismaService, private readonly ekip: EkipService) { }

    async yonetici(yil = yili(new Date())) {
        const acikUyari = { durum: { notIn: UYARI_BITTI } };
        const [uyarilar, aksiyonlar, geciken, kabuller, kapatilan, gorusler, uyeler] = await Promise.all([
            this.prisma.uyari.findMany({ where: acikUyari, select: { birimId: true, risk_seviyesi: true } }),
            this.prisma.riskAction.findMany({ where: { ...bitmemis(), uyari: acikUyari }, select: { terminTarihi: true, olusturanId: true, uyari: { select: { birimId: true } } } }),
            this.prisma.riskAction.findMany({
                where: { ...gecikmis(), uyari: acikUyari }, orderBy: { terminTarihi: 'asc' }, take: LISTEDE,
                select: { id: true, aksiyonTanimi: true, terminTarihi: true, uyari: { select: { uyari_id: true, birimId: true, kpi: { select: { aciklama: true } } } } },
            }),
            this.prisma.riskKabulu.findMany({ where: { durum: RISK_KABULU.KABUL }, orderBy: { bitisTarihi: 'asc' }, select: { id: true, konu: true, kayitNo: true, birim: true, bitisTarihi: true } }),
            this.prisma.uyari.groupBy({ by: ['kapatanId'], where: { kapanisTarihi: yilAraligi(yil), kapatanId: { not: null } }, _count: true }),
            this.prisma.riskKabulu.groupBy({ by: ['gorusVerenId'], where: { gorusTarihi: yilAraligi(yil), gorusVerenId: { not: null } }, _count: true }),
            this.ekip.yilOzeti('RISK', yil),
        ]);
        const birimler = new Map<string, { uyari: number; limitAsimi: number; geciken: number; kabul: number }>();
        const birim = (ad: string) => birimler.get(ad) ?? birimler.set(ad, { uyari: 0, limitAsimi: 0, geciken: 0, kabul: 0 }).get(ad)!;
        for (const u of uyarilar) if (u.birimId) { const b = birim(u.birimId); b.uyari++; if (u.risk_seviyesi === 'RED') b.limitAsimi++; }
        const bugun = terminSiniri();
        for (const a of aksiyonlar) if (a.uyari.birimId && a.terminTarihi < bugun) birim(a.uyari.birimId).geciken++;
        for (const k of kabuller) birim(k.birim).kabul++;
        return {
            yil, atanmamis: uyarilar.filter(u => !u.birimId).length,
            geciken: geciken.map(({ uyari, ...a }) => ({ ...a, uyariId: uyari.uyari_id, birim: uyari.birimId, gosterge: uyari.kpi.aciklama })),
            dolacakKabuller: kabuller.filter(k => k.bitisTarihi < terminSiniri(KABUL_YAKLASAN + 1)).slice(0, LISTEDE),
            birimler: [...birimler].map(([ad, b]) => ({ ad, ...b })).sort((a, b) => b.geciken - a.geciken || b.uyari - a.uyari || a.ad.localeCompare(b.ad, 'tr')),
            ekip: uyeler.map(u => ({
                ...u, aksiyon: aksiyonlar.filter(a => a.olusturanId === u.id).length,
                kapatilan: kapatilan.find(k => k.kapatanId === u.id)?._count ?? 0, gorus: gorusler.find(g => g.gorusVerenId === u.id)?._count ?? 0,
            })),
        };
    }
}

@Controller('risk/panel')
export class RiskPaneliController {
    constructor(private readonly paneller: RiskPaneliService) { }

    @Get('yonetici')
    @RequirePermissions('RISK:STAFF_MANAGE')
    yonetici() { return this.paneller.yonetici(); }
}
