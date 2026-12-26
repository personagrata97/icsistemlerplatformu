import { Module } from '@nestjs/common';
import { AlertSystemModule } from '../alert-system/alert-system.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../common/notification/notification.module';
import { ControlModule } from '../control/control.module';
import { RiskKabuluModule } from '../risk-kabulu/risk-kabulu.module';
import { UnitPortalController } from './unit-portal.controller';
import { UnitPortalService } from './unit-portal.service';

@Module({
    imports: [AuditModule, ControlModule, AlertSystemModule, NotificationModule, RiskKabuluModule],
    controllers: [UnitPortalController],
    providers: [UnitPortalService],
})
export class UnitPortalModule { }
