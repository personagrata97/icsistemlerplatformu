import { Module } from '@nestjs/common';
import { NotificationModule } from '../common/notification/notification.module';
import { ControlController } from './control.controller';
import { DegerlendirmeService } from './degerlendirme.service';
import { EksiklikService } from './eksiklik.service';
import { KontrolService } from './kontrol.service';
import { KontrolPaneliController, KontrolPaneliService } from './panel';
import { TerminTakibiService } from './termin-takibi.service';
import { KontrolTestiService } from './test.service';
import { EkipModule } from '../ekip/ekip.module';

@Module({
    imports: [NotificationModule, EkipModule],
    controllers: [ControlController, KontrolPaneliController],
    providers: [KontrolService, KontrolTestiService, EksiklikService, DegerlendirmeService, TerminTakibiService, KontrolPaneliService],
    exports: [KontrolService, EksiklikService, DegerlendirmeService],
})
export class ControlModule { }
