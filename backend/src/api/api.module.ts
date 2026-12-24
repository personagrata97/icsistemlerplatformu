import { Module } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ScenarioEngineModule } from '../scenario-engine/scenario-engine.module';
import { RiskEngineModule } from '../risk-engine/risk-engine.module';
import { AuditModule } from '../audit/audit.module';
import { SanctionModule } from '../sanction/sanction.module';
import { RiskController } from './risk.controller';
import { ProjectionController } from './projection.controller';
import { ContractController } from './contract.controller';

@Module({
    imports: [ScenarioEngineModule, RiskEngineModule, AuditModule, SanctionModule],
    providers: [],
    controllers: [RiskController, ProjectionController, ContractController],
})
export class ApiModule { }
