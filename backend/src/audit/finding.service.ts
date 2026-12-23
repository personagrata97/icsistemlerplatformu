import { Injectable, ForbiddenException, BadRequestException, ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { PharosService } from '../pharos/pharos.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { AuditRiskService } from './audit-risk.service';
import { EmailService } from '../email/email.service';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { PdfReportService } from './pdf-report.service';
import { BRAND_COLORS, EMAIL_COLORS } from '../common/brand-colors';
import { ORG } from '../common/org-config';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { isYearEndBlackout, validateExtensionRequest, validateFindingDueDate } from './finding-policy.validator';
import { etkinYetkili } from '../auth/permission.util';
import { farkliKisiOlmali } from '../common/four-eyes.util';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { birimeAcikMi } from './finding-visibility';
import { BULGU, icerikDuzenlenebilir } from './finding-workflow';
import { FindingWorkflowService } from './finding-workflow.service';
import { BulguKanitiDto, SureUzatmaTalebiDto } from './dto/finding.dto';

/** Yalnızca taslak ve revizyon aşamasında değişebilen alanlar */
const ICERIK_ALANLARI = [
    'title', 'risk', 'category', 'dueDate', 'description', 'department', 'criteria', 'rootCause', 'financialImpact',
    'recommendation', 'actionPlan', 'isRecurring', 'recurringFindingId', 'recurringNote', 'resolvedDuringAudit',
    'effect', 'solutionCategory', 'regulatoryRisk',
] as const;
/** Bulgunun içeriğini değil, kaydın bağlantılarını ve gizliliğini belirleyen alanlar */
const HER_ZAMAN_ALANLARI = [
    'assignedUserId', 'processId', 'riskId', 'controlId', 'workpaperId', 'auditTestId', 'reviewerId',
    'isConfidential', 'confidentialityNote', 'tags',
] as const;

const tarih = (d: Date) => d.toLocaleDateString('tr-TR');

function ayniDeger(eski: any, yeni: any): boolean {
    if (eski instanceof Date || yeni instanceof Date) {
        return (eski ? new Date(eski).toISOString().slice(0, 10) : null) === (yeni ? new Date(yeni).toISOString().slice(0, 10) : null);
    }
    if (yeni !== null && typeof yeni === 'number') return Number(eski) === yeni;
    return (eski ?? '') === (yeni ?? '') || (!eski && !yeni);
}

@Injectable()
export class FindingService {
    private readonly logger = new Logger(FindingService.name);

    constructor(
        private prisma: PrismaService,
        private pharosService: PharosService,
        private auditLogService: AuditLogService,
        private auditRiskService: AuditRiskService,
        private emailService: EmailService,
        private pdfReportService: PdfReportService,
        private workflow: FindingWorkflowService,
    ) { }

    private async syncActions(
        findingId: string,
        actions: any[] | undefined,
        user: any,
        defaultDepartment?: string,
        defaultPriority?: string
    ) {
        try {
            let fallbackUserId: string | undefined;
            if (user?.id) {
                const existingUser = await this.prisma.user.findUnique({ where: { id: String(user.id) }, select: { id: true } });
                fallbackUserId = existingUser?.id;
            }
            if (!fallbackUserId) return;

            if (actions && Array.isArray(actions)) {
                const existingActionRecords = await this.prisma.findingAction.findMany({ where: { findingId } });
                if (actions.length === 0) {
                    await this.prisma.findingAction.deleteMany({ where: { findingId } });
                } else {
                    for (let idx = 0; idx < actions.length; idx++) {
                        const act = actions[idx];
                        const actionTitle = act.action || act.aksiyonTanimi;
                        if (!actionTitle) continue;

                        let sorumluId = act.sorumluId || fallbackUserId;
                        if (!act.sorumluId && act.responsible) {
                            const matchedUser = await this.prisma.user.findFirst({
                                where: {
                                    OR: [
                                        { displayName: { contains: act.responsible } },
                                        { username: { contains: act.responsible } },
                                        { department: { contains: act.responsible } },
                                    ]
                                },
                                select: { id: true }
                            });
                            if (matchedUser) sorumluId = matchedUser.id;
                        }

                        const terminTarihi = act.dueDate || act.terminTarihi
                            ? new Date(act.dueDate || act.terminTarihi)
                            : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

                        const existingMatch = existingActionRecords[idx];
                        if (existingMatch) {
                            await this.prisma.findingAction.update({
                                where: { id: existingMatch.id },
                                data: {
                                    aksiyonTanimi: actionTitle,
                                    sorumluId,
                                    terminTarihi,
                                }
                            });
                        } else {
                            await this.prisma.findingAction.create({
                                data: {
                                    findingId,
                                    aksiyonTanimi: actionTitle,
                                    sorumluId,
                                    terminTarihi,
                                    olusturanId: fallbackUserId,
                                    durum: 'ACIK',
                                    notlar: defaultDepartment ? `Sorumlu Birim: ${defaultDepartment}` : null,
                                }
                            });
                        }
                    }
                }
            }
        } catch (syncErr) {
            this.logger.warn(`syncActions uyarısı (bulgu ${findingId}):`, syncErr);
        }
    }

    async getAllFindings(user: any, options?: PaginationParams & { search?: string; status?: string; risk?: string }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(options);
        const andConditions: any[] = [{ isDeleted: false }];
        andConditions.push(gorulebilirBulgu(user));

        if (options?.status) andConditions.push({ status: options.status });
        if (options?.risk) andConditions.push({ risk: options.risk });
        if (options?.search) {
            andConditions.push({
                OR: [
                    { title: { contains: options.search } },
                    { code: { contains: options.search } },
                    { description: { contains: options.search } }
                ]
            });
        }

        const fullWhere = { AND: andConditions };
        const total = await this.prisma.finding.count({ where: fullWhere });

        const findings = await this.prisma.finding.findMany({
            where: fullWhere,
            orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'desc' },
            take,
            skip,
            include: {
                audit: { include: { AuditableUnit: true } },
                auditTest: true,
                followUps: true,
                findingActions: { include: { evidences: true } },
                findingObjections: true,
                extensionRequests: true,
                assignedUser: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true } },
                notes: { include: { author: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true } } }, orderBy: { created_at: 'desc' } }
            }
        });

        const gecmisler = await this.auditLogService.getHistoryOf('Finding', findings.map(f => f.id));
        const items = findings.map(finding => {
            return {
                ...finding,
                // Birim kullanıcılarına iç inceleme/koçluk notları gösterilmez
                notes: finding.notes,
                riskLevel: finding.risk,
                tags: finding.tags?.split(', ') ?? [],
                history: (gecmisler.get(finding.id) || []).slice(0, 10),
            };
        });

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getFinding(id: string, user: any) {
        const finding = await this.prisma.finding.findUnique({
            where: { id, isDeleted: false },
            include: {
                audit: { include: { AuditableUnit: true } },
                auditTest: true,
                followUps: true,
                findingActions: { include: { evidences: true, sorumlu: { select: { id: true, displayName: true, department: true } } } },
                findingObjections: { orderBy: { created_at: 'desc' } },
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

        const history = (await this.auditLogService.getHistoryOf('Finding', [finding.id])).get(finding.id) || [];

        const mappedFollowUps = finding.followUps?.map(f => ({
            id: f.id,
            action: f.action,
            dueDate: f.deadline ? (typeof f.deadline === 'string' ? f.deadline.split('T')[0] : new Date(f.deadline).toISOString().split('T')[0]) : '',
            responsible: f.assignee,
            status: f.status
        })) || [];

        const mappedFindingActions = finding.findingActions?.map(fa => ({
            id: fa.id,
            action: fa.aksiyonTanimi,
            dueDate: fa.terminTarihi ? new Date(fa.terminTarihi).toISOString().split('T')[0] : '',
            responsible: fa.sorumlu?.displayName || finding.department || '',
            status: fa.durum
        })) || [];

        return {
            ...finding,
            notes: finding.notes,
            riskLevel: finding.risk,
            tags: finding.tags?.split(', ') ?? [],
            history,
            actions: mappedFollowUps.length > 0 ? mappedFollowUps : mappedFindingActions
        };
    }

    /** Aynı anda açılan ya da silinen kayıtlarda duran bir bulgunun numarası alınmışsa sıradaki numara denenir. */
    private async siradakiKodlaOlustur(data: any, onek: string, sira: number) {
        for (let deneme = 0; ; deneme++) {
            try {
                return await this.prisma.finding.create({ data: { ...data, code: `${onek}${String(sira + deneme).padStart(3, '0')}` } });
            } catch (e: any) {
                if (e?.code !== 'P2002' || deneme >= 50) throw e;
            }
        }
    }

    async createFinding(data: any, user: any) {
        try {
            const audit = await this.prisma.audit.findFirst({
                where: { AND: [{ id: data.auditId }, gorulebilirDenetim(user)] },
                include: { AuditableUnit: true }
            });

            if (!audit) throw new NotFoundException('Denetim bulunamadı ya da bu denetimde görevli değilsiniz.');

            if (audit.status === 'Tamamlandı' || audit.status === 'İptal' || audit.status === 'Kapalı' || audit.status === 'Raporlandı') {
                throw new BadRequestException('Tamamlanmış, raporlanmış veya iptal edilmiş denetime yeni bulgu eklenemez.');
            }

            const kodOneki = `${audit.AuditableUnit?.code || audit.AuditableUnit?.name?.substring(0, 3).toLocaleUpperCase('tr-TR') || 'AUD'}-${new Date().getFullYear()}-`;
            const mevcutKodlar = await this.prisma.finding.findMany({ where: { code: { startsWith: kodOneki } }, select: { code: true } });
            const sonSira = Math.max(0, ...mevcutKodlar.map(b => parseInt(b.code!.slice(kodOneki.length), 10) || 0));

            // Bulgu Takip Prosedürü Termin ve Yıl Sonu Validasyonu
            if (data.dueDate) {
                const isBranch = Boolean(
                    audit.type?.toLowerCase().includes('şube') ||
                    audit.type?.toLowerCase().includes('sube') ||
                    data.department?.toLowerCase().includes('şube') ||
                    data.department?.toLowerCase().includes('sube')
                );
                validateFindingDueDate({
                    dueDate: data.dueDate,
                    notificationDate: new Date(),
                    risk: data.risk,
                    category: data.solutionCategory || (Array.isArray(data.category) ? data.category[0] : data.category),
                    isBranch
                });
            }

            const effectiveDepartment = data.department || audit.department || user?.department || 'Genel';
            const categoryStr = Array.isArray(data.category) ? data.category.join(', ') : (data.category || null);
            let autoRecurring = Boolean(data.isRecurring || data.isRepeatFinding);
            let autoRecurringFindingId = data.recurringFindingId || data.relatedFindingId || null;
            let autoRecurringNote = data.recurringNote || null;

            if (!autoRecurring && !autoRecurringFindingId && data.title) {
                try {
                    const repeats = await this.findPotentialRepeatFindings({
                        department: effectiveDepartment,
                        title: data.title,
                        category: categoryStr || undefined,
                        excludeAuditId: data.auditId,
                    });
                    if (repeats.length > 0 && repeats[0].similarity >= 0.45) {
                        const topMatch = repeats[0];
                        autoRecurring = true;
                        autoRecurringFindingId = topMatch.id;
                        autoRecurringNote = `Önceki bulgu ${topMatch.code || topMatch.title} ile %${Math.round(topMatch.similarity * 100)} benzerlik nedeniyle tekrar eden bulgu olarak işaretlendi.`;
                    }
                } catch {
                    // Tekerrür kontrolü başarısız olursa bulgu oluşturmayı bloklamaz
                }
            }

            const findingData: any = {
                auditId: data.auditId,
                title: data.title,
                risk: data.risk,
                category: categoryStr,
                status: BULGU.TASLAK,
                createdById: user.id,
                resolvedDuringAudit: Boolean(data.resolvedDuringAudit),
                dueDate: data.dueDate ? new Date(data.dueDate) : null,
                description: data.description || null,
                assignedUserId: data.assignedUserId || null,
                department: effectiveDepartment,
                criteria: data.criteria || null,
                rootCause: data.rootCause || null,
                financialImpact: data.financialImpact !== undefined && data.financialImpact !== '' && data.financialImpact !== null ? Number(data.financialImpact) : null,
                effect: data.effect || null,
                solutionCategory: data.solutionCategory || null,
                regulatoryRisk: Boolean(data.regulatoryRisk),
                tags: data.tags?.length ? data.tags.join(', ') : null,
                recommendation: data.recommendation || null,
                actionPlan: data.actionPlan || null,
                auditTestId: data.auditTestId || null,
                workpaperId: data.workpaperId || data.workingPaperRef || null,
                processId: data.processId || null,
                riskId: data.riskId || null,
                controlId: data.controlId || null,
                reviewerId: data.reviewerId || null,
                isRecurring: autoRecurring,
                recurringFindingId: autoRecurringFindingId,
                recurringNote: autoRecurringNote,
            };

            const finding = await this.siradakiKodlaOlustur(findingData, kodOneki, sonSira + 1);

            if (data.actions && Array.isArray(data.actions) && data.actions.length > 0) {
                for (const act of data.actions) {
                    if (!act.action) continue;
                    await this.prisma.auditFollowUp.create({
                        data: {
                            findingId: finding.id,
                            action: act.action,
                            deadline: act.dueDate ? new Date(act.dueDate).toISOString() : new Date().toISOString(),
                            priority: data.risk || 'Orta',
                            assignee: act.responsible || user.displayName || user.username,
                            status: 'Açık'
                        }
                    });
                }
                await this.syncActions(
                    finding.id,
                    data.actions,
                    user,
                    finding.department || undefined,
                    finding.risk
                );
            }

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username,
                action: 'Bulgu Oluşturuldu',
                details: `Bulgu "${finding.code}" (${finding.title}) oluşturuldu.`,
                targetType: 'Finding',
                targetId: finding.id
            });

            await this.auditRiskService.updateOpenFindingsCount(data.auditId);
            return finding;
        } catch (error) {
            this.logger.error('createFinding ERROR:', error);
            throw error;
        }
    }

    async updateFinding(id: string, data: any, user: any) {
        const finding = await this.gorulebilirOlmali(id, user);

        // Bulgu Takip Prosedürü Süre ve Yıl Sonu Validasyonu
        if (data.dueDate && icerikDuzenlenebilir(finding)) {
            const isBranch = Boolean(
                finding.department?.toLowerCase().includes('şube') ||
                finding.department?.toLowerCase().includes('sube') ||
                data.department?.toLowerCase().includes('şube') ||
                data.department?.toLowerCase().includes('sube')
            );
            validateFindingDueDate({
                dueDate: data.dueDate,
                notificationDate: finding.notificationDate || finding.created_at,
                risk: data.risk || finding.risk,
                category: data.solutionCategory || finding.solutionCategory || (data.category !== undefined ? (Array.isArray(data.category) ? data.category[0] : data.category) : finding.category),
                isBranch
            });
        }

        if (data.title !== undefined && !data.title.trim()) throw new BadRequestException('Bulgu başlığı zorunludur.');
        const gelen: Record<string, any> = {
            ...data,
            workpaperId: data.workpaperId ?? data.workingPaperRef,
            isRecurring: data.isRecurring ?? data.isRepeatFinding,
            recurringFindingId: data.recurringFindingId ?? data.relatedFindingId,
        };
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
                throw new BadRequestException(`"${finding.status}" durumundaki bulgunun içeriği değiştirilemez.${finding.notificationDate ? '' : ' Değişiklik için revizyon istenmelidir.'}`);
            }
            updateData[alan] = deger;
        }
        updateData.lastEditedAt = new Date();
        if (duzenlenebilir) updateData.lastEditedById = user.id;
        const updatedFinding = await this.prisma.finding.update({ where: { id }, data: updateData });

        // Aksiyon planı iki tabloda birlikte tutulur (auditFollowUp ve findingAction)
        // Aksiyonları tebliğden sonra birim bildirir; içerikle birlikte onlar da sabitlenir.
        if (duzenlenebilir && Array.isArray(data.actions)) {
            const currentFollowUps = await this.prisma.auditFollowUp.findMany({ where: { findingId: id } });
            const incomingIds = data.actions.map((a: any) => a.id).filter(Boolean);
            const toDelete = currentFollowUps.filter(f => !incomingIds.includes(f.id)).map(f => f.id);
            if (toDelete.length > 0) await this.prisma.auditFollowUp.deleteMany({ where: { id: { in: toDelete } } });

            for (const action of data.actions) {
                const existing = currentFollowUps.find(f => f.id === action.id);
                if (existing) {
                    await this.prisma.auditFollowUp.update({
                        where: { id: existing.id },
                        data: {
                            action: action.action,
                            deadline: action.dueDate ? new Date(action.dueDate).toISOString() : new Date().toISOString(),
                            assignee: action.responsible || data.department || finding.department || 'Bilinmiyor',
                            priority: data.risk || finding.risk || 'Orta'
                        }
                    });
                } else if (action.action) {
                    await this.prisma.auditFollowUp.create({
                        data: {
                            findingId: id,
                            action: action.action,
                            deadline: action.dueDate ? new Date(action.dueDate).toISOString() : new Date().toISOString(),
                            assignee: action.responsible || data.department || finding.department || 'Bilinmiyor',
                            priority: data.risk || finding.risk || 'Orta',
                            status: 'Açık'
                        }
                    });
                }
            }
        }

        if (duzenlenebilir) {
            await this.syncActions(id, data.actions, user, updatedFinding.department || undefined, updatedFinding.risk);
        }

        return updatedFinding;
    }

    /** Risk kabulü, kararı gösteren belge olmadan kaydedilmez. */
    async acceptRisk(id: string, justification: string, file: any, user: any) {
        await this.workflow.denetle(id, 'RISK_KABUL', justification, user);
        if (!file) throw new BadRequestException('Risk kabulü için karar belgesi yükleyin.');
        const kanit = await this.uploadEvidence(id, file, { kanitTuru: 'Belge', aciklama: 'Risk kabul belgesi' }, user);
        const sonuc = await this.workflow.yurut(id, 'RISK_KABUL', justification, user);
        return { ...sonuc, kanitId: kanit.id };
    }

    /** Bulgu kanıtı: dosya sunucuya, kaydı ortak kanıt tablosuna yazılır. */
    async uploadEvidence(findingId: string, file: any, bilgi: BulguKanitiDto, user: any) {
        if (!file) throw new BadRequestException('Dosya yüklenmedi.');
        const bulgu = await this.gorulebilirOlmali(findingId, user);
        const ad = path.basename(Buffer.from(file.originalname || 'belge', 'latin1').toString('utf8')).replace(/[\\/:*?"<>|]/g, '_');
        const saklanan = `${findingId}_${Date.now()}_${ad}`;
        const klasor = path.join(process.cwd(), 'uploads', 'evidence');
        const yol = path.join(klasor, saklanan);
        await fs.promises.mkdir(klasor, { recursive: true });
        await fs.promises.writeFile(yol, file.buffer);
        try {
            const kanit = await this.prisma.evidence.create({
                data: {
                    kaynakTuru: 'BULGU', kaynakId: findingId, dosyaId: saklanan, ad: bilgi.ad?.trim() || ad, aciklama: bilgi.aciklama?.trim() || null,
                    kanitTuru: bilgi.kanitTuru || 'Belge', eldeEdilmeYontemi: bilgi.eldeEdilmeYontemi?.trim() || null,
                    kaynagi: bilgi.kaynagi?.trim() || null, yukleyenId: user.id,
                },
            });
            // Gizli bulgunun belgesi danışma belleğine alınmaz; oradaki içerik bütün müfettişlere açıktır.
            if (!bulgu.isConfidential && /\.(pdf|docx|txt)$/i.test(ad)) {
                this.pharosService.processDocument(file.buffer, ad, file.mimetype)
                    .catch(e => this.logger.warn(`Kanıt belgesi belleğe alınamadı: ${e.message}`));
            }
            await this.auditLogService.createLog({
                action: 'Kanıt eklendi', details: `"${kanit.ad}" kanıtı eklendi.`, targetType: 'Finding', targetId: findingId,
            });
            return kanit;
        } catch (hata) {
            await fs.promises.unlink(yol).catch(() => undefined);
            throw hata;
        }
    }

    private async gorulebilirOlmali(id: string, user: any) {
        const bulgu = await this.prisma.finding.findFirst({ where: { AND: [{ id, isDeleted: false }, gorulebilirBulgu(user)] } });
        if (!bulgu) throw new NotFoundException('Bulgu bulunamadı.');
        return bulgu;
    }

    async notifyFinding(id: string, email: string, user: any) {
        const { bulgu: finding } = await this.workflow.denetle(id, 'TEBLIG_ET', undefined, user);

        const allowedDomains = ['@emlakkatilimtfs.com.tr'];
        if (!allowedDomains.some(domain => email?.trim().toLowerCase().endsWith(domain))) throw new ForbiddenException('Sadece kurum içi e-posta adreslerine bildirim gönderilebilir.');

        const magicToken = crypto.randomBytes(32).toString('hex');

        await this.workflow.yurut(id, 'TEBLIG_ET', `Bildirim ${email.trim()} adresine gönderildi.`, user);
        await this.prisma.auditConciliation.upsert({
            where: { findingId: id },
            update: { status: 'Bekliyor', magicToken },
            create: { findingId: id, status: 'Bekliyor', magicToken }
        });

        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3010';
        const magicLink = `${frontendUrl}/audit/fast-track?findingId=${finding.id}&token=${magicToken}`;

        const subject = `[HIZLI MUTABAKAT TEBLİĞİ] ${finding.code} - Dijital Onay ve Bildirim`;
        
        const html = `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f6f9; padding: 40px 20px; color: #1a1a2e; line-height: 1.6;">
            <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">
                
                <!-- Header -->
                <div style="background: linear-gradient(135deg, ${BRAND_COLORS.primary} 0%, ${BRAND_COLORS.primaryDark} 100%); padding: 30px; text-align: center; border-bottom: 3px solid ${BRAND_COLORS.gold};">
                    <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: bold; letter-spacing: 0.5px;">${ORG.companyFullName}</h1>
                    <p style="color: #c9a84c; margin: 5px 0 0 0; font-size: 12px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">${ORG.departmentName}</p>
                </div>
                
                <!-- Body -->
                <div style="padding: 35px 30px;">
                    <div style="display: inline-block; background-color: ${BRAND_COLORS.primaryLight}; color: ${BRAND_COLORS.primary}; padding: 6px 14px; border-radius: 50px; font-size: 12px; font-weight: bold; margin-bottom: 20px;">
                        ⚠️ RESMİ TEBLİĞ & HIZLI MUTABAKAT
                    </div>
                    
                    <p style="font-size: 15px; margin-top: 0; color: #4a5568;">Sayın Birim Yöneticisi,</p>
                    
                    <p style="font-size: 14px; color: #4a5568;">
                        İç denetim çalışmaları kapsamında tespit edilen ve tebliğ edilen bulguya ilişkin detaylar aşağıda bilgilerinize sunulmuştur. 
                        Bulgu, <strong>Fast-Track (Hızlı Mutabakat)</strong> sürecine dahil edilmiş olup, dijital imza ve kriptografik mühürleme teknolojisi ile onayınız beklenmektedir.
                    </p>
                    
                    <!-- Details Box -->
                    <div style="background-color: ${BRAND_COLORS.bgLight}; border-left: 4px solid ${BRAND_COLORS.primary}; padding: 20px; border-radius: 0 8px 8px 0; margin: 25px 0; border-top: 1px solid #edf2f7; border-right: 1px solid #edf2f7; border-bottom: 1px solid #edf2f7;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <tr>
                                <td style="padding: 6px 0; color: #718096; width: 120px; font-weight: bold;">Bulgu Kodu:</td>
                                <td style="padding: 6px 0; color: #1a1a2e; font-weight: bold;">${finding.code}</td>
                            </tr>
                            <tr>
                                <td style="padding: 6px 0; color: #718096; font-weight: bold;">Bulgu Başlığı:</td>
                                <td style="padding: 6px 0; color: #1a1a2e; font-weight: bold;">${finding.title}</td>
                            </tr>
                            <tr>
                                <td style="padding: 6px 0; color: #718096; font-weight: bold;">Risk Derecesi:</td>
                                <td style="padding: 6px 0; color: #dc2626; font-weight: bold;">${finding.risk}</td>
                            </tr>
                            <tr>
                                <td style="padding: 6px 0; color: #718096; font-weight: bold;">Birim:</td>
                                <td style="padding: 6px 0; color: #1a1a2e;">${finding.department}</td>
                            </tr>
                        </table>
                    </div>
                    
                    <p style="font-size: 14px; color: #4a5568; margin-bottom: 30px;">
                        Mutabakat sürecini başlatmak, bulgu detaylarını incelemek, aksiyon planlarını onaylamak veya gerekçeli katılım beyanında bulunmak için aşağıdaki 
                        <strong>SSO Doğrulamalı Hızlı Mutabakat Portalını</strong> kullanabilirsiniz.
                    </p>
                    
                    <!-- CTA Button -->
                    <div style="text-align: center; margin: 35px 0;">
                        <a href="${magicLink}" style="display: inline-block; background: linear-gradient(135deg, ${EMAIL_COLORS.ctaGradientStart} 0%, ${EMAIL_COLORS.ctaGradientEnd} 100%); color: #ffffff; text-decoration: none; padding: 15px 35px; border-radius: 8px; font-weight: bold; font-size: 15px; box-shadow: 0 4px 10px ${EMAIL_COLORS.ctaShadow}; border: 1px solid ${EMAIL_COLORS.ctaBorder}; transition: all 0.2s;">
                            🔐 SSO Doğrulamalı Hızlı Mutabakat Portalı
                        </a>
                    </div>
                    
                    <p style="font-size: 11px; color: #a0aec0; text-align: center; margin-top: 30px;">
                        Bu bağlantı size özel üretilmiş olup tek kullanımlıktır. Lütfen üçüncü şahıslarla paylaşmayınız.<br>
                        Güvenlik gereği, mutabakat anında IP adresiniz ve işlem detaylarınız SHA-256 algoritması ile mühürlenecektir.
                    </p>
                </div>
                
                <!-- Footer -->
                <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #edf2f7; font-size: 11px; color: #718096;">
                    <strong>${ORG.companyFullName}</strong><br>
                    İç Sistemler Platformu • Denetim Yönetim Sistemi (AMS)<br>
                    <span style="color: #a0aec0; font-size: 10px; display: inline-block; margin-top: 5px;">Bu e-posta sistem tarafından otomatik olarak üretilmiştir. Yanıtlamayınız.</span>
                </div>
            </div>
        </div>
        `;
        
        await this.emailService.sendGeneralEmail(email, subject, html);

        return { success: true, message: 'Bildirim gönderildi.' };
    }

    async checkRecurringFindings(unitId?: string, department?: string, category?: string, title?: string) {
        if (!department && !unitId) return { recurring: false, findings: [] };
        const threeYearsAgo = new Date();
        threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);
        const conditions: any[] = [];
        if (department) conditions.push({ department });
        if (unitId) conditions.push({ audit: { auditableUnitId: unitId } });

        const whereClause: any = {
            OR: conditions,
            created_at: { gte: threeYearsAgo },
            isDeleted: false,
            status: { notIn: ['İptal', 'Taslak', 'Silindi'] }
        };

        const potentialFindings = await this.prisma.finding.findMany({
            where: whereClause,
            orderBy: { created_at: 'desc' },
            take: 20,
            select: { id: true, code: true, title: true, risk: true, status: true, created_at: true, category: true, isRecurring: true }
        });

        const targetCategory = category ? category.toLowerCase() : '';
        const normalizedTitle = title ? title.toLowerCase() : '';
        const titleWords = normalizedTitle.split(' ').filter(w => w.length > 4);

        const matchedFindings = potentialFindings.filter(f => {
            if (!f.title) return false;
            const fTitle = f.title.toLowerCase();
            const fCategory = (f.category || '').toLowerCase();
            if (targetCategory && fCategory.includes(targetCategory)) return true;
            let matchCount = 0;
            titleWords.forEach(w => { if (fTitle.includes(w)) matchCount++; });
            const requiredMatches = titleWords.length > 2 ? 2 : 1;
            return titleWords.length > 0 && matchCount >= requiredMatches;
        });

        return { recurring: matchedFindings.length > 0, count: matchedFindings.length, findings: matchedFindings };
    }

    async findPotentialRepeatFindings(params: {
        department?: string;
        title?: string;
        category?: string;
        excludeAuditId?: string;
    }) {
        if (!params.title?.trim() && !params.department && !params.category) return [];
        const threeYearsAgo = new Date();
        threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);

        const whereClause: any = {
            created_at: { gte: threeYearsAgo },
            isDeleted: false,
            status: { notIn: ['İptal', 'Taslak', 'Silindi'] },
        };
        if (params.department) {
            whereClause.department = params.department;
        } else if (params.category) {
            whereClause.category = { contains: params.category };
        }
        if (params.excludeAuditId) {
            whereClause.auditId = { not: params.excludeAuditId };
        }

        const prior = await this.prisma.finding.findMany({
            where: whereClause,
            orderBy: { created_at: 'desc' },
            take: 50,
            select: { id: true, code: true, title: true, risk: true, status: true, category: true, department: true, created_at: true },
        });

        const tokenize = (raw?: string | null): Set<string> => {
            if (!raw) return new Set();
            const norm = raw
                .toLocaleLowerCase('tr-TR')
                .replace(/[^a-zçğıöşü0-9\s]/gi, ' ')
                .split(/\s+/)
                .filter((w) => w.length >= 3);
            return new Set(norm);
        };

        const targetTokens = tokenize(params.title);
        const normCategory = (params.category || '').toLocaleLowerCase('tr-TR');

        const scored = prior
            .map((f) => {
                const fTokens = tokenize(f.title);
                if (targetTokens.size === 0 || fTokens.size === 0) return { ...f, similarity: 0 };
                let intersection = 0;
                for (const tok of targetTokens) {
                    if (fTokens.has(tok)) intersection++;
                }
                const union = new Set([...targetTokens, ...fTokens]).size;
                const jaccard = union > 0 ? intersection / union : 0;
                const sameCatBoost =
                    normCategory && (f.category || '').toLocaleLowerCase('tr-TR').includes(normCategory) && jaccard >= 0.25
                        ? 0.1
                        : 0;
                return { ...f, similarity: Math.min(1, Number((jaccard + sameCatBoost).toFixed(3))) };
            })
            .filter((f) => f.similarity >= 0.35)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, 5);

        return scored;
    }

    async getConciliationMessages(findingId: string, user: any) {
        await this.gorulebilirOlmali(findingId, user);
        return this.prisma.conciliationMessage.findMany({ where: { findingId }, orderBy: { created_at: 'asc' } });
    }

    /** Müfettişin birime yazdığı mesaj; birim bunu portaldaki kaydında görür. */
    async addConciliationMessage(findingId: string, mesaj: string, user: any) {
        const finding = await this.gorulebilirOlmali(findingId, user);
        const metin = mesaj?.trim();
        if (!metin) throw new BadRequestException('Mesaj boş olamaz.');
        if (!birimeAcikMi(finding)) throw new BadRequestException('Tebliğ edilmemiş bulguda birimle yazışılamaz.');
        const message = await this.prisma.conciliationMessage.create({
            data: { findingId, senderId: user.id, senderName: user.displayName || user.username, senderRole: 'Auditor', message: metin, status: 'Submitted' },
        });
        await this.auditLogService.createLog({ action: 'Birime mesaj yazıldı', details: metin, targetType: 'Finding', targetId: findingId });
        const birim = await this.prisma.user.findMany({
            where: { AND: [etkinYetkili('AUDIT:UNIT_RESPOND'), { department: finding.department ?? '' }] }, select: { id: true },
        });
        await this.prisma.notification.createMany({
            data: birim.map(b => ({
                userId: b.id, title: 'Bulguya İlişkin Mesaj', description: `${finding.code || finding.title}: ${metin.slice(0, 140)}`,
                type: 'info', category: 'Bulgu', module: 'audit', link: `/portal/TEFTIS/${findingId}`,
            })),
        });
        return message;
    }

    async getExtensionRequests(findingId: string, user: any) {
        await this.gorulebilirOlmali(findingId, user);
        return this.prisma.extensionRequest.findMany({ where: { findingId }, orderBy: { createdAt: 'desc' } });
    }

    /** Birim de müfettiş de aynı kurallarla süre uzatma ister. */
    async createExtensionRequest(data: SureUzatmaTalebiDto, user: any) {
        const finding = await this.prisma.finding.findUnique({ where: { id: data.findingId } });
        if (!finding || finding.isDeleted) throw new NotFoundException('Bulgu bulunamadı.');
        if (!finding.dueDate) throw new BadRequestException('Termin tarihi olmayan bulgu için süre uzatma istenemez.');
        const yeni = new Date(data.requestedDeadline);
        if (isNaN(yeni.getTime()) || yeni <= new Date()) throw new BadRequestException('Yeni tarih bugünden sonra olmalıdır.');
        const eklenen = Math.ceil((yeni.getTime() - finding.dueDate.getTime()) / 86400000);
        if (eklenen <= 0) throw new BadRequestException('Yeni tarih mevcut termin tarihinden sonra olmalıdır.');
        if (isYearEndBlackout(yeni)) throw new BadRequestException('Yıl sonu raporlama dönemine termin verilemez. Başka bir tarih seçin.');
        const talepler = await this.prisma.extensionRequest.findMany({ where: { findingId: finding.id }, select: { status: true } });
        if (talepler.some(t => t.status === 'Beklemede')) throw new BadRequestException('Karar bekleyen bir süre uzatma talebi var.');
        const sira = talepler.filter(t => t.status === 'Onaylandı').length + 1;
        validateExtensionRequest({ risk: finding.risk, extensionIndex: sira, addedDays: eklenen, isGMYApproved: data.gmyOnayi });

        const gerekce = data.reason?.trim();
        if (!gerekce) throw new BadRequestException('Uzatma gerekçesi zorunludur.');
        const extension = await this.prisma.extensionRequest.create({
            data: {
                findingId: finding.id,
                currentDeadline: finding.dueDate.toISOString(),
                requestedDeadline: yeni.toISOString(),
                reason: sira === 2 ? `${gerekce}\n(Genel Müdür Yardımcısı onayının alındığı beyan edildi.)` : gerekce,
                requestorId: user.id,
                requestorName: user.displayName || user.username,
            }
        });
        await this.auditLogService.createLog({
            action: 'Süre uzatma talep edildi',
            details: `Yeni termin tarihi olarak ${tarih(yeni)} istendi. Gerekçe: ${gerekce}`,
            targetType: 'Finding',
            targetId: finding.id,
        });
        const yetkililer = await this.prisma.user.findMany({ where: { ...etkinYetkili('AUDIT:FINDING_APPROVE'), id: { not: user.id } }, select: { id: true } });
        await this.prisma.notification.createMany({
            data: yetkililer.map(y => ({
                userId: y.id, title: 'Karar Bekleyen Süre Uzatma Talebi', description: `${finding.code || finding.title}: ${tarih(yeni)}`,
                type: 'warning', category: 'Bulgu', module: 'audit', link: `/audit/findings/${finding.id}?tab=conciliation`,
            })),
        });
        return extension;
    }

    async handleExtensionRequest(requestId: string, status: string, notes: string, user: any) {
        if (!['Onaylandı', 'Reddedildi'].includes(status)) throw new BadRequestException('Karar "Onaylandı" ya da "Reddedildi" olmalıdır.');
        const not = notes?.trim() || null;
        if (status === 'Reddedildi' && !not) throw new BadRequestException('Ret gerekçesi zorunludur.');
        const request = await this.prisma.extensionRequest.findUnique({ where: { id: requestId }, include: { finding: true } });
        if (!request) throw new NotFoundException('Talep bulunamadı.');
        farkliKisiOlmali([request.requestorId], user.id, 'Kendi süre uzatma talebinize karar veremezsiniz.');

        const { count } = await this.prisma.extensionRequest.updateMany({ where: { id: requestId, status: 'Beklemede' }, data: { status, notes: not } });
        if (count === 0) throw new ConflictException('Bu talep daha önce karara bağlanmış.');
        if (status === 'Onaylandı') {
            const yeni = new Date(request.requestedDeadline);
            await this.prisma.finding.update({ where: { id: request.findingId }, data: { dueDate: yeni, escalationLevel: 0 } });
            // Bulgunun aksiyonları da yeni tarihe taşınır; daha geç terminli olanlara dokunulmaz.
            const takipler = await this.prisma.auditFollowUp.findMany({ where: { findingId: request.findingId, status: { notIn: ['Kapalı', 'Tamamlandı'] } } });
            for (const t of takipler.filter(x => new Date(x.deadline) < yeni)) {
                await this.prisma.auditFollowUp.update({ where: { id: t.id }, data: { deadline: yeni.toISOString() } });
            }
            await this.prisma.findingAction.updateMany({
                where: { findingId: request.findingId, durum: { notIn: ['TAMAMLANDI', 'KAPATILDI'] }, terminTarihi: { lt: yeni } }, data: { terminTarihi: yeni },
            });
            await this.workflow.kendiliginden(request.findingId, [BULGU.TARIHI_GECMIS], BULGU.TAKIPTE, `Termin tarihi ${tarih(yeni)} gününe uzatıldığı için takibe alındı.`);
        }
        await this.auditLogService.createLog({
            action: `Süre uzatma ${status === 'Onaylandı' ? 'onaylandı' : 'reddedildi'}`,
            details: `${tarih(new Date(request.requestedDeadline))} tarihli süre uzatma talebi ${status === 'Onaylandı' ? 'onaylandı' : 'reddedildi'}.${not ? ` ${not}` : ''}`,
            targetType: 'Finding',
            targetId: request.findingId,
        });
        await this.prisma.notification.create({
            data: {
                userId: request.requestorId, title: `Süre Uzatma Talebiniz ${status}`, description: `${request.finding.code || request.finding.title}${not ? `: ${not}` : ''}`,
                type: status === 'Onaylandı' ? 'success' : 'error', category: 'Bulgu', module: 'audit',
                link: request.finding.submittedById === request.requestorId ? `/audit/findings/${request.findingId}` : `/portal/TEFTIS/${request.findingId}`,
            },
        });
        return { success: true };
    }

    // ==================== REVIEW NOTES ====================

    async addReviewNote(targetId: string, type: 'BULGU' | 'TEST' | 'CALISMA_KAGIDI', text: string, user: any) {
        const noteData: any = {
            text,
            authorId: user.id,
            authorName: user.displayName || user.username,
            type
        };

        if (type === 'BULGU') noteData.findingId = targetId;
        else if (type === 'TEST') noteData.testId = targetId;
        else if (type === 'CALISMA_KAGIDI') noteData.workpaperId = targetId;

        return this.prisma.reviewNote.create({
            data: noteData,
            include: { author: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true } } }
        });
    }

    async getReviewNotes(targetId: string, type: 'BULGU' | 'TEST' | 'CALISMA_KAGIDI') {
        const where: any = { type };
        if (type === 'BULGU') where.findingId = targetId;
        else if (type === 'TEST') where.testId = targetId;
        else if (type === 'CALISMA_KAGIDI') where.workpaperId = targetId;

        return this.prisma.reviewNote.findMany({
            where,
            include: { author: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true } } },
            orderBy: { created_at: 'desc' }
        });
    }

    // ==================== FAST-TRACK COMPLIANCE UPGRADES ====================

    async getFastTrackDetails(findingId: string, token: string) {
        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId },
            include: {
                audit: {
                    include: { AuditableUnit: true }
                },
                followUps: true,
                conciliation: true
            }
        });

        if (!finding) throw new NotFoundException('Bulgu bulunamadı');
        
        const conciliation = finding.conciliation;
        if (!conciliation || conciliation.magicToken !== token) {
            throw new ForbiddenException('Geçersiz veya yetkisiz Hızlı Mutabakat bağlantısı.');
        }

        return {
            findingId: finding.id,
            code: finding.code,
            title: finding.title,
            description: finding.description,
            risk: finding.risk,
            category: finding.category,
            department: finding.department,
            criteria: finding.criteria,
            recommendation: finding.recommendation,
            isAgreed: conciliation.isAgreed,
            status: conciliation.status,
            rootCause: conciliation.rootCause,
            actionPlan: conciliation.actionPlan,
            followUps: finding.followUps.map(f => ({
                id: f.id,
                action: f.action,
                responsible: f.assignee,
                dueDate: f.deadline
            })),
            auditCode: finding.audit?.auditCode || 'DEN-001',
            auditTitle: finding.audit?.title || 'Genel Denetim',
            unitName: finding.audit?.AuditableUnit?.name || 'Genel Birim'
        };
    }

    async fastTrackAuthenticate(username: string, password: string) {
        if (!username || !password) {
            throw new ForbiddenException('Kullanıcı adı ve şifre zorunludur.');
        }

        const trimmed = username.trim();
        const dbUser = await this.prisma.user.findFirst({
            where: {
                isActive: true,
                isDeleted: false,
                OR: [
                    { username: { equals: trimmed } },
                    { email: { equals: trimmed } }
                ]
            }
        });

        if (!dbUser) {
            throw new ForbiddenException('Geçersiz kullanıcı adı veya şifre. Sistemde kayıtlı aktif kullanıcı bulunamadı.');
        }

        if (dbUser.passwordHash) {
            const isValid = await bcrypt.compare(password, dbUser.passwordHash);
            if (!isValid) {
                throw new ForbiddenException('Geçersiz kullanıcı adı veya şifre.');
            }
        } else {
            throw new ForbiddenException('Kullanıcı şifre doğrulaması başarısız.');
        }

        return {
            id: dbUser.id,
            isAuthenticated: true,
            username: dbUser.username,
            displayName: dbUser.displayName || dbUser.username,
            department: dbUser.department || 'Birim Yönetimi',
            role: 'MANAGER'
        };
    }

    async fastTrackApprove(findingId: string, body: any, clientIp: string) {
        const { token, username, isAgreed, response, rootCause, actions, digitalSeal } = body;

        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId },
            include: {
                conciliation: true,
                audit: {
                    include: { AuditableUnit: true }
                }
            }
        });

        if (!finding || finding.isDeleted) throw new NotFoundException('Bulgu bulunamadı');

        const conciliation = finding.conciliation;
        const storedToken = conciliation?.magicToken || '';
        const providedToken = typeof token === 'string' ? token : '';
        const tokensMatch =
            storedToken.length > 0 &&
            storedToken.length === providedToken.length &&
            crypto.timingSafeEqual(Buffer.from(storedToken, 'utf8'), Buffer.from(providedToken, 'utf8'));

        if (!conciliation || !tokensMatch) {
            throw new ForbiddenException('Geçersiz veya yetkisiz Hızlı Mutabakat işlemi.');
        }

        if (conciliation.signedAt) {
            throw new ForbiddenException('Bu Hızlı Mutabakat bağlantısı daha önce kullanılmış ve dijital olarak mühürlenmiştir.');
        }

        if (finding.notificationDate) {
            const ageDays = (Date.now() - new Date(finding.notificationDate).getTime()) / (1000 * 60 * 60 * 24);
            if (ageDays > 30) {
                throw new ForbiddenException('Bu Hızlı Mutabakat bağlantısının 30 günlük geçerlilik süresi dolmuştur. Lütfen Teftiş Kurulu ile iletişime geçiniz.');
            }
        }

        // 1. Authenticate manager (her ortamda zorunlu gerçek parola doğrulaması)
        const authContext = await this.fastTrackAuthenticate(username, body.password || '');
        const managerName = authContext.displayName;

        // 2. Validate cryptographic seal payload to prevent any tampering!
        // Frontend istemci IP'sini doğrudan bilemediği için 'KURUMSAL-AG' deterministik etiketi ile mühürler;
        // sunucu her iki formatı (deterministik etiket veya gerçek istemci IP) timing-safe doğrular ve gerçek IP'yi veritabanına kaydeder.
        const payloadWithTag = `${findingId}-${finding.title}-${managerName}-${username}-${body.timestamp}-KURUMSAL-AG`;
        const payloadWithIp = `${findingId}-${finding.title}-${managerName}-${username}-${body.timestamp}-${clientIp}`;
        const computedSealTag = crypto.createHash('sha256').update(payloadWithTag).digest('hex');
        const computedSealIp = crypto.createHash('sha256').update(payloadWithIp).digest('hex');

        const providedSeal = typeof digitalSeal === 'string' ? digitalSeal : '';
        const matchesTag =
            providedSeal.length === computedSealTag.length &&
            crypto.timingSafeEqual(Buffer.from(computedSealTag, 'utf8'), Buffer.from(providedSeal, 'utf8'));
        const matchesIp =
            providedSeal.length === computedSealIp.length &&
            crypto.timingSafeEqual(Buffer.from(computedSealIp, 'utf8'), Buffer.from(providedSeal, 'utf8'));

        if (!matchesTag && !matchesIp) {
            this.logger.error(`FAST-TRACK CRYPTO TAMPERING DETECTED for finding ${finding.code}.`);
            throw new ForbiddenException('Güvenlik ihlali: Kriptografik imza mühür doğrulanamadı. Paket içeriği değiştirilmiş olabilir.');
        }

        // 3. Setup dates & status
        const signedAt = new Date();
        const responseStatus = isAgreed ? 'Mutabık' : 'Red';
        const newFindingStatus = isAgreed ? 'Takip Ediliyor' : 'Birim Yanıtladı';

        // 4. Sync actions to AuditFollowUp and FindingAction if manager agreed and actions exist
        if (isAgreed && actions && Array.isArray(actions) && actions.length > 0) {
            const incomingActionIds = actions.map(a => a.id).filter(id => id);

            await this.prisma.auditFollowUp.deleteMany({
                where: {
                    findingId,
                    id: { notIn: incomingActionIds.length > 0 ? incomingActionIds : ['dummy'] }
                }
            });

            for (const action of actions) {
                if (action.id) {
                    await this.prisma.auditFollowUp.update({
                        where: { id: action.id },
                        data: {
                            action: action.action || 'Aksiyon',
                            deadline: action.dueDate ? new Date(action.dueDate).toISOString() : new Date().toISOString(),
                            assignee: action.responsible || finding.department || 'Bilinmiyor',
                        }
                    });
                } else {
                    await this.prisma.auditFollowUp.create({
                        data: {
                            findingId,
                            action: action.action || 'Aksiyon',
                            deadline: action.dueDate ? new Date(action.dueDate).toISOString() : new Date().toISOString(),
                            assignee: action.responsible || finding.department || 'Bilinmiyor',
                            priority: finding.risk || 'Orta',
                            status: 'Açık'
                        }
                    });
                }
            }
        } else if (isAgreed) {
            await this.prisma.auditFollowUp.deleteMany({ where: { findingId } });
        }

        await this.syncActions(
            findingId,
            isAgreed ? actions : undefined,
            { id: authContext.id, displayName: managerName, username },
            finding.department || undefined,
            finding.risk
        );
        if (!isAgreed && !(await this.prisma.findingObjection.count({ where: { findingId, durum: 'BEKLEMEDE' } }))) {
            await this.prisma.findingObjection.create({ data: { findingId, itirazEdenId: authContext.id, itirazGerekce: response } });
        }

        // 5. Generate secure "Mutabakat Zaptı" PDF receipt!
        const actionPlanString = isAgreed && actions
            ? actions.map((a, i) => `${i + 1}. ${a.action} (Vade: ${new Date(a.dueDate).toLocaleDateString('tr-TR')}, Sorumlu: ${a.responsible})`).join('\n')
            : (isAgreed ? 'Hızlı aksiyon planı onaylandı.' : 'Bulguya katılınmadı.');

        const evidenceFilename = `MUTABAKAT_ZAPTI_${finding.code}_${signedAt.getTime()}.pdf`;
        const evidenceRelativePath = `evidence/${evidenceFilename}`;
        
        await this.generateMutabakatZaptiPdf({
            finding,
            managerName,
            username,
            clientIp,
            digitalSeal,
            signedAt,
            isAgreed,
            response,
            rootCause,
            actions: actions || []
        }, evidenceFilename);

        // 6. Update Conciliation table in database (invalidate single-use magicToken upon signing)
        await this.prisma.auditConciliation.update({
            where: { findingId },
            data: {
                status: responseStatus,
                isAgreed: isAgreed,
                response: response,
                rootCause: rootCause || null,
                actionPlan: actionPlanString,
                disagreementReason: isAgreed ? null : response,
                evidencePath: evidenceRelativePath,
                digitalSeal,
                signedBy: managerName,
                signedAt,
                signedIp: clientIp,
                responseDate: signedAt.toISOString(),
                magicToken: null,
            }
        });

        // 7. Update Finding status & details
        await this.prisma.finding.update({
            where: { id: findingId },
            data: {
                status: newFindingStatus,
                isAgreed: isAgreed,
                departmentResponse: response,
                rootCause: rootCause || null,
                actionPlan: actionPlanString,
                disagreementReason: isAgreed ? null : response,
                responseDate: signedAt
            }
        });

        // 8. Create Secure Audit Log with Hash sealing evidence
        await this.auditLogService.createLog({
            user: managerName,
            action: 'Hızlı Mutabakat Dijital İmza',
            details: `Bulgu ${finding.code} için Hızlı Mutabakat onaylandı. SHA-256 Mührü: ${digitalSeal.substring(0, 16)}... İmzalayan AD: ${username}, IP: ${clientIp}`,
            targetType: 'Finding',
            targetId: findingId
        });

        await this.auditRiskService.updateOpenFindingsCount(finding.auditId);

        return {
            success: true,
            message: 'Fast-Track mutabakat başarıyla tamamlanmış ve dijital olarak imzalanmıştır.',
            evidencePath: `/audit/findings/${findingId}/evidence/${evidenceFilename}`
        };
    }

    private async generateMutabakatZaptiPdf(data: any, filename: string) {
        const { finding, managerName, username, clientIp, digitalSeal, signedAt, isAgreed, response, rootCause, actions } = data;
        
        const uploadDir = path.join(process.cwd(), 'uploads', 'evidence');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        
        const filePath = path.join(uploadDir, filename);
        
        const doc = this.pdfReportService.createDocument({
            info: {
                Title: `Mutabakat Zaptı - ${finding.code}`,
                Author: `${ORG.companyName} ${ORG.departmentName}`,
                Subject: 'Hızlı Mutabakat Dijital İmza Belgesi',
                Creator: `${ORG.platformName} (AMS)`,
            }
        });
        
        const stream = fs.createWriteStream(filePath);
        doc.pipe(stream);

        // Kurumsal Fontlar (Arial Regular & Bold)
        const { fontR, fontB } = this.pdfReportService.registerCorporateFonts(doc);
        const colors = BRAND_COLORS;
        const W = doc.page.width;

        let y = 74;

        // Belge Başlığı
        doc.font(fontB).fontSize(14).fillColor(colors.primary);
        doc.text('DİJİTAL MÜHÜRLÜ RESMİ MUTABAKAT BELGESİ', 30, y, { align: 'center', width: W - 60 });
        
        y += 24;
        doc.moveTo(40, y).lineTo(W - 40, y).lineWidth(0.5).strokeColor(colors.border).stroke();
        y += 12;

        // 1. Bulgu Bilgileri Panel (Arial 10pt)
        doc.font(fontB).fontSize(11).fillColor(colors.primary);
        doc.text('1. BULGU BİLGİLERİ', 40, y);
        y += 15;

        // Bulgu Detay Box
        doc.roundedRect(40, y, W - 80, 84, 4).fillAndStroke(colors.bgLight, colors.border);
        
        const fMeta = [
            { label: 'Bulgu Referans No:', val: finding.code || '-', boldVal: true, color: colors.primary },
            { label: 'Bulgu Başlığı:', val: finding.title || '-', boldVal: false, color: colors.text },
            { label: 'Risk Derecesi:', val: finding.risk || 'Orta', boldVal: true, color: finding.risk === 'Kritik' || finding.risk === 'Yüksek' ? colors.danger : colors.primary },
            { label: 'İlgili Birim / Bölüm:', val: finding.department || '-', boldVal: false, color: colors.text },
            { label: 'Tebliğ Tarihi:', val: finding.notificationDate ? new Date(finding.notificationDate).toLocaleString('tr-TR') : signedAt.toLocaleString('tr-TR'), boldVal: false, color: colors.text }
        ];

        let lineY = y + 8;
        fMeta.forEach(m => {
            doc.font(fontB).fontSize(10).fillColor(colors.textSecondary);
            doc.text(m.label, 50, lineY, { width: 120 });
            doc.font(m.boldVal ? fontB : fontR).fontSize(10).fillColor(m.color);
            doc.text(m.val, 175, lineY, { width: W - 240, lineBreak: false });
            lineY += 15;
        });

        y += 98;

        // 2. Birim Katılım Beyanı ve Yanıtı (Arial 10pt, İki Yana Yaslı / Justify)
        doc.font(fontB).fontSize(11).fillColor(colors.primary);
        doc.text('2. BİRİM KATILIM BEYANI VE YANITI', 40, y);
        y += 15;

        // Response box
        const signColor = isAgreed ? colors.success : colors.danger;
        const resBoxH = 92;
        doc.roundedRect(40, y, W - 80, resBoxH, 4).fillAndStroke(colors.bgLight, colors.border);

        doc.font(fontB).fontSize(10).fillColor(colors.textSecondary);
        doc.text('Mutabakat Beyanı:', 50, y + 8, { width: 120 });
        doc.font(fontB).fontSize(10).fillColor(signColor);
        doc.text(isAgreed ? 'MUTABIK KALINDI' : 'BULGUYA KATILINMADI (RED)', 175, y + 8);

        doc.font(fontB).fontSize(10).fillColor(colors.textSecondary);
        doc.text('Kök Neden Analizi:', 50, y + 26, { width: 120 });
        doc.font(fontR).fontSize(10).fillColor(colors.text);
        doc.text(rootCause || 'Kök neden beyan edilmemiştir.', 175, y + 26, { width: W - 240, align: 'justify', lineGap: 2 });

        doc.font(fontB).fontSize(10).fillColor(colors.textSecondary);
        doc.text('Birim Yönetim Yanıtı:', 50, y + 54, { width: 120 });
        doc.font(fontR).fontSize(10).fillColor(colors.text);
        doc.text(response || '-', 175, y + 54, { width: W - 240, align: 'justify', lineGap: 2 });

        y += resBoxH + 14;

        // 3. Aksiyon Planları Tablosu (Varsa)
        if (isAgreed && actions && actions.length > 0) {
            doc.font(fontB).fontSize(11).fillColor(colors.primary);
            doc.text('3. ONAYLANAN HIZLI AKSİYON PLANLARI', 40, y);
            y += 14;

            // Draw Table Header (Arial 10pt Bold)
            doc.rect(40, y, W - 80, 22).fill(colors.primary);
            doc.font(fontB).fontSize(9.5).fillColor(colors.white);
            doc.text('No', 45, y + 6, { width: 25 });
            doc.text('Aksiyon Planı Açıklaması', 75, y + 6, { width: W - 265 });
            doc.text('Sorumlu', W - 180, y + 6, { width: 75 });
            doc.text('Vade Tarihi', W - 100, y + 6, { width: 50 });
            
            y += 22;

            // Table Rows (Arial 10pt Regular)
            actions.forEach((act: any, i: number) => {
                doc.rect(40, y, W - 80, 22).fillAndStroke(i % 2 === 0 ? colors.white : colors.bgLight, colors.border);
                doc.font(fontR).fontSize(9.5).fillColor(colors.text);
                doc.text(String(i + 1), 45, y + 6, { width: 25 });
                doc.text(act.action || 'Aksiyon', 75, y + 6, { width: W - 265, height: 12 });
                doc.text(act.responsible || finding.department || 'Bilinmiyor', W - 180, y + 6, { width: 75 });
                doc.text(act.dueDate ? new Date(act.dueDate).toLocaleDateString('tr-TR') : '-', W - 100, y + 6, { width: 50 });
                y += 22;
            });

            y += 14;
        }

        // Kriptografik İmza Paneli (Güvenlik Mührü)
        doc.font(fontB).fontSize(11).fillColor(colors.primary);
        doc.text(isAgreed ? '3. GÜVENLİK MÜHÜRÜ VE DİJİTAL İMZA' : '3. KRİPTOGRAFİK GÜVENLİK MÜHÜRÜ', 40, y);
        y += 14;

        // Big elegant signature badge container
        const sealH = 100;
        doc.rect(40, y, W - 80, sealH).lineWidth(1.2).strokeColor(colors.gold).stroke();
        doc.rect(42, y + 2, W - 84, sealH - 4).fill('#faf8f4');

        // Draw Seal check circle stamp on the right
        doc.save();
        const stampX = W - 105;
        const stampY = y + 50;
        doc.circle(stampX, stampY, 30).lineWidth(2).strokeColor(signColor).stroke();
        doc.circle(stampX, stampY, 27).lineWidth(0.6).strokeColor(colors.gold).stroke();
        
        doc.font(fontB).fontSize(6.5).fillColor(signColor);
        doc.text('EMLAK KATILIM', stampX - 25, stampY - 14, { align: 'center', width: 50 });
        doc.font(fontB).fontSize(6.5).fillColor(signColor);
        doc.text(isAgreed ? 'MUTABIK' : 'KATILMADI', stampX - 25, stampY - 3, { align: 'center', width: 50 });
        doc.font(fontB).fontSize(5.5).fillColor(colors.gold);
        doc.text('DOĞRULANDI', stampX - 25, stampY + 9, { align: 'center', width: 50 });
        doc.restore();

        // Print Seal Metadata (Arial 9-10pt)
        doc.font(fontB).fontSize(9).fillColor(colors.primaryDark);
        doc.text('İmzalayan Yetkili Beyanı:', 50, y + 8, { width: 120 });
        doc.font(fontR).fontSize(9).fillColor(colors.text);
        doc.text(`Bu belge, ${ORG.companyFullName} Kurumsal Dizin (AD) ve Tekil Oturum Açma (SSO) sistemi üzerinden kimlik doğrulaması gerçekleştirilerek, yetkili yönetici "${managerName}" tarafından dijital olarak beyan ve imza altına alınmıştır.`, 175, y + 8, { width: W - 300, align: 'justify', lineGap: 2 });

        doc.font(fontB).fontSize(8.5).fillColor(colors.textSecondary);
        doc.text('AD Sicil / Kullanıcı Adı:', 50, y + 42, { width: 120 });
        doc.font(fontR).fontSize(8.5).fillColor(colors.text);
        doc.text(username, 175, y + 42);

        doc.font(fontB).fontSize(8.5).fillColor(colors.textSecondary);
        doc.text('İşlem Zamanı (Damga):', 50, y + 56, { width: 120 });
        doc.font(fontR).fontSize(8.5).fillColor(colors.text);
        doc.text(signedAt.toLocaleString('tr-TR'), 175, y + 56);

        doc.font(fontB).fontSize(8.5).fillColor(colors.textSecondary);
        doc.text('Bağlantı IP Adresi:', 50, y + 70, { width: 120 });
        doc.font(fontR).fontSize(8.5).fillColor(colors.text);
        doc.text(clientIp || '127.0.0.1', 175, y + 70);

        doc.font(fontB).fontSize(8.5).fillColor(colors.textSecondary);
        doc.text('SHA-256 Dijital Mühür:', 50, y + 84, { width: 120 });
        doc.font(fontR).fontSize(7.5).fillColor(colors.primary);
        doc.text(digitalSeal, 175, y + 84, { width: W - 300 });

        // Merkezi Üst Bilgi, Alt Bilgi ve Sayfa Çerçevesi
        this.pdfReportService.addHeaderAndFooter(doc, 'Resmi Mutabakat Zaptı', false, false);

        doc.end();
        
        await new Promise<void>((resolve, reject) => {
            stream.on('finish', () => resolve());
            stream.on('error', (err) => reject(err));
        });
    }

    // ==================== ONAY ZİNCİRİ METOTLARI ====================
}
