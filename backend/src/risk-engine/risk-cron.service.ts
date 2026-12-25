import { Injectable, Logger } from '@nestjs/common';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { GostergeService } from './gosterge.service';
import { GUN } from './portfoy';

const GECIKME_GUN = 7;

@Injectable()
export class RiskCronService {
    private readonly logger = new Logger(RiskCronService.name);

    constructor(private readonly prisma: PrismaService, private readonly bildirimler: NotificationService, private readonly gostergeler: GostergeService) { }

    /** Sözleşme verisi değişmese de vade, teslim tarihi ve gecikme günle birlikte değişir. */
    @ZamanlanmisGorev('0 6 * * *', 'Risk göstergelerinin günlük hesaplanması')
    async gunlukHesaplama() {
        const { hesaplandi } = await this.gostergeler.yenile();
        if (!hesaplandi) {
            await this.bildirimler.notifyByPermission('RISK:CALCULATE', {
                title: 'Risk göstergeleri hesaplanamadı', description: 'Günlük hesaplama tamamlanamadı. Ana Panel’den yeniden hesaplayın; hata sürerse sistem yöneticisine bildirin.', type: 'error', module: 'risk', link: '/risk',
            });
        }
    }

    /** Haftada bir: göstergelerin dayandığı verinin güncelliği */
    @ZamanlanmisGorev('0 8 * * 1', 'Risk verisi güncellik kontrolü')
    async veriGuncelligi() {
        const [pozisyon, sozlesme, hareket] = await Promise.all([
            this.prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' }, select: { tarih: true } }),
            this.prisma.sozlesme.findFirst({ orderBy: { created_at: 'desc' }, select: { created_at: true } }),
            this.prisma.odemeHareketi.findFirst({ orderBy: { created_at: 'desc' }, select: { created_at: true, tarih: true } }),
        ]);
        const eski = (...tarihler: (Date | undefined)[]) => Math.max(0, ...tarihler.map(t => t?.getTime() ?? 0)) < Date.now() - GECIKME_GUN * GUN;
        const eksikler = [eski(pozisyon?.tarih) && 'likidite pozisyonu', eski(sozlesme?.created_at, hareket?.created_at, hareket?.tarih) && 'sözleşme verisi'].filter(Boolean);
        if (!eksikler.length) return;
        this.logger.warn(`Güncel olmayan risk verisi: ${eksikler.join(', ')}`);
        await this.bildirimler.notifyByPermission('RISK:DATA_UPLOAD', {
            title: 'Risk verisi güncel değil', description: `Son ${GECIKME_GUN} günde yeni ${eksikler.join(' ve ')} girilmedi. Göstergeler eski veriye dayanıyor.`, type: 'warning', module: 'risk', link: '/risk/liquidity',
        });
    }
}
