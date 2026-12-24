import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { BeyanGuncelleDto, BeyanInceleDto, BeyanOlusturDto } from './dto/independence.dto';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { yillikBeyanGerekliMi } from '../auth/guards/independence.guard';
import { etkinYetkili, yetkisiOlan } from '../auth/permission.util';

const KISI = { select: { id: true, displayName: true, title: true, photoUrl: true } } as const;

@Injectable()
export class IndependenceService {
    private readonly logger = new Logger(IndependenceService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService
    ) { }

    /** Yılın beyanları ve yıllık beyanını henüz vermeyenler */
    async yilin(yil: number) {
        const [beyanlar, yukumluler] = await Promise.all([
            this.prisma.independenceDeclaration.findMany({
                where: { year: yil }, orderBy: { created_at: 'desc' },
                select: {
                    id: true, userId: true, year: true, declarationType: true, status: true, hasConflict: true, hasFinancialLink: true, hasFamilyLink: true, hasPreviousRole: true, hasOtherIssue: true,
                    conflictDetails: true, reviewNotes: true, declaredAt: true, created_at: true, user: KISI, audit: { select: { id: true, auditCode: true, title: true } },
                },
            }),
            // Yıllık beyan denetim dosyalarında çalışanlardan aranır; geçmiş yılın eksikleri bugünkü ekibe bakılarak söylenemez.
            getActiveGovernanceConfig().workflow.requireIndependenceDeclaration && yil === new Date().getFullYear()
                ? this.prisma.user.findMany({ where: { AND: [etkinYetkili('AUDIT:EDIT'), { NOT: yetkisiOlan('AUDIT:INDEPENDENCE_REVIEW') }] }, orderBy: { displayName: 'asc' }, ...KISI }) : [],
        ]);
        const verenler = new Set(beyanlar.filter(b => !b.audit).map(b => b.userId));
        return { yil, beyanlar: beyanlar.map(({ created_at, declaredAt, ...b }) => ({ ...b, createdAt: declaredAt ?? created_at })), vermeyenler: yukumluler.filter(k => !verenler.has(k.id)) };
    }

    private async bul(id: string) {
        const beyan = await this.prisma.independenceDeclaration.findUnique({ where: { id } });
        if (!beyan) throw new NotFoundException('Bağımsızlık beyanı bulunamadı.');
        return beyan;
    }

    /**
     * Beyan her ekrandan bu yolla verilir. Aynı yıl ya da aynı denetim için ikinci beyan verilemez;
     * çatışma bildirilen beyan yönetici incelemesine düşer, bildirilmeyen beyan parametreye göre
     * doğrudan yürürlüğe girer ya da onay bekler.
     */
    async create(user: any, data: BeyanOlusturDto) {
        const userId = user.userId || user.id;
        const auditId = data.auditId?.trim() || null;
        const tur = auditId ? 'Görev Bazlı' : data.declarationType || 'Yıllık';
        if (tur === 'Görev Bazlı' && !auditId) throw new BadRequestException('Görev bazlı beyan için denetim seçin.');

        const buYil = new Date().getFullYear();
        const year = data.year ?? buYil;
        if (year > buYil + 1) throw new BadRequestException('En fazla gelecek yıl için beyan verilebilir.');
        if (auditId) {
            const denetim = await this.prisma.audit.findFirst({ where: { id: auditId, isDeleted: false }, select: { id: true } });
            if (!denetim) throw new BadRequestException('Seçilen denetim bulunamadı.');
        }

        const alanlar = this.beyanAlanlari(data);
        const mevcut = await this.prisma.independenceDeclaration.findFirst({
            where: auditId ? { userId, auditId } : { userId, auditId: null, year },
            select: { id: true },
        });
        if (mevcut) {
            throw new ConflictException(auditId
                ? 'Bu denetim için daha önce beyan verdiniz.'
                : `${year} yılı beyanınızı daha önce verdiniz.`);
        }

        const status = this.ilkDurum(alanlar.catismaVar);
        const beyan = await this.prisma.independenceDeclaration.create({
            data: { userId, auditId, year, declarationType: tur, status, ...alanlar.veri, declaredAt: new Date() },
            include: {
                user: { select: { id: true, displayName: true } },
                audit: { select: { id: true, title: true, auditCode: true } },
            },
        });

        const kapsam = beyan.audit ? `${beyan.audit.auditCode || ''} ${beyan.audit.title}`.trim() : `${year} yılı`;
        await this.auditLogService.createLog({
            user: user.displayName || user.username || 'Sistem',
            action: 'Bağımsızlık Beyanı Verildi',
            details: `${kapsam} beyanı verildi. Çıkar çatışması: ${alanlar.catismaVar ? 'bildirildi' : 'bildirilmedi'}. Durum: ${status}.`,
            targetType: 'IndependenceDeclaration',
            targetId: beyan.id,
        });
        if (status !== 'Onaylandı') await this.yoneticilereBildir(user, kapsam, alanlar.catismaVar);
        return beyan;
    }

