import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { DocumentsController } from './documents.controller';
import { DayanakService } from './dayanak.service';
import { DocumentsService } from './documents.service';
import { PrismaService } from '../common/prisma.service';
import { AuditModule } from '../audit/audit.module';

@Module({
    imports: [
        MulterModule.register({
            storage: memoryStorage(),
        }),
        AuditModule,
    ],
    controllers: [DocumentsController],
    providers: [DocumentsService, DayanakService],
    exports: [DocumentsService],
})
export class DocumentsModule { }
