import { GECERLI_IZIN } from '../ekip/izin.dto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Audit, Prisma } from '@prisma/client';
import type { UygunlukSorgusu } from './dto/audit.dto';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { EFOR, GUNLUK_SAAT } from '../ekip/efor.dto';
import { etkinYetkili } from '../auth/permission.util';
import { gorulebilirDenetim } from './audit-access.util';
import { BagimsizlikService, type BagimsizlikHedefi } from './bagimsizlik.service';
import { icerikDegisebilir, planlayabilir } from './denetim-akisi';
import { DENETIM, DENETIM_ETKIN } from './denetim-durumu';
import { EKIP_ROLU, EKIP_ROLU_ADI, EkipRolu } from './denetim-ekibi';
import { PROGRAM, SONUCA_ACIK } from './program/program-akisi';
import { tarihYaz } from '../common/tarih';
import { bildir } from '../common/notification/bildir';

const KISI = { id: true, displayName: true, title: true, department: true, email: true } as const;

/** Denetim ekibinin tek kaynağı audit_team_member tablosudur; ekibi değiştiren her yol buradan geçer. */
@Injectable()
export class AuditTeamService {
    constructor(private prisma: PrismaService, private auditLogService: AuditLogService, private bagimsizlik: BagimsizlikService) { }

