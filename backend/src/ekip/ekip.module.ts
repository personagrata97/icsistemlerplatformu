import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DenetimEkibiController, KontrolEkibiController, RiskEkibiController } from './ekip.controller';
import { EkipService } from './ekip.service';
import { EforController } from './efor.controller';
import { EforService } from './efor.service';
import { IzinController } from './izin.controller';
import { IzinService } from './izin.service';
import { OzlukController } from './ozluk.controller';
import { OzlukService } from './ozluk.service';

@Module({ imports: [AuthModule], controllers: [RiskEkibiController, DenetimEkibiController, KontrolEkibiController, IzinController, EforController, OzlukController], providers: [EkipService, IzinService, EforService, OzlukService], exports: [EkipService] })
export class EkipModule { }
