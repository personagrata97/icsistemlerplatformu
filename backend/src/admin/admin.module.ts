import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CommonModule } from '../common/common.module';
import { KullaniciController, RolController, YetkiTalebiController } from './admin.controller';
import { KullaniciService } from './kullanici.service';
import { RolService } from './rol.service';
import { YetkiTalebiService } from './yetki-talebi.service';

@Module({
    imports: [CommonModule, AuthModule],
    controllers: [KullaniciController, RolController, YetkiTalebiController],
    providers: [KullaniciService, RolService, YetkiTalebiService],
})
export class AdminModule { }
