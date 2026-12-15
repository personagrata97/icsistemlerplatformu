import { Module, Global } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaService } from './prisma.service';
import { SecureFileController } from './secure-file.controller';
import { AuditAccessLogInterceptor } from './interceptors/audit-access-log.interceptor';
import { GovernanceConfigService } from './governance-config.service';
import { GovernanceController } from './governance.controller';

@Global()
@Module({
    controllers: [SecureFileController, GovernanceController],
    providers: [
        PrismaService,
        GovernanceConfigService,
        {
            provide: APP_INTERCEPTOR,
            useClass: AuditAccessLogInterceptor,
        },
    ],
    exports: [PrismaService, GovernanceConfigService],
})
export class CommonModule { }