    /** Gerçekleşen gün elle yazılmaz; kişinin bu denetime yazdığı ve onaylanan efordan hesaplanır. */
    async ekip(auditId: string, user: any) {
        const denetim = await this.gorulebilir(auditId, user);
        const [uyeler, eforlar] = await Promise.all([
            this.prisma.auditTeamMember.findMany({ where: { auditId, aktif: true }, include: { user: { select: KISI } }, orderBy: { atanmaTarihi: 'asc' } }),
            this.prisma.auditTimesheet.groupBy({ by: ['userId'], where: { auditId, status: EFOR.ONAYLI }, _sum: { hours: true } }),
        ]);
        // Kişi ekibe girdikten sonra kaydedilen görev ya da beyan da burada görünür.
        const engeller = icerikDegisebilir(denetim.status) && this.planlar(denetim, user) ? await this.bagimsizlik.engeller(uyeler.map(u => u.userId), this.hedef(denetim)) : new Map<string, string>();
        const members = uyeler.map(u => ({ ...u, engel: engeller.get(u.userId) ?? null, gerceklesenGun: Math.round(Number(eforlar.find(e => e.userId === u.userId)?._sum.hours ?? 0) / GUNLUK_SAAT * 10) / 10 }));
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
        await this.atanabilir([data.userId], this.hedef(denetim), data.allowCapacityOverlap);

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
     * Ekipteki kişinin yerine başkasını geçirir: rolü, planlanan günü ve sonucu onaya gitmemiş test adımları yeni kişiye geçer.
     * Onaya gönderilmiş adım hazırlayanın üzerinde kalır; yeni kişi onu onaylarken hazırlayan sayılmaz.
     */
    async devret(auditId: string, eskiId: string, yeniId: string, cakismaKabul: boolean | undefined, user: any) {
        const denetim = await this.degistirilebilir(auditId, user);
        const satirlar = await this.prisma.auditTeamMember.findMany({ where: { auditId, userId: { in: [eskiId, yeniId] } } });
        const eski = satirlar.find(s => s.userId === eskiId && s.aktif), yeni = satirlar.find(s => s.userId === yeniId);
        if (!eski) throw new ConflictException('Kişi artık bu denetimin ekibinde değil.');
        const gozetim = eski.rol === EKIP_ROLU.GOZETIM;
        if (yeni?.aktif && gozetim) throw new BadRequestException('Seçilen kişi bu denetimin ekibinde olduğu için gözetim sorumlusu olamaz.');
        if (yeni?.aktif && yeni.rol === EKIP_ROLU.GOZETIM) throw new BadRequestException('Seçilen kişi bu denetimin gözetim sorumlusu olduğu için çalışmayı devralamaz.');
        if (!yeni?.aktif) await this.atanabilir([yeniId], this.hedef(denetim), cakismaKabul);

        await this.prisma.$transaction(async tx => {
            await tx.auditTeamMember.update({ where: { id: eski.id }, data: { aktif: false } });
            const rol = yeni?.aktif && eski.rol === EKIP_ROLU.UYE ? yeni.rol : eski.rol, planlananGun = eski.planlananGun + (yeni?.aktif ? yeni.planlananGun : 0);
            if (yeni) await tx.auditTeamMember.update({ where: { id: yeni.id }, data: { rol, planlananGun, ...(!yeni.aktif && { aktif: true, atanmaTarihi: new Date() }) } });
            else await tx.auditTeamMember.create({ data: { auditId, userId: yeniId, rol, planlananGun } });
            if (gozetim) await tx.audit.update({ where: { id: auditId }, data: { supervisorId: yeniId, supervisor: null } });
            else {
                await tx.auditProgram.updateMany({ where: { auditId, sorumluId: eskiId, onayDurumu: { not: PROGRAM.ONAYLANDI } }, data: { sorumluId: yeniId } });
                await tx.auditTest.updateMany({ where: { assigneeId: eskiId, status: { in: SONUCA_ACIK }, program: { auditId } }, data: { assigneeId: yeniId } });
            }
        });
        if (!yeni?.aktif) await this.gorevlendirmeBildir(denetim, [yeniId], user);
    }

    /** Süren denetimin bulgusunu ekipteki biri izler; tamamlanan denetimde bağımsızlık kuralı aranır. */
    async bulguDevralabilir(auditId: string, kisiId: string) {
        const denetim = await this.prisma.audit.findUniqueOrThrow({ where: { id: auditId } });
        if (denetim.status !== DENETIM.TAMAMLANDI) {
            const ekipte = denetim.supervisorId === kisiId || await this.prisma.auditTeamMember.count({ where: { auditId, userId: kisiId, aktif: true } });
            if (!ekipte) throw new BadRequestException('Seçilen kişi bu denetimin ekibinde değil. Önce denetim görevini devredin.');
            return;
        }
        // Takip bugün yapılacağı için bağımsızlık bugüne göre aranır.
        const engel = (await this.bagimsizlik.engeller([kisiId], { ...this.hedef(denetim), baslangic: null, bitis: null })).get(kisiId);
        if (engel) throw new ForbiddenException(`Seçilen kişi bu bulguyu izleyemez: ${engel}.`);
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
    async atanabilir(kisiler: string[], h: BagimsizlikHedefi, cakismaKabul?: boolean) {
        const kimlikler = [...new Set(kisiler)];
        if (!kimlikler.length) return;
        const uygun = await this.prisma.user.findMany({ where: { AND: [etkinYetkili('AUDIT:EDIT'), { id: { in: kimlikler } }] }, select: { id: true, displayName: true } });
        if (uygun.length !== kimlikler.length) throw new BadRequestException('Seçilen kişilerden biri denetimde görev alamaz: hesabı kapalı ya da teftiş yetkisi yok.');
        const engeller = await this.bagimsizlik.engeller(kimlikler, h);
        if (engeller.size) throw new ForbiddenException(`Görevlendirilemeyenler: ${uygun.filter(k => engeller.has(k.id)).map(k => `${k.displayName} (${engeller.get(k.id)})`).join(', ')}.`);
        if (!cakismaKabul) await this.takvimUygunMu(uygun, h);
    }

    async gorevlendirmeBildir(denetim: { id: string; auditCode: string | null; title: string }, kisiler: string[], user: any) {
        await bildir(this.prisma, kisiler.filter(id => id !== user.id), {
            title: 'Yeni denetim görevi', type: 'warning', category: 'Denetim', link: `/audit/audits/${denetim.id}`,
            description: `${denetim.auditCode || denetim.title} denetiminde görevlendirildiniz.${getActiveGovernanceConfig().workflow.requireAuditDeclaration ? ' Çalışmaya başlamadan önce bu denetim için bağımsızlık beyanınızı verin.' : ''}`,
        });
    }

    private async takvimUygunMu(kisiler: { id: string; displayName: string | null }[], h: BagimsizlikHedefi) {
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
        const gun = (t: Date) => tarihYaz(t);
        const satirlar = kisiler.map(k => {
            const isler = [...new Set(gorevler.filter(g => g.userId === k.id).map(g => g.audit.auditCode || g.audit.title))];
            return { ad: k.displayName, nedenler: [...isler.map(i => `${i} denetiminde görevli`), ...izinler.filter(i => i.userId === k.id).map(i => `${gun(i.startDate)} - ${gun(i.endDate)} izinli`)] };
        }).filter(k => k.nedenler.length).map(k => `${k.ad} (${k.nedenler.join(', ')})`);
        if (satirlar.length) throw new ConflictException({ code: 'TAKVIM_CAKISMASI', message: `Denetim tarihlerinde uygun olmayanlar: ${satirlar.join(', ')}.` });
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

    private planlar = (d: Audit, user: any) => planlayabilir({ durum: d.status, olusturanId: d.creatorId, gozetimSorumlusuId: d.supervisorId }, user);
    private hedef = (d: Audit): BagimsizlikHedefi => ({ auditId: d.id, tur: d.type, birim: d.department, birimId: d.auditableUnitId, baslangic: d.plannedStartDate, bitis: d.plannedEndDate });

    /** Görev seçilirken kimlerin bağımsızlık nedeniyle seçilemeyeceği */
    async uygunOlmayanlar({ birimId, tur, baslangic, bitis, auditId }: UygunlukSorgusu) {
        const [birim, kisiler] = await Promise.all([
            this.prisma.auditableUnit.findUnique({ where: { id: birimId }, select: { name: true } }), this.prisma.user.findMany({ where: etkinYetkili('AUDIT:EDIT'), select: { id: true } }),
        ]);
        if (!birim) throw new NotFoundException('Birim bulunamadı.');
        const engeller = await this.bagimsizlik.engeller(kisiler.map(k => k.id), { auditId, tur, birim: birim.name, birimId, baslangic: baslangic ? new Date(baslangic) : null, bitis: bitis ? new Date(bitis) : null });
        return [...engeller].map(([userId, neden]) => ({ userId, neden }));
    }

    private async gorulebilir(auditId: string, user: any) {
        const denetim = await this.prisma.audit.findFirst({ where: { AND: [{ id: auditId, isDeleted: false }, gorulebilirDenetim(user)] } });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        return denetim;
    }

    private async degistirilebilir(auditId: string, user: any) {
        const denetim = await this.gorulebilir(auditId, user);
        if (!this.planlar(denetim, user)) {
            throw new ForbiddenException('Denetim ekibini yalnızca gözetim sorumlusu ya da müdür değiştirebilir.');
        }
        if (!icerikDegisebilir(denetim.status)) throw new BadRequestException(`"${denetim.status}" durumundaki denetimin ekibi değiştirilemez.`);
        return denetim;
    }

    private kaydet(denetim: { id: string; auditCode: string | null; title: string }, action: string, kim: string) {
        return this.auditLogService.createLog({ action, details: `${denetim.auditCode || denetim.title}: ${kim}`, targetType: 'Audit', targetId: denetim.id });
    }
}
