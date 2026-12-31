import { Injectable, ForbiddenException, BadRequestException, ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { KanitBilgisiDto } from '../common/kanit/kanit.dto';
import { listedeOlmali } from '../common/listeler/listeler';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NumaraService } from '../common/numara/numara.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { bulguGorusu } from '../common/birim-gorusu';
import { gunFarki, subeMi, terminKontrolu, uzatmaKontrolu, yanitSonGunu } from './bulgu-suresi';
import { etkinYetkili } from '../auth/permission.util';
import { kagitKosulu } from './kagit/kagit-akisi';
import { farkliKisiOlmali } from '../common/four-eyes.util';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { bitmemis } from '../common/aksiyon';
import { aksiyonPlaniYaz } from './finding-action';
import { birimeAcikMi } from './finding-visibility';
import { BULGU, icerikDuzenlenebilir, SONUCLANMIS } from './finding-workflow';
import { yuklenenDosyaAdi } from '../common/yuklenen-dosya';
import { KanitService } from '../common/kanit/kanit.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { BulguDayanagiDto, CreateFindingDto, OncekiBulguDto, SureUzatmaTalebiDto, UpdateFindingDto } from './dto/finding.dto';
import { DENETIM, denetimKapali } from './denetim-durumu';
import { aramaKosulu } from '../common/arama';
import { tarihSaatYaz, tarihYaz } from '../common/tarih';
import { bildir } from '../common/notification/bildir';
import { birimiYanitlayanlar, yanitBirimiDenetle, yanitVerenBirimler } from '../common/birim-yanit';
import { birimAlicilari } from '../eposta/kuyruk';

/** Tekrar eden bulguda "önceki bulgu" olarak gösterilebilecek kayıtlar: gizli olmayan, taslaktan çıkmış bulgular */
const ONCEKI_BULGU: Prisma.FindingWhereInput = { isDeleted: false, isConfidential: false, audit: { isDeleted: false, isConfidential: false }, status: { notIn: [BULGU.TASLAK, BULGU.SILME_ONAYINDA, BULGU.SILINDI] } };
const BENZER_BASLIK = 0.35;
/** İki başlıktaki ortak kelimelerin payı (0-1) */
function baslikBenzerligi(a?: string | null, b?: string | null): number {
    const kelimeler = (m?: string | null) => new Set((m ?? '').toLocaleLowerCase('tr-TR').split(/[^a-zçğıöşü0-9]+/).filter(k => k.length >= 3));
    const [ka, kb] = [kelimeler(a), kelimeler(b)], ortak = [...ka].filter(k => kb.has(k)).length;
    return ortak ? ortak / new Set([...ka, ...kb]).size : 0;
}

/** Yalnızca taslak ve revizyon aşamasında değişebilen alanlar */
const ICERIK_ALANLARI = [
    'title', 'risk', 'category', 'dueDate', 'description', 'department', 'criteria', 'rootCause', 'financialImpact',
    'recommendation', 'isRecurring', 'recurringFindingId', 'recurringNote', 'resolvedDuringAudit',
    'effect', 'solutionCategory', 'regulatoryRisk',
] as const;
/** Bulgunun içeriğini değil, kaydın bağlantılarını belirleyen alanlar */
const HER_ZAMAN_ALANLARI = [
    'assignedUserId', 'processId', 'riskId', 'controlId', 'workpaperId', 'auditTestId', 'tags',
] as const;


function ayniDeger(eski: any, yeni: any): boolean {
    if (eski instanceof Date || yeni instanceof Date) {
        return (eski ? new Date(eski).toISOString().slice(0, 10) : null) === (yeni ? new Date(yeni).toISOString().slice(0, 10) : null);
    }
    if (yeni !== null && typeof yeni === 'number') return Number(eski) === yeni;
    return (eski ?? '') === (yeni ?? '') || (!eski && !yeni);
}

const BULGU_SIRALAMA: Record<string, string> = { code: 'code', title: 'title', status: 'status', dueDate: 'dueDate', created_at: 'created_at' };

@Injectable()
export class FindingService {
    private readonly logger = new Logger(FindingService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private workflow: FindingWorkflowService,
        private kanitServisi: KanitService,
        private numaralar: NumaraService,
    ) { }

