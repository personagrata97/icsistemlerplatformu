// DOMMatrix polyfill for dependencies that expect it (like @napi-rs/canvas used by pdf-parse)
if (typeof (global as any).DOMMatrix === 'undefined') {
    (global as any).DOMMatrix = class DOMMatrix {
        constructor() { }
        static fromMatrix() { return new DOMMatrix(); }
        static fromFloat32Array() { return new DOMMatrix(); }
        static fromFloat64Array() { return new DOMMatrix(); }
    };
}

import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AuditLogService } from './common/logs/audit-log.service';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { anahtarlariDogrula } from './common/secret-keys';
import { dogrulamaHatasi } from './common/alanlar';
import helmet from 'helmet';
import { join } from 'path';

async function bootstrap() {
    anahtarlariDogrula();

    // --- NESTJS APP INITIALIZATION ---
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        bodyParser: false, // Varsayılan limitleri devre dışı bırakıyoruz ki aşağıdakiler geçerli olsun
    });

    // Kullanıcının gerçek IP adresi, önündeki güvenilir sunucunun ilettiği X-Forwarded-For başlığından okunur.
    // Varsayılan yalnızca aynı makinedir; arayüz ya da ters vekil başka makinedeyse TRUST_PROXY'ye adresi yazılır.
    app.set('trust proxy', process.env.TRUST_PROXY?.split(',').map(a => a.trim()).filter(Boolean) || 'loopback');

    // --- BODY PARSER LIMITS ---
    // Örneklem ve dosya yüklemeleri için makul DoS korumalı limit (50MB)
    const { json } = await import('express');
    app.use(json({ limit: '50mb' }));

    // --- GÜVENLİK BAŞLIKLARI ---
    // Arka uç sayfa üretmez; sayfaların içerik güvenliği ilkesi arayüzde (next.config.js) tanımlıdır.
    app.use(helmet({
        contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    }));

    // --- GLOBAL PIPES, FILTERS & INTERCEPTORS ---
    app.useGlobalPipes(new ValidationPipe({
        whitelist: true,
        transform: true,
        exceptionFactory: dogrulamaHatasi,
    }));
    app.useGlobalFilters(new HttpExceptionFilter(app.get(AuditLogService)));
    app.useGlobalInterceptors(new TransformInterceptor());

    // --- API VERSIONING ---
    app.setGlobalPrefix('api/v1');

    // Port
    const port = process.env.PORT || 3001;
    await app.listen(port, '0.0.0.0');

    const logger = new Logger('Bootstrap');
    logger.log(`İç Sistemler Platformu çalışıyor: http://localhost:${port}`);
}

bootstrap();
