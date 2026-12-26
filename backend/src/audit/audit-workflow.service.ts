import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Audit, Prisma } from '@prisma/client';
import { ozelligi } from '../common/listeler/listeler';
import { PrismaService } from '../common/prisma.service';
import { ekDurumu, ekOnayIster } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { AuditLogService } from '../common/logs/audit-log.service';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { etkinYetkili } from '../auth/permission.util';
import { ImzaService } from '../imza/imza.service';
import { DenetimBelgeleriService } from './belge/denetim-belgeleri.service';
import { gorulebilirDenetim } from './audit-access.util';
import { calisabilir, DENETIM_AKISI, DENETIM_ISLEMLERI, DenetimBaglami, DenetimIslemi, icerikDegisebilir, planDegisebilir, planlayabilir } from './denetim-akisi';
import { EKIP_ROLU } from './denetim-ekibi';
import { DENETIM } from './denetim-durumu';
import { KAGIT, kagitKosulu } from './kagit/kagit-akisi';
import { ADIM, PROGRAM, SONUCA_ACIK } from './program/program-akisi';
import { BULGU } from './finding-workflow';
import { tarihYaz } from '../common/tarih';

type EkipliAudit = Audit & { teamMembers: Array<{ userId: string; rol: string; user: { displayName: string | null } }> };

/** Denetimin durumunu değiştiren tek yer. Kurallar denetim-akisi.ts içindedir. */
@Injectable()
export class AuditWorkflowService implements OnModuleInit {
    private readonly logger = new Logger(AuditWorkflowService.name);

    constructor(private prisma: PrismaService, private auditLogService: AuditLogService, private belgeler: DenetimBelgeleriService, private imzalar: ImzaService) { }

