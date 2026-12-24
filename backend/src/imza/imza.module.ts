import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ImzaController } from './imza.controller';
import { ImzaService } from './imza.service';

@Module({ imports: [AuthModule], controllers: [ImzaController], providers: [ImzaService], exports: [ImzaService] })
export class ImzaModule { }
