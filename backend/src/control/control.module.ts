import { Module } from '@nestjs/common';
import { ControlController } from './control.controller';
import { ControlService } from './control.service';
import { PrismaService } from '../common/prisma.service';
import { KontrolPaneliController, KontrolPaneliService } from './panel';
import { ControlCronService } from './control-cron.service';
import { NotificationModule } from '../common/notification/notification.module';

@Module({
    imports: [NotificationModule],
    controllers: [ControlController, KontrolPaneliController],
    providers: [ControlService, ControlCronService, KontrolPaneliService],
    exports: [ControlService],
})
export class ControlModule {}
