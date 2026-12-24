import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ImzaModule } from '../imza/imza.module';
import { IslerimService } from './islerim.service';
import { KutlamaService } from './kutlama.service';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';

@Module({ imports: [AuditModule, ImzaModule], controllers: [ProfileController], providers: [ProfileService, KutlamaService, IslerimService] })
export class ProfileModule { }
