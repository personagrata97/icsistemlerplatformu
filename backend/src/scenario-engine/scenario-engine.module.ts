import { Module } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AlertSystemModule } from '../alert-system/alert-system.module';
import { RiskEngineModule } from '../risk-engine/risk-engine.module';
import { ScenarioEngineService } from './scenario-engine.service';
import { ScenarioEngineController } from './scenario-engine.controller';

@Module({
    imports: [RiskEngineModule, AlertSystemModule],
    controllers: [ScenarioEngineController],
    providers: [ScenarioEngineService],
    exports: [ScenarioEngineService],
})
export class ScenarioEngineModule { }
