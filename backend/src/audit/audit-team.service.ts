import { GECERLI_IZIN } from '../ekip/izin.dto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { EFOR, GUNLUK_SAAT } from '../ekip/efor.dto';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { etkinYetkili } from '../auth/permission.util';
import { ENGELLI_BEYAN_DURUMLARI, gorulebilirDenetim } from './audit-access.util';
import { icerikDegisebilir, planlayabilir } from './denetim-akisi';
import { DENETIM, DENETIM_ETKIN } from './denetim-durumu';
import { EKIP_ROLU, EKIP_ROLU_ADI, EkipRolu } from './denetim-ekibi';

interface EkipHedefi {
    auditId?: string;
    tur: string;
    birim: string | null;
    birimId: string | null;
    baslangic: Date | null;
    bitis: Date | null;
}

const KISI = { id: true, displayName: true, title: true, department: true, email: true } as const;

/** Denetim ekibinin tek kaynağı audit_team_member tablosudur; ekibi değiştiren her yol buradan geçer. */
@Injectable()
export class AuditTeamService {
    constructor(private prisma: PrismaService, private auditLogService: AuditLogService) { }

    /** Gerçekleşen gün elle yazılmaz; kişinin bu denetime yazdığı ve onaylanan efordan hesaplanır. */
    async ekip(auditId: string, user: any) {
        await this.gorulebilir(auditId, user);
        const [uyeler, eforlar] = await Promise.all([
            this.prisma.auditTeamMember.findMany({ where: { auditId, aktif: true }, include: { user: { select: KISI } }, orderBy: { atanmaTarihi: 'asc' } }),
            this.prisma.auditTimesheet.groupBy({ by: ['userId'], where: { auditId, status: EFOR.ONAYLI }, _sum: { hours: true } }),
        ]);
        const members = uyeler.map(u => ({ ...u, gerceklesenGun: Math.round(Number(eforlar.find(e => e.userId === u.userId)?._sum.hours ?? 0) / GUNLUK_SAAT * 10) / 10 }));
        return {
            members,
            totalMembers: members.length,
            totalPlannedDays: members.reduce((t, m) => t + m.planlananGun, 0),
            totalActualDays: Math.round(members.reduce((t, m) => t + m.gerceklesenGun, 0) * 10) / 10,
        };
    }

    async ekle(auditId: string, data: { userId: string; rol: EkipRolu; planlananGun?: number; allowCapacityOverlap?: boolean }, user: any) {
        const denetim = await this.degistirilebilir(auditId, user);
        const mevcut = await this.prisma.auditTeamMember.findFirst({ where: { auditId, userId: data.userId } });
        if (mevcut?.aktif) throw new ConflictException('Bu kişi zaten ekipte.');
        await this.tekRol(auditId, data.rol);
        await this.atanabilir([data.userId], {
            auditId, tur: denetim.type, birim: denetim.department, birimId: denetim.auditableUnitId, baslangic: denetim.plannedStartDate, bitis: denetim.plannedEndDate,
        }, data.allowCapacityOverlap);

        const uye = await this.prisma.$transaction(async tx => {
            if (data.rol === EKIP_ROLU.GOZETIM) await tx.audit.update({ where: { id: auditId }, data: { supervisorId: data.userId, supervisor: null } });
            const veri = { rol: data.rol, planlananGun: data.planlananGun ?? mevcut?.planlananGun ?? 0, aktif: true };
            return mevcut
                ? tx.auditTeamMember.update({ where: { id: mevcut.id }, data: { ...veri, atanmaTarihi: new Date() }, include: { user: { select: KISI } } })
                : tx.auditTeamMember.create({ data: { auditId, userId: data.userId, ...veri }, include: { user: { select: KISI } } });
        });
        await this.kaydet(denetim, 'Denetim ekibine üye eklendi', `${uye.user.displayName} (${EKIP_ROLU_ADI[data.rol]})`);
        await this.gorevlendirmeBildir(denetim, [data.userId], user);
        return uye;
    }

