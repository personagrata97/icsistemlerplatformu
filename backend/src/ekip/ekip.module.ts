import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DenetimEkibiController, KontrolEkibiController, RiskEkibiController } from './ekip.controller';
import { EkipService } from './ekip.service';
import { IzinController } from './izin.controller';
import { IzinService } from './izin.service';

@Module({ imports: [AuthModule], controllers: [RiskEkibiController, DenetimEkibiController, KontrolEkibiController, IzinController], providers: [EkipService, IzinService], exports: [EkipService] })
export class EkipModule { }
