import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../common/prisma.service';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { BEYAN_ARANMAZ_KEY } from '../decorators/independence-exempt.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { rolKodlari } from '../unit-role';

/** Denetim dosyalarında çalışan roller; yıllık beyan bunlardan aranır. */
export const SAHA_ROLLERI = [
    'AUDITOR', 'AUDIT_SUPERVISOR', 'AUDIT_LEAD', 'AUDIT_INSPECTOR', 'INSPECTOR', 'SENIOR_AUDITOR',
    'JUNIOR_AUDITOR', 'ASSISTANT_AUDITOR', 'AUDIT_EXPERT', 'MUFETTIS', 'GOZETIM_SORUMLUSU',
];
/** Yöneticiler beyanları inceler. Yıllık beyan aranmaz, ama çatışma bildirdikleri denetime onlar da erişemez. */
const YONETICI_ROLLERI = ['AUDIT_MANAGER', 'AUDIT_ADMIN'];

/** Yönetici kararı bekleyen ya da engel konmuş beyan */
export const ENGELLI_BEYAN_DURUMLARI = ['Sorun Var', 'İnceleme Bekliyor', 'Reddedildi'];

export function yillikBeyanGerekliMi(user: any): boolean {
    if (!getActiveGovernanceConfig().workflow.requireIndependenceDeclaration) return false;
    const roller = rolKodlari(user);
    return roller.some(r => SAHA_ROLLERI.includes(r)) && !roller.some(r => YONETICI_ROLLERI.includes(r));
}

/**
 * Müfettişin yıllık bağımsızlık beyanı yürürlükte değilse denetim verisine,
 * çıkar çatışması bildirdiği denetimin verisine ise hiçbir durumda erişememesini sağlar.
 */
@Injectable()
export class IndependenceGuard implements CanActivate {
    private readonly logger = new Logger(IndependenceGuard.name);

    constructor(private prisma: PrismaService, private reflector: Reflector) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const hedefler = [context.getHandler(), context.getClass()];
        if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, hedefler)) return true;

        const request = context.switchToHttp().getRequest();
        const user = request.user;
        if (!user) return true;

        const roller = rolKodlari(user);
        if (!roller.some(r => SAHA_ROLLERI.includes(r) || YONETICI_ROLLERI.includes(r))) return true;

        const userId = user.userId || user.id;
        await this.denetimEngeliniKontrolEt(request, userId);

        if (this.reflector.getAllAndOverride<boolean>(BEYAN_ARANMAZ_KEY, hedefler) || !yillikBeyanGerekliMi(user)) return true;

        const yil = new Date().getFullYear();
        const beyan = await this.prisma.independenceDeclaration.findFirst({
            where: { userId, year: yil, auditId: null },
            select: { status: true },
        });
        if (beyan?.status === 'Onaylandı') return true;

        this.logger.warn(`Yıllık beyanı yürürlükte olmayan kullanıcı denetim verisine erişemedi: ${user.username || userId}`);
        if (!beyan) throw new ForbiddenException(`${yil} yılı bağımsızlık beyanınızı henüz vermediniz. Çalışma Alanım sayfasından beyanınızı verdikten sonra devam edebilirsiniz.`);
        if (beyan.status === 'Sorun Var' || beyan.status === 'Reddedildi') {
            throw new ForbiddenException(`${yil} yılı bağımsızlık beyanınız hakkında yönetici kısıt kararı verdi. Kısıt kalkmadan denetim verilerine erişemezsiniz.`);
        }
        throw new ForbiddenException(`${yil} yılı bağımsızlık beyanınız yönetici incelemesinde. İnceleme tamamlanınca denetim verilerine erişebilirsiniz.`);
    }

    private async denetimEngeliniKontrolEt(request: any, userId: string): Promise<void> {
        const engeller = await this.prisma.independenceDeclaration.findMany({
            where: { userId, auditId: { not: null }, status: { in: ENGELLI_BEYAN_DURUMLARI } },
            select: { auditId: true },
        });
        if (engeller.length === 0) return;

        const engelliDenetimler = new Set(engeller.map(e => e.auditId));
        const { params = {}, query = {}, body } = request;
        const adaylar = [params.auditId, params.id, query.auditId, body?.auditId].filter(d => typeof d === 'string');
        const bulguId = params.findingId || params.id;
        if (typeof bulguId === 'string') {
            const bulgu = await this.prisma.finding.findUnique({ where: { id: bulguId }, select: { auditId: true } });
            if (bulgu) adaylar.push(bulgu.auditId);
        }
        if (adaylar.some(id => engelliDenetimler.has(id))) {
            throw new ForbiddenException('Bu denetim için çıkar çatışması bildirdiniz. Yönetici kararı olumlu sonuçlanmadan denetimin verilerine erişemezsiniz.');
        }
    }
}