    async guncelle(auditId: string, memberId: string, data: { rol?: EkipRolu; planlananGun?: number }, user: any) {
        const denetim = await this.degistirilebilir(auditId, user);
        const uye = await this.uye(auditId, memberId);
        const rol = data.rol ?? (uye.rol as EkipRolu);
        if (rol !== uye.rol) {
            if (user.id === uye.userId) throw new ForbiddenException('Kendi ekip rolünüzü değiştiremezsiniz.');
            if (uye.rol === EKIP_ROLU.GOZETIM) throw new BadRequestException('Gözetim sorumlusunu değiştirmek için denetim kaydından yeni sorumluyu seçin.');
            await this.tekRol(auditId, rol, memberId);
        }
        const sonuc = await this.prisma.$transaction(async tx => {
            if (rol === EKIP_ROLU.GOZETIM && rol !== uye.rol) await tx.audit.update({ where: { id: auditId }, data: { supervisorId: uye.userId, supervisor: null } });
            return tx.auditTeamMember.update({
                where: { id: memberId }, data: { rol, planlananGun: data.planlananGun }, include: { user: { select: KISI } },
            });
        });
        await this.kaydet(denetim, 'Denetim ekibi güncellendi', `${uye.user.displayName} (${EKIP_ROLU_ADI[rol]})`);
        return sonuc;
    }

    async cikar(auditId: string, memberId: string, user: any) {
        const denetim = await this.degistirilebilir(auditId, user);
        const uye = await this.uye(auditId, memberId);
        if (denetim.status !== DENETIM.TASLAK) {
            if (uye.rol === EKIP_ROLU.GOZETIM) throw new BadRequestException('Gözetim sorumlusunu çıkarmak yerine denetim kaydından yeni sorumluyu seçin.');
            const kalan = await this.prisma.auditTeamMember.count({ where: { auditId, aktif: true, rol: { not: EKIP_ROLU.GOZETIM }, id: { not: memberId } } });
            if (!kalan) throw new BadRequestException('Ekipte müfettiş kalmıyor. Önce yerine geçecek kişiyi ekleyin.');
        }
        await this.prisma.$transaction(async tx => {
            if (uye.rol === EKIP_ROLU.GOZETIM) await tx.audit.update({ where: { id: auditId }, data: { supervisorId: null } });
            await tx.auditTeamMember.update({ where: { id: memberId }, data: { aktif: false } });
        });
        await this.kaydet(denetim, 'Denetim ekibinden üye çıkarıldı', uye.user.displayName ?? '');
        return { success: true };
    }

    /**
     * Denetim penceresinden gelen seçimi ekip tablosuna işler. Verilmeyen (undefined) kısım değişmez;
     * ekipte kalanların rolü ve gün bilgisi korunur. Yeni atanan kişileri döndürür.
     */
    async yaz(tx: Prisma.TransactionClient, auditId: string, secim: { uyeler?: string[]; gozetimId?: string | null }): Promise<string[]> {
        const satirlar = await tx.auditTeamMember.findMany({ where: { auditId } });
        const gozetimde = satirlar.find(s => s.aktif && s.rol === EKIP_ROLU.GOZETIM)?.userId ?? null;
        const gozetimId = secim.gozetimId === undefined ? gozetimde : secim.gozetimId;
        const uyeler = secim.uyeler ?? satirlar.filter(s => s.aktif && s.rol !== EKIP_ROLU.GOZETIM).map(s => s.userId);
        const hedef = new Map<string, EkipRolu>(uyeler.filter(id => id !== gozetimId).map(id => {
            const eski = satirlar.find(s => s.userId === id && s.aktif);
            return [id, eski?.rol === EKIP_ROLU.BASKAN ? EKIP_ROLU.BASKAN : EKIP_ROLU.UYE];
        }));
        if (gozetimId) hedef.set(gozetimId, EKIP_ROLU.GOZETIM);

        for (const s of satirlar) {
            const rol = hedef.get(s.userId);
            if (rol ? !s.aktif || s.rol !== rol : s.aktif) await tx.auditTeamMember.update({ where: { id: s.id }, data: rol ? { aktif: true, rol } : { aktif: false } });
        }
        for (const [userId, rol] of hedef) {
            if (!satirlar.some(s => s.userId === userId)) await tx.auditTeamMember.create({ data: { auditId, userId, rol } });
        }
        return [...hedef.keys()].filter(id => !satirlar.some(s => s.userId === id && s.aktif));
    }

