import { Module } from '@nestjs/common';
import { EpostaController } from './eposta.controller';
import { EpostaService } from './eposta.service';
import { GelenEpostaService } from './gelen.service';
import { GondericiService } from './gonderici.service';

@Module({ controllers: [EpostaController], providers: [EpostaService, GondericiService, GelenEpostaService] })
export class EpostaModule { }
