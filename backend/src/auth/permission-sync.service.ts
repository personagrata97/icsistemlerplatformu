import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { yetkileriEsitle } from './permission-sync';

/** Uygulama açılırken yetki ve rolleri katalogla eşitler. Eşitleme başarısızsa uygulama açılmaz. */
@Injectable()
export class PermissionSyncService implements OnModuleInit {
    private readonly logger = new Logger(PermissionSyncService.name);

    constructor(private prisma: PrismaService, private auditLogService: AuditLogService) { }

    async onModuleInit() {
        const s = await yetkileriEsitle(this.prisma);
        if (!s.eklenenYetki && !s.kaldirilanYetki.length && !s.eklenenRol.length && !s.tasinanRol.length) return;

        const ozet = [
            s.eklenenYetki && `${s.eklenenYetki} yetki eklendi`,
            s.kaldirilanYetki.length && `${s.kaldirilanYetki.length} eski yetki kaldırıldı`,
            s.eklenenRol.length && `${s.eklenenRol.length} hazır rol eklendi`,
            s.tasinanRol.length && `${s.tasinanRol.length} eski rolün ${s.tasinanKullanici} ataması yeni rollere taşındı`,
        ].filter(Boolean).join(', ');
        this.logger.log(`Yetki kataloğu eşitlendi: ${ozet}`);
        await this.auditLogService.createLog({ user: 'Sistem', action: 'YETKI_KATALOGU_ESITLENDI', details: `Yetki kataloğu eşitlendi: ${ozet}.`, targetType: 'Role', changeData: s });
    }
}
