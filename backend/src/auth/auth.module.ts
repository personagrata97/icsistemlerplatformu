import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { HesapService } from './hesap.service';
import { LdapService } from './ldap.service';
import { PermissionSyncService } from './permission-sync.service';
import { SessionService } from './session.service';

@Module({
    controllers: [AuthController],
    providers: [AuthService, SessionService, LdapService, PermissionSyncService, HesapService],
    exports: [AuthService, HesapService, SessionService, LdapService],
})
export class AuthModule { }
