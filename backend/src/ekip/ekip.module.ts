import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DenetimEkibiController, KontrolEkibiController, RiskEkibiController } from './ekip.controller';
import { EkipService } from './ekip.service';

@Module({ imports: [AuthModule], controllers: [RiskEkibiController, DenetimEkibiController, KontrolEkibiController], providers: [EkipService], exports: [EkipService] })
export class EkipModule { }
