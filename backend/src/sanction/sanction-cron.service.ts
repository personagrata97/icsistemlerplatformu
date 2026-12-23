import { Injectable, Logger } from '@nestjs/common';
import { ZamanlanmisGorev } from '../common/request-context';
import { SanctionService } from './sanction.service';
import { SanctionImportService } from './sanction-import.service';
import { NotificationService } from '../common/notification/notification.service';

@Injectable()
export class SanctionCronService {
    private readonly logger = new Logger(SanctionCronService.name);
    private isRunning = false;

    constructor(
        private readonly sanctionService: SanctionService,
        private readonly importService: SanctionImportService,
        private readonly notificationService: NotificationService
    ) {}

    // Daily Cron Job execution (06:00 AM every day)
    @ZamanlanmisGorev('0 6 * * *', 'Günlük yaptırım taraması')
    async handleDailySanctionCron(): Promise<any> {
        if (this.isRunning) {
            this.logger.warn('Yaptırım cron taraması zaten devam ediyor, çakışma engellendi.');
            return { status: 'SKIPPED_IN_FLIGHT' };
        }
        this.isRunning = true;
        try {
            this.logger.log('Günlük otomatik yaptırım listesi senkronizasyonu ve portföy taraması başlatılıyor...');

            const listsToSync = ['MASAK_6415_7262', 'OFAC_SDN', 'UN_SECURITY_COUNCIL', 'EU_CONSOLIDATED', 'INTERNAL_BLACK_LIST'];
            const syncResults = [];

            for (const kod of listsToSync) {
                try {
                    const res = await this.importService.syncList(kod);
                    syncResults.push(res);
                } catch (e) {
                    this.logger.error(`${kod} listesi senkronize edilirken hata oluştu`, e);
                    await this.notificationService.notifyByPermission('SANCTION:LIST_UPDATE', {
                        title: 'Yaptırım Listesi Güncellenemedi',
                        description: `${kod} kodlu yaptırım listesi senkronize edilirken hata oluştu. Listeler güncel olmayabilir.`,
                        type: 'error',
                        module: 'sanction',
                        link: `/sanction/lists`
                    });
                }
            }

            const scanResult = await this.sanctionService.screenAllPortfolios('Otomatik Günlük Cron');
            this.logger.log(`Günlük tarama tamamlandı: ${scanResult.eslesmeSayisi} eşleşme bulundu.`);

            return {
                status: 'SUCCESS',
                syncResults,
                scanResult,
                tarih: new Date(),
            };
        } finally {
            this.isRunning = false;
        }
    }
}
