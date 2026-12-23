import { Module, Global } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaService } from './prisma.service';
import { SecureFileController } from './secure-file.controller';
import { AccessLogInterceptor } from './interceptors/access-log.interceptor';
import { AuditLogService } from './logs/audit-log.service';
import { LogsController } from './logs/logs.controller';
import { GovernanceConfigService } from './governance-config.service';
import { GovernanceController } from './governance.controller';
import { JobProgressService } from './job-progress.service';
import { JobProgressController } from './job-progress.controller';

@Global()
@Module({
    controllers: [LogsController, SecureFileController, GovernanceController, JobProgressController],
    providers: [
        PrismaService,
        AuditLogService,
        GovernanceConfigService,
        JobProgressService,
        {
            provide: APP_INTERCEPTOR,
            useClass: AccessLogInterceptor,
        },
    ],
    exports: [PrismaService, AuditLogService, GovernanceConfigService, JobProgressService],
})
export class CommonModule { }