    onModuleInit() {
        akisBagla('DENETIM', {
            targetType: 'Audit',
            oku: async (id, user) => { const { denetim, baglam } = await this.yukle(id, user); return { baglam, ayar: getActiveGovernanceConfig().workflow, ad: denetim.auditCode || denetim.title, link: `/audit/audits/${id}` }; },
            bekleyenler: durumlar => this.prisma.audit.findMany({ where: { isDeleted: false, status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...d }) => ({ ...d, durum }))),
        });
    }

    /** Kullanıcının bu denetimde yapabileceği işlemler ve değiştirebileceği bölümler */
    async sunulanlar(id: string, user: any) {
        const { denetim, baglam, sureTalebi } = await this.yukle(id, user);
        const calisir = calisabilir(baglam, user) && icerikDegisebilir(denetim.status);
        const planlar = planlayabilir(baglam, user) && icerikDegisebilir(denetim.status);
        return {
            durum: denetim.status,
            icerikDuzenlenebilir: calisir,
            ekipDuzenlenebilir: planlar,
            planDuzenlenebilir: planlar && planDegisebilir(denetim.status),
            sureTalebi,
            beyan: await this.kisininBeyani(denetim, user),
            islemler: DENETIM_AKISI.sunulan(baglam, user, getActiveGovernanceConfig().workflow),
        };
    }

    /** Oturum sahibi ekipteyse bu denetim için verdiği beyan; ekipte değilse null */
    private async kisininBeyani(denetim: EkipliAudit, user: any): Promise<{ durum: string | null; not: string | null } | null> {
        if (!denetim.teamMembers.some(u => u.userId === user.id)) return null;
        const beyan = await this.prisma.independenceDeclaration.findFirst({
            where: { auditId: denetim.id, userId: user.id }, orderBy: { declaredAt: 'desc' }, select: { status: true, reviewNotes: true },
        });
        return { durum: beyan?.status ?? null, not: beyan?.reviewNotes ?? null };
    }

    async uygula(id: string, islem: DenetimIslemi, not: string | undefined, user: any) {
        if (islem === 'SURE_UZAT') throw new BadRequestException('Süre uzatma talebi yeni bitiş tarihiyle birlikte gönderilir.');
        const { denetim, baglam } = await this.yukle(id, user);
        const metin = DENETIM_AKISI.denetle(islem, baglam, user, getActiveGovernanceConfig().workflow, not, 'Denetimin');
        if (islem === 'SURE_ONAY' || islem === 'SURE_RED' || islem === 'SURE_GERI_CEK') return this.sureKarari(denetim, islem, metin, user);

        const { hedef, veri } = await this.sonuc(denetim, islem, metin, user);
        const { count } = await this.prisma.audit.updateMany({ where: { id, status: denetim.status, isDeleted: false }, data: { ...veri, status: hedef } });
        if (count === 0) throw new ConflictException('Denetim bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        if (islem === 'TAMAMLA') {
            await this.evreniGuncelle(denetim);
            // Denetim tamamlanmıştır; rapor imzaya açılamazsa müdür rapor sekmesinden yeniden açar.
            await this.belgeler.imzayaAc(id, user).catch(e => this.logger.error(`Rapor imzaya açılamadı (${denetim.auditCode ?? id})`, e?.stack));
        }
        if (islem === 'YENIDEN_AC') await this.imzalar.gecersizKil('Audit', id);

        await this.kaydet(denetim, DENETIM_ISLEMLERI[islem].kayit, `"${denetim.status}" durumundan "${hedef}" durumuna alındı.${metin ? ` Not: ${metin}` : ''}`);
        await this.ilgililereBildir(denetim, islem, hedef, metin, user);
        await akisIlerledi('DENETIM', id);
        return { success: true, durum: hedef };
    }

    async sureUzatmaIste(id: string, data: { yeniBitis: string; gerekce: string }, user: any) {
        const { denetim, baglam } = await this.yukle(id, user);
        DENETIM_AKISI.denetle('SURE_UZAT', baglam, user, getActiveGovernanceConfig().workflow, data.gerekce, 'Denetimin');
        if (!denetim.plannedEndDate) throw new BadRequestException('Denetimin planlanan bitiş tarihi yok.');
        const yeni = new Date(data.yeniBitis);
        if (yeni <= denetim.plannedEndDate) throw new BadRequestException('Yeni bitiş tarihi şu anki bitiş tarihinden sonra olmalı.');
        const talep = await this.prisma.auditExtensionRequest.create({
            data: { auditId: id, currentEndDate: denetim.plannedEndDate, requestedEndDate: yeni, reason: data.gerekce.trim(), requestedById: user.id },
        });
        await this.kaydet(denetim, DENETIM_ISLEMLERI.SURE_UZAT.kayit, `Bitiş tarihinin ${tarihYaz(yeni)} olması istendi. Gerekçe: ${talep.reason}`);
        await this.bildir(await this.yetkililer('AUDIT:PLAN_APPROVE'), denetim, 'Süre uzatma talebi', talep.reason, 'warning', user);
        return talep;
    }

    /** Saha adımları ilerledikçe denetimin ilerleme oranını günceller. */
    async ilerlemeyiGuncelle(auditId: string) {
        await this.prisma.audit.updateMany({ where: { id: auditId, status: DENETIM.SAHADA }, data: { progress: await this.sahaIlerlemesi(auditId) } });
    }

    private async sahaIlerlemesi(auditId: string) {
        const [toplam, biten] = await Promise.all([
            this.prisma.auditTest.count({ where: { program: { auditId } } }),
            this.prisma.auditTest.count({ where: { program: { auditId }, status: ADIM.ONAYLANDI } }),
        ]);
        return 25 + (toplam ? Math.round((biten / toplam) * 50) : 0);
    }

    private async yukle(id: string, user: any): Promise<{ denetim: EkipliAudit; baglam: DenetimBaglami; sureTalebi: any }> {
        const denetim = await this.prisma.audit.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] },
            include: { teamMembers: { where: { aktif: true }, select: { userId: true, rol: true, user: { select: { displayName: true } } } } },
        });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');

        const bulgu = (ek: Prisma.FindingWhereInput) => this.prisma.finding.count({ where: { auditId: id, isDeleted: false, ...ek } });
        // İtirazı reddedildiği için birimden yanıt beklenen bulgu onaylı bulgudur.
        const onaysiz = (durumlar: string[]) => bulgu({ status: { in: durumlar }, NOT: { status: BULGU.REVIZYON, notificationDate: { not: null } } });
        const hazirlikta = [BULGU.TASLAK, BULGU.GOZETIMDE, BULGU.REVIZYON, BULGU.SILME_ONAYINDA];
        const [onaylayanlar, silmeOnaylayanlar, beyanlar, onayliProgram, onaysizProgram, bitmeyenAdim, onaysizAdim, hazirlananBulgu, onaysizBulgu, onaysizKagit, tebligliBulgu, sureTalebi] = await Promise.all([
            this.yetkililer('AUDIT:AUDIT_APPROVE'),
            this.yetkililer('AUDIT:DELETE_APPROVE'),
            this.prisma.independenceDeclaration.findMany({ where: { auditId: id, status: 'Onaylandı' }, select: { userId: true } }),
            this.prisma.auditProgram.count({ where: { auditId: id, onayDurumu: PROGRAM.ONAYLANDI } }),
            this.prisma.auditProgram.count({ where: { auditId: id, onayDurumu: { not: PROGRAM.ONAYLANDI } } }),
            this.prisma.auditTest.count({ where: { program: { auditId: id }, status: { in: SONUCA_ACIK } } }),
            this.prisma.auditTest.count({ where: { program: { auditId: id }, status: { not: ADIM.ONAYLANDI } } }),
            onaysiz(hazirlikta),
            onaysiz([...hazirlikta, BULGU.MUDURDE]),
            this.prisma.auditWorkpaper.count({ where: { ...kagitKosulu, auditId: id, status: { not: KAGIT.ONAYLANDI } } }),
            bulgu({ notificationDate: { not: null } }),
            this.prisma.auditExtensionRequest.findFirst({
                where: { auditId: id, status: 'Beklemede' },
                select: { id: true, currentEndDate: true, requestedEndDate: true, reason: true, requestedById: true, createdAt: true, requestedBy: { select: { displayName: true } } },
            }),
        ]);
        const uyeler = denetim.teamMembers.filter(u => u.rol !== EKIP_ROLU.GOZETIM);
        const zorunlu: Array<[string, unknown]> = [
            ['denetim başlığı', denetim.title?.trim()], ['denetlenecek birim', denetim.department?.trim()],
            ['planlanan başlangıç', denetim.plannedStartDate], ['planlanan bitiş', denetim.plannedEndDate], ['müfettiş', uyeler.length],
        ];
        return {
            denetim,
            sureTalebi,
            baglam: {
                durum: denetim.status, ek: await ekDurumu(this.prisma, 'DENETIM', denetim),
                olusturanId: denetim.creatorId,
                gozetimSorumlusuId: denetim.supervisorId,
                ekip: uyeler.map(u => u.userId),
                onaylayanlar,
                silmeOnaylayanlar,
                silmeTalepEdenId: denetim.deletionRequestedById,
                gozdenGecirenId: denetim.reviewedById,
                eksikAlanlar: zorunlu.filter(([, deger]) => !deger).map(([ad]) => ad),
                beyaniEksikler: denetim.teamMembers.filter(u => !beyanlar.some(b => b.userId === u.userId)).map(u => u.user.displayName || 'Kullanıcı'),
                onayliProgram, onaysizProgram, bitmeyenAdim, onaysizAdim, hazirlananBulgu, onaysizBulgu, onaysizKagit, tebligliBulgu,
                bekleyenSureTalebi: sureTalebi ? { isteyenId: sureTalebi.requestedById } : null,
            },
        };
    }

    private async sonuc(d: EkipliAudit, islem: DenetimIslemi, metin: string | null, user: any): Promise<{ hedef: string; veri: Prisma.AuditUncheckedUpdateManyInput }> {
        const simdi = new Date();
        const silmeyiTemizle = { previousStatus: null, deletionRequestedById: null, deletionReason: null, deletionComment: null };
        switch (islem) {
            case 'PLANLA': return { hedef: DENETIM.PLANLANDI, veri: { progress: 10 } };
            case 'TASLAGA_AL':
            case 'YENIDEN_PLANLA': return { hedef: DENETIM.TASLAK, veri: { progress: 0 } };
            case 'BASLAT': return { hedef: DENETIM.SAHADA, veri: { progress: await this.sahaIlerlemesi(d.id), actualStartDate: d.actualStartDate ?? simdi } };
            case 'INCELEMEYE_GONDER': return { hedef: DENETIM.INCELEMEDE, veri: { progress: 80, reviewedById: null } };
            case 'SAHAYA_IADE': return { hedef: DENETIM.SAHADA, veri: { progress: await this.sahaIlerlemesi(d.id), reviewedById: null } };
            case 'MUDURE_GONDER': return { hedef: DENETIM.MUDURDE, veri: { progress: 90, reviewedById: user.id } };
            case 'MUDUR_IADE': return { hedef: DENETIM.INCELEMEDE, veri: { progress: 80, reviewedById: null } };
            case 'TAMAMLA': return { hedef: DENETIM.TAMAMLANDI, veri: { progress: 100, actualEndDate: simdi } };
            case 'YENIDEN_AC': return { hedef: DENETIM.SAHADA, veri: { progress: await this.sahaIlerlemesi(d.id), actualEndDate: null, reviewedById: null } };
            case 'IPTAL_ET': return { hedef: DENETIM.IPTAL, veri: {} };
            case 'SILME_TALEBI': return {
                hedef: DENETIM.SILME_ONAYINDA, veri: { previousStatus: d.status, deletionRequestedById: user.id, deletionReason: metin, deletionComment: null },
            };
            case 'GERI_CEK': return d.status === DENETIM.MUDURDE
                ? { hedef: DENETIM.INCELEMEDE, veri: { progress: 80, reviewedById: null } }
                : { hedef: DENETIM.SAHADA, veri: { progress: await this.sahaIlerlemesi(d.id) } };
            case 'SILME_GERI_CEK':
            case 'SILME_RED': return { hedef: d.previousStatus || DENETIM.PLANLANDI, veri: silmeyiTemizle };
            case 'SILME_ONAY': return { hedef: DENETIM.SILINDI, veri: { isDeleted: true, deletedAt: simdi, deletedById: user.id } };
            default: throw new BadRequestException('Bu işlem durum değiştirmez.');
        }
    }

    private async sureKarari(denetim: EkipliAudit, islem: 'SURE_ONAY' | 'SURE_RED' | 'SURE_GERI_CEK', metin: string | null, user: any) {
        const onay = islem === 'SURE_ONAY', geriCekildi = islem === 'SURE_GERI_CEK';
        await this.prisma.$transaction(async tx => {
            const talep = await tx.auditExtensionRequest.findFirst({ where: { auditId: denetim.id, status: 'Beklemede' } });
            const { count } = await tx.auditExtensionRequest.updateMany({
                where: { id: talep?.id ?? '', status: 'Beklemede' },
                data: geriCekildi ? { status: 'Geri Çekildi' } : { status: onay ? 'Onaylandı' : 'Reddedildi', notes: metin, reviewedById: user.id, reviewedAt: new Date() },
            });
            if (!talep || count === 0) throw new ConflictException('Bu talep daha önce karara bağlanmış.');
            if (onay) {
                await tx.audit.update({
                    where: { id: denetim.id }, data: { plannedEndDate: talep.requestedEndDate, endDate: talep.requestedEndDate.toISOString().slice(0, 10) },
                });
            }
            if (!geriCekildi) await this.bildir([talep.requestedById], denetim, onay ? 'Süre uzatma talebi onaylandı' : 'Süre uzatma talebi reddedildi', metin, onay ? 'success' : 'error', user, tx);
        });
        await this.kaydet(denetim, DENETIM_ISLEMLERI[islem].kayit, metin ? `Not: ${metin}` : geriCekildi ? 'Talep karara bağlanmadan geri çekildi.' : 'Karar kaydedildi.');
        return { success: true, durum: denetim.status };
    }

    /** Tamamlanan denetim, denetim evrenindeki birimin son ve sonraki denetim bilgisini günceller. */
    private async evreniGuncelle(d: EkipliAudit) {
        if (!d.auditableUnitId || ['DANISMANLIK', 'TAKIP'].includes(ozelligi('DENETIM_TURU', d.type) ?? '')) return;
        const birim = await this.prisma.auditableUnit.findUnique({ where: { id: d.auditableUnitId }, select: { auditCycle: true } });
        if (!birim) return;
        const bugun = new Date();
        const sonraki = birim.auditCycle ? new Date(bugun.getFullYear() + birim.auditCycle, bugun.getMonth(), bugun.getDate(), 12).toISOString().slice(0, 10) : undefined;
        await this.prisma.auditableUnit.update({
            where: { id: d.auditableUnitId },
            data: { lastAuditDate: bugun.toISOString().slice(0, 10), lastAuditId: d.id, lastAuditResult: d.opinion ?? undefined, nextAuditDate: sonraki },
        });
    }

    private async yetkililer(kod: Parameters<typeof etkinYetkili>[0]) {
        return (await this.prisma.user.findMany({ where: etkinYetkili(kod), select: { id: true } })).map(k => k.id);
    }

    private async ilgililereBildir(d: EkipliAudit, islem: DenetimIslemi, hedef: string, metin: string | null, user: any) {
        const ekip = d.teamMembers.map(u => u.userId);
        const gonder = (alicilar: Array<string | null>, baslik: string, tur = 'info') => this.bildir(alicilar, d, baslik, metin, tur, user);
        switch (islem) {
            case 'PLANLA': case 'TASLAGA_AL': return gonder(ekip, islem === 'PLANLA' ? 'Denetim plana alındı' : 'Denetim taslağa alındı');
            case 'BASLAT': return gonder(ekip, 'Denetim başladı');
            case 'INCELEMEYE_GONDER': return !ekOnayIster('DENETIM', 'MUDURE_GONDER', d.created_at) && gonder(d.supervisorId ? [d.supervisorId] : await this.yetkililer('AUDIT:FINDING_SUPERVISE'), 'Gözden geçirme bekleyen denetim', 'warning');
            case 'SAHAYA_IADE': return gonder(ekip, 'Denetim sahaya iade edildi', 'warning');
            case 'MUDURE_GONDER': return !ekOnayIster('DENETIM', 'TAMAMLA', d.created_at) && gonder(await this.yetkililer('AUDIT:AUDIT_APPROVE'), 'Müdür onayı bekleyen denetim', 'warning');
            case 'MUDUR_IADE': return gonder([...ekip, d.reviewedById], 'Denetim gözden geçirmeye iade edildi', 'warning');
            case 'TAMAMLA': return gonder(ekip, 'Denetim tamamlandı', 'success');
            case 'YENIDEN_AC': return gonder(ekip, 'Denetim yeniden açıldı', 'warning');
            case 'IPTAL_ET': return gonder(ekip, 'Denetim iptal edildi', 'warning');
            case 'SILME_TALEBI': return gonder(await this.yetkililer('AUDIT:DELETE_APPROVE'), 'Onay bekleyen silme talebi', 'warning');
            case 'SILME_ONAY': case 'SILME_RED': return gonder([d.deletionRequestedById], hedef === DENETIM.SILINDI ? 'Silme talebi onaylandı' : 'Silme talebi reddedildi');
        }
    }

    private async bildir(alicilar: Array<string | null>, d: Audit, baslik: string, metin: string | null, tur: string, user: any, db: Prisma.TransactionClient = this.prisma) {
        const kimlikler = [...new Set(alicilar)].filter((x): x is string => Boolean(x) && x !== user.id);
        if (!kimlikler.length) return;
        await db.notification.createMany({
            data: kimlikler.map(userId => ({
                userId, title: baslik, description: `${d.auditCode || d.title}${metin ? `: ${metin}` : ''}`, type: tur, category: 'Denetim', module: 'audit',
                link: baslik === 'Silme talebi onaylandı' ? '/audit/audits' : `/audit/audits/${d.id}`,
            })),
        });
    }

    private kaydet(d: Audit, action: string, details: string) {
        return this.auditLogService.createLog({ action, details: `"${d.auditCode || d.title}": ${details}`, targetType: 'Audit', targetId: d.id });
    }
}
