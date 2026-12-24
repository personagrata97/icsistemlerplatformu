import { Module } from '@nestjs/common';
import { AlertSystemModule } from '../alert-system/alert-system.module';
import { BddkExportService } from './bddk-export.service';
import { FinansalVeriService } from './finansal-veri.service';
import { GostergeController } from './gosterge.controller';
import { GostergeService } from './gosterge.service';
import { RiskCronService } from './risk-cron.service';
import { SozlesmeController } from './sozlesme.controller';
import { VeriYuklemeService } from './veri-yukleme.service';
import { SanctionModule } from '../sanction/sanction.module';

@Module({
    imports: [AlertSystemModule, SanctionModule],
    controllers: [GostergeController, SozlesmeController],
    providers: [GostergeService, FinansalVeriService, BddkExportService, VeriYuklemeService, RiskCronService],
    exports: [GostergeService],
})
export class RiskEngineModule { }
