import { yili } from '../common/tarih';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { yillikBeyanGerekliMi } from '../auth/guards/independence.guard';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { AuditLogService } from '../common/logs/audit-log.service';
import { belgedekiBirim } from '../common/modul-birimi';
import { bildir } from '../common/notification/bildir';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ImzaService } from '../imza/imza.service';
import { gorulebilirDenetim } from './audit-access.util';
import { sade } from './bagimsizlik';
import { BEKLEYEN_BEYAN, BEYAN, BEYAN_TURU, beyanBirimleri, type BeyanBirimi, KAPATAN_BEYAN, kapaliBirimler } from './beyan';
import { beyanFormu, FORM_ADI, NEDENLER } from './beyan-formu';
import { DENETIM } from './denetim-durumu';
import type { BeyanKarariDto, BeyanVerDto } from './dto/independence.dto';

const KISI = { select: { id: true, displayName: true, title: true, photoUrl: true } } as const;
const BEYAN_ALANLARI = {
    id: true, userId: true, year: true, declarationType: true, status: true, hasConflict: true, hasFinancialLink: true, hasFamilyLink: true, hasPreviousRole: true, hasOtherIssue: true,
    birimler: true, oncekiId: true, conflictDetails: true, reviewNotes: true, reviewedAt: true, declaredAt: true, created_at: true, audit: { select: { id: true, auditCode: true, title: true } },
} as const satisfies Prisma.IndependenceDeclarationSelect;
const BITEN_DENETIM: string[] = [DENETIM.TAMAMLANDI, DENETIM.IPTAL];

/** Kaydın ekrana giden hali */
export const beyanGorunumu = <T extends { birimler: string | null; declaredAt: Date | null; created_at: Date }>({ created_at, declaredAt, birimler, ...b }: T) => ({
    ...b, birimler: beyanBirimleri(birimler).map(x => x.ad), createdAt: declaredAt ?? created_at,
});

/**
 * Bağımsızlık beyanı yılda bir kez ve her denetimden önce, şifreyle imzalanarak verilir. Verilen beyan değiştirilmez: durum
 * değişince yerine yenisi verilir, eskisi verildiği günkü haliyle kalır. Çatışma bildiren kişi, müdür karar verene kadar
 * bildirdiği birimin ya da denetimin kayıtlarını göremez.
 */
@Injectable()
export class IndependenceService {
    constructor(private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly imzalar: ImzaService, private readonly bildirimler: NotificationService) { }

    /** Yılın beyanları ve yıllık beyanını henüz vermeyenler */
    async yilin(yil: number) {
        const [beyanlar, yukumluler] = await Promise.all([
            this.prisma.independenceDeclaration.findMany({ where: { year: yil }, orderBy: { created_at: 'desc' }, select: { ...BEYAN_ALANLARI, user: KISI } }),
            // Geçmiş yılın eksikleri bugünkü ekibe bakılarak söylenemez.
            getActiveGovernanceConfig().workflow.requireIndependenceDeclaration && yil === yili(new Date())
                ? this.prisma.user.findMany({ where: etkinYetkili('AUDIT:EDIT'), orderBy: { displayName: 'asc' }, ...KISI }) : [],
        ]);
        const verenler = new Set(beyanlar.filter(b => !b.audit).map(b => b.userId));
        return { yil, beyanlar: beyanlar.map(beyanGorunumu), vermeyenler: yukumluler.filter(k => !verenler.has(k.id)) };
    }

    /** Kişinin verdiği beyanlar ve ekranda gösterilecek metinler */
    async benim(user: any) {
        const wf = getActiveGovernanceConfig().workflow;
        const beyanlar = await this.prisma.independenceDeclaration.findMany({ where: { userId: user.id }, orderBy: { created_at: 'desc' }, select: { ...BEYAN_ALANLARI, audit: { select: { id: true, auditCode: true, title: true, status: true } } } });
        const buYil = yili(new Date());
        return {
            ...(await this.yillikDurum(user)), verebilir: yetkiliMi(user, 'AUDIT:EDIT'), metinler: { yillik: wf.yillikBeyanMetni, denetim: wf.denetimBeyanMetni },
            beyanlar: beyanlar.map(b => ({
                ...beyanGorunumu(b),
                yenilenebilir: b.status !== BEYAN.YENILENDI && (b.audit ? !BITEN_DENETIM.includes(b.audit.status) : b.year === buYil),
            })),
        };
    }

