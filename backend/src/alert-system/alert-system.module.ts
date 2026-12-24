import { Module } from '@nestjs/common';
import { AlertController } from './alert.controller';
import { AlertService } from './alert.service';

@Module({ providers: [AlertService], controllers: [AlertController], exports: [AlertService] })
export class AlertSystemModule { }
