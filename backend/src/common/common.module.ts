import { Module, Global } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AkisController } from './akis-ayari/akis.controller';
import { EkOnayService } from './akis-ayari/ek-onay.service';
import { IsAkisiService } from './akis-ayari/is-akisi.service';
import { PrismaService } from './prisma.service';
import { SecureFileController } from './secure-file.controller';
import { AccessLogInterceptor } from './interceptors/access-log.interceptor';
import { LogCheckService } from './logs/log-check.service';
import { AuditLogService } from './logs/audit-log.service';
import { LogsController } from './logs/logs.controller';
import { GovernanceConfigService } from './governance-config.service';
import { GovernanceController } from './governance.controller';
import { JobProgressService } from './job-progress.service';
import { JobProgressController } from './job-progress.controller';
import { KanitController } from './kanit/kanit.controller';
import { KanitService } from './kanit/kanit.service';
import { ListeController } from './listeler/liste.controller';
import { ListeService } from './listeler/liste.service';
import { NumaraController } from './numara/numara.controller';
import { NumaraService } from './numara/numara.service';
import { KurumController } from './kurum/kurum.controller';
import { TakvimController } from './takvim/takvim.controller';
import { TakvimService } from './takvim/takvim.service';

@Global()
@Module({
    controllers: [LogsController, SecureFileController, GovernanceController, KurumController, JobProgressController, KanitController, TakvimController, NumaraController, ListeController, AkisController],
    providers: [
        PrismaService,
        AuditLogService,
        LogCheckService,
        GovernanceConfigService,
        JobProgressService,
        KanitService,
        TakvimService,
        NumaraService,
        ListeService,
        EkOnayService,
        IsAkisiService,
        {
            provide: APP_INTERCEPTOR,
            useClass: AccessLogInterceptor,
        },
    ],
    exports: [PrismaService, AuditLogService, GovernanceConfigService, JobProgressService, KanitService, NumaraService],
})
export class CommonModule { }
