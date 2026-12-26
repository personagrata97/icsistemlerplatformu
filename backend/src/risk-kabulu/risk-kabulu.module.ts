import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ControlModule } from '../control/control.module';
import { ImzaModule } from '../imza/imza.module';
import { PortalRiskKabuluController, RiskKabuluController } from './risk-kabulu.controller';
import { RiskKabuluService } from './risk-kabulu.service';

@Module({ imports: [ImzaModule, AuditModule, ControlModule], controllers: [RiskKabuluController, PortalRiskKabuluController], providers: [RiskKabuluService], exports: [RiskKabuluService] })
export class RiskKabuluModule { }
