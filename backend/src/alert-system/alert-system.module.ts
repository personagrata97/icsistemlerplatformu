import { Module } from '@nestjs/common';
import { EkipModule } from '../ekip/ekip.module';
import { AlertController } from './alert.controller';
import { AlertService } from './alert.service';
import { RiskPaneliController, RiskPaneliService } from './risk-paneli';

@Module({ imports: [EkipModule], providers: [AlertService, RiskPaneliService], controllers: [AlertController, RiskPaneliController], exports: [AlertService] })
export class AlertSystemModule { }