    /** Virgülle ayrılmış süzgeçler; `ozet` istenirse sayı kartları ve süzgeç seçenekleri de döner. */
    async getAllFindings(user: any, options?: PaginationParams & { search?: string; status?: string; risk?: string; denetim?: string; mufettis?: string; yil?: string; birim?: string; ozet?: string }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(options);
        const bol = (deger?: string) => (deger ?? '').split(',').filter(Boolean);
        const [durumlar, riskler, denetimler, mufettisler, yillar, birimler] = [options?.status, options?.risk, options?.denetim, options?.mufettis, options?.yil, options?.birim].map(bol);
        const gorulen = { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] };
        const taban = {
            AND: [
                gorulen, aramaKosulu(options?.search, ['code', 'title', 'description', 'department', 'tags']),
                ...(denetimler.length ? [{ auditId: { in: denetimler } }] : []),
                ...(birimler.length ? [{ department: { in: birimler } }] : []),
                ...(mufettisler.length ? [{ assignedUserId: { in: mufettisler } }] : []),
                ...(yillar.length ? [{ OR: yillar.filter(y => /^\d{4}$/.test(y)).map(y => ({ created_at: { gte: new Date(`${y}-01-01T00:00:00+03:00`), lt: new Date(`${Number(y) + 1}-01-01T00:00:00+03:00`) } })) }] : []),
            ],
        };
        const fullWhere = { AND: [taban, ...(durumlar.length ? [{ status: { in: durumlar } }] : []), ...(riskler.length ? [{ risk: { in: riskler } }] : [])] };
        const total = await this.prisma.finding.count({ where: fullWhere });
        const siralama = BULGU_SIRALAMA[sortBy ?? ''] ?? 'created_at';

        const findings = await this.prisma.finding.findMany({
            where: fullWhere,
            orderBy: [{ [siralama]: sortDir }, { id: 'asc' }],
            take,
            skip,
            include: {
                audit: { select: { id: true, auditCode: true, title: true, status: true } },
                assignedUser: { select: { id: true, displayName: true, title: true, photoUrl: true } },
            }
        });
        const items = findings.map(finding => ({ ...finding, riskLevel: finding.risk, tags: finding.tags?.split(', ') ?? [] }));