    /** Seçilen kişiler bu denetimde görev alabilir mi? Bağımsızlık kesin engeldir, takvim çakışması onayla geçilebilir. */
    async atanabilir(kisiler: string[], h: EkipHedefi, cakismaKabul?: boolean) {
        const kimlikler = [...new Set(kisiler)];
        if (!kimlikler.length) return;
        const uygun = await this.prisma.user.findMany({ where: { AND: [etkinYetkili('AUDIT:EDIT'), { id: { in: kimlikler } }] }, select: { id: true, displayName: true } });
        if (uygun.length !== kimlikler.length) throw new BadRequestException('Seçilen kişilerden biri denetimde görev alamaz: hesabı kapalı ya da teftiş yetkisi yok.');
        for (const kisi of uygun) await this.bagimsizMi(kisi, h);
        if (!cakismaKabul) await this.takvimUygunMu(uygun, h);
    }

    async gorevlendirmeBildir(denetim: { id: string; auditCode: string | null; title: string }, kisiler: string[], user: any) {
        const alicilar = [...new Set(kisiler)].filter(id => id !== user.id);
        if (!alicilar.length) return;
        await this.prisma.notification.createMany({
            data: alicilar.map(userId => ({
                userId, title: 'Yeni Denetim Görevi', type: 'info', category: 'Denetim', module: 'audit', link: `/audit/audits/${denetim.id}`,
                description: `${denetim.auditCode || denetim.title} denetiminde görevlendirildiniz. Çalışmaya başlamadan önce bu denetim için bağımsızlık beyanınızı verin.`,
            })),
        });
    }

    private async bagimsizMi(kisi: { id: string; displayName: string | null }, h: EkipHedefi) {
        const ad = kisi.displayName || 'Seçilen kişi';
        const engelli = await this.prisma.independenceDeclaration.findFirst({
            where: {
                userId: kisi.id, status: { in: ENGELLI_BEYAN_DURUMLARI },
                OR: [
                    ...(h.auditId ? [{ auditId: h.auditId }] : []),
                    { declarationType: 'Yıllık', year: new Date().getFullYear() },
                    { hasConflict: true, auditId: null },
                ],
            },
        });
        if (engelli) {
            throw new ForbiddenException(engelli.status === 'İnceleme Bekliyor'
                ? `${ad} için incelenmeyi bekleyen bir çıkar çatışması bildirimi var. İnceleme sonuçlanmadan denetimde görevlendirilemez.`
                : `${ad} için çıkar çatışması kaydı bulunuyor (${engelli.status}). Denetimde görevlendirilemez.`);
        }
        if (!h.birim) return;

        const wf = getActiveGovernanceConfig().workflow;
        const yilOnce = (yil: number) => { const t = new Date(); t.setFullYear(t.getFullYear() - yil); return t; };
        const gorevYili = wf.coolingOffAssignmentYears ?? 2;
        const gorev = await this.prisma.userPromotion.findFirst({
            where: { userId: kisi.id, department: h.birim, type: { in: ['Geçici Görev', 'Atama'] }, OR: [{ endDate: null }, { endDate: { gt: yilOnce(gorevYili) } }] },
        });
        if (gorev) {
            const bitis = gorev.endDate ? `${gorev.endDate.toLocaleDateString('tr-TR')} tarihine kadar` : 'hâlen';
            throw new ForbiddenException(`${ad}, ${h.birim} biriminde ${bitis} görevli. Görevin bitiminden ${gorevYili} yıl geçmeden bu birimi denetleyemez.`);
        }

        if (h.tur.startsWith('Danışmanlık')) return;
        const danismanlikYili = wf.coolingOffConsultingYears ?? 1;
        const danismanlik = await this.prisma.audit.findFirst({
            where: {
                type: { startsWith: 'Danışmanlık' }, isDeleted: false, status: { not: DENETIM.IPTAL },
                ...(h.auditId ? { id: { not: h.auditId } } : {}),
                teamMembers: { some: { userId: kisi.id, aktif: true } },
                AND: [
                    { OR: [{ department: h.birim }, ...(h.birimId ? [{ auditableUnitId: h.birimId }] : [])] },
                    { OR: [{ endDate: null }, { endDate: { gt: yilOnce(danismanlikYili).toISOString().slice(0, 10) } }] },
                ],
            },
            select: { auditCode: true, title: true },
        });
        if (danismanlik) {
            throw new ForbiddenException(`${ad}, ${h.birim} birimine danışmanlık verdi (${danismanlik.auditCode || danismanlik.title}). Üzerinden ${danismanlikYili} yıl geçmeden bu birimi denetleyemez.`);
        }
    }

