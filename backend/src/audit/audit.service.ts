import { Prisma } from '@prisma/client';
import { yalnizBirimMi } from '../auth/permission.util';
import { ZamanlanmisGorev } from '../common/request-context';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { Injectable, ForbiddenException, ConflictException, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma.service';
import { PharosService } from '../pharos/pharos.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { AuditRiskService } from './audit-risk.service';
import { FindingService } from './finding.service';
import { AuditTrashService } from './audit-trash.service';
import { AuditTeamService } from './audit-team.service';
import { PlanService } from './plan/plan.service';
import { AuditWorkflowService } from './audit-workflow.service';
import { calisabilir, DenetimBaglami, icerikDegisebilir, planDegisebilir, planlayabilir } from './denetim-akisi';
import { EKIBIYLE, EKIP_ROLU, ekipGorunumu } from './denetim-ekibi';
import { DENETIM_TURLERI, DENETIM_TURU_ONEKI } from './denetim-turleri';
import type { CreateAuditDto, UpdateAuditDto } from './dto/audit.dto';
import * as fs from 'fs';
import * as path from 'path';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { DENETIM, DENETIM_ETKIN } from './denetim-durumu';
import { ADIM } from './program/program-akisi';
import { aramaKosulu } from '../common/arama';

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
        private planServisi: PlanService,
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
                aramaKosulu(secim.search, ['auditCode', 'title', 'department']),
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
        const planSatiri = await this.planServisi.denetiminSatiri({ satirId: data.planItemId, birimId: birim.id, tur: data.type, baslangic: start });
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
            if (planSatiri) await this.planServisi.satiraBagla(tx, planSatiri, kayit.id);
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
            if (!yeniUyeler.length) throw new BadRequestException('Ekipte müfettiş kalmıyor.');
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

        const { objective, scope, methodology, criteria, opinion, executiveSummary, fraudType, financialImpact, currency, disciplinaryAction, involvedParties,
            investigationSummary, investigationFindings, investigationOpinion } = data;
        const icerik = { objective, scope, methodology, criteria, opinion, executiveSummary, fraudType, financialImpact, currency, disciplinaryAction, involvedParties,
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
                                        where: { status: ADIM.ONAYLANDI },
                                        orderBy: { reviewedAt: 'desc' },
                                        take: 1,
                                        select: { testResult: true, testDate: true, program: { select: { audit: { select: { auditCode: true, title: true } } } } }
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
        const [denetim, plan] = await Promise.all([
            this.prisma.audit.count({ where: { auditableUnitId: id } }), this.prisma.auditPlanItem.count({ where: { auditableUnitId: id } }),
        ]);
        if (denetim || plan) throw new BadRequestException('Bu birimin denetim ya da plan kaydı var; silinemez. Birimi pasif duruma alabilirsiniz.');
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
    async getAllControls(unitId?: string) {
        return this.prisma.control.findMany({
            where: unitId ? { risk: { process: { unitId } } } : undefined,
            orderBy: { code: 'asc' },
            include: { risk: { include: { process: { include: { unit: true } } } } }
        });
    }

    async kontrolleriListele(sorgu: PaginationParams & { search?: string; tur?: string; siklik?: string }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(sorgu);
        const bol = (deger?: string) => String(deger ?? '').split(',').filter(Boolean);
        const [turler, sikliklar] = [bol(sorgu.tur), bol(sorgu.siklik)];
        const taban: Prisma.ControlWhereInput = { AND: [aramaKosulu(sorgu.search, ['code', 'name', 'description', 'risk.name', 'risk.process.name']), sikliklar.length ? { frequency: { in: sikliklar } } : {}] };
        const where: Prisma.ControlWhereInput = { AND: [taban, turler.length ? { type: { in: turler } } : {}] };
        const [total, items, sayilar, tumSikliklar] = await Promise.all([
            this.prisma.control.count({ where }),
            this.prisma.control.findMany({ where, skip, take, orderBy: [{ [['code', 'name', 'type', 'frequency'].includes(sortBy ?? '') ? sortBy! : 'code']: sorgu.sortDir ? sortDir : 'asc' }, { id: 'asc' }], include: { risk: { include: { process: { include: { unit: true } } } } } }),
            this.prisma.control.groupBy({ by: ['type'], where: taban, _count: true }),
            this.prisma.control.groupBy({ by: ['frequency'], orderBy: { frequency: 'asc' } }),
        ]);
        return { ...buildPaginatedResponse(items, total, page, pageSize), turSayilari: Object.fromEntries(sayilar.filter(x => x.type).map(x => [x.type, x._count])), toplam: sayilar.reduce((t, x) => t + x._count, 0), sikliklar: tumSikliklar.map(x => x.frequency).filter(Boolean) };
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
}