    /** Oturum sahibinin yıllık beyan durumu, ekranlar uyarıyı buna göre gösterir. */
    async yillikDurum(user: any) {
        const yil = yili(new Date()), beyan = await this.prisma.independenceDeclaration.findFirst({
            where: { userId: user.id, year: yil, auditId: null, status: { not: BEYAN.YENILENDI } }, orderBy: { created_at: 'desc' }, select: { status: true, birimler: true, reviewNotes: true },
        });
        // Birimi yazılı çatışma yalnızca o birimin kayıtlarını kapatır.
        const engel = !beyan ? 'YOK' : beyan.status === BEYAN.ONAYDA || (KAPATAN_BEYAN.includes(beyan.status) && !beyanBirimleri(beyan.birimler).length) ? beyan.status : null;
        return { yil, gerekli: yillikBeyanGerekliMi(user), durum: beyan?.status ?? null, engel, not: beyan?.reviewNotes ?? null };
    }

    /** Beyanı sahibi ve beyanları inceleyen yönetici açabilir. */
    private async bul(id: string, user: any) {
        const beyan = await this.prisma.independenceDeclaration.findUnique({ where: { id }, include: { user: KISI, audit: { select: { id: true, auditCode: true, title: true } } } });
        if (!beyan || (beyan.userId !== user.id && !yetkiliMi(user, 'AUDIT:INDEPENDENCE_REVIEW'))) throw new NotFoundException('Beyan bulunamadı.');
        return beyan;
    }

    async oku(id: string, user: any) {
        const b = await this.bul(id, user), inceler = yetkiliMi(user, 'AUDIT:INDEPENDENCE_REVIEW') && b.userId !== user.id;
        const kapali = !b.audit && inceler && beyanBirimleri(b.birimler).length ? (await kapaliBirimler(this.prisma, [b.userId])).get(b.userId) ?? beyanBirimleri(b.birimler).map(x => x.ad) : [];
        const [onceki, belge, inceleyen, gorevler, baskaInceleyen] = await Promise.all([
            b.oncekiId ? this.prisma.independenceDeclaration.findUnique({ where: { id: b.oncekiId }, select: BEYAN_ALANLARI }) : null,
            this.imzalar.aktif('BagimsizlikBeyani', id),
            b.reviewedBy ? this.prisma.user.findUnique({ where: { id: b.reviewedBy }, ...KISI }) : null,
            // Yönetici, kararından etkilenen denetimlerde ekibi değiştirebilsin.
            inceler && (b.audit || kapali.length) ? this.prisma.audit.findMany({
                where: {
                    AND: [gorulebilirDenetim(user), b.audit ? { id: b.audit.id } : { department: { in: kapali } }], isDeleted: false, status: { notIn: BITEN_DENETIM },
                    teamMembers: { some: { userId: b.userId, aktif: true } },
                }, select: { id: true, auditCode: true, title: true, status: true }, orderBy: { created_at: 'desc' },
            }) : [],
            this.baskaInceleyen(b.userId),
        ]);
        const { user: kisi, reviewedBy: _, updated_at: __, ...alanlar } = b;
        return {
            ...beyanGorunumu(alanlar), user: kisi, onceki: onceki && beyanGorunumu(onceki), belgeVar: !!belge, inceleyen: inceleyen?.displayName ?? null, gorevler,
            kararVerebilir: inceler && this.karariOlur(b), inceleyenYok: !baskaInceleyen && BEKLEYEN_BEYAN.includes(b.status),
        };
    }

    async belge(id: string, user: any) {
        const b = await this.bul(id, user), belge = await this.imzalar.aktif('BagimsizlikBeyani', id);
        if (!belge) throw new NotFoundException('Bu beyan sistemde imzalanmadan önce verildiği için formu yok.');
        return { icerik: await this.imzalar.ciz(belge), ad: `${FORM_ADI} ${b.user.displayName} ${b.audit?.auditCode ?? b.year}`, bicim: 'pdf' as const };
    }

    /** Beyanı sahibinden başka inceleyebilecek kişi */
    private baskaInceleyen = async (kisiId: string) => !!(await this.prisma.user.findFirst({ where: { AND: [etkinYetkili('AUDIT:INDEPENDENCE_REVIEW'), { id: { not: kisiId } }] }, select: { id: true } }));

