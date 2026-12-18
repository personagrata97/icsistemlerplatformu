import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { Reflector } from '@nestjs/core';

/**
 * IIA Standart 1100 — Bağımsızlık ve Objektiflik Hard-Blocker.
 * 
 * Bu guard, denetim modülü (AUDIT) endpoint'lerine erişim isteyen kullanıcıların
 * o yıla ait bağımsızlık beyanı (IndependenceDeclaration) olup olmadığını kontrol eder.
 * Beyanı olmayan veya "Sorun Var" statüsündeki kullanıcılar denetim verilerine erişemez.
 * 
 * BDDK Bilgi Sistemleri Tebliği Madde 14: Görevler Ayrılığı kapsamında da
 * çıkar çatışması bulunan personelin ilgili denetime erişimini engeller.
 */
@Injectable()
export class IndependenceGuard implements CanActivate {
    private readonly logger = new Logger(IndependenceGuard.name);

    constructor(
        private prisma: PrismaService,
        private reflector: Reflector
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        // Public route'ları atla
        const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (isPublic) return true;

        const request = context.switchToHttp().getRequest();
        const user = request.user;

        // Kullanıcı yoksa (JWT guard zaten yakalamış olmalı)
        if (!user) return true;

        // Admin kullanıcılar için bağımsızlık kontrolü atlanabilir (Denetim Komitesi üyeleri vb.)
        const roleCodes = (user.roles || []).map((r: any) => typeof r === 'string' ? r : r.code || r.role?.code);
        if (roleCodes.includes('ADMIN') || roleCodes.includes('SUPER_ADMIN') || roleCodes.includes('SYSTEM_ADMIN') || roleCodes.includes('AUDIT_COMMITTEE')) {
            return true;
        }

        // Tüm denetçi / müfettiş / gözetim rollerini kontrol et
        const AUDITOR_ROLES = [
            'AUDITOR', 'AUDIT_MANAGER', 'AUDIT_ADMIN', 'AUDIT_SUPERVISOR',
            'AUDIT_LEAD', 'AUDIT_INSPECTOR', 'INSPECTOR', 'SENIOR_AUDITOR',
            'JUNIOR_AUDITOR', 'ASSISTANT_AUDITOR', 'AUDIT_EXPERT',
            'MUFETTIS', 'GOZETIM_SORUMLUSU',
        ];
        const isAuditor = roleCodes.some((rc: string) => AUDITOR_ROLES.includes(rc));
        if (!isAuditor) {
            // Denetçi olmayan kullanıcılar (birim kullanıcıları vb.) bu guard'dan muaf
            return true;
        }

        // Bu yılın onaylı bağımsızlık beyanını kontrol et
        const currentYear = new Date().getFullYear();
        const userId = user.userId || user.id;

        const approvedDeclaration = await this.prisma.independenceDeclaration.findFirst({
            where: {
                userId,
                year: currentYear,
                status: 'Onaylandı',
            }
        });

        // "Sorun Var" / "İnceleme Bekliyor" / "Reddedildi" statüsünde beyan var mı kontrol et
        const problemDeclaration = await this.prisma.independenceDeclaration.findFirst({
            where: {
                userId,
                year: currentYear,
                status: { in: ['Sorun Var', 'İnceleme Bekliyor', 'Reddedildi'] },
            }
        });

        if (!approvedDeclaration && !problemDeclaration) {
            this.logger.warn(
                `[BAĞIMSIZLIK ENGELİ] Kullanıcı ${user.displayName || user.username} (${userId}) ` +
                `${currentYear} yılı onaylı bağımsızlık beyanı olmadan denetim verilerine erişmeye çalıştı.`
            );
            throw new ForbiddenException(
                `${currentYear} yılına ait onaylanmış bağımsızlık beyanınız bulunmamaktadır. ` +
                `Denetim verilerine erişebilmek için önce Bağımsızlık Beyanı modülünden beyanınızı tamamlayıp onaylatınız. ` +
                `(IIA Standart 1100 — Denetçi Bağımsızlığı ve Tarafsızlık İlkesi)`
            );
        }

        const effectiveDeclaration = approvedDeclaration || problemDeclaration!;

        // Denetim-bazlı çıkar çatışması kontrolü (URL'de auditId veya id varsa)
        const auditId = request.params?.auditId || request.params?.id;
        if (auditId && (effectiveDeclaration.hasConflict || problemDeclaration)) {
            const auditConflict = await this.prisma.independenceDeclaration.findFirst({
                where: {
                    userId,
                    auditId,
                    OR: [
                        { hasConflict: true, status: { not: 'Onaylandı' } },
                        { status: { in: ['Sorun Var', 'İnceleme Bekliyor', 'Reddedildi'] } },
                    ],
                }
            });

            if (auditConflict) {
                throw new ForbiddenException(
                    `Bu denetime (${auditId}) yönelik çıkar çatışması beyanınız bulunmaktadır. ` +
                    `Bağımsızlık ilkesi gereği bu denetim verilerine erişiminiz engellenmiştir. ` +
                    `(Çıkar Çatışması ve Bağımsızlık Kısıtı)`
                );
            }
        }

        if (problemDeclaration && !approvedDeclaration) {
            this.logger.warn(
                `[ÇIKAR ÇATIŞMASI ENGELİ] Kullanıcı ${user.displayName || user.username} (${userId}) 'Sorun Var' statülü beyanla erişmeye çalıştı.`
            );
            throw new ForbiddenException(
                `Bağımsızlık beyanınız 'Sorun Var' statüsündedir. Yönetici incelemesi ve onayı tamamlanmadan denetim verilerine erişemezsiniz.`
            );
        }

        return true;
    }
}