    private async takvimUygunMu(kisiler: { id: string; displayName: string | null }[], h: EkipHedefi) {
        if (!h.baslangic || !h.bitis) return;
        const kimlikler = kisiler.map(k => k.id);
        const [gorevler, izinler] = await Promise.all([
            this.prisma.auditTeamMember.findMany({
                where: {
                    userId: { in: kimlikler }, aktif: true, rol: { not: EKIP_ROLU.GOZETIM },
                    audit: {
                        isDeleted: false, status: { in: DENETIM_ETKIN }, plannedStartDate: { lte: h.bitis }, plannedEndDate: { gte: h.baslangic },
                        ...(h.auditId ? { id: { not: h.auditId } } : {}),
                    },
                },
                select: { userId: true, audit: { select: { auditCode: true, title: true } } },
            }),
            this.prisma.userLeave.findMany({
                where: { userId: { in: kimlikler }, isDeleted: false, status: { in: GECERLI_IZIN }, startDate: { lte: h.bitis }, endDate: { gte: h.baslangic } },
                select: { userId: true, startDate: true, endDate: true },
            }),
        ]);
        const gun = (t: Date) => t.toLocaleDateString('tr-TR', { timeZone: 'UTC' });
        const satirlar = kisiler.map(k => {
            const isler = [...new Set(gorevler.filter(g => g.userId === k.id).map(g => g.audit.auditCode || g.audit.title))];
            return { ad: k.displayName, nedenler: [...isler.map(i => `${i} denetiminde görevli`), ...izinler.filter(i => i.userId === k.id).map(i => `${gun(i.startDate)} - ${gun(i.endDate)} izinli`)] };
        }).filter(k => k.nedenler.length).map(k => `${k.ad} (${k.nedenler.join(', ')})`);
        if (satirlar.length) throw new ConflictException({ code: 'TAKVIM_CAKISMASI', message: `Denetim tarihlerinde uygun olmayanlar: ${satirlar.join('; ')}.` });
    }

    private async tekRol(auditId: string, rol: EkipRolu, haricId?: string) {
        if (rol === EKIP_ROLU.UYE) return;
        const mevcut = await this.prisma.auditTeamMember.findFirst({
            where: { auditId, rol, aktif: true, ...(haricId ? { id: { not: haricId } } : {}) }, select: { user: { select: { displayName: true } } },
        });
        if (mevcut) throw new ConflictException(`Denetimde tek ${EKIP_ROLU_ADI[rol].toLocaleLowerCase('tr-TR')} olur. Şu anki: ${mevcut.user.displayName}.`);
    }

    private async uye(auditId: string, memberId: string) {
        const uye = await this.prisma.auditTeamMember.findFirst({ where: { id: memberId, auditId, aktif: true }, include: { user: { select: { displayName: true } } } });
        if (!uye) throw new NotFoundException('Ekip üyesi bulunamadı.');
        return uye;
    }

    private async gorulebilir(auditId: string, user: any) {
        const denetim = await this.prisma.audit.findFirst({ where: { AND: [{ id: auditId, isDeleted: false }, gorulebilirDenetim(user)] } });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        return denetim;
    }

    private async degistirilebilir(auditId: string, user: any) {
        const denetim = await this.gorulebilir(auditId, user);
        if (!planlayabilir({ durum: denetim.status, olusturanId: denetim.creatorId, gozetimSorumlusuId: denetim.supervisorId }, user)) {
            throw new ForbiddenException('Denetim ekibini yalnızca gözetim sorumlusu ya da müdür değiştirebilir.');
        }
        if (!icerikDegisebilir(denetim.status)) throw new BadRequestException(`"${denetim.status}" durumundaki denetimin ekibi değiştirilemez.`);
        return denetim;
    }

    private kaydet(denetim: { id: string; auditCode: string | null; title: string }, action: string, kim: string) {
        return this.auditLogService.createLog({ action, details: `${denetim.auditCode || denetim.title}: ${kim}`, targetType: 'Audit', targetId: denetim.id });
    }
}
