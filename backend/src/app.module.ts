import { randomUUID } from 'crypto';
import { cihazAdi } from './common/istemci';
import { KontrolBelgeleriModule } from './control/kontrol-belgeleri';
import { Module, MiddlewareConsumer, RequestMethod, Logger } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, APP_GUARD } from '@nestjs/core';
import { LogBatchInterceptor } from './common/interceptors/log-batch.interceptor';
import { DataMaskingInterceptor } from './common/data-masking.interceptor';
import { SessionGuard } from './auth/guards/session.guard';
import { PermissionsGuard } from './auth/guards/permissions.guard';
import { ThrottlerModule } from '@nestjs/throttler';
import { ISTEK_SINIRLARI, RateLimitGuard } from './common/guards/rate-limit.guard';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PrismaService } from './common/prisma.service'; // Keeping original import
import { CommonModule } from './common/common.module';
import { RiskEngineModule } from './risk-engine/risk-engine.module';
import { AlertSystemModule } from './alert-system/alert-system.module';
import { DevirModule } from './devir/devir.module';
import { EkipModule } from './ekip/ekip.module';
import { AuditModule } from './audit/audit.module';
import { ControlModule } from './control/control.module';
import { SanctionModule } from './sanction/sanction.module';
import { AuthModule } from './auth/auth.module';
import { DocumentsModule } from './documents/documents.module';
import { AdminModule } from './admin/admin.module';
import { ScheduleModule } from '@nestjs/schedule';
import { EpostaModule } from './eposta/eposta.module';
import { OrganizationModule } from './organization/organization.module';
import { ProfileModule } from './profile/profile.module';
import { NotificationModule } from './common/notification/notification.module';
import { RiskKabuluModule } from './risk-kabulu/risk-kabulu.module';
import { UnitPortalModule } from './unit-portal/unit-portal.module';
import { baglamla } from './common/request-context';
import { HealthController } from './health.controller';

@Module({
    imports: [
        CommonModule,
        NotificationModule,
        ScheduleModule.forRoot(),
        EventEmitterModule.forRoot(),
        ConfigModule.forRoot({
            isGlobal: true,
        }),
        ThrottlerModule.forRoot(ISTEK_SINIRLARI),
        RiskEngineModule,
        AlertSystemModule,
        EkipModule,
        AuditModule,
        DevirModule,
        ControlModule,
        SanctionModule,
        AuthModule,
        DocumentsModule,
        KontrolBelgeleriModule,
        AdminModule,
        EpostaModule,
        OrganizationModule,
        ProfileModule,
        UnitPortalModule,
        RiskKabuluModule,
    ],
    controllers: [HealthController],
    providers: [
        {
            provide: APP_GUARD,
            useClass: RateLimitGuard,
        },
        {
            provide: APP_INTERCEPTOR,
            useClass: LogBatchInterceptor,
        },
        {
            provide: APP_INTERCEPTOR,
            useClass: DataMaskingInterceptor,
        },
        {
            provide: APP_GUARD,
            useClass: SessionGuard,
        },
        {
            provide: APP_GUARD,
            useClass: PermissionsGuard,
        },
    ],
    exports: [],
})
export class AppModule {
    private readonly logger = new Logger('HTTP');

    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply((req, res, next) => {
                // Takip kodu ve adresteki sorgu değerleri günlüğe yazılmaz.
                const yol = req.originalUrl.split('?')[0].replace(/(\/ethics\/query\/)[^/]+/, '$1***');
                this.logger.log(`${req.method} ${yol}`);
                baglamla({ ip: req.ip, istekId: randomUUID(), cihaz: cihazAdi(req.headers['user-agent']) }, next);
            })
            .forRoutes({ path: '*', method: RequestMethod.ALL });
    }
}
