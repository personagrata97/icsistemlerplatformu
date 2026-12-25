import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { DevirController } from './devir.controller';
import { DevirService } from './devir.service';

@Module({ imports: [AuditModule], controllers: [DevirController], providers: [DevirService] })
export class DevirModule { }
