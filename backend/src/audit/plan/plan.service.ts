import { ekDurumu, ekOnayIster } from '../../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../../common/akis-ayari/ilerleme';
import { AKTIF, SONUC } from '../../control/kontrol';
import { UYARI_BITTI } from '../../alert-system/uyari-akisi';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { AuditPlan, AuditPlanItem, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { varsayilani } from '../../common/listeler/listeler';
import { PrismaService } from '../../common/prisma.service';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { isGunuSayisi } from '../../common/is-gunu';
import { dosyayiSakla, saklananDosya, saklananDosyayiSil } from '../../common/yuklenen-dosya';
import { etkinYetkili, yalnizBirimMi, yetkiliMi } from '../../auth/permission.util';
import { gorulebilirDenetim } from '../audit-access.util';
import { DENETIM } from '../denetim-durumu';
import { ACIK_SAYILMAYAN } from '../finding-workflow';
import { PlanGuncelleDto, PlanIslemDto, PlanOlusturDto, PlanSatiriDto, PlanSatiriGuncelleDto } from '../dto/plan.dto';
import { PLAN, PLAN_AKISI, PLAN_ISLEMLERI, PLAN_TURU, PlanBaglami, taslakPlaniGorebilir } from './plan-akisi';
import { planFarki, planGerceklesmesi, planaAlmaNedenleri } from './plan-hesap';

const BELGE_KLASORU = 'plans';
const ACIK_SURUMLER: string[] = [PLAN.TASLAK, PLAN.ONAYDA];
const DENETIM_OZETI = { id: true, auditCode: true, title: true, status: true, progress: true, plannedStartDate: true, plannedEndDate: true } as const;
type Donem = Pick<AuditPlan, 'kind' | 'startYear' | 'endYear'>;
const donemi = (p: Donem) => ({ kind: p.kind, startYear: p.startYear, endYear: p.endYear });
const donemAdi = (p: Donem) => (p.kind === PLAN_TURU.YILLIK ? `${p.startYear} Yılı` : `${p.startYear}-${p.endYear} Dönemi`);
const yilAraligi = (yil: number) => ({ gte: new Date(Date.UTC(yil, 0, 1)), lt: new Date(Date.UTC(yil + 1, 0, 1)) });
const bekleyenBelge = (dosya: string | null, ad: string | null) => (dosya ? { ad: ad ?? 'İmzalı plan' } : null);

/** Yıllık ve çok yıllık denetim planı: sürüm, satır, onay ve gerçekleşme. Denetimin kendisi AuditService'te açılır. */
@Injectable()
export class PlanService implements OnModuleInit {
    constructor(private prisma: PrismaService, private auditLogService: AuditLogService) { }

    onModuleInit() {
        akisBagla('DENETIM_PLANI', {
            targetType: 'AuditPlan',
            oku: async (id, user) => { const p = await this.bul(id, user); return { baglam: await this.baglam(p), ad: p.title, link: `/audit/plan/${id}` }; },
            bekleyenler: durumlar => this.prisma.auditPlan.findMany({ where: { status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...p }) => ({ ...p, durum }))),
        });
    }

    async listele(user: any) {
        const planlar = await this.prisma.auditPlan.findMany({
            where: this.gorulebilir(user),
            include: { items: { select: { plannedDays: true, audit: { select: { status: true } } } } },
            orderBy: [{ startYear: 'desc' }, { endYear: 'desc' }, { kind: 'desc' }, { versionNo: 'desc' }],
        });
        const adlar = await this.adlar(planlar.flatMap(p => [p.createdById, p.approvedById]));
        return planlar.map(({ items, signedDocumentPath, ...p }) => ({
            ...p,
            hazirlayan: adlar.get(p.createdById ?? '') ?? null,
            onaylayan: adlar.get(p.approvedById ?? '') ?? null,
            toplamGun: items.reduce((t, s) => t + s.plannedDays, 0),
            ...planGerceklesmesi(items),
        }));
    }

    async getir(id: string, user: any) {
        const plan = await this.bul(id, user);
        const satirlar = await this.prisma.auditPlanItem.findMany({
            where: { planId: id }, include: { audit: { select: DENETIM_OZETI } }, orderBy: [{ year: 'asc' }, { startDate: 'asc' }, { unitName: 'asc' }],
        });
        const yillik = plan.kind === PLAN_TURU.YILLIK;
        const taslakGorur = taslakPlaniGorebilir(user);
        const [baglam, surumler, gorunenler, adlar, kapasite, planDisi, dayanak] = await Promise.all([
            this.baglam(plan),
            this.prisma.auditPlan.findMany({
                where: { ...donemi(plan), ...(taslakGorur ? {} : { status: { notIn: ACIK_SURUMLER } }) }, orderBy: { versionNo: 'desc' },
                select: { id: true, versionNo: true, status: true, revisionReason: true, approvedAt: true, decisionNo: true, decisionDate: true },
            }),
            this.prisma.audit.findMany({
                where: { AND: [{ id: { in: satirlar.flatMap(s => s.auditId ?? []) } }, gorulebilirDenetim(user)] }, select: { id: true },
            }),
            this.adlar([plan.createdById, plan.submittedById, plan.approvedById]),
            taslakGorur ? this.kapasite(plan) : null,
            yillik ? this.planDisi(plan, satirlar, user) : [],
            yillik ? this.dayanak(plan) : null,
        ]);
        const { signedDocumentPath, signedDocumentName, ...genel } = plan;
        return {
            ...genel,
            belge: bekleyenBelge(signedDocumentPath, signedDocumentName),
            hazirlayan: adlar.get(plan.createdById ?? '') ?? null,
            gonderen: adlar.get(plan.submittedById ?? '') ?? null,
            onaylayan: adlar.get(plan.approvedById ?? '') ?? null,
            surumler, dayanak, kapasite, planDisi,
            gerceklesme: planGerceklesmesi(satirlar),
            // Kullanıcının açamayacağı denetimin yalnızca durumu görünür.
            satirlar: satirlar.map(({ audit, auditId, ...s }) => ({
                ...s, audit: audit && (gorunenler.some(g => g.id === auditId) ? audit : { status: audit.status, plannedStartDate: null, plannedEndDate: null }),
            })),
            duzenlenebilir: plan.status === PLAN.TASLAK && yetkiliMi(user, 'AUDIT:PLAN_MANAGE'),
            belgeYuklenebilir: plan.status === PLAN.ONAYDA && taslakGorur,
            denetimAcilabilir: yillik && plan.status === PLAN.ONAYLANDI && yetkiliMi(user, 'AUDIT:CREATE'),
            islemler: PLAN_AKISI.sunulan(baglam, user, null),
        };
    }

    async olustur(dto: PlanOlusturDto, user: any) {
        const yillik = dto.kind === PLAN_TURU.YILLIK;
        const donem = { kind: dto.kind, startYear: dto.startYear, endYear: yillik ? dto.startYear : dto.endYear };
        if (!yillik && (dto.endYear <= dto.startYear || dto.endYear - dto.startYear > 9)) {
            throw new BadRequestException('Çok yıllık plan en az iki, en fazla on yılı kapsar.');
        }
        const mevcut = await this.prisma.auditPlan.findFirst({ where: donem, orderBy: { versionNo: 'desc' } });
        if (mevcut) {
            throw new ConflictException(ACIK_SURUMLER.includes(mevcut.status)
                ? `${donemAdi(donem)} için hazırlanan bir plan zaten var.` : `${donemAdi(donem)} planı daha önce onaylanmış. Değişiklik için plan revizyonu açın.`);
        }
        const plan = await this.prisma.auditPlan.create({
            data: { ...donem, title: `${donemAdi(donem)} Denetim Planı`, description: dto.description?.trim() || null, createdById: user.id },
        });
        await this.kaydet(plan, 'Denetim planı oluşturuldu', 'Taslak açıldı.');
        return { id: plan.id };
    }

    async guncelle(id: string, dto: PlanGuncelleDto, user: any) {
        const plan = await this.taslak(id, user);
        await this.prisma.auditPlan.update({ where: { id }, data: { description: dto.description?.trim() || null } });
        await this.kaydet(plan, 'Denetim planı güncellendi', 'Açıklama değiştirildi.');
        return { success: true };
    }

    /** Denetim evrenindeki birimler, plana alınma nedenleriyle; nedeni çok ve riski yüksek olan başta */
    async oneriler(id: string, user: any) {
        const plan = await this.taslak(id, user);
        const yil = plan.startYear;
        const [birimler, bulgular, kontroller, uyarilar, dayanak, plandakiler] = await Promise.all([
            this.prisma.auditableUnit.findMany({
                where: { status: 'Aktif' },
                select: {
                    id: true, name: true, type: true, riskLevel: true, riskScore: true, mandatoryAudit: true, lastAuditDate: true, nextAuditDate: true,
                    auditCycle: true, estimatedDays: true, previousAuditDays: true,
                },
            }),
            this.prisma.finding.findMany({
                where: { isDeleted: false, status: { notIn: ACIK_SAYILMAYAN }, audit: { isDeleted: false, auditableUnitId: { not: null } } },
                select: { audit: { select: { auditableUnitId: true } } },
            }),
            this.prisma.controlItem.findMany({ where: { status: AKTIF, sonTestSonucu: SONUC.ETKIN_DEGIL }, select: { department: true } }),
            this.prisma.uyari.findMany({ where: { durum: { notIn: UYARI_BITTI }, risk_seviyesi: 'RED' }, select: { birimId: true } }),
            plan.kind === PLAN_TURU.YILLIK ? this.dayanak(plan) : null,
            this.prisma.auditPlanItem.findMany({ where: { planId: id }, select: { auditableUnitId: true } }),
        ]);
        const stratejik = dayanak
            ? new Set((await this.prisma.auditPlanItem.findMany({ where: { planId: dayanak.id, year: yil }, select: { auditableUnitId: true } })).map(s => s.auditableUnitId))
            : new Set<string>();
        const say = (anahtarlar: Array<string | null | undefined>) => {
            const sayac = new Map<string, number>();
            for (const a of anahtarlar) if (a) sayac.set(a, (sayac.get(a) ?? 0) + 1);
            return sayac;
        };
        const [bulguSayisi, kontrolSayisi, uyariSayisi] = [
            say(bulgular.map(b => b.audit?.auditableUnitId)), say(kontroller.map(k => k.department)), say(uyarilar.map(u => u.birimId)),
        ];
        const RISK: Record<string, number> = { Kritik: 4, Yüksek: 3, Orta: 2, Düşük: 1 };
        return birimler.map(b => ({
            id: b.id, name: b.name, type: b.type, riskLevel: b.riskLevel, riskScore: b.riskScore, lastAuditDate: b.lastAuditDate,
            onerilenGun: b.estimatedDays ?? b.previousAuditDays ?? null,
            planda: plandakiler.some(p => p.auditableUnitId === b.id),
            nedenler: planaAlmaNedenleri(b, yil, {
                acikBulgu: bulguSayisi.get(b.id) ?? 0, basarisizKontrol: kontrolSayisi.get(b.name) ?? 0, riskUyarisi: uyariSayisi.get(b.name) ?? 0,
                cokYillikPlanda: stratejik.has(b.id),
            }),
        })).sort((a, b) => b.nedenler.length - a.nedenler.length || (RISK[b.riskLevel] ?? 0) - (RISK[a.riskLevel] ?? 0) || a.name.localeCompare(b.name, 'tr'));
    }

    async satirEkle(id: string, satirlar: PlanSatiriDto[], user: any) {
        const plan = await this.taslak(id, user);
        const veri: Prisma.AuditPlanItemUncheckedCreateInput[] = [];
        for (const s of satirlar) {
            const denetim = s.auditId ? await this.planaAlinacakDenetim(plan, s.auditId, user) : null;
            const birim = await this.birim(denetim?.auditableUnitId ?? s.auditableUnitId ?? '');
            const alanlar = this.satirAlanlari(plan, {
                year: s.year ?? plan.startYear, startDate: s.startDate ?? denetim?.plannedStartDate, endDate: s.endDate ?? denetim?.plannedEndDate,
            });
            veri.push({
                planId: id, lineKey: randomUUID(), auditableUnitId: birim.id, unitName: birim.name, riskLevel: birim.riskLevel, auditId: denetim?.id ?? null,
                title: s.title?.trim() || denetim?.title || `${birim.name} ${alanlar.year} Yılı Denetimi`,
                auditType: s.auditType ?? denetim?.type ?? varsayilani('DENETIM_TURU', birim.type === 'Şube' ? 'SUBE' : 'BIRIM'),
                plannedDays: s.plannedDays ?? birim.estimatedDays ?? birim.previousAuditDays ?? 0, rationale: s.rationale?.trim() || null, ...alanlar,
            });
        }
        this.ayniBirimTekrari(plan, [...await this.prisma.auditPlanItem.findMany({ where: { planId: id } }), ...veri]);
        await this.prisma.auditPlanItem.createMany({ data: veri });
        await this.kaydet(plan, 'Plana denetim eklendi', veri.map(s => s.title).join('; '));
        return { eklenen: veri.length };
    }

    async satirGuncelle(id: string, satirId: string, dto: PlanSatiriGuncelleDto, user: any) {
        const plan = await this.taslak(id, user);
        const satir = await this.satir(id, satirId);
        if (dto.auditableUnitId && dto.auditableUnitId !== satir.auditableUnitId && satir.auditId) {
            throw new BadRequestException('Bu satırdan denetim açılmış; denetlenecek birim değiştirilemez.');
        }
        const birim = dto.auditableUnitId && dto.auditableUnitId !== satir.auditableUnitId ? await this.birim(dto.auditableUnitId) : null;
        const alanlar = this.satirAlanlari(plan, {
            year: dto.year ?? satir.year, startDate: dto.startDate === undefined ? satir.startDate : dto.startDate, endDate: dto.endDate === undefined ? satir.endDate : dto.endDate,
        });
        const veri = {
            ...(birim ? { auditableUnitId: birim.id, unitName: birim.name, riskLevel: birim.riskLevel } : {}), ...alanlar,
            title: dto.title?.trim() || satir.title, auditType: dto.auditType ?? satir.auditType, plannedDays: dto.plannedDays ?? satir.plannedDays,
            rationale: dto.rationale === undefined ? satir.rationale : dto.rationale.trim() || null,
        };
        const digerleri = await this.prisma.auditPlanItem.findMany({ where: { planId: id, id: { not: satirId } } });
        this.ayniBirimTekrari(plan, [...digerleri, { ...satir, ...veri }]);
        await this.prisma.auditPlanItem.update({ where: { id: satirId }, data: veri });
        await this.kaydet(plan, 'Plandaki denetim güncellendi', veri.title);
        return { success: true };
    }

    async satirCikar(id: string, satirId: string, user: any) {
        const plan = await this.taslak(id, user);
        const satir = await this.satir(id, satirId);
        const denetim = satir.auditId ? await this.prisma.audit.findUnique({ where: { id: satir.auditId }, select: { status: true, isDeleted: true } }) : null;
        const cikabilir: string[] = [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.IPTAL];
        if (denetim && !denetim.isDeleted && !cikabilir.includes(denetim.status)) {
            throw new BadRequestException('Saha çalışması başlamış ya da tamamlanmış denetim plandan çıkarılamaz.');
        }
        await this.prisma.auditPlanItem.delete({ where: { id: satirId } });
        await this.kaydet(plan, 'Denetim plandan çıkarıldı', satir.title);
        return { success: true };
    }

    /** Sürümün, kendinden önceki sürüme göre farkı */
    async karsilastir(id: string, user: any) {
        const plan = await this.bul(id, user);
        const onceki = await this.prisma.auditPlan.findFirst({
            where: { ...donemi(plan), versionNo: { lt: plan.versionNo } }, orderBy: { versionNo: 'desc' }, include: { items: true },
        });
        if (!onceki) return null;
        const satirlar = await this.prisma.auditPlanItem.findMany({ where: { planId: id }, orderBy: { startDate: 'asc' } });
        return { oncekiSurum: onceki.versionNo, ...planFarki(onceki.items, satirlar) };
    }

    async islem(id: string, dto: PlanIslemDto, user: any): Promise<{ success: true; planId: string | null }> {
        const plan = await this.bul(id, user);
        const metin = PLAN_AKISI.denetle(dto.islem, await this.baglam(plan), user, null, dto.not, 'Planın');
        const simdi = new Date();
        let planId: string | null = id;
        const gec = async (db: Prisma.TransactionClient, veri: Prisma.AuditPlanUncheckedUpdateManyInput) => {
            const { count } = await db.auditPlan.updateMany({ where: { id, status: plan.status }, data: veri });
            if (count === 0) throw new ConflictException('Plan bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        };
        switch (dto.islem) {
            case 'ONAYA_GONDER':
                await gec(this.prisma, {
                    status: PLAN.ONAYDA, submittedById: user.id, submittedAt: simdi, returnReason: null,
                    strategicPlanId: plan.kind === PLAN_TURU.YILLIK ? (await this.dayanak(plan))?.id ?? null : null,
                });
                break;
            case 'GERI_CEK':
            case 'IADE_ET':
                // İade edilen planın imzalı nüshası artık geçerli değildir.
                await gec(this.prisma, {
                    status: PLAN.TASLAK, submittedAt: null, signedDocumentPath: null, signedDocumentName: null, returnReason: dto.islem === 'IADE_ET' ? metin : null,
                });
                saklananDosyayiSil(BELGE_KLASORU, plan.signedDocumentPath);
                break;
            case 'ONAYLA': {
                const kararTarihi = new Date(dto.kararTarihi!);
                if (kararTarihi > simdi) throw new BadRequestException('Karar tarihi ileri bir tarih olamaz.');
                await this.prisma.$transaction(async tx => {
                    await tx.auditPlan.updateMany({ where: { ...donemi(plan), status: PLAN.ONAYLANDI }, data: { status: PLAN.KALKTI } });
                    await gec(tx, { status: PLAN.ONAYLANDI, approvedById: user.id, approvedAt: simdi, decisionNo: dto.kararNo!.trim(), decisionDate: kararTarihi });
                });
                break;
            }
            case 'REVIZYON': planId = await this.revizyonAc(plan, metin!, user); break;
            case 'SIL':
                await this.prisma.auditPlan.delete({ where: { id } });
                saklananDosyayiSil(BELGE_KLASORU, plan.signedDocumentPath);
                planId = null;
                break;
        }
        const ek = dto.islem === 'ONAYLA' ? `Karar no: ${dto.kararNo!.trim()}` : metin ? `Not: ${metin}` : '';
        await this.kaydet(plan, PLAN_ISLEMLERI[dto.islem].kayit, ek);
        await this.bildir(plan, dto.islem, metin, user);
        await akisIlerledi('DENETIM_PLANI', id);
        return { success: true, planId };
    }

    async belgeYukle(id: string, file: Express.Multer.File | undefined, user: any) {
        const plan = await this.bul(id, user);
        if (plan.status !== PLAN.ONAYDA) throw new BadRequestException('İmzalı belge, plan onay beklerken yüklenir.');
        const { dosya, ad } = dosyayiSakla(file, BELGE_KLASORU, ['.pdf']);
        await this.prisma.auditPlan.update({ where: { id }, data: { signedDocumentPath: dosya, signedDocumentName: ad } });
        saklananDosyayiSil(BELGE_KLASORU, plan.signedDocumentPath);
        await this.kaydet(plan, 'İmzalı plan belgesi yüklendi', ad);
        return { ad };
    }

    async belge(id: string, user: any) {
        const plan = await this.bul(id, user);
        const yol = saklananDosya(BELGE_KLASORU, plan.signedDocumentPath);
        if (!yol) throw new NotFoundException('İmzalı plan belgesi bulunamadı.');
        return { yol, ad: plan.signedDocumentName ?? 'İmzalı Denetim Planı.pdf' };
    }

    // ---- Denetim açılışı ----

    /**
     * Açılacak denetimin bağlanacağı plan satırı. Satır verilmediyse yürürlükteki planda aynı birim ve tür için
     * henüz açılmamış tek satır aranır; bulunamazsa denetim plan dışıdır.
     */
    async denetiminSatiri(secim: { satirId?: string; birimId: string; tur: string; baslangic: Date | null }): Promise<AuditPlanItem | null> {
        const acilmamis: Prisma.AuditPlanItemWhereInput = {
            plan: { kind: PLAN_TURU.YILLIK, status: PLAN.ONAYLANDI },
            OR: [{ auditId: null }, { audit: { OR: [{ status: DENETIM.IPTAL }, { isDeleted: true }] } }],
        };
        if (secim.satirId) {
            const satir = await this.prisma.auditPlanItem.findFirst({ where: { AND: [acilmamis, { id: secim.satirId }] } });
            if (!satir) throw new ConflictException('Bu plan satırından denetim açılamaz: plan yürürlükte değil ya da denetim daha önce açılmış.');
            if (satir.auditableUnitId !== secim.birimId) throw new BadRequestException('Denetlenecek birim plandaki birimden farklı.');
            return satir;
        }
        const yil = (secim.baslangic ?? new Date()).getUTCFullYear();
        const adaylar = await this.prisma.auditPlanItem.findMany({
            where: { AND: [acilmamis, { year: yil, auditableUnitId: secim.birimId, auditType: secim.tur }] }, take: 2,
        });
        return adaylar.length === 1 ? adaylar[0] : null;
    }

    /** Denetimi plan satırına bağlar; hazırlanan revizyondaki aynı satır da güncellenir. */
    async satiraBagla(db: Prisma.TransactionClient, satir: AuditPlanItem, auditId: string) {
        const { count } = await db.auditPlanItem.updateMany({ where: { id: satir.id, auditId: satir.auditId }, data: { auditId } });
        if (count === 0) throw new ConflictException('Bu plan satırından az önce başka bir denetim açıldı.');
        await db.auditPlanItem.updateMany({ where: { lineKey: satir.lineKey, plan: { status: { in: ACIK_SURUMLER } } }, data: { auditId } });
    }

    /** Yılın yürürlükteki planının gerçekleşmesi; onaylı plan yoksa null */
    async yilGerceklesmesi(yil: number) {
        const plan = await this.prisma.auditPlan.findFirst({
            where: { kind: PLAN_TURU.YILLIK, startYear: yil, status: PLAN.ONAYLANDI }, include: { items: { select: { audit: { select: { status: true } } } } },
        });
        return plan ? planGerceklesmesi(plan.items) : null;
    }

    // ---- Yardımcılar ----

    private gorulebilir(user: any): Prisma.AuditPlanWhereInput {
        if (yalnizBirimMi(user)) throw new ForbiddenException('Denetim planını görme yetkiniz yok.');
        return taslakPlaniGorebilir(user) ? {} : { status: { notIn: ACIK_SURUMLER } };
    }

    private async bul(id: string, user: any): Promise<AuditPlan> {
        const plan = await this.prisma.auditPlan.findFirst({ where: { AND: [{ id }, this.gorulebilir(user)] } });
        if (!plan) throw new NotFoundException('Denetim planı bulunamadı.');
        return plan;
    }

    private async taslak(id: string, user: any): Promise<AuditPlan> {
        const plan = await this.bul(id, user);
        if (plan.status !== PLAN.TASLAK) {
            throw new BadRequestException(plan.status === PLAN.ONAYDA ? 'Onay bekleyen plan değiştirilemez; önce geri çekin.' : 'Onaylanmış plan değiştirilemez. Değişiklik için plan revizyonu açın.');
        }
        return plan;
    }

    private async satir(planId: string, id: string) {
        const satir = await this.prisma.auditPlanItem.findFirst({ where: { id, planId } });
        if (!satir) throw new NotFoundException('Plandaki denetim bulunamadı.');
        return satir;
    }

    private async birim(id: string) {
        const birim = await this.prisma.auditableUnit.findUnique({
            where: { id }, select: { id: true, name: true, type: true, riskLevel: true, estimatedDays: true, previousAuditDays: true },
        });
        if (!birim) throw new BadRequestException('Denetlenecek birim denetim evreninde bulunamadı.');
        return birim;
    }

    private satirAlanlari(plan: AuditPlan, s: { year: number; startDate?: string | Date | null; endDate?: string | Date | null }) {
        const startDate = s.startDate ? new Date(s.startDate) : null;
        const endDate = s.endDate ? new Date(s.endDate) : null;
        const year = plan.kind === PLAN_TURU.YILLIK ? plan.startYear : s.year;
        if (year < plan.startYear || year > plan.endYear) throw new BadRequestException(`Yıl, ${plan.startYear}-${plan.endYear} arasında olabilir.`);
        if (startDate && startDate.getUTCFullYear() !== year) throw new BadRequestException(`Başlangıç tarihi ${year} yılı dışında olamaz.`);
        if (startDate && endDate && endDate < startDate) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
        return { year, startDate, endDate };
    }

    /** Aynı birim aynı yıl birden çok kez, ancak farklı türde ya da farklı tarihte denetlenebilir. */
    private ayniBirimTekrari(plan: AuditPlan, satirlar: Array<Pick<Prisma.AuditPlanItemUncheckedCreateInput, 'auditableUnitId' | 'unitName' | 'year' | 'auditType' | 'startDate'>>) {
        const gorulen = new Set<string>();
        for (const s of satirlar) {
            const gun = plan.kind === PLAN_TURU.YILLIK && s.startDate ? new Date(s.startDate).toISOString().slice(0, 10) : '';
            const anahtar = [s.auditableUnitId, s.year, s.auditType, gun].join('|');
            if (gorulen.has(anahtar)) throw new ConflictException(`${s.unitName} için aynı türde bir denetim planda zaten var.`);
            gorulen.add(anahtar);
        }
    }

    private async planaAlinacakDenetim(plan: AuditPlan, auditId: string, user: any) {
        const denetim = plan.kind === PLAN_TURU.YILLIK
            ? await this.prisma.audit.findFirst({ where: { AND: [{ id: auditId, isDeleted: false }, gorulebilirDenetim(user)] } }) : null;
        if (!denetim?.auditableUnitId) throw new BadRequestException('Bu denetim plana alınamaz.');
        if (await this.prisma.auditPlanItem.count({ where: { planId: plan.id, auditId } })) throw new ConflictException('Bu denetim planda zaten var.');
        return denetim;
    }

    private async baglam(plan: AuditPlan): Promise<PlanBaglami> {
        const yillik = plan.kind === PLAN_TURU.YILLIK;
        const [satirlar, onaylayanlar, acikSurum] = await Promise.all([
            this.prisma.auditPlanItem.findMany({ where: { planId: plan.id }, select: { startDate: true, endDate: true, plannedDays: true } }),
            this.prisma.user.findMany({ where: etkinYetkili('AUDIT:PLAN_APPROVE'), select: { id: true } }),
            this.prisma.auditPlan.count({ where: { ...donemi(plan), id: { not: plan.id }, status: { in: ACIK_SURUMLER } } }),
        ]);
        return {
            durum: plan.status, ek: await ekDurumu(this.prisma, 'DENETIM_PLANI', plan), satirSayisi: satirlar.length, eksikSatir: satirlar.filter(s => !s.plannedDays || (yillik && (!s.startDate || !s.endDate))).length,
            gonderenId: plan.submittedById, onaylayanlar: onaylayanlar.map(o => o.id), belgeVar: Boolean(plan.signedDocumentPath), acikSurumVar: acikSurum > 0,
        };
    }

    /** Yıllık planın dayandığı çok yıllık plan: onaya gönderildiyse o günkü, taslakta yürürlükteki plan */
    private dayanak(plan: AuditPlan) {
        const secim = { id: true, title: true, versionNo: true, startYear: true, endYear: true } as const;
        if (plan.status !== PLAN.TASLAK) return plan.strategicPlanId ? this.prisma.auditPlan.findUnique({ where: { id: plan.strategicPlanId }, select: secim }) : null;
        return this.prisma.auditPlan.findFirst({
            where: { kind: PLAN_TURU.COK_YILLIK, status: PLAN.ONAYLANDI, startYear: { lte: plan.startYear }, endYear: { gte: plan.startYear } },
            orderBy: { startYear: 'desc' }, select: secim,
        });
    }

    /** Denetimde görev alabilen kişilerin plan yıllarındaki iş günleri; onaylı izinler düşülür. Denetimi onaylayanlar sayılmaz. */
    private async kapasite(plan: AuditPlan) {
        const kisiler = await this.prisma.user.findMany({
            where: { AND: [etkinYetkili('AUDIT:EDIT'), { NOT: etkinYetkili('AUDIT:AUDIT_APPROVE') }] }, select: { id: true },
        });
        const [ilk, son] = [new Date(Date.UTC(plan.startYear, 0, 1)), new Date(Date.UTC(plan.endYear, 11, 31))];
        const izinler = await this.prisma.userLeave.findMany({
            where: { userId: { in: kisiler.map(k => k.id) }, isDeleted: false, status: 'Onaylandı', startDate: { lte: son }, endDate: { gte: ilk } },
            select: { startDate: true, endDate: true },
        });
        const izin = izinler.reduce((t, i) => t + isGunuSayisi(i.startDate < ilk ? ilk : i.startDate, i.endDate > son ? son : i.endDate), 0);
        return { kisi: kisiler.length, izin, gun: Math.max(0, kisiler.length * isGunuSayisi(ilk, son) - izin) };
    }

    /** Yıl içinde yürütülen, bu planda yer almayan denetimler */
    private planDisi(plan: AuditPlan, satirlar: Array<{ auditId: string | null }>, user: any) {
        const yil = yilAraligi(plan.startYear);
        return this.prisma.audit.findMany({
            where: {
                AND: [
                    { isDeleted: false, status: { not: DENETIM.IPTAL }, id: { notIn: satirlar.flatMap(s => s.auditId ?? []) } }, gorulebilirDenetim(user),
                    { OR: [{ plannedStartDate: yil }, { plannedStartDate: null, created_at: yil }] },
                ],
            },
            select: { ...DENETIM_OZETI, type: true, department: true, auditableUnitId: true }, orderBy: { plannedStartDate: 'asc' },
        });
    }

    private async revizyonAc(plan: AuditPlan, gerekce: string, user: any): Promise<string> {
        const satirlar = await this.prisma.auditPlanItem.findMany({ where: { planId: plan.id } });
        const { versionNo } = (await this.prisma.auditPlan.findFirst({ where: donemi(plan), orderBy: { versionNo: 'desc' }, select: { versionNo: true } }))!;
        const yeni = await this.prisma.auditPlan.create({
            data: {
                ...donemi(plan), versionNo: versionNo + 1, title: plan.title, description: plan.description, revisionReason: gerekce, createdById: user.id,
                items: { create: satirlar.map(({ id, planId, created_at, updated_at, ...s }) => s) },
            },
        });
        return yeni.id;
    }

    private async adlar(kimlikler: Array<string | null>) {
        const kisiler = await this.prisma.user.findMany({
            where: { id: { in: [...new Set(kimlikler)].filter((x): x is string => !!x) } }, select: { id: true, displayName: true, username: true },
        });
        return new Map(kisiler.map(k => [k.id, k.displayName || k.username]));
    }

    private kaydet(plan: AuditPlan, action: string, details: string) {
        return this.auditLogService.createLog({ action, details: `${plan.title} (sürüm ${plan.versionNo}). ${details}`.trim(), targetType: 'AuditPlan', targetId: plan.id });
    }

    private async bildir(plan: AuditPlan, islem: PlanIslemDto['islem'], metin: string | null, user: any) {
        const kisiler = async (kod: Parameters<typeof etkinYetkili>[0]) => (await this.prisma.user.findMany({ where: etkinYetkili(kod), select: { id: true } })).map(k => k.id);
        const [alicilar, baslik, tur]: [Array<string | null>, string, string] = islem === 'ONAYA_GONDER' ? [ekOnayIster('DENETIM_PLANI', 'ONAYLA', plan.created_at) ? [] : await kisiler('AUDIT:PLAN_APPROVE'), 'Onay bekleyen denetim planı', 'warning']
            : islem === 'IADE_ET' ? [[plan.submittedById, plan.createdById], 'Denetim planı iade edildi', 'warning']
                : islem === 'ONAYLA' ? [await kisiler('AUDIT:EDIT'), 'Denetim planı onaylandı', 'success'] : [[], '', ''];
        const kimlikler = [...new Set(alicilar)].filter((x): x is string => !!x && x !== user.id);
        if (!kimlikler.length) return;
        await this.prisma.notification.createMany({
            data: kimlikler.map(userId => ({
                userId, title: baslik, description: `${plan.title}${metin ? `: ${metin}` : ''}`, type: tur, category: 'Denetim', module: 'audit', link: `/audit/plan/${plan.id}`,
            })),
        });
    }
}
