import { Module } from '@nestjs/common';
import { SanctionController } from './sanction.controller';
import { SanctionService } from './sanction.service';
import { YaptirimBelgeleriController, YaptirimBelgeleriService } from './yaptirim-belgeleri';
import { MasakService } from './masak.service';
import { YaptirimListesiService } from './yaptirim-listesi.service';
import { YaptirimTaramaService } from './yaptirim-tarama.service';
import { SanctionCronService } from './sanction-cron.service';
import { ReputationSignalService } from './reputation-signal.service';
import { PrismaService } from '../common/prisma.service';
import { NotificationModule } from '../common/notification/notification.module';

@Module({
    imports: [NotificationModule],
    controllers: [SanctionController, YaptirimBelgeleriController],
    providers: [SanctionService, YaptirimBelgeleriService, MasakService, YaptirimListesiService, YaptirimTaramaService, SanctionCronService, ReputationSignalService],
    exports: [MasakService, YaptirimTaramaService]
})
export class SanctionModule { }
