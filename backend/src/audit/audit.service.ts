import { Prisma } from '@prisma/client';
import { ACIK_SAYILMAYAN, BULGU, SONUCLANMIS, gozetimGerekli } from './finding-workflow';
import { ayniKisiMi, farkliKisiOlmali } from '../common/four-eyes.util';
import { islemAdi, kayitTuruAdi, moduldekiTurler } from '../common/logs/log-catalog';
import { etkinYetkili, yalnizBirimMi, yetkiliMi } from '../auth/permission.util';
import { ZamanlanmisGorev } from '../common/request-context';
import { gecikmis, yaklasan } from './finding-action';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { Injectable, ForbiddenException, ConflictException, Logger, NotFoundException, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma.service';
import { PharosService } from '../pharos/pharos.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { AuditRiskService } from './audit-risk.service';
import { FindingService } from './finding.service';
import { AuditTrashService } from './audit-trash.service';
import { AuditTeamService } from './audit-team.service';
import { AuditWorkflowService } from './audit-workflow.service';
import { calisabilir, DenetimBaglami, icerikDegisebilir, planDegisebilir, planlayabilir } from './denetim-akisi';
import { EKIBIYLE, EKIP_ROLU, ekipGorunumu } from './denetim-ekibi';
import { DENETIM_TURLERI, DENETIM_TURU_ONEKI } from './denetim-turleri';
import type { CreateAuditDto, UpdateAuditDto } from './dto/audit.dto';
import * as fs from 'fs';
import * as path from 'path';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { isGunuSayisi } from '../common/is-gunu';
import { DENETIM, DENETIM_ETKIN, denetimKapali } from './denetim-durumu';

const programHazirlayanlari = (p: { createdById: string | null; submittedById: string | null; sorumluId: string | null }) =>
    [p.createdById, p.submittedById, p.sorumluId];

/** Denetim listesinin sıralanabildiği alanlar */
const DENETIM_SIRALAMA = ['auditCode', 'title', 'type', 'status', 'plannedStartDate', 'plannedEndDate', 'department', 'riskLevel', 'created_at'];

@Injectable()
export class AuditService {
    private readonly logger = new Logger(AuditService.name);

    constructor(
        private prisma: PrismaService,
        private pharosService: PharosService,
        private auditLogService: AuditLogService,
        private auditRiskService: AuditRiskService,
        private findingService: FindingService,
        private trashService: AuditTrashService,
        private ekipServisi: AuditTeamService,
        private denetimAkisi: AuditWorkflowService,
    ) { }

    private async getAuditTeamUserIds(auditId: string): Promise<string[]> {
        const audit = await this.prisma.audit.findUnique({
            where: { id: auditId }, select: { supervisorId: true, creatorId: true, teamMembers: { where: { aktif: true }, select: { userId: true } } },
        });
        if (!audit) return [];
        return [...new Set([audit.supervisorId, audit.creatorId, ...audit.teamMembers.map(m => m.userId)])].filter((x): x is string => Boolean(x));
    }

    private async notifyUsersInApp(userIds: string[], payload: { title: string; description: string; type?: string; category?: string; link?: string }) {
        const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
        if (uniqueIds.length === 0) return;
        await Promise.all(
            uniqueIds.map((uid) =>
                this.prisma.notification.create({
                    data: {
                        userId: uid,
                        title: payload.title,
                        description: payload.description,
                        type: payload.type || 'info',
                        category: payload.category || 'Denetim Akışı',
                        module: 'audit',
                        link: payload.link || '/audit/audits',
                    },
                }).catch(() => null),
            ),
        );
    }

    // Risk hesaplama: Sistem, Açık Bulgular/Risk Skoruna (RCM) göre Denetim Evrenini otomatik günceller
    // Risk hesaplama mantığı AuditRiskService'e taşındı.
    async getRiskyUnits() {
        const units = await this.prisma.auditableUnit.findMany({
            select: { id: true, name: true, type: true }
        });

        const riskyUnits = [];
        for (const unit of units) {
            // Failed control tests
            const failedControls = await this.prisma.controlTest.count({
                where: { isDeleted: false, result: 'ETKIN_DEGIL', control: { department: unit.name } }
            });

            // Red KPIs
            const redKpis = await this.prisma.uyari.count({
                where: { durum: 'OPEN', risk_seviyesi: { in: ['KRITIK', 'YUKSEK', 'RED'] }, kpi: { birim: unit.name } }
            });

            if (failedControls > 0 || redKpis > 0) {
                riskyUnits.push({
                    id: unit.id,
                    name: unit.name,
                    type: unit.type,
                    failedControlCount: failedControls,
                    redKpiCount: redKpis
                });
            }
        }
        return riskyUnits;
    }

    /** Süzme, sıralama ve sayım sunucudadır; ekrandaki kartlar bütün kayıtları sayar, yalnızca açık sayfayı değil. */
    async getAllAudits(user: any, secim: PaginationParams & { search?: string; status?: string; type?: string; kisi?: string } = {}) {
        const liste = (deger?: string) => (deger ? deger.split(',').map(x => x.trim()).filter(Boolean) : []);
        const [durumlar, turler, kisiler] = [liste(secim.status), liste(secim.type), liste(secim.kisi)];
        const kosul: Prisma.AuditWhereInput = {
            AND: [
                { isDeleted: false },
                gorulebilirDenetim(user),
                ...(turler.length ? [{ type: { in: turler } }] : []),
                ...(kisiler.length ? [{ OR: [{ supervisorId: { in: kisiler } }, { teamMembers: { some: { userId: { in: kisiler }, aktif: true } } }] }] : []),
                ...(secim.search ? [{
                    OR: [{ title: { contains: secim.search } }, { auditCode: { contains: secim.search } }, { department: { contains: secim.search } }],
                }] : []),
            ],
        };
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(secim);
        const sirala = DENETIM_SIRALAMA.includes(sortBy ?? '') ? sortBy! : 'created_at';
        const where = durumlar.length ? { AND: [kosul, { status: { in: durumlar } }] } : kosul;
        const [kayitlar, total, sayilar] = await Promise.all([
            this.prisma.audit.findMany({
                where, skip, take, orderBy: { [sirala]: sortBy ? sortDir : 'desc' },
                include: {
                    ...EKIBIYLE,
                    AuditableUnit: { select: { id: true, name: true, type: true } },
                    // Birim portalı, tebliğ edilen bulguları listeyle birlikte gösterir.
                    findings: yalnizBirimMi(user) ? { where: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } } : false,
                },
            }),
            this.prisma.audit.count({ where }),
            this.prisma.audit.groupBy({ by: ['status'], where: kosul, _count: true }),
        ]);
        return {
            ...buildPaginatedResponse(kayitlar.map(({ teamMembers, ...kayit }) => ({ ...kayit, ...ekipGorunumu({ ...kayit, teamMembers }) })), total, page, pageSize),
            durumSayilari: Object.fromEntries(sayilar.map(x => [x.status, x._count])),
        };
    }

    async getAudit(id: string, user: any) {
        const audit = await this.prisma.audit.findUnique({
            where: { id, isDeleted: false },
            include: {
                AuditableUnit: true,
                findings: {
                    where: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] },
                    include: { assignedUser: { select: { id: true, displayName: true, title: true, photoUrl: true } } },
                },
                workpaperFiles: {
                    where: { isDeleted: false }
                },
                ...EKIBIYLE,
            }
        });

        if (!audit) return null;

        if (!(await this.prisma.audit.count({ where: { AND: [{ id }, gorulebilirDenetim(user)] } }))) {
            throw new ForbiddenException('Bu denetime erişim yetkiniz yok.');
        }

        // Parse JSON fields safely
        const { teamMembers, ...kayit } = audit;
        return {
            ...kayit,
            ...ekipGorunumu(audit),
            findings: audit.findings.map(f => ({ ...f, riskLevel: f.risk, tags: f.tags?.split(', ') ?? [] })),
            workpapers: (audit as any).workpaperFiles || [],
            workpaperFiles: (audit as any).workpaperFiles || []
        };
    }

    /** Aynı birimde süren başka denetim varsa kullanıcı onaylamadan ikincisi açılmaz. */
    private async birimdeSurenDenetim(auditableUnitId: string, haricId?: string) {
        const suren = await this.prisma.audit.findFirst({
            where: { auditableUnitId, isDeleted: false, status: { in: DENETIM_ETKIN }, ...(haricId ? { id: { not: haricId } } : {}) },
            select: { auditCode: true, title: true, status: true },
        });
        if (suren) {
            throw new ConflictException({
                code: 'PARALEL_DENETIM', message: `Bu birimde sonuçlanmamış bir denetim var: ${suren.auditCode || suren.title} (${suren.status}).`,
            });
        }
    }

    /** Merkezi denetim kodu üretici: Denetim türüne göre kurumsal ön-ek (SÜR-2026-01, ŞUB-2026-01 vb.) */
    private async generateAuditCode(auditType?: string): Promise<string> {
        const year = new Date().getFullYear();
        const typePrefix = DENETIM_TURU_ONEKI[auditType ?? ''] ?? 'DEN';
        const prefix = `${typePrefix}-${year}-`;
        const existing = await this.prisma.audit.findMany({
            where: { auditCode: { startsWith: prefix } },
            select: { auditCode: true },
        });
        const maxSeq = (existing || []).reduce((max: number, a: any) => {
            const n = parseInt(String(a?.auditCode || '').slice(prefix.length), 10);
            return Number.isFinite(n) && n > max ? n : max;
        }, 0);
        return `${prefix}${String(maxSeq + 1).padStart(2, '0')}`;
    }

    async createAudit(data: CreateAuditDto, user: any) {
        const birim = await this.denetlenecekBirim(data.auditableUnitId);
        const { start, end } = this.takvim(data.plannedStartDate, data.plannedEndDate);
        const surecId = await this.birimSureci(data.processId, birim.id);
        const uyeler = [...new Set(data.auditors ?? [])].filter(id => id !== data.supervisorId);
        if (!data.taslak && (!start || !end || !uyeler.length)) {
            throw new BadRequestException('Planlanan tarihleri ve en az bir müfettişi seçin ya da denetimi taslak olarak kaydedin.');
        }
        if (!data.allowParallel) await this.birimdeSurenDenetim(birim.id);
        const gorevliler = [...uyeler, ...(data.supervisorId ? [data.supervisorId] : [])];
        await this.ekipServisi.atanabilir(gorevliler, {
            tur: data.type, birim: birim.name, birimId: birim.id, baslangic: start, bitis: end,
        }, data.allowCapacityOverlap);
        const auditCode = await this.denetimNumarasi(data.auditCode, data.type);

        const denetim = await this.prisma.$transaction(async tx => {
            const kayit = await tx.audit.create({
                data: {
                    title: data.title.trim(), type: data.type, auditCode, creatorId: user.id,
                    status: data.taslak ? DENETIM.TASLAK : DENETIM.PLANLANDI, progress: data.taslak ? 0 : 10,
                    auditableUnitId: birim.id, department: birim.name, processId: surecId,
                    objective: data.objective, scope: data.scope, methodology: data.methodology, criteria: data.criteria,
                    period: data.period, riskLevel: data.riskLevel, supervisorId: data.supervisorId || null,
                    isConfidential: data.isConfidential ?? false, confidentialityNote: data.confidentialityNote,
                    plannedStartDate: start, plannedEndDate: end, startDate: this.gun(start ?? new Date()), endDate: end ? this.gun(end) : null,
                },
            });
            await this.ekipServisi.yaz(tx, kayit.id, { uyeler, gozetimId: data.supervisorId || null });
            return kayit;
        });
        await this.auditLogService.createLog({
            action: 'Denetim Oluşturuldu',
            details: `"${denetim.auditCode} ${denetim.title}" denetimi ${data.taslak ? 'taslak olarak kaydedildi' : 'plana alındı'}.`,
            targetType: 'Audit', targetId: denetim.id,
        });
        if (!data.taslak) await this.ekipServisi.gorevlendirmeBildir(denetim, gorevliler, user);
        return denetim;
    }

    /**
     * Denetimin bilgilerini günceller; durumunu değiştirmez. İçerik alanlarını ekip, planlama alanlarını
     * gözetim sorumlusu ve müdür değiştirir. Saha başladıktan sonra tür, birim ve takvim sabittir.
     */
    async updateAudit(id: string, data: UpdateAuditDto, user: any) {
        const denetim = await this.prisma.audit.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] },
            include: { teamMembers: { where: { aktif: true }, select: { userId: true, rol: true } } },
        });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        const uyeler = denetim.teamMembers.filter(m => m.rol !== EKIP_ROLU.GOZETIM).map(m => m.userId);
        const baglam = { durum: denetim.status, olusturanId: denetim.creatorId, gozetimSorumlusuId: denetim.supervisorId, ekip: uyeler } as DenetimBaglami;
        if (!calisabilir(baglam, user)) throw new ForbiddenException('Bu denetimi yalnızca denetim ekibi, gözetim sorumlusu ve müdür değiştirebilir.');
        if (!icerikDegisebilir(denetim.status)) throw new BadRequestException(`"${denetim.status}" durumundaki denetim değiştirilemez.`);

        // Ekran yalnızca günü gönderir; aynı gün seçiliyse kayıttaki değer korunur.
        const tarih = (yeni: string | null | undefined, eski: Date | null) =>
            (yeni === undefined || (yeni && eski && yeni.slice(0, 10) === this.gun(eski)) ? eski : yeni);
        const { start, end } = this.takvim(tarih(data.plannedStartDate, denetim.plannedStartDate), tarih(data.plannedEndDate, denetim.plannedEndDate));
        const birim = data.auditableUnitId && data.auditableUnitId !== denetim.auditableUnitId ? await this.denetlenecekBirim(data.auditableUnitId) : null;
        const birimId = birim?.id ?? denetim.auditableUnitId;
        const surecId = data.processId === undefined || data.processId === denetim.processId ? denetim.processId : await this.birimSureci(data.processId, birimId);
        const gozetimId = data.supervisorId === undefined ? denetim.supervisorId : data.supervisorId || null;
        const yeniUyeler = [...new Set(data.auditors ?? uyeler)].filter(u => u !== gozetimId);
        const kod = data.auditCode?.trim() || denetim.auditCode;

        const sabitlenen = {
            type: data.type ?? denetim.type, auditCode: kod, auditableUnitId: birimId, department: birim?.name ?? denetim.department, processId: surecId,
            plannedStartDate: start, plannedEndDate: end,
        };
        const planlama = {
            title: data.title?.trim() ?? denetim.title, period: data.period ?? denetim.period, riskLevel: data.riskLevel ?? denetim.riskLevel, supervisorId: gozetimId,
            isConfidential: data.isConfidential ?? denetim.isConfidential, confidentialityNote: data.confidentialityNote ?? denetim.confidentialityNote,
        };
        const farkli = (alanlar: Record<string, unknown>) => Object.entries(alanlar)
            .filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify((denetim as Record<string, unknown>)[k] ?? null)).map(([k]) => k);
        const sabitDegisen = farkli(sabitlenen);
        const ekipDegisti = gozetimId !== denetim.supervisorId || yeniUyeler.length !== uyeler.length || yeniUyeler.some(u => !uyeler.includes(u));

        if ((sabitDegisen.length || farkli(planlama).length || ekipDegisti) && !planlayabilir(baglam, user)) {
            throw new ForbiddenException('Denetimin planını ve ekibini yalnızca gözetim sorumlusu ya da müdür değiştirebilir.');
        }
        if (sabitDegisen.length && !planDegisebilir(denetim.status)) {
            throw new BadRequestException('Saha çalışması başlayan denetimin türü, birimi, süreci ve takvimi değiştirilemez. Bitiş tarihi için süre uzatma talebi oluşturun.');
        }
        if (denetim.status !== DENETIM.TASLAK) {
            if (!yeniUyeler.length) throw new BadRequestException('Ekipte en az bir müfettiş kalmalıdır.');
            if (!start || !end) throw new BadRequestException('Planlanan başlangıç ve bitiş tarihi zorunludur.');
            if (denetim.supervisorId && !gozetimId) throw new BadRequestException('Gözetim sorumlusu boş bırakılamaz; yerine geçecek kişiyi seçin.');
        }
        if (kod !== denetim.auditCode) await this.denetimNumarasi(kod ?? undefined, sabitlenen.type, id);
        if (sabitlenen.type !== denetim.type && !DENETIM_TURLERI.includes(sabitlenen.type)) throw new BadRequestException('Denetim türü geçersiz.');
        if (birim && !data.allowParallel) await this.birimdeSurenDenetim(birim.id, id);

        const mevcutlar = [...uyeler, denetim.supervisorId];
        const secilen = [...yeniUyeler, ...(gozetimId ? [gozetimId] : [])];
        // Birim, tür ya da takvim değişince bütün ekip, yoksa yalnızca yeni atananlar denetlenir.
        const denetlenecek = sabitDegisen.some(k => k !== 'auditCode' && k !== 'processId') ? secilen : secilen.filter(k => !mevcutlar.includes(k));
        await this.ekipServisi.atanabilir(denetlenecek, {
            auditId: id, tur: sabitlenen.type, birim: sabitlenen.department, birimId, baslangic: start, bitis: end,
        }, data.allowCapacityOverlap);

        const { objective, scope, methodology, criteria, opinion, fraudType, financialImpact, currency, disciplinaryAction, involvedParties,
            investigationSummary, investigationFindings, investigationOpinion } = data;
        const icerik = { objective, scope, methodology, criteria, opinion, fraudType, financialImpact, currency, disciplinaryAction, involvedParties,
            investigationSummary, investigationFindings, investigationOpinion };

        const yeniAtananlar = await this.prisma.$transaction(async tx => {
            const { count } = await tx.audit.updateMany({
                where: { id, status: denetim.status, isDeleted: false },
                data: {
                    ...sabitlenen, ...planlama, ...icerik,
                    ...(gozetimId !== denetim.supervisorId ? { supervisor: null } : {}),
                    ...(start ? { startDate: this.gun(start) } : {}), ...(end ? { endDate: this.gun(end) } : {}),
                },
            });
            if (count === 0) throw new ConflictException('Denetim bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            return ekipDegisti ? this.ekipServisi.yaz(tx, id, { uyeler: yeniUyeler, gozetimId }) : [];
        });
        const degisen = [...sabitDegisen, ...farkli(planlama), ...farkli(Object.fromEntries(Object.entries(icerik).filter(([, v]) => v !== undefined)))];
        if (degisen.length || ekipDegisti) {
            const yeni: Record<string, unknown> = { ...sabitlenen, ...planlama, ...icerik };
            await this.auditLogService.createLog({
                action: 'Denetim güncellendi',
                details: `"${denetim.auditCode || denetim.title}" güncellendi.${ekipDegisti ? ' Denetim ekibi değişti.' : ''}`,
                targetType: 'Audit', targetId: id,
                changeData: Object.fromEntries(degisen.map(k => [k, { old: (denetim as Record<string, unknown>)[k], new: yeni[k] }])),
            });
        }
        if (denetim.status !== DENETIM.TASLAK) await this.ekipServisi.gorevlendirmeBildir({ id, auditCode: kod, title: planlama.title }, yeniAtananlar, user);
        return this.getAudit(id, user);
    }

    private gun = (t: Date) => t.toISOString().slice(0, 10);

    private takvim(baslangic?: Date | string | null, bitis?: Date | string | null) {
        const start = baslangic ? new Date(baslangic) : null;
        const end = bitis ? new Date(bitis) : null;
        if (start && end && end < start) throw new BadRequestException('Planlanan bitiş, başlangıçtan önce olamaz.');
        return { start, end };
    }

    private async denetlenecekBirim(id: string) {
        const birim = await this.prisma.auditableUnit.findUnique({ where: { id }, select: { id: true, name: true } });
        if (!birim) throw new BadRequestException('Denetlenecek birim denetim evreninde bulunamadı.');
        return birim;
    }

    private async birimSureci(processId: string | null | undefined, birimId: string | null) {
        if (!processId) return null;
        const surec = await this.prisma.process.findFirst({ where: { id: processId, unitId: birimId ?? '' }, select: { id: true } });
        if (!surec) throw new BadRequestException('Seçilen süreç bu birime ait değil.');
        return surec.id;
    }

    private async denetimNumarasi(istenen: string | undefined, tur: string, haricId?: string) {
        const kod = istenen?.trim().toLocaleUpperCase('tr-TR');
        if (!kod) return this.generateAuditCode(tur);
        const var_ = await this.prisma.audit.findFirst({ where: { auditCode: kod, ...(haricId ? { id: { not: haricId } } : {}) }, select: { id: true } });
        if (var_) throw new ConflictException('Bu numarayla kayıtlı başka bir denetim var.');
        return kod;
    }

    async uploadWorkpaper(auditId: string, file: any, category: string, user: any) {
        if (!file) throw new Error('Dosya yüklenmedi');

        // SECURITY Hardening: File type validation (Blacklist dangerous extensions & Validate Allowed Extensions)
        const allowedExtensions = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'png', 'jpg', 'jpeg', 'txt', 'zip', 'csv'];
        const dangerousExtensions = ['exe', 'bat', 'cmd', 'sh', 'php', 'js', 'vbs', 'ps1', 'jar', 'scr', 'dll'];

        const safeFilename = Buffer.from(file.originalname, 'latin1').toString('utf8');
        const ext = safeFilename.split('.').pop()?.toLowerCase() || '';

        if (dangerousExtensions.includes(ext) || !allowedExtensions.includes(ext)) {
            throw new ForbiddenException(`Güvenlik Uyarısı: '${ext}' uzantılı dosyaların sisteme yüklenmesi yasaktır.`);
        }

        // DEEP SECURITY Hardening: Magic Byte Binary Inspection (Polyglot / Renamed Executable Protection)
        if (file.buffer && file.buffer.length >= 4) {
            const buf = file.buffer;
            // Check for Windows Portable Executable / DLL (MZ header)
            const isMZ = buf[0] === 0x4D && buf[1] === 0x5A; // 'MZ'
            // Check for Linux Executable (ELF header)
            const isELF = buf[0] === 0x7F && buf[1] === 0x45 && buf[2] === 0x4C && buf[3] === 0x46; // '\x7fELF'
            // Check for Shell script starting with #!
            const isShebang = buf[0] === 0x23 && buf[1] === 0x21; // '#!'

            if (isMZ || isELF || isShebang) {
                this.logger.error(`SECURITY ALERT: Executable payload magic bytes detected in uploaded file '${safeFilename}' by user ${user?.username}`);
                throw new ForbiddenException('Güvenlik İhlali Engellendi: Dosya uzantısı değiştirilmiş çalıştırılabilir binary (MZ/ELF/Script) payload tespit edildi!');
            }
        }

        const audit = await this.prisma.audit.findUnique({ where: { id: auditId } });
        if (!audit) throw new Error('Denetim bulunamadı');

        const uploadDir = path.resolve(process.cwd(), 'uploads', 'workpapers', path.basename(auditId));
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        const cleanWorkpaperName = path.basename(safeFilename).replace(/[\\/:*?"<>|]/g, '_');
        const filePath = path.resolve(uploadDir, cleanWorkpaperName);
        if (!filePath.startsWith(uploadDir + path.sep)) {
            throw new BadRequestException('Geçersiz dosya yolu.');
        }

        fs.writeFileSync(filePath, file.buffer);

        try {
            if (safeFilename.match(/\.(pdf|docx|txt)$/i)) {
                this.logger.log(`[Auditron AI] Oto-Aktarım başlatılıyor: ${safeFilename}`);
                this.pharosService.processDocument(file.buffer, safeFilename, file.mimetype)
                    .then(res => this.logger.log(`[Auditron AI Okundu]: ${res}`))
                    .catch(e => this.logger.warn(`[Auditron AI Başarısız]: ${e.message}`));
            }
        } catch (e) {
            this.logger.warn(`Auditron AI entegrasyonunda hata olustu ancak dosya yuklendi: ${e.message}`);
        }

        return this.prisma.auditWorkpaper.create({
            data: {
                auditId: auditId,
                title: safeFilename,
                fileUrl: `/secure-files/workpapers/${auditId}/${safeFilename}`,
                fileType: safeFilename.split('.').pop()?.toUpperCase() || 'FILE',
                category: category || 'Genel',
                status: 'Taslak',
                version: 1,
                preparerId: user.id,
                preparedAt: new Date(),
            }
        });
    }

    async getWorkpaperPath(auditId: string, filename: string) {
        // Path traversal protection
        const sanitizedFilename = path.basename(filename);
        const sanitizedAuditId = path.basename(auditId);
        if (sanitizedFilename !== filename || sanitizedAuditId !== auditId) {
            throw new ForbiddenException('Geçersiz dosya adı.');
        }
        const filePath = path.join(process.cwd(), 'uploads', 'workpapers', sanitizedAuditId, sanitizedFilename);
        if (!fs.existsSync(filePath)) {
            throw new NotFoundException('Dosya bulunamadı');
        }
        return filePath;
    }

    // --- AUDIT MEETINGS ---
    async getAuditMeetings(auditId: string) {
        return this.prisma.auditMeeting.findMany({
            where: { auditId },
            orderBy: { meetingDate: 'asc' }
        });
    }

    async createAuditMeeting(auditId: string, data: any, user: any) {
        const audit = await this.prisma.audit.findUnique({ where: { id: auditId } });
        if (!audit) throw new NotFoundException('Denetim bulunamadı');

        const meeting = await this.prisma.auditMeeting.create({
            data: {
                auditId,
                type: data.type || 'INTERIM',
                title: data.title || `${data.type} Toplantısı`,
                meetingDate: data.meetingDate ? new Date(data.meetingDate) : null,
                location: data.location,
                agenda: data.agenda,
                minutes: data.minutes,
                attendees: data.attendees,
                status: data.status || 'Planlandı'
            }
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Denetim Toplantısı Oluşturuldu',
            details: `"${audit.title}" denetimi için ${data.type} toplantısı eklendi.`,
            targetType: 'AuditMeeting',
            targetId: meeting.id
        });

        return meeting;
    }

    async updateAuditMeeting(id: string, data: any, user: any) {
        const meeting = await this.prisma.auditMeeting.update({
            where: { id },
            data: {
                title: data.title,
                meetingDate: data.meetingDate ? new Date(data.meetingDate) : undefined,
                location: data.location,
                agenda: data.agenda,
                minutes: data.minutes,
                attendees: data.attendees,
                status: data.status
            }
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Denetim Toplantısı Güncellendi',
            details: `Toplantı "${meeting.title}" güncellendi.`,
            targetType: 'AuditMeeting',
            targetId: meeting.id
        });

        return meeting;
    }

    async deleteAuditMeeting(id: string, user: any) {
        const meeting = await this.prisma.auditMeeting.delete({ where: { id } });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Denetim Toplantısı Silindi',
            details: `Toplantı "${meeting.title}" silindi.`,
            targetType: 'AuditMeeting',
            targetId: meeting.id
        });

        return meeting;
    }
    // STAFF (Real Implementation)
    // STAFF (Real Implementation)
    // --- NEW TRAINING METHODS ---

    async createTrainingBatch(data: any) {
        console.log("==> createTrainingBatch STARTED with data:", data);
        try {
            const { participantIds, ...batchData } = data;

            return await this.prisma.$transaction(async (tx) => {
            console.log("==> Transaction started");
            const batch = await tx.trainingBatch.create({
                data: {
                    ...batchData,
                    hours: batchData.hours,
                    startDate: new Date(batchData.startDate),
                    endDate: new Date(batchData.endDate),
                    status: new Date(batchData.endDate) < new Date() ? 'Tamamlandı' : 'Planlandı'
                }
            });
            console.log("==> Batch created:", batch.id);

            await tx.userTraining.createMany({
                data: participantIds.map((userId: string) => ({
                    userId,
                    batchId: batch.id,
                    name: batch.name,
                    provider: batch.provider,
                    hours: batch.hours,
                    startDate: new Date(batchData.startDate),
                    endDate: new Date(batchData.endDate),
                    status: new Date(batchData.endDate) < new Date() ? 'Tamamlandı' : 'Planlandı'
                }))
            });
            console.log("==> User trainings created. Finishing transaction...");

            return { batch, trainings: participantIds };
        }, {
            maxWait: 10000, // 10s
            timeout: 30000  // 30s
        });
        } catch (error: any) {
            console.error("CREATE TRAINING BATCH ERROR:", error);
            throw new BadRequestException(`Toplu eğitim kaydedilirken hata oluştu: ${error.message || error}`);
        }
    }

    async cancelTrainingBatch(batchId: string, notes: string) {
        return this.prisma.$transaction(async (tx) => {
            const batch = await tx.trainingBatch.update({
                where: { id: batchId },
                data: {
                    status: 'İptal Edildi',
                    cancellationNotes: notes
                }
            });

            await tx.userTraining.updateMany({
                where: { batchId },
                data: {
                    status: 'İptal Edildi'
                }
            });

            return batch;
        });
    }

    // AUDIT PLAN
    async getPlans() {
        try {
            return await this.prisma.auditPlan.findMany({ orderBy: { year: 'desc' } });
        } catch (error: any) {
            this.logger.error('Failed to fetch plans:', error);
            throw new Error(`Planlar yüklenemedi: ${error.message || error}`);
        }
    }
    async getPlan(id: string) {
        const plan = await this.prisma.auditPlan.findUnique({ where: { id } });
        if (!plan) throw new NotFoundException('Plan bulunamadı');
        return plan;
    }
    /** Onay alanlarını yalnızca sunucu yazar; ekrandan gelen değerler dikkate alınmaz. */
    private planIcerigi(data: any) {
        const { id, approvedBy, approvedAt, signedDocumentPath, created_at, updated_at, ...icerik } = data ?? {};
        return icerik;
    }
    async createPlan(data: any) {
        const icerik = this.planIcerigi(data);
        if (icerik.status === 'Onaylandı') throw new BadRequestException('Plan, imzalı belgesi yüklendikten sonra onaylanabilir.');
        return this.prisma.auditPlan.create({ data: icerik });
    }
    async updatePlan(id: string, data: any, user: any) {
        const plan = await this.prisma.auditPlan.findUnique({ where: { id } });
        if (!plan) throw new NotFoundException('Plan bulunamadı.');
        const icerik = this.planIcerigi(data);
        const onayli = plan.status === 'Onaylandı';
        const onaylaniyor = !onayli && icerik.status === 'Onaylandı';
        if ((onayli || onaylaniyor) && !yetkiliMi(user, 'AUDIT:PLAN_APPROVE')) {
            throw new ForbiddenException(onayli ? 'Onaylanmış planı yalnızca plan onay yetkisi olan kişi değiştirebilir.' : 'Plan onaylama yetkiniz bulunmuyor.');
        }
        if (onaylaniyor && !plan.signedDocumentPath) throw new BadRequestException('Planı onaylamadan önce imzalı plan belgesini yükleyin.');
        const onayAlanlari = onaylaniyor
            ? { approvedBy: user?.displayName || user?.username, approvedAt: new Date() }
            : onayli && icerik.status && icerik.status !== 'Onaylandı' ? { approvedBy: null, approvedAt: null } : {};
        return this.prisma.auditPlan.update({ where: { id }, data: { ...icerik, ...onayAlanlari } });
    }
    async deletePlan(id: string, user: any) {
        const plan = await this.prisma.auditPlan.findUnique({ where: { id } });
        if (!plan) throw new NotFoundException('Plan bulunamadı.');
        if (plan.status === 'Onaylandı' && !yetkiliMi(user, 'AUDIT:PLAN_APPROVE')) throw new ForbiddenException('Onaylanmış planı yalnızca plan onay yetkisi olan kişi silebilir.');
        return this.prisma.auditPlan.delete({ where: { id } });
    }

    async uploadPlanDocument(planId: string, file: any, user: any) {
        if (!file) throw new Error('Dosya yüklenmedi');

        const plan = await this.prisma.auditPlan.findUnique({ where: { id: planId } });
        if (!plan) throw new NotFoundException('Plan bulunamadı');

        if (plan.status === 'Onaylandı' && !yetkiliMi(user, 'AUDIT:PLAN_APPROVE')) throw new ForbiddenException('Onaylanmış planın belgesini yalnızca plan onay yetkisi olan kişi değiştirebilir.');

        const safeName = path.basename(Buffer.from(file.originalname || 'plan.pdf', 'latin1').toString('utf8')).replace(/[\\/:*?"<>|]/g, '_');
        const filename = `PLAN_${path.basename(planId)}_${Date.now()}_${safeName}`;
        const uploadDir = path.resolve(process.cwd(), 'uploads', 'plans');

        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

        const uploadPath = path.resolve(uploadDir, filename);
        if (!uploadPath.startsWith(uploadDir + path.sep)) {
            throw new BadRequestException('Geçersiz dosya yolu.');
        }
        fs.writeFileSync(uploadPath, file.buffer);

        // Update plan with signed document path
        return this.prisma.auditPlan.update({
            where: { id: planId },
            data: {
                signedDocumentPath: filename,
            }
        });
    }

    async getPlanDocumentPath(planId: string, filename: string): Promise<string> {
        // Path traversal protection
        const sanitizedFilename = path.basename(filename);
        const sanitizedPlanId = path.basename(planId);
        if (sanitizedFilename !== filename || sanitizedPlanId !== planId) {
            throw new ForbiddenException('Geçersiz dosya adı.');
        }
        const filePath = path.join(process.cwd(), 'uploads', 'plans', sanitizedFilename);
        if (!fs.existsSync(filePath)) {
            throw new NotFoundException('Dosya bulunamadı');
        }
        return filePath;
    }

    // AUDITABLE UNITS
    async getUnits(summaryOnly: boolean = true) {
        
        const includeObj: any = {};
        if (!summaryOnly) {
            includeObj.processes = {
                include: {
                    risks: {
                        include: {
                            controls: {
                                include: {
                                    tests: {
                                        orderBy: { testDate: 'desc' },
                                        take: 1,
                                        include: {
                                            audit: {
                                                select: { auditCode: true, title: true }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            };
        }

        return this.prisma.auditableUnit.findMany({
            orderBy: { name: 'asc' },
            include: Object.keys(includeObj).length > 0 ? includeObj : undefined
        });
    }
    async createUnit(data: any) {
        try {
            const { riskCategory, ...cleanData } = data;
            // Dinamik Risk Skoru Hesaplama (Etki x Olasılık)
            if (cleanData.impactScore && cleanData.likelihoodScore) {
                const impact = Number(cleanData.impactScore);
                const likelihood = Number(cleanData.likelihoodScore);
                cleanData.riskScore = impact * likelihood;
            }
            return await this.prisma.auditableUnit.create({ data: cleanData });
        } catch (error: any) {
            this.logger.error('Failed to create unit:', error);
            // Throwing error with message so frontend can display it
            throw new Error(`Birim oluşturulamadı: ${error.message || error}`);
        }
    }
    async updateUnit(id: string, data: any) {
        const { riskCategory, ...cleanData } = data;
        // Dinamik Risk Skoru Hesaplama (Etki x Olasılık)
        if (cleanData.impactScore && cleanData.likelihoodScore) {
            const impact = Number(cleanData.impactScore);
            const likelihood = Number(cleanData.likelihoodScore);
            cleanData.riskScore = impact * likelihood;
        }
        return this.prisma.auditableUnit.update({ where: { id }, data: cleanData });
    }
    async deleteUnit(id: string) {
        return this.prisma.auditableUnit.delete({ where: { id } });
    }

    // EDUCATION
    async getEducations() {
        return this.prisma.auditEducation.findMany({ orderBy: { date: 'desc' } });
    }
    async createEducation(data: any, user: any) {
        const education = await this.prisma.auditEducation.create({ data });
        await this.auditLogService.createLog({ 
            user: user?.displayName || user?.username || 'System',
            action: 'Eğitim Oluşturuldu',
            details: `Eğitim "${education.title}" oluşturuldu.`,
            targetType: 'AuditEducation',
            targetId: education.id
        });
        return education;
    }
    async updateEducation(id: string, data: any, user: any) {
        const education = await this.prisma.auditEducation.update({ where: { id }, data });
        await this.auditLogService.createLog({ 
            user: user?.displayName || user?.username || 'System',
            action: 'Eğitim Güncellendi',
            details: `Eğitim "${education.title}" güncellendi.`,
            targetType: 'AuditEducation',
            targetId: education.id,
            changeData: data
        });
        return education;
    }
    async deleteEducation(id: string, user: any) {
        const education = await this.prisma.auditEducation.findUnique({ where: { id } });
        await this.prisma.auditEducation.delete({ where: { id } });

        if (education) {
            await this.auditLogService.createLog({ 
                user: user?.displayName || user?.username || 'System',
                action: 'Eğitim Silindi',
                details: `Eğitim "${education.title}" silindi.`,
                targetType: 'AuditEducation',
                targetId: id
            });
        }
        return { success: true };
    }

    // EXECUTIVE SUMMARY STATS
    async getExecutiveStats(user: any, year?: string) {
        try {
            const whereAudit: any = { isDeleted: false };
            const whereFinding: any = { isDeleted: false };
            
            const isExecutive = yetkiliMi(user, 'AUDIT:EXECUTIVE_VIEW');

        if (year && year !== 'Tümü') {
            const startOfYear = new Date(`${year}-01-01T00:00:00.000Z`);
            const endOfYear = new Date(`${year}-12-31T23:59:59.999Z`);
            whereAudit.created_at = { gte: startOfYear, lte: endOfYear };
            whereFinding.created_at = { gte: startOfYear, lte: endOfYear };
        }

        // 1. Audit Stats
        const totalAudits = await this.prisma.audit.count({ where: whereAudit });
        const activeAudits = await this.prisma.audit.count({ where: { ...whereAudit, status: 'Devam Ediyor' } });
        const completedAudits = await this.prisma.audit.count({ where: { ...whereAudit, status: 'Tamamlandı' } });

        // 2. Finding Stats
        const totalFindings = await this.prisma.finding.count({ where: whereFinding });
        const criticalFindings = await this.prisma.finding.count({ where: { ...whereFinding, risk: 'Kritik' } });
        const highFindings = await this.prisma.finding.count({ where: { ...whereFinding, risk: 'Yüksek' } });
        const mediumFindings = await this.prisma.finding.count({ where: { ...whereFinding, risk: 'Orta' } });
        const lowFindings = await this.prisma.finding.count({ where: { ...whereFinding, risk: 'Düşük' } });
        const openFindings = await this.prisma.finding.count({ where: { ...whereFinding, status: { notIn: ACIK_SAYILMAYAN } } });

        // Calculate REAL breakdowns by Audit Type
        const allFindingsList = await this.prisma.finding.findMany({
            where: whereFinding,
            include: { audit: { select: { type: true } } }
        });

        const breakdownMap: Record<string, Record<string, number>> = {
            'Kritik': {},
            'Yüksek': {},
            'Orta': {},
            'Düşük': {}
        };

        allFindingsList.forEach(f => {
            const risk = f.risk || 'Düşük';
            const type = f.audit?.type || 'Genel';
            if (breakdownMap[risk]) {
                if (!breakdownMap[risk][type]) breakdownMap[risk][type] = 0;
                breakdownMap[risk][type]++;
            }
        });

        const formatBreakdown = (riskLevel: string) => {
            return Object.entries(breakdownMap[riskLevel] || {})
                .map(([label, value]) => ({ label, value }))
                .sort((a, b) => (b.value as number) - (a.value as number));
        };

        const findingBreakdowns = {
            critical: formatBreakdown('Kritik'),
            high: formatBreakdown('Yüksek'),
            medium: formatBreakdown('Orta'),
            low: formatBreakdown('Düşük')
        };

        // Calculate REAL breakdowns by Audit Type for Audits
        const allAuditsList = await this.prisma.audit.findMany({
            where: whereAudit,
            select: { status: true, type: true }
        });

        const auditBreakdownMap: Record<string, Record<string, number>> = {
            'Toplam': {},
            'Devam Ediyor': {},
            'Tamamlandı': {}
        };

        allAuditsList.forEach(a => {
            const type = a.type || 'Genel';
            // Total
            if (!auditBreakdownMap['Toplam'][type]) auditBreakdownMap['Toplam'][type] = 0;
            auditBreakdownMap['Toplam'][type]++;
            
            // Status Specific
            if (a.status === 'Devam Ediyor') {
                if (!auditBreakdownMap['Devam Ediyor'][type]) auditBreakdownMap['Devam Ediyor'][type] = 0;
                auditBreakdownMap['Devam Ediyor'][type]++;
            } else if (a.status === 'Tamamlandı' || a.status === 'Kapalı') {
                if (!auditBreakdownMap['Tamamlandı'][type]) auditBreakdownMap['Tamamlandı'][type] = 0;
                auditBreakdownMap['Tamamlandı'][type]++;
            }
        });

        const formatAuditBreakdown = (cat: string) => {
            return Object.entries(auditBreakdownMap[cat] || {})
                .map(([label, value]) => ({ label, value }))
                .sort((a, b) => (b.value as number) - (a.value as number));
        };

        const auditBreakdowns = {
            total: formatAuditBreakdown('Toplam'),
            active: formatAuditBreakdown('Devam Ediyor'),
            completed: formatAuditBreakdown('Tamamlandı')
        };

        // 3. Workflow Stats
        const pendingApprovals = await this.prisma.finding.count({ where: { ...whereFinding, status: { in: [BULGU.GOZETIMDE, BULGU.MUDURDE] } } });
        const pendingNotifications = await this.prisma.finding.count({ where: { ...whereFinding, status: { in: ['Tebliğ Edildi', 'Birim Yanıtladı'] } } });
        const pendingVerification = await this.prisma.finding.count({ where: { ...whereFinding, status: 'Doğrulama Bekliyor' } });
        const pendingRevisions = await this.prisma.finding.count({ where: { ...whereFinding, status: BULGU.REVIZYON } });

        // 4. Pending Deletions
        let pendingDeletionsAudits: any[] = [];
        let pendingDeletionsFindings: any[] = [];
        if (isExecutive) {
            pendingDeletionsAudits = await this.prisma.audit.findMany({ where: { status: 'Silinme Onayı Bekliyor' }, select: { id: true, auditCode: true, title: true, deletionReason: true, deletionComment: true } });
            pendingDeletionsFindings = await this.prisma.finding.findMany({ where: { status: 'Silinme Onayı Bekliyor' }, select: { id: true, code: true, title: true, deletionReason: true, deletionComment: true } });
        }
        
        // 5. Recent Records
        const recentAudits = await this.prisma.audit.findMany({ where: { ...whereAudit, status: 'Devam Ediyor' }, take: 5, orderBy: { created_at: 'desc' }, include: { AuditableUnit: true } });
        const recentFindings = await this.prisma.finding.findMany({ where: whereFinding, take: 5, orderBy: { created_at: 'desc' }, include: { audit: { select: { type: true } } } });

        // 6. Action Stats
        const [overdueActionsCount, dueSoonActionsCount] = await Promise.all(
            [gecikmis(), yaklasan()].map(kosul => this.prisma.findingAction.count({ where: { AND: [{ finding: whereFinding }, kosul] } })),
        );

        // 7. Staff for Skill Gaps & Workload
        let staffsData: any[] = [];
        if (isExecutive) {
            staffsData = await this.prisma.user.findMany({
                where: { isDeleted: false },
                include: {
                    education: true,
                    certificates: true,
                    experiences: true,
                    leaves: {
                        where: { isDeleted: false },
                        include: {
                            proxyUser: { select: { id: true, displayName: true, title: true } },
                        },
                        orderBy: { created_at: 'desc' },
                    },
                    declarations: {
                        include: {
                            audit: { select: { id: true, auditCode: true, title: true } },
                        },
                        orderBy: { created_at: 'desc' },
                    },
                },
            });
        }

        // 7.1 Calculate Active Workload for each staff
        const allActiveAudits = await this.prisma.audit.findMany({ 
            where: { ...whereAudit, status: 'Devam Ediyor' }, 
            select: { id: true, title: true, supervisorId: true, startDate: true, endDate: true, plannedStartDate: true, plannedEndDate: true, teamMembers: { where: { aktif: true }, select: { userId: true } } } 
        });

        const staffs = staffsData.map(staff => {
            let activeCount = 0;
            const activeAssignmentsList: {id: string, auditId: string, title: string, role: string, startDate: string | null, endDate: string | null}[] = [];

            allActiveAudits.forEach(audit => {
                const sDate = audit.startDate || audit.plannedStartDate?.toISOString() || null;
                const eDate = audit.endDate || audit.plannedEndDate?.toISOString() || null;
                
                // Check supervisor
                if (audit.supervisorId === staff.id) {
                    activeCount++;
                    activeAssignmentsList.push({ id: audit.id, auditId: audit.id, title: audit.title, role: 'Gözetmen', startDate: sDate, endDate: eDate });
                    return;
                }
                const isInTeam = audit.teamMembers.some(m => m.userId === staff.id);
                if (isInTeam) {
                    activeCount++;
                    activeAssignmentsList.push({ id: audit.id, auditId: audit.id, title: audit.title, role: 'Müfettiş', startDate: sDate, endDate: eDate });
                }
            });
            
            // Yönetici Onay & Kapasite Görünümü (Yalnızca isExecutive sorgusunda dolar)
            const safeLeaves = staff.leaves ? staff.leaves.map((l: any) => ({
                id: l.id,
                type: l.type,
                status: l.status,
                startDate: l.startDate,
                endDate: l.endDate,
                workdays: l.startDate && l.endDate ? isGunuSayisi(new Date(l.startDate), new Date(l.endDate)) : 0,
                description: l.description || null,
                managerNote: l.managerNote || null,
                proxyUserId: l.proxyUserId || null,
                proxyUser: l.proxyUser || null,
                createdAt: l.created_at,
            })) : [];
            
            const safeDeclarations = staff.declarations ? staff.declarations.map((d: any) => ({
                id: d.id,
                userId: staff.id,
                status: d.status,
                year: d.year,
                declarationType: d.declarationType,
                hasConflict: d.hasConflict,
                hasFinancialLink: d.hasFinancialLink,
                hasFamilyLink: d.hasFamilyLink,
                hasPreviousRole: d.hasPreviousRole,
                conflictDetails: d.conflictDetails || null,
                reviewNotes: d.reviewNotes || null,
                createdAt: d.declaredAt || d.created_at,
                audit: d.audit ? { id: d.audit.id, auditCode: d.audit.auditCode, title: d.audit.title } : null,
            })) : [];

            return { 
                id: staff.id,
                firstName: staff.firstName,
                lastName: staff.lastName,
                displayName: staff.displayName,
                title: staff.title,
                department: staff.department,
                registerNumber: staff.registerNumber,
                email: staff.email,
                activeAssignmentsCount: activeCount, 
                activeAssignmentsList,
                leaves: safeLeaves,
                declarations: safeDeclarations,
                education: staff.education,
                certificates: staff.certificates,
                experiences: staff.experiences
            };
        });

        // 7.5 Recent Logs
        const recentLogs = await this.prisma.auditLog.findMany({
            where: { targetType: { in: moduldekiTurler('audit') }, kind: { not: 'view' } },
            take: 5,
            orderBy: { sequence: 'desc' },
            select: { id: true, action: true, user: true, date: true, targetId: true, targetType: true, details: true }
        });

        // 8. Monthly Trend (for charts)
        const targetYearForChart = year && year !== 'Tümü' ? parseInt(year) : new Date().getFullYear();
        const monthlyChartData = [];
        for (let i = 0; i < 12; i++) {
            const monthStart = new Date(targetYearForChart, i, 1);
            const monthEnd = new Date(targetYearForChart, i + 1, 0);
            const monthName = monthStart.toLocaleString('tr-TR', { month: 'short' });

            const mOpen = await this.prisma.finding.count({
                where: {
                    isDeleted: false,
                    created_at: { gte: monthStart, lte: monthEnd },
                    status: { notIn: ACIK_SAYILMAYAN }
                }
            });
            const mClosed = await this.prisma.finding.count({
                where: {
                    isDeleted: false,
                    OR: [
                        { responseDate: { gte: monthStart, lte: monthEnd } },
                        { updated_at: { gte: monthStart, lte: monthEnd } }
                    ],
                    status: { in: SONUCLANMIS }
                }
            });
            monthlyChartData.push({ month: monthName, open: mOpen, closed: mClosed });
        }

        // 9. Average Audit Duration
        const completedAuditsWithDates = await this.prisma.audit.findMany({
            where: { ...whereAudit, status: 'Tamamlandı', endDate: { not: null } },
            select: { startDate: true, endDate: true }
        });
        
        const allAuditsForCapacity = await this.prisma.audit.findMany({
            where: { ...whereAudit, status: { notIn: ['İptal'] } },
            select: { startDate: true, endDate: true }
        });
        let totalPlannedDays = 0;
        allAuditsForCapacity.forEach(a => {
            if (a.startDate && a.endDate) {
                totalPlannedDays += isGunuSayisi(new Date(a.startDate), new Date(a.endDate));
            }
        });
        
        let avgDuration = 0;
        if (completedAuditsWithDates.length > 0) {
            let totalBusinessDays = 0;
            completedAuditsWithDates.forEach(a => {
                totalBusinessDays += isGunuSayisi(new Date(a.startDate), new Date(a.endDate));
            });
            avgDuration = Math.round(totalBusinessDays / completedAuditsWithDates.length);
        }

        // 10. Rol Bazlı Kişisel Çalışma ve Onay Kuyruğu (Müfettiş / Gözetmen / Müdür)
        let myWorkQueue: any = {
            myAssignedAudits: [],
            myRevisionFindings: [],
            myRevisionWorkpapers: [],
            myRevisionPrograms: [],
            awaitingSupervisorFindings: [],
            awaitingManagerFindings: [],
            awaitingReviewWorkpapers: [],
            awaitingControlPrograms: [],
            awaitingManagerPrograms: [],
            awaitingCaeAudits: [],
        };

        try {
            const currentUserId = user?.id || user?.userId;
            if (currentUserId) {
                const isSup = yetkiliMi(user, 'AUDIT:FINDING_SUPERVISE', 'AUDIT:PROGRAM_SUPERVISE');
                const isMgr = yetkiliMi(user, 'AUDIT:FINDING_APPROVE', 'AUDIT:PROGRAM_APPROVE', 'AUDIT:AUDIT_APPROVE');

                const [
                    assignedAudits,
                    myRevFindings,
                    myRevWorkpapers,
                    myRevPrograms,
                    supFindings,
                    mgrFindings,
                    reviewWps,
                    ctrlPrograms,
                    mgrPrograms,
                    caeAudits,
                ] = await Promise.all([
                    this.prisma.audit.findMany({
                        where: {
                            isDeleted: false,
                            status: { in: DENETIM_ETKIN },
                            OR: [
                                { supervisorId: currentUserId },
                                { creatorId: currentUserId },
                                { teamMembers: { some: { userId: currentUserId, aktif: true } } },
                            ],
                        },
                        take: 8,
                        orderBy: { updated_at: 'desc' },
                        select: { id: true, auditCode: true, title: true, status: true, progress: true, supervisorId: true, department: true },
                    }),
                    this.prisma.finding.findMany({
                        where: {
                            isDeleted: false,
                            status: BULGU.REVIZYON, notificationDate: null,
                            OR: [{ submittedById: currentUserId }, { assignedUserId: currentUserId }],
                        },
                        take: 8,
                        orderBy: { updated_at: 'desc' },
                        select: { id: true, code: true, title: true, risk: true, status: true, supervisorNote: true, managerNote: true, auditId: true },
                    }),
                    this.prisma.auditWorkpaper.findMany({
                        where: { isDeleted: false, status: 'Revizyon Bekliyor', preparerId: currentUserId },
                        take: 8,
                        orderBy: { updated_at: 'desc' },
                        select: { id: true, title: true, version: true, auditId: true, audit: { select: { auditCode: true, title: true } } },
                    }),
                    this.prisma.auditProgram.findMany({
                        where: { onayDurumu: 'Revizyon Gerekli', sorumluId: currentUserId },
                        take: 8,
                        orderBy: { updatedAt: 'desc' },
                        select: { id: true, baslik: true, revisionNote: true, auditId: true, audit: { select: { auditCode: true, title: true } } },
                    }),
                    isSup
                        ? this.prisma.finding.findMany({
                              where: {
                                  isDeleted: false,
                                  status: BULGU.GOZETIMDE,
                                  ...(isMgr ? {} : { audit: { supervisorId: currentUserId } }),
                              },
                              take: 8,
                              orderBy: { updated_at: 'desc' },
                              select: { id: true, code: true, title: true, risk: true, status: true, department: true, auditId: true },
                          })
                        : Promise.resolve([]),
                    isMgr
                        ? this.prisma.finding.findMany({
                              where: { isDeleted: false, status: BULGU.MUDURDE },
                              take: 8,
                              orderBy: { updated_at: 'desc' },
                              select: { id: true, code: true, title: true, risk: true, status: true, department: true, auditId: true },
                          })
                        : Promise.resolve([]),
                    isSup
                        ? this.prisma.auditWorkpaper.findMany({
                              where: {
                                  isDeleted: false,
                                  status: { in: ['Taslak', 'Gözden Geçirildi'] },
                                  preparerId: { not: currentUserId },
                                  ...(isMgr ? {} : { audit: { supervisorId: currentUserId } }),
                              },
                              take: 8,
                              orderBy: { updated_at: 'desc' },
                              select: { id: true, title: true, status: true, auditId: true, preparer: { select: { displayName: true } }, audit: { select: { auditCode: true } } },
                          })
                        : Promise.resolve([]),
                    isSup
                        ? this.prisma.auditProgram.findMany({
                              where: {
                                  onayDurumu: 'Kontrol Bekliyor',
                                  ...(isMgr ? {} : { audit: { supervisorId: currentUserId } }),
                              },
                              take: 8,
                              orderBy: { updatedAt: 'desc' },
                              select: { id: true, baslik: true, onayDurumu: true, auditId: true, audit: { select: { auditCode: true, title: true } } },
                          })
                        : Promise.resolve([]),
                    isMgr
                        ? this.prisma.auditProgram.findMany({
                              where: { onayDurumu: 'Müdür Onayında' },
                              take: 8,
                              orderBy: { updatedAt: 'desc' },
                              select: { id: true, baslik: true, onayDurumu: true, auditId: true, audit: { select: { auditCode: true, title: true } } },
                          })
                        : Promise.resolve([]),
                    isSup
                        ? this.prisma.audit.findMany({
                              where: {
                                  isDeleted: false,
                                  status: { in: [DENETIM.INCELEMEDE, DENETIM.MUDURDE] },
                                  ...(isMgr ? {} : { supervisorId: currentUserId }),
                              },
                              take: 8,
                              orderBy: { updated_at: 'desc' },
                              select: { id: true, auditCode: true, title: true, status: true, department: true },
                          })
                        : Promise.resolve([]),
                ]);

                myWorkQueue = {
                    myAssignedAudits: assignedAudits,
                    myRevisionFindings: myRevFindings,
                    myRevisionWorkpapers: myRevWorkpapers,
                    myRevisionPrograms: myRevPrograms,
                    awaitingSupervisorFindings: supFindings,
                    awaitingManagerFindings: mgrFindings,
                    awaitingReviewWorkpapers: reviewWps,
                    awaitingControlPrograms: ctrlPrograms,
                    awaitingManagerPrograms: mgrPrograms,
                    awaitingCaeAudits: caeAudits,
                };
            }
        } catch (queueErr: any) {
            this.logger.warn(`myWorkQueue yüklenirken hata: ${queueErr.message}`);
        }

        return {
            // Flat props for backward compatibility
            totalAudits, activeAudits, completedAudits,
            totalFindings, criticalFindings, highFindings, mediumFindings, lowFindings, openFindings,
            findingBreakdowns,
            auditBreakdowns,
            pendingApprovals, pendingNotifications, pendingVerification, pendingRevisions,
            overdueActionsCount, dueSoonActionsCount,
            avgDuration,
            totalPlannedDays,
            monthlyChartData,
            recentLogs: recentLogs.map(l => ({ ...l, actionLabel: islemAdi(l.action), targetLabel: kayitTuruAdi(l.targetType) })),
            staffs,
            
            // Nested original props for backward compatibility
            audits: { total: totalAudits, active: activeAudits, completed: completedAudits },
            findings: { total: totalFindings, critical: criticalFindings, high: highFindings, open: openFindings },
            pendingActions: { deletions: pendingDeletionsAudits.length + pendingDeletionsFindings.length },
            
            // Rich payload for Executive & Role-Aware Dashboard
            pendingItems: [
                ...pendingDeletionsAudits.map(a => ({ id: a.id, code: a.auditCode, title: a.title, deletionReason: a.deletionReason, deletionComment: a.deletionComment, type: 'Audit' })),
                ...pendingDeletionsFindings.map(f => ({ id: f.id, code: f.code, title: f.title, deletionReason: f.deletionReason, deletionComment: f.deletionComment, type: 'Finding' }))
            ],
            recentAudits,
            recentFindings,
            myWorkQueue,
        };
        } catch (error: any) {
            console.error('getExecutiveStats CRASH:', error);
            throw new InternalServerErrorException(`getExecutiveStats Hatası: ${error.message}`);
        }
    }

    // CRON JOB: Clean up trash items older than 30 days
    @ZamanlanmisGorev(CronExpression.EVERY_DAY_AT_MIDNIGHT, 'Çöp kutusu temizliği')
    async handleTrashCleanup() {
        this.logger.log('Delegating trash cleanup to AuditTrashService...');
        // We can either call a new method in trashService or keep the logic here if it's very simple,
        // but for consistency let's move it or keep it delegated.
        // For now, let's just keep the delegator.
        return this.trashService.emptyTrash({ id: 'system' });
    }
    async getFindingEvidencePath(findingId: string, filename: string): Promise<string> {
        // Path traversal & cross-finding IDOR protection
        const sanitizedFilename = path.basename(filename);
        const sanitizedFindingId = path.basename(findingId);
        if (sanitizedFilename !== filename || sanitizedFindingId !== findingId) {
            throw new ForbiddenException('Geçersiz dosya adı.');
        }

        // Verify ownership: filename must belong to this finding (prefix match or linked evidence/conciliation)
        const finding = await this.prisma.finding.findUnique({
            where: { id: sanitizedFindingId },
            include: { conciliation: true }
        });
        if (!finding) {
            throw new NotFoundException('Bulgu bulunamadı.');
        }
        const belongsToFinding =
            sanitizedFilename.startsWith(`${sanitizedFindingId}_`) ||
            (finding.conciliation?.evidencePath || '').includes(sanitizedFilename) ||
            (finding.evidence || '').includes(sanitizedFilename);

        if (!belongsToFinding) {
            throw new ForbiddenException('İstenen dosya bu bulguya ait değil.');
        }

        const filePath = path.join(process.cwd(), 'uploads', 'evidence', sanitizedFilename);
        if (!fs.existsSync(filePath)) {
            throw new NotFoundException('Dosya bulunamadı.');
        }
        return filePath;
    }

    // ==========================================
    // RCM METHODS
    // ==========================================

    // Process
    async getProcesses(unitId: string) {
        return this.prisma.process.findMany({
            where: { unitId },
            include: { risks: true }
        });
    }
    async createProcess(data: any) {
        return this.prisma.process.create({ data });
    }
    async updateProcess(id: string, data: any) {
        return this.prisma.process.update({ where: { id }, data });
    }
    async deleteProcess(id: string) {
        return this.prisma.process.delete({ where: { id } });
    }

    // Risk
    async getRisks(processId: string) {
        return this.prisma.risk.findMany({
            where: { processId },
            include: { controls: true }
        });
    }
    async createRisk(data: any) {
        return this.prisma.risk.create({ data });
    }
    async updateRisk(id: string, data: any) {
        return this.prisma.risk.update({ where: { id }, data });
    }
    async deleteRisk(id: string) {
        return this.prisma.risk.delete({ where: { id } });
    }

    // Control
    async getAllControls() {
        return this.prisma.control.findMany({
            include: { risk: { include: { process: { include: { unit: true } } } } }
        });
    }

    async getControls(riskId: string) {
        return this.prisma.control.findMany({ where: { riskId } });
    }
    async createControl(data: any) {
        return this.prisma.control.create({ data });
    }
    async updateControl(id: string, data: any) {
        return this.prisma.control.update({ where: { id }, data });
    }
    async deleteControl(id: string) {
        return this.prisma.control.delete({ where: { id } });
    }

    // AuditTest
    async getAuditTests(auditId: string) {
        return this.prisma.auditTest.findMany({
            where: { auditId },
            include: { control: true } // Include control details
        });
    }
    async createAuditTest(data: any) {
        const adim = await this.prisma.auditTest.create({ data });
        await this.denetimAkisi.ilerlemeyiGuncelle(adim.auditId);
        return adim;
    }
    async updateAuditTest(id: string, data: any) {
        const adim = await this.prisma.auditTest.update({ where: { id }, data });
        await this.denetimAkisi.ilerlemeyiGuncelle(adim.auditId);
        return adim;
    }
    async deleteAuditTest(id: string, user: any) {
        const test = await this.prisma.auditTest.findUnique({ where: { id } });
        if (!test) throw new Error('Test bulunamadı');

        // Soft Delete
        await this.prisma.auditTest.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedById: user.id,
                status: 'Silindi'
            }
        });
        await this.denetimAkisi.ilerlemeyiGuncelle(test.auditId);

        return this.auditLogService.createLog({ 
            user: user.displayName || user.username,
            action: 'Test Adımı Silindi',
            details: `Test adımı "${test.title || test.procedure?.substring(0, 50)}" silindi.`,
            targetType: 'AuditTest',
            targetId: id,
            changeData: test
        });
    }

    async deleteWorkpaper(id: string, user: any) {
        const wp = await this.prisma.auditWorkpaper.findUnique({ where: { id } });
        if (!wp) throw new Error('Çalışma kağıdı bulunamadı');

        // Soft Delete
        await this.prisma.auditWorkpaper.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedById: user.id,
                status: 'Silindi'
            }
        });

        return this.auditLogService.createLog({ 
            user: user.displayName || user.username,
            action: 'Çalışma Kağıdı Silindi',
            details: `Çalışma kağıdı "${wp.title}" silindi.`,
            targetType: 'AuditWorkpaper',
            targetId: id,
        });
    }

    // ==========================================
    // HELPER METHODS (Logs & Counters)
    // ==========================================

    // ==================== DENETİM PROGRAMI METOTLARI ====================

    async createProgram(auditId: string, data: { baslik: string, aciklama?: string, sorumluId?: string, planlananGun?: number, sira?: number }, currentUser: any) {
        const audit = await this.prisma.audit.findUnique({
            where: { id: auditId, isDeleted: false }
        });
        if (!audit) throw new NotFoundException('Denetim bulunamadı.');

        const maxSira = await this.prisma.auditProgram.aggregate({
            where: { auditId },
            _max: { sira: true }
        });
        const sira = data.sira || ((maxSira._max.sira || 0) + 1);

        const program = await this.prisma.auditProgram.create({
            data: {
                auditId,
                baslik: data.baslik,
                aciklama: data.aciklama || null,
                sorumluId: data.sorumluId || null,
                planlananGun: data.planlananGun || 0,
                sira,
                createdById: currentUser.id,
                durum: 'Planlandı'
            },
            include: {
                sorumlu: { select: { id: true, displayName: true, title: true } },
                steps: true
            }
        });

        return program;
    }

    async addProgramStep(programId: string, data: { testAdimi: string, yontem?: string, beklenenKanit?: string, sorumluId?: string, sira?: number }, currentUser: any) {
        const program = await this.prisma.auditProgram.findUnique({
            where: { id: programId }
        });
        if (!program) throw new NotFoundException('Denetim programı bulunamadı.');

        const maxSira = await this.prisma.auditProgramStep.aggregate({
            where: { programId },
            _max: { sira: true }
        });
        const sira = data.sira || ((maxSira._max.sira || 0) + 1);

        const step = await this.prisma.auditProgramStep.create({
            data: {
                programId,
                testAdimi: data.testAdimi,
                yontem: data.yontem || null,
                beklenenKanit: data.beklenenKanit || null,
                sorumluId: data.sorumluId || null,
                sira,
                durum: 'Planlandı'
            },
            include: {
                sorumlu: { select: { id: true, displayName: true, title: true } }
            }
        });

        return step;
    }

    async updateStepResult(stepId: string, data: { durum?: string, sonuc?: string, notlar?: string, sorumluId?: string }, currentUser: any) {
        const step = await this.prisma.auditProgramStep.findUnique({
            where: { id: stepId },
            include: { program: true }
        });
        if (!step) throw new NotFoundException('Program testi adımı bulunamadı.');

        const updated = await this.prisma.auditProgramStep.update({
            where: { id: stepId },
            data: {
                ...(data.durum ? { durum: data.durum } : {}),
                ...(data.sonuc !== undefined ? { sonuc: data.sonuc } : {}),
                ...(data.notlar !== undefined ? { notlar: data.notlar } : {}),
                ...(data.sorumluId !== undefined ? { sorumluId: data.sorumluId } : {})
            },
            include: {
                sorumlu: { select: { id: true, displayName: true, title: true } }
            }
        });

        if (data.durum === 'Tamamlandı') {
            const steps = await this.prisma.auditProgramStep.findMany({
                where: { programId: step.programId }
            });
            const allDone = steps.every(s => s.durum === 'Tamamlandı');
            if (allDone) {
                await this.prisma.auditProgram.update({
                    where: { id: step.programId },
                    data: { durum: 'Tamamlandı' }
                });
            } else {
                await this.prisma.auditProgram.update({
                    where: { id: step.programId },
                    data: { durum: 'Devam Ediyor' }
                });
            }
        }

        return updated;
    }

    async getAuditProgram(auditId: string) {
        const programs = await this.prisma.auditProgram.findMany({
            where: { auditId },
            include: {
                sorumlu: { select: { id: true, displayName: true, title: true, photoUrl: true } },
                kontrolEden: { select: { id: true, displayName: true, title: true } },
                onaylayan: { select: { id: true, displayName: true, title: true } },
                steps: {
                    include: {
                        sorumlu: { select: { id: true, displayName: true, title: true, photoUrl: true } }
                    },
                    orderBy: { sira: 'asc' }
                }
            },
            orderBy: { sira: 'asc' }
        });

        return programs;
    }

    async submitProgramForControl(programId: string, user: any) {
        const program = await this.prisma.auditProgram.findUnique({
            where: { id: programId },
            include: { audit: true },
        });
        if (!program) throw new NotFoundException('Denetim programı bulunamadı.');
        if (!['Taslak', 'Revizyon Gerekli'].includes(program.onayDurumu)) {
            throw new BadRequestException(`Yalnızca "Taslak" veya "Revizyon Gerekli" programlar kontrole sunulabilir. Mevcut durum: ${program.onayDurumu}`);
        }

        const [ekipGozetimi, onaylayanlar] = await Promise.all([
            this.prisma.auditTeamMember.findMany({ where: { auditId: program.auditId, aktif: true, rol: 'GOZETIM' }, select: { userId: true } }),
            this.prisma.user.findMany({ where: etkinYetkili('AUDIT:PROGRAM_APPROVE'), select: { id: true } }),
        ]);
        const hazirlayanlar = [...programHazirlayanlari(program), user.id];
        const gozetimSorumlulari = [program.audit?.supervisorId, ...ekipGozetimi.map(e => e.userId)].filter((x): x is string => Boolean(x));
        const mudurler = onaylayanlar.map(o => o.id);
        if (!mudurler.some(id => !ayniKisiMi(hazirlayanlar, id))) {
            throw new ForbiddenException('Bu program için onay verebilecek başka yetkili bulunmuyor.');
        }
        // Gözetim sorumlusu yoksa ya da programı kendisi hazırladıysa program doğrudan müdür onayına gider.
        const kontrolVar = gozetimGerekli({ gozetimSorumlulari, hazirlayanlar, onaylayanlar: mudurler });
        const updated = await this.programDurumuYaz(programId, program.onayDurumu, {
            onayDurumu: kontrolVar ? 'Kontrol Bekliyor' : 'Müdür Onayında', submittedById: user.id, revisionNote: null,
            kontrolEdenId: null, kontrolTarihi: null, onaylayanId: null, onayTarihi: null,
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Çalışma Programı Kontrole Sunuldu',
            details: `"${program.baslik}" programı ${kontrolVar ? 'gözetim kontrolüne' : 'müdür onayına'} gönderildi.`,
            targetType: 'AuditProgram',
            targetId: programId,
        });

        await this.notifyUsersInApp((kontrolVar ? gozetimSorumlulari : mudurler).filter(id => !ayniKisiMi(hazirlayanlar, id)), {
            title: kontrolVar ? 'Kontrol Bekleyen Çalışma Programı' : 'Müdür Onayı Bekleyen Çalışma Programı',
            description: `${program.audit.auditCode || program.audit.title}: "${program.baslik}" ${kontrolVar ? 'kontrolünüzü' : 'onayınızı'} bekliyor.`,
            type: 'info',
            category: 'Çalışma Programı',
            link: `/audit/audits/${program.auditId}?tab=program`,
        });
        return updated;
    }

    private async programDurumuYaz(id: string, mevcut: string, data: Prisma.AuditProgramUncheckedUpdateManyInput) {
        const { count } = await this.prisma.auditProgram.updateMany({ where: { id, onayDurumu: mevcut }, data });
        if (count === 0) throw new ConflictException('Çalışma programı bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        return this.prisma.auditProgram.findUniqueOrThrow({ where: { id } });
    }

    async supervisorApproveProgram(programId: string, user: any, note?: string) {
        const program = await this.prisma.auditProgram.findUnique({
            where: { id: programId },
            include: { audit: true },
        });
        if (!program) throw new NotFoundException('Denetim programı bulunamadı.');
        if (program.onayDurumu !== 'Kontrol Bekliyor') {
            throw new BadRequestException(`Program "Kontrol Bekliyor" aşamasında değil. Mevcut durum: ${program.onayDurumu}`);
        }
        if (!yetkiliMi(user, 'AUDIT:PROGRAM_SUPERVISE') && program.audit?.supervisorId !== user.id) {
            throw new ForbiddenException('Çalışma programını yalnızca gözetim sorumlusu ya da müdür kontrol edebilir.');
        }
        const hazirlayanlar = programHazirlayanlari(program);
        farkliKisiOlmali(hazirlayanlar, user.id, 'Kendi hazırladığınız çalışma programını kontrol edemezsiniz.');
        const sonrakiOnaylayan = await this.prisma.user.count({
            where: { AND: [etkinYetkili('AUDIT:PROGRAM_APPROVE'), { id: { notIn: [...hazirlayanlar, user.id].filter((x): x is string => Boolean(x)) } }] },
        });
        if (!sonrakiOnaylayan) throw new ForbiddenException('Müdür onayını verebilecek başka yetkili yok. Kontrolü başka bir gözetim yetkilisi yapsın.');

        const updated = await this.programDurumuYaz(programId, program.onayDurumu, {
            onayDurumu: 'Müdür Onayında', kontrolEdenId: user.id, kontrolTarihi: new Date(), revisionNote: note || null,
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Çalışma Programı Kontrol Edildi',
            details: `"${program.baslik}" programı ${user.displayName || user.username} tarafından kontrol edildi, müdür onayına gönderildi.`,
            targetType: 'AuditProgram',
            targetId: programId,
        });

        const managers = await this.prisma.user.findMany({
            where: etkinYetkili('AUDIT:PROGRAM_APPROVE'),
            select: { id: true },
        });
        await this.notifyUsersInApp(managers.map(m => m.id), {
            title: 'Müdür Onayı Bekleyen Çalışma Programı',
            description: `"${program.audit.auditCode || program.audit.title}" → "${program.baslik}" nihai onayınızı bekliyor.`,
            type: 'info',
            category: 'Çalışma Programı',
            link: `/audit/audits/${program.auditId}?tab=program`,
        });

        return updated;
    }

    async managerApproveProgram(programId: string, user: any, note?: string) {
        const program = await this.prisma.auditProgram.findUnique({
            where: { id: programId },
            include: { audit: true },
        });
        if (!program) throw new NotFoundException('Denetim programı bulunamadı.');
        if (program.onayDurumu !== 'Müdür Onayında') {
            throw new BadRequestException(`Program müdür onayı aşamasında değil. Mevcut durum: ${program.onayDurumu}`);
        }
        farkliKisiOlmali([...programHazirlayanlari(program), program.kontrolEdenId], user.id, 'Hazırladığınız veya kontrol ettiğiniz çalışma programını onaylayamazsınız.');
        const updated = await this.programDurumuYaz(programId, program.onayDurumu, {
            onayDurumu: 'Onaylandı', onaylayanId: user.id, onayTarihi: new Date(), revisionNote: note || null,
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Çalışma Programı Onaylandı',
            details: `"${program.baslik}" programı Müdür tarafından onaylandı.`,
            targetType: 'AuditProgram',
            targetId: programId,
        });

        const teamIds = await this.getAuditTeamUserIds(program.auditId);
        if (program.sorumluId) teamIds.push(program.sorumluId);
        await this.notifyUsersInApp(teamIds, {
            title: 'Çalışma Programı Onaylandı',
            description: `"${program.baslik}" çalışma programı onaylandı. Saha çalışmasına geçebilirsiniz.`,
            type: 'success',
            category: 'Çalışma Programı',
            link: `/audit/audits/${program.auditId}?tab=program`,
        });

        return updated;
    }

    async returnProgramForRevision(programId: string, user: any, note: string) {
        if (!note || !note.trim()) {
            throw new BadRequestException('Çalışma programı revizyon talebinde açıklama/gerekçe yazılması zorunludur.');
        }
        const program = await this.prisma.auditProgram.findUnique({
            where: { id: programId },
            include: { audit: true },
        });
        if (!program) throw new NotFoundException('Denetim programı bulunamadı.');
        if (!yetkiliMi(user, 'AUDIT:PROGRAM_SUPERVISE', 'AUDIT:PROGRAM_APPROVE') && program.audit?.supervisorId !== user.id) {
            throw new ForbiddenException('Programı revizyona iade etme yetkiniz yok.');
        }
        if (!['Kontrol Bekliyor', 'Müdür Onayında', 'Onaylandı'].includes(program.onayDurumu)) {
            throw new BadRequestException(`"${program.onayDurumu}" durumundaki program için revizyon istenemez.`);
        }
        farkliKisiOlmali(programHazirlayanlari(program), user.id, 'Kendi hazırladığınız çalışma programı için revizyon isteyemezsiniz.');

        const updated = await this.programDurumuYaz(programId, program.onayDurumu, { onayDurumu: 'Revizyon Gerekli', revisionNote: note.trim() });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Çalışma Programı Revizyona İade Edildi',
            details: `"${program.baslik}" iade edildi. Gerekçe: ${note.trim()}`,
            targetType: 'AuditProgram',
            targetId: programId,
        });

        const teamIds = await this.getAuditTeamUserIds(program.auditId);
        if (program.sorumluId) teamIds.push(program.sorumluId);
        await this.notifyUsersInApp(teamIds, {
            title: 'Çalışma Programı İçin Revizyon İstendi',
            description: `"${program.baslik}" (${user.displayName || user.username}): ${note.trim()}`,
            type: 'warning',
            category: 'Çalışma Programı Revizyonu',
            link: `/audit/audits/${program.auditId}?tab=program`,
        });

        return updated;
    }

    /**
     * IIA 2024 Global Internal Audit Standards (Standard 9.5 — Coordination and Reliance):
     * 3. Hat Teftiş Kurulu için 2. Hat (İç Kontrol, Risk Yönetimi, Uyum/Yaptırım) sinyallerinin
     * SALT-OKUNUR (Read-Only) Birleşik Güvence özeti.
     * - 2. hat tablolarına yazma yapılmaz; yalnızca risk bazlı denetim planlamasına girdi sağlar.
     * - Kişisel veri (TCKN/ad) sızdırılmaz; yalnızca toplu/maskeli uyum özeti döner.
     */
    async getCombinedAssuranceSignals(user: any) {
        const [controlDeficiencies, riskAlerts, sanctionMatches, masakAlerts, confirmedSanctionCount, openEddCount] = await Promise.all([
            this.prisma.controlDeficiency.findMany({
                where: {
                    isDeleted: false,
                    status: { notIn: ['Kapalı', 'Kapatıldı', 'İptal'] },
                    OR: [
                        { severity: { in: ['Kritik', 'Yüksek', 'KRITIK', 'YUKSEK'] } },
                        { status: 'Gecikmiş' },
                    ],
                },
                select: {
                    id: true,
                    code: true,
                    title: true,
                    severity: true,
                    status: true,
                    responsibleUnit: true,
                    dueDate: true,
                    created_at: true,
                },
                orderBy: { created_at: 'desc' },
                take: 30,
            }),
            this.prisma.uyari.findMany({
                where: {
                    durum: { notIn: ['CLOSED', 'ARCHIVED'] },
                    risk_seviyesi: { in: ['RED', 'YELLOW', 'KRITIK', 'YUKSEK'] },
                },
                select: {
                    uyari_id: true,
                    kpi_kodu: true,
                    mesaj: true,
                    risk_seviyesi: true,
                    durum: true,
                    birimId: true,
                    tarih: true,
                },
                orderBy: { tarih: 'desc' },
                take: 30,
            }),
            this.prisma.sanctionMatch.findMany({
                where: { durum: { in: ['ACIK', 'DOGRULANDI'] } },
                select: {
                    id: true,
                    skor: true,
                    eslesmeTuru: true,
                    durum: true,
                    created_at: true,
                    entity: { select: { adSoyad: true, list: { select: { kod: true, ad: true } } } },
                },
                orderBy: { created_at: 'desc' },
                take: 20,
            }),
            this.prisma.suspiciousTransaction.findMany({
                where: { status: { notIn: ['Kapatıldı', 'KAPATILDI', 'Tamamlandı'] } },
                select: {
                    id: true,
                    trackingCode: true,
                    type: true,
                    transactionType: true,
                    amount: true,
                    status: true,
                    created_at: true,
                },
                orderBy: { created_at: 'desc' },
                take: 20,
            }),
            this.prisma.sanctionMatch.count({ where: { durum: 'DOGRULANDI' } }),
            this.prisma.enhancedDueDiligence.count({ where: { ustOnayDurumu: 'BEKLIYOR' } }),
        ]);

        const complianceSignals = [
            ...sanctionMatches.map((m) => ({
                id: m.id,
                sourceType: 'SANCTION_MATCH' as const,
                source: 'İç Kontrol ve Uyum Müdürlüğü - Uyum Birimi',
                code: `YPT-${m.id.slice(-6).toUpperCase()}`,
                title: `Yaptırım Eşleşmesi (${m.entity?.list?.kod || 'Liste'} • Skor: %${m.skor})`,
                severity: m.skor >= 95 || m.durum === 'DOGRULANDI' ? 'Kritik' : 'Yüksek',
                status: m.durum,
                department: 'İç Kontrol ve Uyum Müdürlüğü',
                date: m.created_at,
            })),
            ...masakAlerts.map((s) => ({
                id: s.id,
                sourceType: 'MASAK_STR' as const,
                source: 'İç Kontrol ve Uyum Müdürlüğü - MASAK',
                code: s.trackingCode || `SIB-${s.id.slice(-6).toUpperCase()}`,
                title: `MASAK Şüpheli İşlem Adayı (${s.type || s.transactionType})`,
                severity: 'Kritik',
                status: s.status,
                department: 'İç Kontrol ve Uyum Müdürlüğü',
                date: s.created_at,
            })),
        ];

        return {
            readOnly: true,
            standard: 'IIA 2024 Standart 9.5 — Birleşik Güvence (Combined Assurance)',
            generatedAt: new Date().toISOString(),
            summary: {
                openCriticalHighControlDeficiencies: controlDeficiencies.length,
                openRedYellowRiskAlerts: riskAlerts.length,
                confirmedSanctionMatches: confirmedSanctionCount,
                pendingUpperApprovalEdd: openEddCount,
                openComplianceSignals: complianceSignals.length,
            },
            controlSignals: controlDeficiencies.map((d) => ({
                id: d.id,
                sourceType: 'CONTROL_DEFICIENCY' as const,
                source: 'İç Kontrol ve Uyum Müdürlüğü',
                code: d.code || d.id,
                title: d.title,
                severity: d.severity,
                status: d.status,
                department: d.responsibleUnit || 'Belirtilmemiş',
                dueDate: d.dueDate,
                date: d.created_at,
            })),
            riskSignals: riskAlerts.map((a) => ({
                id: a.uyari_id,
                sourceType: 'RISK_ALERT' as const,
                source: 'Risk Yönetimi Müdürlüğü',
                code: a.kpi_kodu,
                title: a.mesaj || `${a.kpi_kodu} Limit Aşımı`,
                severity: a.risk_seviyesi === 'RED' || a.risk_seviyesi === 'KRITIK' ? 'Kritik' : 'Yüksek',
                status: a.durum,
                department: a.birimId || 'Risk Yönetimi Müdürlüğü',
                date: a.tarih,
            })),
            complianceSignals,
        };
    }

    async importCombinedSignalToAudit(
        body: {
            sourceType: 'CONTROL_DEFICIENCY' | 'RISK_ALERT' | 'SANCTION_MATCH' | 'MASAK_STR';
            sourceId: string;
            targetAuditId: string;
        },
        user: any,
    ) {
        const { sourceType, sourceId, targetAuditId } = body || ({} as any);
        if (!sourceType || !sourceId || !targetAuditId) {
            throw new BadRequestException('Kaynak türü, kayıt ID ve hedef denetim zorunludur.');
        }

        const audit = await this.prisma.audit.findUnique({ where: { id: targetAuditId } });
        if (!audit || audit.isDeleted) {
            throw new NotFoundException('Hedef denetim bulunamadı.');
        }
        if (denetimKapali(audit.status)) {
            throw new BadRequestException('Tamamlanmış veya iptal edilmiş denetime bulgu eklenemez.');
        }

        let title = '';
        let description = '';
        let risk = 'Yüksek';
        let category = 'Uyum';
        let criteria = '6361 Sayılı Kanun ve BDDK İç Sistemler Yönetmeliği';
        let department = audit.department || 'Genel Müdürlük';

        if (sourceType === 'CONTROL_DEFICIENCY') {
            const def = await this.prisma.controlDeficiency.findUnique({ where: { id: sourceId } });
            if (!def) throw new NotFoundException('Kontrol eksikliği bulunamadı.');
            title = `[2. Hat Aktarım • ${def.code || def.id}] ${def.title}`;
            description = `${def.description || ''}\n\nKaynak: İç Kontrol ve Uyum Müdürlüğü Eksiklik Kaydı (${def.code || def.id}) | Mevcut Durum: ${def.status}`;
            risk = def.severity === 'Kritik' ? 'Kritik' : 'Yüksek';
            category = 'İç Kontrol';
            criteria = 'COSO İç Kontrol Çerçevesi ve Kurumsal Kontrol Envanteri Standartları';
            if (def.responsibleUnit) department = def.responsibleUnit;
        } else if (sourceType === 'RISK_ALERT') {
            const alert = await this.prisma.uyari.findUnique({ where: { uyari_id: sourceId } });
            if (!alert) throw new NotFoundException('Risk uyarısı bulunamadı.');
            title = `[2. Hat Aktarım • ${alert.kpi_kodu}] Eşik Aşımı İncelemesi`;
            description = `${alert.mesaj || ''}\n\nGerçekleşen: ${Number(alert.gerceklesen_deger)} | Eşik: ${Number(alert.esik_deger)} | Senaryo: ${alert.senaryo_kodu}`;
            risk = alert.risk_seviyesi === 'RED' || alert.risk_seviyesi === 'KRITIK' ? 'Kritik' : 'Yüksek';
            category = 'Risk ve Likidite';
            criteria = '28.11.2025 RG 33091 Tebliği & 6361 SK Risk Sınırları';
            if (alert.birimId) department = alert.birimId;
        } else if (sourceType === 'SANCTION_MATCH') {
            const match = await this.prisma.sanctionMatch.findUnique({
                where: { id: sourceId },
                include: { entity: { include: { list: true } } },
            });
            if (!match) throw new NotFoundException('Yaptırım eşleşmesi bulunamadı.');
            title = `[2. Hat Aktarım • Yaptırım] Yaptırım Eşleşmesi İncelemesi (Skor: %${match.skor})`;
            description = `Liste Kaydı: ${match.entity?.list?.kod || '-'} | Eşleşme Türü: ${match.eslesmeTuru} | Durum: ${match.durum}`;
            risk = 'Kritik';
            category = 'Uyum / MASAK';
            criteria = '5549 Sayılı Kanun, 6415/7262 SK ve MASAK Tebliğleri';
            department = 'İç Kontrol ve Uyum Müdürlüğü';
        } else if (sourceType === 'MASAK_STR') {
            const st = await this.prisma.suspiciousTransaction.findUnique({ where: { id: sourceId } });
            if (!st) throw new NotFoundException('Şüpheli işlem kaydı bulunamadı.');
            title = `[2. Hat Aktarım • ${st.trackingCode}] MASAK Şüpheli İşlem İncelemesi`;
            description = `${st.description}\n\nİşlem Türü: ${st.transactionType} | Durum: ${st.status}`;
            risk = 'Kritik';
            category = 'Uyum / MASAK';
            criteria = '5549 SK ve MASAK Şüpheli İşlem Bildirimi Rehberi (10 İş Günü Kuralı)';
            department = 'İç Kontrol ve Uyum Müdürlüğü';
        } else {
            throw new BadRequestException('Desteklenmeyen sinyal kaynağı.');
        }

        const findingCount = await this.prisma.finding.count({ where: { auditId: targetAuditId } });
        const auditRef = audit.auditCode || 'DEN';
        const findingCode = `${auditRef}-B${String(findingCount + 1).padStart(2, '0')}`;

        const createdFinding = await this.prisma.finding.create({
            data: {
                auditId: targetAuditId,
                code: findingCode,
                title: title.slice(0, 220),
                description: description.trim(),
                risk,
                category,
                criteria,
                department,
                status: BULGU.TASLAK,
                createdById: user.id,
            },
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username || user.id || 'Müfettiş',
            action: 'UC_HAT_SINYALI_BULGUYA_AKTARILDI',
            details: `2. Hat sinyali (${sourceType}:${sourceId}) "${auditRef}" denetimine "${createdFinding.code}" taslak bulgusu olarak aktarıldı.`,
            targetType: 'Finding',
            targetId: createdFinding.id,
            auditId: targetAuditId,
        });

        return { finding: createdFinding, auditCode: auditRef };
    }
}
