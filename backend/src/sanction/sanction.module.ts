import { Module } from '@nestjs/common';
import { SanctionController } from './sanction.controller';
import { SanctionService } from './sanction.service';
import { YaptirimBelgeleriController, YaptirimBelgeleriService } from './yaptirim-belgeleri';
import { VakaController } from './vaka/vaka.controller';
import { VakaService } from './vaka/vaka.service';
import { MasakService } from './masak.service';
import { YaptirimListesiService } from './yaptirim-listesi.service';
import { YaptirimTaramaService } from './yaptirim-tarama.service';
import { SanctionCronService } from './sanction-cron.service';
import { ReputationSignalService } from './reputation-signal.service';
import { PrismaService } from '../common/prisma.service';
import { NotificationModule } from '../common/notification/notification.module';

@Module({
    imports: [NotificationModule],
    controllers: [VakaController, SanctionController, YaptirimBelgeleriController],
    providers: [SanctionService, YaptirimBelgeleriService, VakaService, MasakService, YaptirimListesiService, YaptirimTaramaService, SanctionCronService, ReputationSignalService],
    exports: [VakaService, MasakService, YaptirimTaramaService]
})
export class SanctionModule { }
