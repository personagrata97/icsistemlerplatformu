import { Injectable, Logger } from '@nestjs/common';
import { ZamanlanmisGorev } from '../common/request-context';
import { MasakService } from './masak.service';
import { SanctionService } from './sanction.service';
import { NotificationService } from '../common/notification/notification.service';

@Injectable()
export class SanctionCronService {
    private readonly logger = new Logger(SanctionCronService.name);
    private isRunning = false;

    constructor(
        private readonly sanctionService: SanctionService,
        private readonly notificationService: NotificationService,
        private readonly masak: MasakService,
    ) {}

    @ZamanlanmisGorev('0 6 * * *', 'Günlük yaptırım taraması')
    async handleDailySanctionCron(): Promise<any> {
        if (this.isRunning) {
            this.logger.warn('Yaptırım cron taraması zaten devam ediyor, çakışma engellendi.');
            return { status: 'SKIPPED_IN_FLIGHT' };
        }
        this.isRunning = true;
        try {
            const bosListeler = (await this.sanctionService.getLists()).filter((l) => l.durum === 'AKTIF' && l.kod !== 'INTERNAL_BLACK_LIST' && l.kayitSayisi === 0);
            if (bosListeler.length > 0) {
                await this.notificationService.notifyByPermission('SANCTION:LIST_UPDATE', {
                    title: 'Boş yaptırım listesi var',
                    description: `Günlük tarama şu listeleri kapsamıyor: ${bosListeler.map((l) => l.ad).join(', ')}.`,
                    type: 'error',
                    module: 'sanction',
                    link: '/sanction/lists',
                });
            }

            // Yaptırım taraması yapılamasa da şüpheli işlem taraması çalışır.
            try {
                await this.masak.scanForSuspiciousTransactions({ persist: true });
            } catch (e) {
                this.logger.error('Günlük şüpheli işlem taraması tamamlanamadı', e as Error);
                await this.masak.taramaHatasiniBildir();
            }

            const scanResult = await this.sanctionService.screenAllPortfolios('Zamanlanmış görev');
            this.logger.log(`Günlük tarama tamamlandı: ${scanResult.tarananKayitSayisi} müşteri, ${scanResult.eslesmeSayisi} eşleşme.`);
            return { status: 'SUCCESS', scanResult, tarih: new Date() };
        } finally {
            this.isRunning = false;
        }
    }
}
