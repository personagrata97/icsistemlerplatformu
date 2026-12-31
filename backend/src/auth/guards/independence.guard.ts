import { buYil } from '../../common/tarih';
import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../common/prisma.service';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { BEYAN_ARANMAZ_KEY } from '../decorators/independence-exempt.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { yalnizBirimMi, yetkiliMi } from '../permission.util';
import { gorulebilirBulgu, gorulebilirDenetim } from '../../audit/audit-access.util';
import { BEYAN, KAPATAN_BEYAN } from '../../audit/beyan';

/** Yıllık beyanı müdür dahil denetim kayıtlarında çalışan herkes verir. Müdürün beyanını, beyan inceleme yetkisi olan başka bir kişi inceler. */
export function yillikBeyanGerekliMi(user: any): boolean {
    if (!getActiveGovernanceConfig().workflow.requireIndependenceDeclaration) return false;
    return yetkiliMi(user, 'AUDIT:EDIT');
}

/**
 * Yıllık bağımsızlık beyanını vermeyen kişi denetim kayıtlarına erişemez. Çıkar çatışması bildiren kişi,
 * yönetici karar verene kadar yalnızca o denetimin ya da birimin kayıtlarına erişemez.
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

        const userId = user.userId || user.id;
        const denetimci = yetkiliMi(user, 'AUDIT:EDIT', 'AUDIT:INDEPENDENCE_REVIEW');
        if (denetimci) await this.denetimEngeliniKontrolEt(request, userId);
        await this.gorunurlukKontrolu(request, user);
        if (!denetimci) return true;

        if (this.reflector.getAllAndOverride<boolean>(BEYAN_ARANMAZ_KEY, hedefler) || !yillikBeyanGerekliMi(user)) return true;

        const yil = buYil();
        const beyan = await this.prisma.independenceDeclaration.findFirst({
            where: { userId, year: yil, auditId: null, status: { not: BEYAN.YENILENDI } }, orderBy: { created_at: 'desc' },
            select: { status: true, birimler: true },
        });
        // Birimi yazılı çatışma yalnızca o birimin kayıtlarını kapatır, görünürlük koşulu bunu uygular.
        if (beyan && (beyan.status === BEYAN.GECERLI || (KAPATAN_BEYAN.includes(beyan.status) && beyan.birimler))) return true;

        this.logger.warn(`Yıllık beyanı yürürlükte olmayan kullanıcı denetim verisine erişemedi: ${user.username || userId}`);
        if (!beyan) throw new ForbiddenException(`${yil} yılı bağımsızlık beyanınızı henüz vermediniz. Çalışma Alanım sayfasından beyanınızı verip devam edin.`);
        if (beyan.status === BEYAN.GOREV_ALAMAZ) {
            throw new ForbiddenException(`${yil} yılı bağımsızlık beyanınız incelendi, denetimlerde görev alamayacağınıza karar verildi. Denetim kayıtlarını göremezsiniz.`);
        }
        throw new ForbiddenException(`${yil} yılı bağımsızlık beyanınız inceleniyor. İnceleme bitince denetim kayıtlarını görebilirsiniz.`);
    }

    /**
     * Adreste ya da gövdede numarası geçen denetim, bulgu ve çalışma kâğıdı kullanıcının göremediği bir kayda aitse istek burada durur.
     * Kaydın varlığı ele verilmesin diye yetki hatası değil "bulunamadı" döner.
     */
    private async gorunurlukKontrolu(request: any, user: any): Promise<void> {
        // Birim ve denetim yetkisi olmayan kullanıcıların açabildiği uçlar kendi kapsamını uygular.
        if (!yetkiliMi(user, 'AUDIT:VIEW') || yalnizBirimMi(user)) return;
        const { params = {}, query = {}, body } = request;
        const kimlikler = [params.auditId, params.id, params.findingId, query.auditId, query.findingId, body?.auditId, body?.findingId].filter((d): d is string => typeof d === 'string' && !!d);
        if (!kimlikler.length) return;
        const id = { in: [...new Set(kimlikler)] };
        const [bulgular, kagitlar] = await Promise.all([
            this.prisma.finding.findMany({ where: { id }, select: { id: true } }),
            this.prisma.auditWorkpaper.findMany({ where: { id }, select: { auditId: true } }),
        ]);
        const denetimler = await this.prisma.audit.findMany({ where: { id: { in: [...id.in, ...kagitlar.map(k => k.auditId)] } }, select: { id: true } });
        const [gorulenDenetim, gorulenBulgu] = await Promise.all([
            denetimler.length ? this.prisma.audit.count({ where: { AND: [{ id: { in: denetimler.map(d => d.id) } }, gorulebilirDenetim(user)] } }) : 0,
            bulgular.length ? this.prisma.finding.count({ where: { AND: [{ id: { in: bulgular.map(b => b.id) } }, gorulebilirBulgu(user)] } }) : 0,
        ]);
        if (gorulenDenetim < denetimler.length || gorulenBulgu < bulgular.length) throw new NotFoundException('Kayıt bulunamadı.');
    }

    private async denetimEngeliniKontrolEt(request: any, userId: string): Promise<void> {
        const engeller = await this.prisma.independenceDeclaration.findMany({
            where: { userId, auditId: { not: null }, status: { in: KAPATAN_BEYAN } },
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
            throw new ForbiddenException('Bu denetim için çıkar çatışması bildirdiniz. Görev alabileceğinize karar verilene kadar denetimin kayıtlarını göremezsiniz.');
        }
    }
}
