import { EkipModule } from '../ekip/ekip.module';
import { Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { PrismaService } from '../common/prisma.service';
import { KagitController, SablonController } from './kagit/kagit.controller';
import { KagitService } from './kagit/kagit.service';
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
import { SablonService } from './kagit/sablon.service';

import { EthicsController } from './ethics.controller';
import { EthicsService } from './ethics.service';
import { EtikIncelemeService } from './etik-inceleme.service';
import { FindingService } from './finding.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { AuditTeamService } from './audit-team.service';
import { BagimsizlikService } from './bagimsizlik.service';
import { AuditWorkflowService } from './audit-workflow.service';
import { AuditTrashService } from './audit-trash.service';
import { EvrenController } from './evren/evren.controller';
import { EvrenService } from './evren/evren.service';
import { BulguTakibiService } from './bulgu-takibi.service';
import { DataRetentionService } from './data-retention.service';
import { CommunicationController } from './communication.controller';
import { CommunicationService } from './communication.service';
import { DenetimEpostasiController, BelgeTalebiController, DenetimKlasoruController } from './yazisma/yazisma.controller';
import { BelgeTalebiService } from './yazisma/belge-talebi.service';
import { KanitAktarimiService } from './yazisma/kanit-aktarimi.service';
import { DenetimEpostasiService } from './yazisma/denetim-epostasi.service';
import { DenetimKlasoruService } from './yazisma/denetim-klasoru.service';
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
    imports: [NotificationModule, ControlModule, EkipModule, ImzaModule],
    controllers: [
        DenetimBelgeleriController,
        RaporlarController,
        PanelController,
        EvrenController,
        AuditController,
        KagitController,
        QualityController,
        IndependenceController,
        SamplingController,
        PlanController,
        BulguAdayiController,
        ProgramController,
        SablonController,
        EthicsController,
        CommunicationController,
        DenetimEpostasiController,
        DenetimKlasoruController,
        BelgeTalebiController,
        KvkkController,
        FollowUpController,
        ConciliationNewController,
        EvidenceController,
        CompanyDocumentController,
    ],
    providers: [
        AuditService,
        KagitService,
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
        SablonService,
        EthicsService,
        EtikIncelemeService,
        BulguTakibiService,
        DataRetentionService,
        FindingService,
        FindingWorkflowService,
        AuditTeamService,
        BagimsizlikService,
        AuditWorkflowService,
        AuditTrashService,
        EvrenService,
        CommunicationService,
        DenetimEpostasiService,
        DenetimKlasoruService,
        KanitAktarimiService,
        BelgeTalebiService,
        KvkkService,
        FollowUpService,
        ConciliationService,
        EvidenceService,
        CompanyDocumentService,
    ],
    exports: [BelgeTalebiService, DenetimBelgeleriService, FindingWorkflowService, IndependenceService, AuditService, FindingService, AuditTrashService, EvidenceService, CompanyDocumentService, PanelService, AuditTeamService, EtikIncelemeService],
})
export class AuditModule { }
