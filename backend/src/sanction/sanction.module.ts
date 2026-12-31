import { Module } from '@nestjs/common';
import { SanctionController } from './sanction.controller';
import { SanctionService } from './sanction.service';
import { YaptirimBelgeleriController, YaptirimBelgeleriService } from './yaptirim-belgeleri';
import { VakaController } from './vaka/vaka.controller';
import { VakaService } from './vaka/vaka.service';
import { AyarController } from './ayar/ayar.controller';
import { AyarService } from './ayar/ayar.service';
import { IncelemeController } from './inceleme/inceleme.controller';
import { IncelemeService } from './inceleme/inceleme.service';
import { MusteriRiskiService } from './inceleme/musteri-riski.service';
import { EslesmeController } from './eslesme/eslesme.controller';
import { EslesmeService } from './eslesme/eslesme.service';
import { MasakService } from './masak.service';
import { YaptirimListesiService } from './yaptirim-listesi.service';
import { YaptirimTaramaService } from './yaptirim-tarama.service';
import { UyumPaneliController, UyumPaneliService } from './uyum-paneli';
import { EkipModule } from '../ekip/ekip.module';
import { SanctionCronService } from './sanction-cron.service';
import { PrismaService } from '../common/prisma.service';
import { NotificationModule } from '../common/notification/notification.module';

@Module({
    imports: [NotificationModule, EkipModule],
    controllers: [VakaController, EslesmeController, IncelemeController, AyarController, SanctionController, UyumPaneliController, YaptirimBelgeleriController],
    providers: [SanctionService, UyumPaneliService, YaptirimBelgeleriService, VakaService, EslesmeService, MusteriRiskiService, IncelemeService, AyarService, MasakService, YaptirimListesiService, YaptirimTaramaService, SanctionCronService],
    exports: [VakaService, IncelemeService, MasakService, YaptirimTaramaService]
})
export class SanctionModule { }
