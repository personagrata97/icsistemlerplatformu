import { Module, Global } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaService } from './prisma.service';
import { SecureFileController } from './secure-file.controller';
import { AuditAccessLogInterceptor } from './interceptors/audit-access-log.interceptor';
import { GovernanceConfigService } from './governance-config.service';
import { GovernanceController } from './governance.controller';
import { JobProgressService } from './job-progress.service';
import { JobProgressController } from './job-progress.controller';

@Global()
@Module({
    controllers: [SecureFileController, GovernanceController, JobProgressController],
    providers: [
        PrismaService,
        GovernanceConfigService,
        JobProgressService,
        {
            provide: APP_INTERCEPTOR,
            useClass: AuditAccessLogInterceptor,
        },
    ],
    exports: [PrismaService, GovernanceConfigService, JobProgressService],
})
export class CommonModule { }
