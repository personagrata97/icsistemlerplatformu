import { Injectable, Logger } from '@nestjs/common';
import { ZamanlanmisGorev } from '../common/request-context';
import { NotificationService } from '../common/notification/notification.service';
import { IncelemeService } from './inceleme/inceleme.service';
import { MasakService } from './masak.service';
import { YaptirimListesiService } from './yaptirim-listesi.service';
import { YaptirimTaramaService } from './yaptirim-tarama.service';

@Injectable()
export class SanctionCronService {
    private readonly logger = new Logger(SanctionCronService.name);
    private suruyor = false;

    constructor(
        private readonly listeler: YaptirimListesiService, private readonly tarama: YaptirimTaramaService, private readonly bildirimler: NotificationService, private readonly masak: MasakService,
        private readonly incelemeler: IncelemeService,
    ) { }

    /** Listeler yenilenir, sonra bütün müşteriler ve işlemler taranır. Bir adım yapılamazsa ötekiler yine çalışır. */
    @ZamanlanmisGorev('0 4 * * *', 'Günlük yaptırım ve şüpheli işlem taraması')
    async gunlukTarama(): Promise<void> {
        if (this.suruyor) return;
        this.suruyor = true;
        try {
            await this.dene('Listeler yenilenemedi', () => this.listeler.otomatikAl());
            await this.dene('Liste durumu bildirilemedi', () => this.listeDurumunuBildir());
            if (!await this.dene('Şüpheli işlem taraması tamamlanamadı', () => this.masak.tara())) await this.masak.taramaHatasiniBildir();
            if (!await this.dene('Yaptırım taraması tamamlanamadı', () => this.tarama.tara('Zamanlanmış görev', 'PERIYODIK'))) {
                await this.bildirimler.notifyByPermission('SANCTION:SCREEN', {
                    title: 'Günlük yaptırım taraması yapılamadı', type: 'error', module: 'sanction', link: '/sanction/scan', description: 'Müşteriler bugün yaptırım listelerinde taranmadı. Taramayı ekrandan başlatın.',
                });
            }
            // Eşleşmeler puana girdiği için taramadan sonra hesaplanır.
            await this.dene('Müşteri risk puanları hesaplanamadı', () => this.incelemeler.puanlariYenile());
        } finally {
            this.suruyor = false;
        }
    }

    @ZamanlanmisGorev('5 8 * * 1-5', 'Şüpheli işlem süre takibi')
    async sureTakibi(): Promise<void> {
        await this.dene('Şüpheli işlem süreleri hatırlatılamadı', () => this.masak.sureleriHatirlat());
    }

    private async dene(sorun: string, is: () => Promise<unknown>): Promise<boolean> {
        try {
            await is();
            return true;
        } catch (e) {
            this.logger.error(sorun, e as Error);
            return false;
        }
    }

    private async listeDurumunuBildir() {
        const listeler = (await this.listeler.listeler()).filter(l => l.aktif && l.resmi);
        const adlar = (durum: string) => listeler.filter(l => l.durum === durum).map(l => l.ad).join(', ');
        const [yok, eski] = [adlar('YUKLENMEDI'), adlar('ESKI')];
        if (!yok && !eski) return;
        await this.bildirimler.notifyByPermission('SANCTION:LIST_UPDATE', {
            title: yok ? 'Yüklenmemiş yaptırım listesi var' : 'Yaptırım listesi yenilenmedi', type: yok ? 'error' : 'warning', module: 'sanction', link: '/sanction/lists',
            description: [yok && `Taramalar şu listeleri kapsamıyor: ${yok}.`, eski && `Süresi içinde yenilenmeyen listeler: ${eski}.`].filter(Boolean).join(' '),
        });
    }
}
