import { Controller, Get, Injectable } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { yetkiliMi } from '../auth/permission.util';
import { PrismaService } from '../common/prisma.service';
import { yilAraligi, yili } from '../common/tarih';
import { EkipService } from '../ekip/ekip.service';
import { INCELEME, INCELEME_ADI, NEDEN } from './inceleme/inceleme-akisi';
import { VAKA_ADI } from './vaka/vaka-akisi';
import { VakaService } from './vaka/vaka.service';

const LISTEDE = 5;

/** MASAK Uyum yöneticisinin paneli: bildirim süresi, bekleyen müşteri incelemeleri ve kişilerin üzerindeki işler */
@Injectable()
export class UyumPaneliService {
    constructor(private readonly prisma: PrismaService, private readonly ekip: EkipService, private readonly vakalar: VakaService) { }

    async yonetici(user: any, yil = yili(new Date())) {
        // Şüpheli işlemleri göremeyen yöneticiye sayısı da söylenmez.
        const vakaGorur = yetkiliMi(user, 'SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE');
        const [suren, incelemeler, eslesmeler, uyeler] = await Promise.all([
            vakaGorur ? this.vakalar.suresiIsleyenler() : null,
            this.prisma.musteriIncelemesi.findMany({
                where: { durum: { not: INCELEME.SONUCLANDI } }, orderBy: { created_at: 'asc' },
                select: { id: true, no: true, neden: true, durum: true, sorumluId: true, created_at: true, musteri: { select: { ad_soyad: true } } },
            }),
            this.prisma.sanctionMatch.groupBy({ by: ['onerenId'], where: { oneriTarihi: yilAraligi(yil), onerenId: { not: null } }, _count: true }),
            this.ekip.yilOzeti('SANCTION', yil),
        ]);
        const sirali = suren && [...suren].sort((a, b) => a.sure.kalan - b.sure.kalan);
        const ilk = (sirali ?? []).slice(0, LISTEDE);
        const adlar = new Map((await this.prisma.masakVaka.findMany({ where: { id: { in: ilk.map(v => v.id) } }, select: { id: true, no: true, konu: true } })).map(v => [v.id, v]));
        const kisi = new Map(uyeler.map(u => [u.id, u.displayName]));
        return {
            yil,
            vakalar: sirali && ilk.map(v => ({ ...adlar.get(v.id)!, durum: VAKA_ADI[v.durum], sorumlu: kisi.get(v.sorumluId ?? '') ?? null, sure: v.sure })),
            sahipsiz: { vaka: suren?.filter(v => !v.sorumluId).length ?? 0, inceleme: incelemeler.filter(i => !i.sorumluId).length },
            incelemeler: incelemeler.slice(0, LISTEDE).map(({ musteri, sorumluId, ...i }) => ({ ...i, durum: INCELEME_ADI[i.durum], neden: NEDEN[i.neden as keyof typeof NEDEN] ?? i.neden, musteri: musteri.ad_soyad, sorumlu: kisi.get(sorumluId ?? '') ?? null })),
            ekip: uyeler.map(u => ({
                ...u, vaka: suren && suren.filter(v => v.sorumluId === u.id).length, geciken: suren && suren.filter(v => v.sorumluId === u.id && v.sure.durum === 'GECIKTI').length,
                inceleme: incelemeler.filter(i => i.sorumluId === u.id).length, eslesme: eslesmeler.find(e => e.onerenId === u.id)?._count ?? 0,
            })),
        };
    }
}

@Controller('sanction/panel')
export class UyumPaneliController {
    constructor(private readonly paneller: UyumPaneliService) { }

    @Get('yonetici')
    @RequirePermissions('SANCTION:MATCH_APPROVE')
    yonetici(@CurrentUser() user: any) { return this.paneller.yonetici(user); }
}