        return { ...buildPaginatedResponse(items, total, page, pageSize), ...(options?.ozet && { ozet: await this.listeOzeti(gorulen, taban) }) };
    }

    private async listeOzeti(gorulen: any, taban: any) {
        const [durum, risk, denetimler, mufettisler, birimler, ilk, son] = await Promise.all([
            this.prisma.finding.groupBy({ by: ['status'], where: taban, _count: true }),
            this.prisma.finding.groupBy({ by: ['risk'], where: taban, _count: true }),
            this.prisma.audit.findMany({ where: { findings: { some: gorulen } }, select: { id: true, auditCode: true, title: true }, orderBy: { auditCode: 'desc' } }),
            this.prisma.user.findMany({ where: { assignedFindings: { some: gorulen } }, select: { id: true, displayName: true }, orderBy: { displayName: 'asc' } }),
            this.prisma.finding.groupBy({ by: ['department'], where: gorulen, orderBy: { department: 'asc' } }),
            this.prisma.finding.findFirst({ where: gorulen, select: { created_at: true }, orderBy: { created_at: 'asc' } }),
            this.prisma.finding.findFirst({ where: gorulen, select: { created_at: true }, orderBy: { created_at: 'desc' } }),
        ]);
        const yil = (kayit: { created_at: Date } | null) => new Date((kayit?.created_at ?? new Date()).getTime() + 3 * 3600_000).getUTCFullYear();
        return {
            durum: Object.fromEntries(durum.map(d => [d.status, d._count])),
            risk: Object.fromEntries(risk.map(r => [r.risk, r._count])),
            denetimler: denetimler.map(d => ({ value: d.id, label: [d.auditCode, d.title].filter(Boolean).join(' - ') })),
            mufettisler: mufettisler.map(m => ({ value: m.id, label: m.displayName })),
            birimler: birimler.map(b => b.department).filter(Boolean),
            yillar: Array.from({ length: yil(son) - yil(ilk) + 1 }, (_, i) => String(yil(son) - i)),
        };
    }

    async getFinding(id: string, user: any) {
        const finding = await this.prisma.finding.findUnique({
            where: { id, isDeleted: false },
            include: {
                audit: { include: { AuditableUnit: true } },
                auditTest: { select: { id: true, title: true } },
                findingActions: { orderBy: { created_at: 'asc' } },
                findingObjections: { orderBy: { created_at: 'desc' }, include: { itirazEden: { select: { displayName: true } }, kararVeren: { select: { displayName: true } } } },
                extensionRequests: true,
                assignedUser: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true } },
                submittedBy: { select: { id: true, displayName: true, title: true, department: true } },
                supervisor: { select: { id: true, displayName: true, title: true } },
                manager: { select: { id: true, displayName: true, title: true } },
                notes: { include: { author: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true } } }, orderBy: { created_at: 'desc' } }
            }
        });

        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        if (!(await this.prisma.finding.count({ where: { AND: [{ id: finding.id }, gorulebilirBulgu(user)] } }))) {
            throw new ForbiddenException('Bu bulguya erişim yetkiniz yok.');
        }

        const [gecmis, yanitlayan, oncekiBulgu] = await Promise.all([
            this.auditLogService.getHistoryOf('Finding', [finding.id]),
            finding.yanitlayanId ? this.prisma.user.findUnique({ where: { id: finding.yanitlayanId }, select: { displayName: true } }) : null,
            finding.recurringFindingId ? this.prisma.finding.findUnique({ where: { id: finding.recurringFindingId }, select: { id: true, code: true, title: true } }) : null,
        ]);
        const oncekiAcilir = !!oncekiBulgu && !!(await this.prisma.finding.count({ where: { AND: [{ id: oncekiBulgu.id, isDeleted: false }, gorulebilirBulgu(user)] } }));
        const history = gecmis.get(finding.id) || [];

        return {
            ...finding,
            birimGorusu: bulguGorusu(finding),
            yanitlayan: yanitlayan?.displayName ?? null,
            oncekiBulgu: oncekiBulgu && { ...oncekiBulgu, acilir: oncekiAcilir },
            riskLevel: finding.risk,
            tags: finding.tags?.split(', ') ?? [],
            history,
            actions: finding.findingActions.map(a => ({
                id: a.id, action: a.aksiyonTanimi, dueDate: a.terminTarihi, responsible: a.sorumlu || finding.department, status: a.durum,
            })),
        };
    }

    async createFinding(data: Partial<CreateFindingDto> & { auditId: string; title: string }, user: any) {
        const audit = await this.prisma.audit.findFirst({ where: { AND: [{ id: data.auditId }, gorulebilirDenetim(user)] }, include: { AuditableUnit: { select: { code: true } } } });
        if (!audit) throw new NotFoundException('Denetim bulunamadı ya da bu denetimde görevli değilsiniz.');
        if (denetimKapali(audit.status)) throw new BadRequestException('Tamamlanan ya da iptal edilen denetime bulgu eklenemez.');

        const birim = data.department || audit.department || null;
        if (data.dueDate) terminKontrolu({ termin: data.dueDate, risk: data.risk, cozum: data.solutionCategory, sube: await subeMi(this.prisma, audit.type, audit.department, birim) });
        await this.kagitDenetimeAit(data.workpaperId, audit.id);
        if (birim !== audit.department) await this.birimSecilebilir(birim);
        listedeOlmali('BULGU_KATEGORISI', 'Bulgu kategorileri', data.category);
        listedeOlmali('KOK_NEDEN', 'Kök nedenler', data.rootCause);
        if (data.isRecurring && data.recurringFindingId) await this.oncekiBulguOlabilir(data.recurringFindingId, audit.id);

        const adim = data.auditTestId ? await this.prisma.auditTest.findFirst({
            where: { id: data.auditTestId, program: { auditId: audit.id } }, select: { control: { select: { id: true, riskId: true, risk: { select: { processId: true } } } } },
        }) : null;
        if (data.auditTestId && !adim) throw new BadRequestException('Seçilen test adımı bu denetime ait değil.');

        const finding = await this.prisma.finding.create({
            data: {
                auditId: audit.id, title: data.title, risk: data.risk ?? 'Orta', status: BULGU.TASLAK, department: birim, createdById: user.id, assignedUserId: data.assignedUserId || user.id,
                category: data.category || null, solutionCategory: data.solutionCategory || null, dueDate: data.dueDate ? new Date(data.dueDate) : null,
                description: data.description || null, criteria: data.criteria || null, rootCause: data.rootCause || null, effect: data.effect || null, recommendation: data.recommendation || null,
                financialImpact: data.financialImpact ?? null, regulatoryRisk: !!data.regulatoryRisk, resolvedDuringAudit: !!data.resolvedDuringAudit, tags: data.tags?.length ? data.tags.join(', ') : null,
                isRecurring: !!data.isRecurring, recurringFindingId: (data.isRecurring && data.recurringFindingId) || null, recurringNote: (data.isRecurring && data.recurringNote) || null,
                auditTestId: data.auditTestId || null, workpaperId: data.workpaperId || null,
                processId: data.processId || adim?.control?.risk.processId || null, riskId: data.riskId || adim?.control?.riskId || null, controlId: data.controlId || adim?.control?.id || null,
                code: await this.numaralar.sonraki('BULGU', { onek: audit.AuditableUnit?.code }),
            },
        });
        await this.auditLogService.createLog({
            user: user.displayName || user.username, action: 'Bulgu Oluşturuldu', details: `Bulgu "${finding.code}" (${finding.title}) oluşturuldu.`, targetType: 'Finding', targetId: finding.id,
        });
        return finding;
    }

    async updateFinding(id: string, data: UpdateFindingDto, user: any) {
        const finding = await this.gorulebilirOlmali(id, user);

        if (data.dueDate && icerikDuzenlenebilir(finding)) {
            const denetim = await this.prisma.audit.findUnique({ where: { id: finding.auditId }, select: { type: true } });
            terminKontrolu({
                termin: data.dueDate, baslangic: finding.notificationDate, risk: data.risk || finding.risk,
                cozum: data.solutionCategory !== undefined ? data.solutionCategory : finding.solutionCategory, sube: await subeMi(this.prisma, denetim?.type, finding.department, data.department),
            });
        }

        const gelen: Record<string, any> = {
            ...data,
            ...(data.isRecurring === false && { recurringFindingId: null, recurringNote: null }),
        };
        await this.kagitDenetimeAit(gelen.workpaperId, finding.auditId);
        const duzenlenebilir = icerikDuzenlenebilir(finding);
        const updateData: any = {};
        for (const alan of [...ICERIK_ALANLARI, ...HER_ZAMAN_ALANLARI]) {
            if (gelen[alan] === undefined) continue;
            const deger = ['category', 'tags'].includes(alan) && Array.isArray(gelen[alan]) ? gelen[alan].join(', ')
                : alan === 'dueDate' ? (gelen.dueDate ? new Date(gelen.dueDate) : null)
                : alan === 'financialImpact' ? (gelen.financialImpact === '' || gelen.financialImpact === null ? null : Number(gelen.financialImpact))
                : gelen[alan] === '' ? null
                : gelen[alan];
            if (!duzenlenebilir && (ICERIK_ALANLARI as readonly string[]).includes(alan)) {
                if (ayniDeger((finding as any)[alan], deger)) continue;
                throw new BadRequestException(`"${finding.status}" durumundaki bulgunun içeriği değiştirilemez.${finding.notificationDate ? '' : ' Değişiklik için revizyon isteyin.'}`);
            }
            if (alan === 'department' && deger !== finding.department) await this.birimSecilebilir(deger);
            if (alan === 'recurringFindingId' && deger && deger !== finding.recurringFindingId) await this.oncekiBulguOlabilir(deger, finding.auditId);
            if (alan === 'category') listedeOlmali('BULGU_KATEGORISI', 'Bulgu kategorileri', deger, finding.category);
            if (alan === 'rootCause') listedeOlmali('KOK_NEDEN', 'Kök nedenler', deger, finding.rootCause);
            updateData[alan] = deger;
        }
        if (updateData.dueDate !== undefined) updateData.terminBirimden = false;
        updateData.lastEditedAt = new Date();
        if (duzenlenebilir) updateData.lastEditedById = user.id;
        const updatedFinding = await this.prisma.finding.update({ where: { id }, data: updateData });

        return updatedFinding;
    }

    /** Bulgu kanıtı: dosya sunucuya, kaydı ortak kanıt tablosuna yazılır. */
    async uploadEvidence(findingId: string, file: any, bilgi: KanitBilgisiDto, user: any) {
        await this.gorulebilirOlmali(findingId, user);
        const kanit = await this.kanitServisi.ekle('BULGU', findingId, file, bilgi, user);
        await this.auditLogService.createLog({ action: 'Kanıt eklendi', details: `"${kanit.ad}" kanıtı eklendi.`, targetType: 'Finding', targetId: findingId });
        return kanit;
    }

    /** Bulgu yalnızca kendi denetiminin çalışma kâğıdına dayanabilir. */
    private async kagitDenetimeAit(kagitId: string | null | undefined, denetimId: string) {
        if (kagitId && !(await this.prisma.auditWorkpaper.count({ where: { id: kagitId, auditId: denetimId, ...kagitKosulu } }))) throw new BadRequestException('Seçilen çalışma kâğıdı bu denetimde yok.');
    }

    private async gorulebilirOlmali(id: string, user: any) {
        const bulgu = await this.prisma.finding.findFirst({ where: { AND: [{ id, isDeleted: false }, gorulebilirBulgu(user)] } });
        if (!bulgu) throw new NotFoundException('Bulgu bulunamadı.');
        return bulgu;
    }

    /** Tebliğ penceresinde gösterilir: bulgu kime gidecek, birimde eksik ne var */
    async tebligAlicilari(id: string, user: any) {
        const AD = { select: { id: true, displayName: true, email: true, isActive: true } } as const;
        const { department } = await this.gorulebilirOlmali(id, user), { kime, bilgi, eksik } = await birimAlicilari(this.prisma, department);
        const yanitlayanlar = (await yanitVerenBirimler(this.prisma, 'AUDIT:UNIT_RESPOND')).find(b => b.birim === department)?.kisiler ?? [];
        // Sorumlu ya da vekil e-postayı alıp bulguyu açamayacaksa tebliğden önce bilinir.
        const kart = await this.prisma.orgUnit.findUnique({ where: { name: department ?? '' }, select: { sorumlu: AD, vekil: AD } });
        const yanitlayamayanlar = [kart?.sorumlu, kart?.vekil].flatMap(k => (k?.isActive && kime.includes(k.email ?? '') && !yanitlayanlar.some(y => y.id === k.id) ? [k.displayName] : []));
        return { birim: department, kime, bilgi, eksik, yanitlayanlar, yanitlayamayanlar, yanitSonu: yanitSonGunu() };
    }

    async notifyFinding(id: string, user: any) {
        const { bulgu } = await this.workflow.denetle(id, 'TEBLIG_ET', undefined, user);
        await yanitBirimiDenetle(this.prisma, 'AUDIT:UNIT_RESPOND', bulgu.department!);
        await this.workflow.yurut(id, 'TEBLIG_ET', undefined, user);
        await this.prisma.auditConciliation.upsert({ where: { findingId: id }, update: { status: 'Bekliyor' }, create: { findingId: id, status: 'Bekliyor' } });
        return { success: true };
    }

    /**
     * Tekrar eden bulgunun bağlanabileceği önceki bulgular. Denetimde görevli olan kişi, başka müfettişin yazdığı eski bulguları da
     * numarası ve başlığıyla görür; bulgunun kendisini açması görme yetkisine bağlıdır.
     */
    async oncekiBulgular({ auditId, birim, baslik, haric }: OncekiBulguDto, user: any) {
        const denetim = await this.prisma.audit.findFirst({ where: { AND: [{ id: auditId }, gorulebilirDenetim(user)] }, select: { department: true } });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı ya da bu denetimde görevli değilsiniz.');
        const adres = birim || denetim.department;
        if (!adres) return [];
        const bulgular = await this.prisma.finding.findMany({
            where: { AND: [ONCEKI_BULGU, { department: adres, auditId: { not: auditId }, ...(haric && { id: { not: haric } }) }] }, orderBy: { created_at: 'desc' }, take: 500,
            select: { id: true, code: true, title: true, status: true, created_at: true, audit: { select: { title: true } } },
        });
        return bulgular.map(({ audit, created_at, ...b }) => ({ ...b, denetim: audit.title, tarih: created_at, benzer: baslikBenzerligi(baslik, b.title) >= BENZER_BASLIK }));
    }

    /** Bulgunun dayandığı kurum içi düzenlemeler */
    async dayanaklar(id: string, user: any) {
        await this.gorulebilirOlmali(id, user);
        const liste = await this.prisma.documentReference.findMany({
            where: { kaynakTuru: 'BULGU', kaynakId: id }, orderBy: { createdAt: 'asc' },
            select: { id: true, aciklama: true, dokuman: { select: { id: true, kod: true, ad: true, tur: true, versiyon: true } } },
        });
        return liste.map(({ dokuman, ...d }) => ({ ...d, dokumanId: dokuman.id, kod: dokuman.kod, ad: dokuman.ad, tur: dokuman.tur, surum: dokuman.versiyon }));
    }

    async dayanakEkle(id: string, { dokumanId, aciklama }: BulguDayanagiDto, user: any) {
        const bulgu = await this.dayanakDegisebilir(id, user);
        const dokuman = await this.prisma.companyDocument.findUnique({ where: { id: dokumanId }, select: { kod: true, ad: true } });
        if (!dokuman) throw new BadRequestException('Seçilen düzenleme bulunamadı.');
        if (await this.prisma.documentReference.count({ where: { kaynakTuru: 'BULGU', kaynakId: id, dokumanId, aciklama: aciklama || null } })) throw new ConflictException('Bu dayanak bulguda zaten var.');
        await this.prisma.documentReference.create({ data: { kaynakTuru: 'BULGU', kaynakId: id, dokumanId, aciklama: aciklama || null } });
        await this.auditLogService.createLog({ action: 'Dayanak eklendi', details: `"${dokuman.kod} ${dokuman.ad}" bulguya dayanak olarak eklendi.`, targetType: 'Finding', targetId: id, auditId: bulgu.auditId });
    }

    async dayanakCikar(id: string, dayanakId: string, user: any) {
        const bulgu = await this.dayanakDegisebilir(id, user);
        const dayanak = await this.prisma.documentReference.findFirst({ where: { id: dayanakId, kaynakTuru: 'BULGU', kaynakId: id }, select: { dokuman: { select: { kod: true, ad: true } } } });
        if (!dayanak) throw new NotFoundException('Dayanak bulunamadı.');
        await this.prisma.documentReference.delete({ where: { id: dayanakId } });
        await this.auditLogService.createLog({ action: 'Dayanak çıkarıldı', details: `"${dayanak.dokuman.kod} ${dayanak.dokuman.ad}" bulgunun dayanaklarından çıkarıldı.`, targetType: 'Finding', targetId: id, auditId: bulgu.auditId });
    }

    private async dayanakDegisebilir(id: string, user: any) {
        const bulgu = await this.gorulebilirOlmali(id, user);
        if ([...SONUCLANMIS, BULGU.SILME_ONAYINDA].includes(bulgu.status)) throw new BadRequestException(`"${bulgu.status}" durumundaki bulgunun dayanakları değiştirilemez.`);
        return bulgu;
    }

    private async oncekiBulguOlabilir(id: string, auditId: string) {
        if (!(await this.prisma.finding.count({ where: { AND: [ONCEKI_BULGU, { id, auditId: { not: auditId } }] } }))) throw new BadRequestException('Seçilen önceki bulgu bulunamadı.');
    }

    private async birimSecilebilir(birim: string | null) {
        if (birim && !(await this.prisma.orgUnit.count({ where: { name: birim, isActive: true } }))) throw new BadRequestException('Sorumlu birim organizasyon yapısında yok ya da pasif.');
    }

    async getConciliationMessages(findingId: string, user: any) {
        await this.gorulebilirOlmali(findingId, user);
        return this.prisma.conciliationMessage.findMany({ where: { findingId }, orderBy: { created_at: 'asc' } });
    }

    /** Müfettişin birime yazdığı mesaj; birim bunu kendi ekranındaki kayıtta görür. */
    async addConciliationMessage(findingId: string, mesaj: string, user: any) {
        const finding = await this.gorulebilirOlmali(findingId, user);
        const metin = mesaj?.trim();
        if (!metin) throw new BadRequestException('Mesaj boş olamaz.');
        if (!birimeAcikMi(finding)) throw new BadRequestException('Tebliğ edilmemiş bulguda birimle yazışılamaz.');
        const message = await this.prisma.conciliationMessage.create({
            data: { findingId, senderId: user.id, senderName: user.displayName || user.username, senderRole: 'Auditor', message: metin, status: 'Submitted' },
        });
        await this.auditLogService.createLog({ action: 'Birime mesaj yazıldı', details: metin, targetType: 'Finding', targetId: findingId });
        await bildir(this.prisma, await birimiYanitlayanlar(this.prisma, 'AUDIT:UNIT_RESPOND', finding.department), {
            title: 'Bulguyla ilgili mesaj', description: `${finding.code || finding.title}: ${metin.slice(0, 140)}`, type: 'warning', category: 'Bulgu', link: `/portal/TEFTIS/${findingId}`,
        });
        return message;
    }

    async getExtensionRequests(findingId: string | undefined, user: any) {
        if (!findingId) throw new BadRequestException('Bulgu seçin.');
        await this.gorulebilirOlmali(findingId, user);
        return this.prisma.extensionRequest.findMany({ where: { findingId }, orderBy: { createdAt: 'desc' } });
    }

    /** Birim de müfettiş de aynı kurallarla süre uzatma ister. Portaldan gelen istekte bulgunun birime ait olduğunu portal denetler. */
    async createExtensionRequest(data: SureUzatmaTalebiDto, dosya: Express.Multer.File | undefined, user: any, portaldan = false) {
        const finding = portaldan ? await this.prisma.finding.findFirst({ where: { id: data.findingId, isDeleted: false } }) : await this.gorulebilirOlmali(data.findingId, user);
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');
        if (!finding.dueDate) throw new BadRequestException('Termin tarihi olmayan bulgu için süre uzatma istenemez.');
        const yeni = new Date(data.requestedDeadline);
        if (isNaN(yeni.getTime()) || yeni <= new Date()) throw new BadRequestException('Bugünden sonraki bir tarih seçin.');
        const eklenen = gunFarki(finding.dueDate, yeni);
        if (eklenen <= 0) throw new BadRequestException('Yeni tarih mevcut termin tarihinden sonra olmalı.');
        const talepler = await this.prisma.extensionRequest.findMany({ where: { findingId: finding.id }, select: { status: true } });
        if (talepler.some(t => t.status === 'Beklemede')) throw new BadRequestException('Karar bekleyen bir süre uzatma talebi var.');
        const sira = talepler.filter(t => t.status === 'Onaylandı').length + 1;
        const ustOnaylayan = sira > 1 ? data.ustOnaylayan?.trim() || null : null;
        uzatmaKontrolu({ risk: finding.risk, sira, eklenen, yeniTermin: yeni, ustOnay: !!(ustOnaylayan && dosya) });

        const gerekce = data.reason?.trim();
        if (!gerekce) throw new BadRequestException('Uzatma gerekçesi zorunludur.');
        if (ustOnaylayan) await this.kanitServisi.ekle('BULGU', finding.id, dosya, { kanitTuru: 'Belge', aciklama: `Süre uzatma onayı: ${ustOnaylayan}`, birimden: portaldan }, user);
        const extension = await this.prisma.extensionRequest.create({
            data: {
                findingId: finding.id,
                currentDeadline: finding.dueDate.toISOString(),
                requestedDeadline: yeni.toISOString(),
                reason: gerekce, ustOnaylayan,
                requestorId: user.id,
                requestorName: user.displayName || user.username,
            }
        });
        await this.auditLogService.createLog({
            action: 'Süre uzatma talep edildi',
            details: `Yeni termin tarihi olarak ${tarihYaz(yeni)} istendi. Gerekçe: ${gerekce}${ustOnaylayan ? ` Onaylayan üst yönetici: ${ustOnaylayan}.` : ''}`,
            targetType: 'Finding',
            targetId: finding.id,
        });
        const yetkililer = await this.prisma.user.findMany({ where: { ...etkinYetkili('AUDIT:FINDING_APPROVE'), id: { not: user.id } }, select: { id: true } });
        await bildir(this.prisma, yetkililer.map(y => y.id), {
            title: 'Karar bekleyen süre uzatma talebi', description: `${finding.code || finding.title}: ${tarihYaz(yeni)}`, type: 'warning', category: 'Bulgu', link: `/audit/findings/${finding.id}?tab=conciliation`,
        });
        return extension;
    }

    /** Karar verilmeden, talebi gönderen kişi geri çeker. Portaldan gelen istekte bulgunun birime ait olduğunu portal denetler. */
    async uzatmaTalebiniGeriCek(id: string, user: any, birimBulgusu?: string) {
        const talep = await this.prisma.extensionRequest.findUnique({ where: { id }, select: { findingId: true, requestorId: true, requestedDeadline: true } });
        if (!talep || (birimBulgusu && talep.findingId !== birimBulgusu)) throw new NotFoundException('Talep bulunamadı.');
        if (!birimBulgusu) await this.gorulebilirOlmali(talep.findingId, user);
        if (talep.requestorId !== user.id) throw new ForbiddenException('Süre uzatma talebini yalnızca gönderen kişi geri çekebilir.');
        const { count } = await this.prisma.extensionRequest.updateMany({ where: { id, status: 'Beklemede' }, data: { status: 'Geri Çekildi' } });
        if (!count) throw new ConflictException('Kararı verilmiş talep geri çekilemez.');
        await this.auditLogService.createLog({
            action: 'Süre uzatma talebi geri çekildi', details: `${tarihYaz(new Date(talep.requestedDeadline))} tarihli talep.`, targetType: 'Finding', targetId: talep.findingId,
        });
        return { success: true };
    }

    async handleExtensionRequest(requestId: string, status: string, notes: string, user: any) {
        if (!['Onaylandı', 'Reddedildi'].includes(status)) throw new BadRequestException('Karar geçersiz.');
        const not = notes?.trim() || null;
        if (status === 'Reddedildi' && !not) throw new BadRequestException('Ret gerekçesi zorunludur.');
        const request = await this.prisma.extensionRequest.findUnique({ where: { id: requestId }, include: { finding: true } });
        if (!request) throw new NotFoundException('Talep bulunamadı.');
        await this.gorulebilirOlmali(request.findingId, user);
        farkliKisiOlmali([request.requestorId], user.id, 'Kendi süre uzatma talebinize karar veremezsiniz.');

        const { count } = await this.prisma.extensionRequest.updateMany({ where: { id: requestId, status: 'Beklemede' }, data: { status, notes: not } });
        if (count === 0) throw new ConflictException('Bu talep için daha önce karar verilmiş.');
        if (status === 'Onaylandı') {
            const yeni = new Date(request.requestedDeadline);
            await this.prisma.finding.update({ where: { id: request.findingId }, data: { dueDate: yeni, terminBirimden: false } });
            // Bulgunun aksiyonları da yeni tarihe taşınır; daha geç terminli olanlara dokunulmaz.
            await this.prisma.findingAction.updateMany({
                where: { findingId: request.findingId, ...bitmemis(), terminTarihi: { lt: yeni } }, data: { terminTarihi: yeni },
            });
            await this.workflow.kendiliginden(request.findingId, [BULGU.TARIHI_GECMIS], BULGU.TAKIPTE, `Termin tarihi ${tarihYaz(yeni)} gününe uzatıldığı için takibe alındı.`);
        }
        await this.auditLogService.createLog({
            action: `Süre uzatma ${status === 'Onaylandı' ? 'onaylandı' : 'reddedildi'}`,
            details: `${tarihYaz(new Date(request.requestedDeadline))} tarihli süre uzatma talebi ${status === 'Onaylandı' ? 'onaylandı' : 'reddedildi'}.${not ? ` ${not}` : ''}`,
            targetType: 'Finding',
            targetId: request.findingId,
        });
        await bildir(this.prisma, [request.requestorId], {
            title: `Süre uzatma talebiniz ${status === 'Onaylandı' ? 'onaylandı' : 'reddedildi'}`, description: `${request.finding.code || request.finding.title}${not ? `: ${not}` : ''}`,
            type: status === 'Onaylandı' ? 'success' : 'error', category: 'Bulgu',
            link: request.finding.submittedById === request.requestorId ? `/audit/findings/${request.findingId}` : `/portal/TEFTIS/${request.findingId}`,
        });
        return { success: true };
    }

    // ==================== ONAY ZİNCİRİ METOTLARI ====================
}
