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
import { TakvimController } from './takvim/takvim.controller';
import { TakvimService } from './takvim/takvim.service';

@Global()
@Module({
    controllers: [LogsController, SecureFileController, GovernanceController, JobProgressController, TakvimController],
    providers: [
        PrismaService,
        AuditLogService,
        GovernanceConfigService,
        JobProgressService,
        TakvimService,
        {
            provide: APP_INTERCEPTOR,
            useClass: AccessLogInterceptor,
        },
    ],
    exports: [PrismaService, AuditLogService, GovernanceConfigService, JobProgressService],
})
export class CommonModule { }