    /** Oturum sahibinin yıllık beyan durumu; ekranlar uyarıyı buna göre gösterir. */
    async yillikDurum(user: any) {
        const yil = new Date().getFullYear();
        const beyan = await this.prisma.independenceDeclaration.findFirst({
            where: { userId: user.userId || user.id, year: yil, auditId: null },
            select: { status: true, reviewNotes: true },
        });
        return { yil, gerekli: yillikBeyanGerekliMi(user), durum: beyan?.status ?? null, not: beyan?.reviewNotes ?? null };
    }

    /** Beyan sahibinin durum değişikliğini bildirmesi; yürürlükteki beyan yeniden incelemeye düşer. */
    async update(id: string, user: any, data: BeyanGuncelleDto) {
        const userId = user.userId || user.id;
        const declaration = await this.bul(id);
        if (declaration.userId !== userId) throw new ForbiddenException('Bu beyanı düzenleme yetkiniz yok.');
        if (!declaration.auditId && (declaration.year ?? 0) < new Date().getFullYear()) throw new BadRequestException('Geçmiş yılın beyanı değiştirilemez.');

        const { catismaVar, veri } = this.beyanAlanlari({ ...declaration, ...data } as BeyanGuncelleDto);
        if (declaration.status === 'Onaylandı' && !catismaVar) throw new BadRequestException('Onaylanan beyanda yalnızca çıkar çatışması bildirilebilir.');
        // Yöneticinin karar verdiği beyan düzeltildiğinde kendiliğinden yürürlüğe girmez, yeniden incelenir.
        const status = declaration.reviewedBy ? 'İnceleme Bekliyor' : this.ilkDurum(catismaVar);
        const updated = await this.prisma.independenceDeclaration.update({ where: { id }, data: { ...veri, status, declaredAt: new Date(), reviewNotes: null } });

        await this.auditLogService.createLog({
            user: user.displayName || user.username || 'Sistem',
            action: 'Bağımsızlık Beyanı Güncellendi',
            details: `Beyan güncellendi. Yeni durum: ${updated.status}`,
            targetType: 'IndependenceDeclaration',
            targetId: declaration.id,
        });
        if (status !== 'Onaylandı') await this.yoneticilereBildir(user, `${declaration.year ?? ''} ${declaration.declarationType}`.trim(), catismaVar);
        return updated;
    }

    private ilkDurum(catismaVar: boolean): string {
        if (catismaVar) return 'İnceleme Bekliyor';
        return getActiveGovernanceConfig().workflow.requireApprovalForCleanDeclaration ? 'Bekliyor' : 'Onaylandı';
    }

