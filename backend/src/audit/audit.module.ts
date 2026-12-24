import { EkipModule } from '../ekip/ekip.module';
import { Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { PrismaService } from '../common/prisma.service';
import { WorkpaperController } from './workpaper.controller';
import { WorkpaperService } from './workpaper.service';
import { QualityController } from './quality.controller';
import { QualityService } from './quality.service';
import { IndependenceController } from './independence.controller';
import { IndependenceService } from './independence.service';
import { SamplingController } from './sampling.controller';
import { KuralEvreniService } from './sampling/kural-evreni.service';
import { SamplingService } from './sampling.service';

import { BulguAdayiController } from './bulgu-adayi/bulgu-adayi.controller';
import { BulguAdayiService } from './bulgu-adayi/bulgu-adayi.service';
import { PlanController } from './plan/plan.controller';
import { PlanService } from './plan/plan.service';
import { ProgramController } from './program/program.controller';
import { ProgramService } from './program/program.service';
import { PanelController } from './panel/panel.controller';
import { PanelService } from './panel/panel.service';
import { RaporlarController } from './rapor/raporlar.controller';
import { RaporlarService } from './rapor/raporlar.service';
import { ImzaModule } from '../imza/imza.module';
import { DenetimBelgeleriController } from './belge/belge.controller';
import { DenetimBelgeleriService } from './belge/denetim-belgeleri.service';
import { WorkpaperTemplateService } from './workpaper-template.service';
import { WorkpaperTemplateController } from './workpaper-template.controller';

import { EthicsController } from './ethics.controller';
import { EthicsService } from './ethics.service';
import { EmailModule } from '../email/email.module';
import { PharosModule } from '../pharos/pharos.module';
import { FindingService } from './finding.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { AuditTeamService } from './audit-team.service';
import { BagimsizlikService } from './bagimsizlik.service';
import { AuditWorkflowService } from './audit-workflow.service';
import { AuditTrashService } from './audit-trash.service';
import { AuditRiskService } from './audit-risk.service';
import { CronService } from './cron.service';
import { DataRetentionService } from './data-retention.service';
import { EscalationService } from './escalation.service';
import { CommunicationController } from './communication.controller';
import { CommunicationService } from './communication.service';
import { NotificationModule } from '../common/notification/notification.module';
import { KvkkController } from './kvkk.controller';
import { KvkkService } from './kvkk.service';
import { FollowUpService } from './follow-up.service';
import { FollowUpController } from './follow-up.controller';
import { ConciliationService } from './conciliation-new.service';
import { ConciliationNewController } from './conciliation-new.controller';
import { ControlModule } from '../control/control.module';
import { EvidenceController } from './evidence.controller';
import { EvidenceService } from './evidence.service';
import { CompanyDocumentController } from './company-document.controller';
import { CompanyDocumentService } from './company-document.service';

@Module({
    imports: [EmailModule, PharosModule, NotificationModule, ControlModule, EkipModule, ImzaModule],
    controllers: [
        DenetimBelgeleriController,
        RaporlarController,
        PanelController,
        AuditController,
        WorkpaperController,
        QualityController,
        IndependenceController,
        SamplingController,
        PlanController,
        BulguAdayiController,
        ProgramController,
        WorkpaperTemplateController,
        EthicsController,
        CommunicationController,
        KvkkController,
        FollowUpController,
        ConciliationNewController,
        EvidenceController,
        CompanyDocumentController,
    ],
    providers: [
        AuditService,
        WorkpaperService,
        QualityService,
        IndependenceService,
        SamplingService,
        KuralEvreniService,
        PlanService,
        BulguAdayiService,
        ProgramService,
        RaporlarService,
        PanelService,
        DenetimBelgeleriService,
        WorkpaperTemplateService,
        EthicsService,
        CronService,
        DataRetentionService,
        EscalationService,
        FindingService,
        FindingWorkflowService,
        AuditTeamService,
        BagimsizlikService,
        AuditWorkflowService,
        AuditTrashService,
        AuditRiskService,
        CommunicationService,
        KvkkService,
        FollowUpService,
        ConciliationService,
        EvidenceService,
        CompanyDocumentService,
    ],
    exports: [IndependenceService, AuditService, FindingService, AuditTrashService, AuditRiskService, EvidenceService, CompanyDocumentService, PanelService],
})
export class AuditModule { }
