import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EgitimService } from './egitim.service';
import { EkipController } from './ekip.controller';
import { EkipService } from './ekip.service';
import { EforController } from './efor.controller';
import { EforService } from './efor.service';
import { IzinController } from './izin.controller';
import { IzinService } from './izin.service';
import { OzgecmisService } from './ozgecmis.service';
import { OzlukController } from './ozluk.controller';
import { OzlukService } from './ozluk.service';

@Module({ imports: [AuthModule], controllers: [EkipController, IzinController, EforController, OzlukController], providers: [EkipService, IzinService, EforService, OzlukService, EgitimService, OzgecmisService], exports: [EkipService] })
export class EkipModule { }