    private beyanAlanlari(data: BeyanGuncelleDto) {
        const metin = (v?: string | null) => v?.trim() || null;
        const veri = {
            hasFinancialLink: Boolean(data.hasFinancialLink),
            financialDetails: metin(data.financialDetails),
            hasFamilyLink: Boolean(data.hasFamilyLink),
            familyDetails: metin(data.familyDetails),
            hasPreviousRole: Boolean(data.hasPreviousRole),
            previousRoleDetails: metin(data.previousRoleDetails),
            hasOtherIssue: Boolean(data.hasOtherIssue),
            otherIssueDetails: metin(data.otherIssueDetails),
            conflictDetails: metin(data.conflictDetails),
        };
        const catismaVar = Boolean(data.hasConflict) || veri.hasFinancialLink || veri.hasFamilyLink || veri.hasPreviousRole || veri.hasOtherIssue;
        const aciklama = veri.conflictDetails || veri.financialDetails || veri.familyDetails || veri.previousRoleDetails || veri.otherIssueDetails;
        if (catismaVar && !aciklama) throw new BadRequestException('Bildirdiğiniz ilişkiyi ya da çatışmayı açıklayın.');
        return { catismaVar, veri: { ...veri, hasConflict: catismaVar } };
    }

    private async yoneticilereBildir(user: any, kapsam: string, catismaVar: boolean) {
        try {
            const yoneticiler = await this.prisma.user.findMany({
                where: {
                    id: { not: user.userId || user.id },
                    ...etkinYetkili('AUDIT:INDEPENDENCE_REVIEW'),
                },
                select: { id: true },
            });
            await this.prisma.notification.createMany({
                data: yoneticiler.map(y => ({
                    userId: y.id,
                    title: catismaVar ? 'Çıkar çatışması bildirildi' : 'Bağımsızlık beyanı onay bekliyor',
                    description: `${user.displayName || user.username}, ${kapsam} beyanında ${catismaVar ? 'çıkar çatışması bildirdi. Beyan incelemenizi bekliyor.' : 'çatışma bildirmedi. Beyan onayınızı bekliyor.'}`,
                    type: catismaVar ? 'warning' : 'info',
                    category: 'Bağımsızlık',
                    link: '/audit/staff/independence',
                    module: 'audit',
                })),
            });
        } catch (hata) {
            this.logger.warn(`Beyan bildirimi oluşturulamadı: ${hata}`);
        }
    }

    async review(id: string, user: any, data: BeyanInceleDto) {
        const reviewerId = user.userId || user.id;
        const declaration = await this.bul(id);

        if (declaration.userId === reviewerId) {
            throw new ForbiddenException('Kendi beyanınızı inceleyip onaylayamazsınız.');
        }

        if (data.status !== 'Onaylandı' && !data.reviewNotes?.trim()) {
            throw new BadRequestException('Bu karar için gerekçe yazın.');
        }

        const reviewed = await this.prisma.independenceDeclaration.update({
            where: { id },
            data: {
                status: data.status,
                reviewedBy: reviewerId,
                reviewedAt: new Date(),
                reviewNotes: data.reviewNotes?.trim() || null,
            },
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username || 'Sistem',
            action: 'Bağımsızlık Beyanı İncelendi',
            details: `Bağımsızlık beyanı incelendi. Yeni durum: ${data.status}${data.reviewNotes?.trim() ? ` (${data.reviewNotes.trim()})` : ''}`,
            targetType: declaration.auditId ? 'Audit' : 'IndependenceDeclaration',
            targetId: declaration.auditId || declaration.id
        });

        const kapsam = declaration.auditId ? 'Görev bazlı bağımsızlık' : `${declaration.year} yılı bağımsızlık`;
        try {
            await this.prisma.notification.create({
                data: {
                    userId: declaration.userId,
                    title: data.status === 'Onaylandı'
                        ? 'Bağımsızlık beyanınız onaylandı'
                        : 'Bağımsızlık beyanınız hakkında karar verildi',
                    description: data.status === 'Onaylandı'
                        ? `${kapsam} beyanınız onaylandı.`
                        : `${kapsam} beyanınız için karar: ${data.status}. Not: ${data.reviewNotes!.trim()}`,
                    type: data.status === 'Onaylandı' ? 'success' : 'warning',
                    category: 'Bağımsızlık',
                    link: '/audit/profile?tab=independence',
                    module: 'audit',
                    isRead: false,
                },
            });
        } catch (notifyErr) {
            this.logger.warn(`Bağımsızlık inceleme bildirimi oluşturulamadı: ${notifyErr}`);
        }

        return reviewed;
    }
}