    async ver(user: any, dto: BeyanVerDto) {
        const yil = yili(new Date()), auditId = dto.auditId || null, wf = getActiveGovernanceConfig().workflow;
        const denetim = auditId ? await this.prisma.audit.findFirst({
            where: { id: auditId, isDeleted: false, teamMembers: { some: { userId: user.id, aktif: true } } }, select: { id: true, auditCode: true, title: true, status: true, department: true, supervisorId: true },
        }) : null;
        if (auditId && !denetim) throw new NotFoundException('Ekibinde olduğunuz denetim bulunamadı.');
        if (denetim && BITEN_DENETIM.includes(denetim.status)) throw new BadRequestException('Biten denetim için beyan verilemez.');

        const nedenler = NEDENLER.filter(n => dto[n]), catisma = nedenler.length > 0, aciklama = catisma ? dto.aciklama?.trim() || null : null;
        if (catisma && (aciklama?.length ?? 0) < 20) throw new BadRequestException('Bildirdiğiniz durumu en az 20 karakterle açıklayın.');
        if (catisma && !denetim && !dto.birimler?.length) throw new BadRequestException('Çıkar çatışmasının ilgili olduğu birimi seçin.');
        const secilen: BeyanBirimi[] = catisma && !denetim ? (await this.prisma.orgUnit.findMany({ where: { id: { in: dto.birimler } }, select: { id: true, name: true } })).map(b => ({ id: b.id, ad: b.name })) : [];
        if (catisma && !denetim && secilen.length !== new Set(dto.birimler).size) throw new BadRequestException('Seçilen birim bulunamadı. Listeyi yenileyip tekrar seçin.');

        const [mevcut, eski] = await Promise.all([
            this.prisma.independenceDeclaration.findFirst({ where: { userId: user.id, status: { not: BEYAN.YENILENDI }, ...(auditId ? { auditId } : { auditId: null, year: yil }) }, orderBy: { created_at: 'desc' } }),
            auditId ? null : this.prisma.independenceDeclaration.findFirst({ where: { userId: user.id, auditId: null, year: { lt: yil }, status: { not: BEYAN.YENILENDI } }, orderBy: [{ year: 'desc' }, { created_at: 'desc' }] }),
        ]);
        if (mevcut && !catisma && !mevcut.hasConflict && mevcut.status !== BEYAN.GOREV_ALAMAZ) throw new ConflictException(mevcut.status === BEYAN.GECERLI ? 'Geçerli beyanınız var. Yalnızca durumunuz değiştiyse yeni beyan verin.' : 'Beyanınız inceleniyor.');

        // Görev alamaz kararı ya da incelemedeki çatışma, temiz beyan verilerek kaldırılamaz. Kalktığına yönetici karar verir.
        const onceki = mevcut ?? eski, suren = !!onceki && KAPATAN_BEYAN.includes(onceki.status);
        const birimler = suren ? [...new Map([...beyanBirimleri(onceki.birimler), ...secilen].map(b => [b.id, b])).values()] : secilen;
        const status = catisma || suren ? BEYAN.INCELEMEDE : wf.requireApprovalForCleanDeclaration && await this.baskaInceleyen(user.id) ? BEYAN.ONAYDA : BEYAN.GECERLI;

        await this.imzalar.sifreyiDenetle(user.id, dto.sifre);
        const kisi = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { displayName: true, title: true, registerNumber: true, department: true } });
        const kapsam = denetim ? [denetim.auditCode, denetim.title].filter(Boolean).join(' ') : `${yil} yılı`, tarih = new Date();
        const form = beyanFormu({
            kisi, kapsam: denetim ? kapsam : `${yil} Yılı`, tarih, metin: denetim ? wf.denetimBeyanMetni : wf.yillikBeyanMetni, nedenler, aciklama,
            birimler: denetim ? [denetim.department ?? '-'] : secilen.map(b => b.ad), oncekiTarih: mevcut ? mevcut.declaredAt ?? mevcut.created_at : null,
        }, await belgedekiBirim(this.prisma, 'audit'));

        const { beyan, imzayiKaydet } = await this.prisma.$transaction(async tx => {
            if (mevcut) {
                const { count } = await tx.independenceDeclaration.updateMany({ where: { id: mevcut.id, status: mevcut.status }, data: { status: BEYAN.YENILENDI } });
                if (!count) throw new ConflictException('Beyanınız bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            }
            const beyan = await tx.independenceDeclaration.create({
                data: {
                    userId: user.id, auditId, year: yil, declarationType: denetim ? BEYAN_TURU.DENETIM : BEYAN_TURU.YILLIK, status, hasConflict: catisma, conflictDetails: aciklama, declaredAt: tarih,
                    ...Object.fromEntries(NEDENLER.map(n => [n, nedenler.includes(n)])), birimler: birimler.length ? JSON.stringify(birimler) : null, oncekiId: mevcut || suren ? onceki!.id : null,
                },
            });
            return { beyan, imzayiKaydet: await this.imzalar.imzaliSakla(tx, 'BagimsizlikBeyani', beyan.id, FORM_ADI, form, { userId: user.id, ad: kisi.displayName, unvan: kisi.title, tarih }) };
        });
        await this.kayitlar.createLog({
            action: 'Bağımsızlık Beyanı Verildi', targetType: 'IndependenceDeclaration', targetId: beyan.id, ...(auditId && { auditId }),
            details: `${kapsam} için beyan verildi${mevcut ? ', önceki beyanın yerine geçti' : ''}. Çıkar çatışması: ${catisma ? 'bildirildi' : 'yok'}. Durum: ${status}.`,
        });
        await imzayiKaydet();
        if (status !== BEYAN.GECERLI) await this.yoneticilereBildir(user, kapsam, status, catisma);
        // Denetimleri onaylayan kişi çatışma bildirdiği birimin kaydını göremez. Onayları başkası verir, başkası yoksa sistem yöneticisi uyarılır.
        if (status === BEYAN.INCELEMEDE && yetkiliMi(user, 'AUDIT:AUDIT_APPROVE')) {
            const yer = denetim ? kapsam : birimler.map(b => b.ad).join(', ');
            await this.bildirimler.notifyByPermission('AUDIT:AUDIT_APPROVE', { title: 'Denetim onayları size kaldı', type: 'warning', category: 'Bağımsızlık', module: 'audit', link: '/audit/audits', description: `${kisi.displayName} çıkar çatışması bildirdi. ${yer} denetiminin onaylarını siz vereceksiniz.` }, [user.id]);
        }
        return { id: beyan.id, status };
    }

    private yoneticilereBildir(user: any, kapsam: string, status: string, catisma: boolean) {
        return this.bildirimler.notifyByPermission('AUDIT:INDEPENDENCE_REVIEW', {
            title: catisma ? 'Çıkar çatışması bildirildi' : 'Bağımsızlık beyanı kararınızı bekliyor', type: 'warning', category: 'Bağımsızlık', module: 'audit', link: '/audit/staff/independence',
            description: `${user.displayName}, ${kapsam} beyanında ${catisma ? 'çıkar çatışması bildirdi.' : status === BEYAN.INCELEMEDE ? 'önceki çıkar çatışmasının kalktığını bildirdi.' : 'çıkar çatışması olmadığını bildirdi.'}`,
        }, [user.id]);
    }

    /** Çatışma bildirilmemiş, kendiliğinden geçerli olmuş beyan için karar verilmez. */
    private karariOlur = (b: { status: string; hasConflict: boolean; birimler: string | null; reviewedBy: string | null }) =>
        b.status !== BEYAN.YENILENDI && (BEKLEYEN_BEYAN.includes(b.status) || b.hasConflict || !!b.birimler || !!b.reviewedBy);

    async karar(id: string, user: any, { karar, gerekce }: BeyanKarariDto) {
        const b = await this.bul(id, user), metin = gerekce?.trim() || null, status = karar === 'GOREV_ALABILIR' ? BEYAN.GECERLI : BEYAN.GOREV_ALAMAZ;
        if (b.userId === user.id) throw new ForbiddenException('Kendi beyanınız için karar veremezsiniz.');
        if (!this.karariOlur(b)) throw new ConflictException(b.status === BEYAN.YENILENDI ? 'Bu beyanın yerine yenisi verildi. Kararı yeni beyan için verin.' : 'Bu beyan için karar gerekmiyor.');
        if (b.status === status) throw new ConflictException('Bu karar zaten verilmiş.');
        // Yalnızca çatışmasız ve ilk kez incelenen beyan gerekçesiz geçer.
        if (b.status !== BEYAN.ONAYDA && (metin?.length ?? 0) < 20) throw new BadRequestException('Kararın gerekçesini en az 20 karakterle yazın.');
        if (status === BEYAN.GOREV_ALAMAZ && (metin?.length ?? 0) < 20) throw new BadRequestException('Kararın gerekçesini en az 20 karakterle yazın.');

        const { count } = await this.prisma.independenceDeclaration.updateMany({ where: { id, status: b.status }, data: { status, reviewedBy: user.id, reviewedAt: new Date(), reviewNotes: metin } });
        if (!count) throw new ConflictException('Beyan bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.kayitlar.createLog({
            action: 'Bağımsızlık Beyanı İncelendi', targetType: 'IndependenceDeclaration', targetId: id, ...(b.auditId && { auditId: b.auditId }),
            details: `${b.user.displayName}: ${b.status} → ${status}.`,
        });
        const kapsam = b.audit ? [b.audit.auditCode, b.audit.title].filter(Boolean).join(' ') : `${b.year} yılı`, yer = b.audit ? 'Bu denetimde' : beyanBirimleri(b.birimler).length ? `${beyanBirimleri(b.birimler).map(x => x.ad).join(', ')} denetimlerinde` : 'Denetimlerde';
        await bildir(this.prisma, [b.userId], {
            title: 'Bağımsızlık beyanınız incelendi', type: status === BEYAN.GECERLI ? 'success' : 'warning', category: 'Bağımsızlık', module: 'audit', link: '/audit/profile?tab=independence',
            description: `${kapsam} beyanı. ${yer} görev ${status === BEYAN.GECERLI ? 'alabilirsiniz' : 'alamazsınız'}.${metin ? ` Gerekçe: ${metin}` : ''}`,
        });
        return { id, status };
    }
}
