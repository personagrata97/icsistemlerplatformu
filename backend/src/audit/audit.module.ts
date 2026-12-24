import { EkipModule } from '../ekip/ekip.module';
import { Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { PrismaService } from '../common/prisma.service';
import { TimesheetController } from './timesheet.controller';
import { TimesheetService } from './timesheet.service';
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
import { ReportGeneratorService } from './report-generator.service';
import { PdfReportService } from './pdf-report.service';
import { WordReportService } from './word-report.service';
import { WorkpaperTemplateService } from './workpaper-template.service';
import { WorkpaperTemplateController } from './workpaper-template.controller';

import { EthicsController } from './ethics.controller';
import { EthicsService } from './ethics.service';
import { EmailModule } from '../email/email.module';
import { PharosModule } from '../pharos/pharos.module';
import { FindingService } from './finding.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { AuditTeamService } from './audit-team.service';
import { AuditWorkflowService } from './audit-workflow.service';
import { AuditTrashService } from './audit-trash.service';
import { AuditRiskService } from './audit-risk.service';
import { AuditStaffService } from './audit-staff.service';
import { CronService } from './cron.service';
import { DataRetentionService } from './data-retention.service';
import { EscalationService } from './escalation.service';
import { CommunicationController } from './communication.controller';
import { CommunicationService } from './communication.service';
import { NotificationModule } from '../common/notification/notification.module';
import { KvkkController } from './kvkk.controller';
import { KvkkService } from './kvkk.service';
import { BilgiNotuService } from './bilgi-notu.service';
import { BilgiNotuController } from './bilgi-notu.controller';
import { PartialReportService } from './partial-report.service';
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
    imports: [EmailModule, PharosModule, NotificationModule, ControlModule, EkipModule],
    controllers: [
        AuditController,
        TimesheetController,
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
        BilgiNotuController,
        FollowUpController,
        ConciliationNewController,
        EvidenceController,
        CompanyDocumentController,
    ],
    providers: [
        AuditService,
        TimesheetService,
        WorkpaperService,
        QualityService,
        IndependenceService,
        SamplingService,
        KuralEvreniService,
        PlanService,
        BulguAdayiService,
        ProgramService,
        ReportGeneratorService,
        PdfReportService,
        WordReportService,
        WorkpaperTemplateService,
        EthicsService,
        CronService,
        DataRetentionService,
        EscalationService,
        FindingService,
        FindingWorkflowService,
        AuditTeamService,
        AuditWorkflowService,
        AuditTrashService,
        AuditRiskService,
        CommunicationService,
        AuditStaffService,
        KvkkService,
        BilgiNotuService,
        PartialReportService,
        FollowUpService,
        ConciliationService,
        EvidenceService,
        CompanyDocumentService,
    ],
    exports: [IndependenceService, AuditService, FindingService, AuditTrashService, AuditRiskService, PdfReportService, WordReportService, PartialReportService, EvidenceService, CompanyDocumentService],
})
export class AuditModule { }
