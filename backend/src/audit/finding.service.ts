import { Injectable, ForbiddenException, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { PharosService } from '../pharos/pharos.service';
import { AuditLogService } from './audit-log.service';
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
import { validateFindingDueDate, OFFICIAL_FINDING_STATUSES } from './finding-policy.validator';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
const PDFDocument = require('pdfkit');

@Injectable()
export class FindingService {
    private readonly logger = new Logger(FindingService.name);

    /**
     * Birim kullanıcılarının (AUDIT_UNIT / BIRIM_KULLANICISI) yalnızca resmi tebliğ sonrası
     * görebileceği bulgu durumları. Taslak ve iç inceleme aşamasındaki bulgular birime gösterilmez.
     * Bulgu Takip Prosedürü uyarınca: 'Tamamlandı', 'Devam Ediyor', 'Kapatıldı', 'Tarihi Geçmiş', 'Risk Kabul Edildi'
     */
    private readonly UNIT_VISIBLE_STATUSES = [
        'Tebliğ Edildi',
        'Birim Yanıtladı',
        'Takip Ediliyor',
        'Doğrulama Bekliyor',
        'Devam Ediyor',
        'Tamamlandı',
        'Tarihi Geçmiş',
        'Süresi Geçti',
        'Kapatıldı',
        'Risk Kabul Edildi',
        'Denetim Esnasında Giderildi',
        'Açık',
    ];

    constructor(
        private prisma: PrismaService,
        private pharosService: PharosService,
        private auditLogService: AuditLogService,
        private auditRiskService: AuditRiskService,
        private emailService: EmailService,
        private pdfReportService: PdfReportService
    ) { }

    private getRoleCodes(user: any): string[] {
        if (!user || !user.roles) return [];
        return user.roles.map((r: any) => typeof r === 'string' ? r : r.code || r.role?.code).filter(Boolean);
    }

    private isAdmin(user: any): boolean {
        const roleCodes = this.getRoleCodes(user);
        return roleCodes.includes('ADMIN') ||
            roleCodes.includes('SUPER_ADMIN') ||
            roleCodes.includes('AUDIT_ADMIN') ||
            roleCodes.includes('AUDIT_MANAGER') ||
            roleCodes.includes('KURUL_BASKANI') ||
            roleCodes.includes('SISTEM_YONETICISI') ||
            roleCodes.includes('TEFTIS_KURULU_BASKANI');
    }

    private isSupervisorOrAbove(user: any): boolean {
        if (this.isAdmin(user)) return true;
        const roleCodes = this.getRoleCodes(user);
        return roleCodes.includes('AUDIT_SUPERVISOR') ||
            roleCodes.includes('GOZETIM_SORUMLUSU') ||
            roleCodes.includes('AUDIT_LEAD');
    }

    private isAuditorOrAbove(user: any): boolean {
        if (this.isSupervisorOrAbove(user)) return true;
        const roleCodes = this.getRoleCodes(user);
        return roleCodes.includes('AUDIT_INSPECTOR') ||
            roleCodes.includes('MUFETTIS') ||
            roleCodes.includes('AUDITOR');
    }

    private isUnitUser(user: any): boolean {
        if (this.isAuditorOrAbove(user)) return false;
        const roleCodes = this.getRoleCodes(user);
        return roleCodes.includes('AUDIT_UNIT') ||
            roleCodes.includes('BIRIM_KULLANICISI') ||
            roleCodes.includes('AUDIT_VIEWER');
    }

    private async syncActionsAndObjection(
        findingId: string,
        actions: any[] | undefined,
        isAgreed: boolean | undefined,
        disagreementReason: string | undefined,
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
            if (!fallbackUserId) {
                const firstUser = await this.prisma.user.findFirst({ select: { id: true } });
                fallbackUserId = firstUser?.id;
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

            if (isAgreed === false && disagreementReason && disagreementReason.trim().length > 0) {
                const existingPendingObjection = await this.prisma.findingObjection.findFirst({
                    where: { findingId, durum: 'BEKLEMEDE' }
                });
                if (existingPendingObjection) {
                    await this.prisma.findingObjection.update({
                        where: { id: existingPendingObjection.id },
                        data: { itirazGerekce: disagreementReason.trim() }
                    });
                } else {
                    await this.prisma.findingObjection.create({
                        data: {
                            findingId,
                            itirazEdenId: fallbackUserId,
                            itirazGerekce: disagreementReason.trim(),
                            durum: 'BEKLEMEDE',
                        }
                    });
                }
            }
        } catch (syncErr) {
            this.logger.warn(`syncActionsAndObjection uyarısı (bulgu ${findingId}):`, syncErr);
        }
    }

    async getAllFindings(user: any, options?: PaginationParams & { search?: string; status?: string; risk?: string }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(options);
        const andConditions: any[] = [{ isDeleted: false }];
        const unitUser = this.isUnitUser(user);

        if (!this.isAdmin(user)) {
            andConditions.push({ isConfidential: false });

            const auditViewPerm = user?.permissions?.find((p: any) =>
                (p.module === 'AUDIT' || p.module === 'ALL') &&
                (p.action === 'VIEW' || p.action === 'ALL')
            );
            let scope = auditViewPerm?.scope || 'OWN';

            if (unitUser) {
                scope = 'DEPARTMENT';
                // Birim kullanıcısı henüz tebliğ edilmemiş (Taslak / Gözetim / Müdür Onayında / Tebliğe Hazır) bulguları göremez!
                andConditions.push({ status: { in: this.UNIT_VISIBLE_STATUSES } });
            }

            if (scope === 'OWN') {
                const orConditions: any[] = [
                    { assignedUserId: user.id },
                    { submittedById: user.id },
                    { supervisorId: user.id },
                    { audit: { supervisorId: user.id } },
                    { audit: { creatorId: user.id } },
                ];
                if (user.displayName) orConditions.push({ audit: { supervisor: user.displayName } });
                if (user.username) orConditions.push({ audit: { supervisor: user.username } });
                andConditions.push({ OR: orConditions });
            } else if (scope === 'DEPARTMENT') {
                const deptOrConditions: any[] = [];
                if (user?.department) deptOrConditions.push({ department: user.department });
                if (user?.id) deptOrConditions.push({ assignedUserId: user.id });
                if (deptOrConditions.length === 0) {
                    return buildPaginatedResponse([], 0, page, pageSize);
                }
                andConditions.push({ OR: deptOrConditions });
            }
        }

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

        const items = await Promise.all(findings.map(async (finding) => {
            const logs = await this.prisma.auditLog.findMany({
                where: { targetType: 'Finding', targetId: finding.id },
                orderBy: { date: 'desc' },
                take: 10
            });

            return {
                ...finding,
                // Birim kullanıcılarına iç inceleme/koçluk notları gösterilmez
                notes: unitUser ? [] : finding.notes,
                riskLevel: finding.risk,
                history: logs.map(log => ({
                    action: log.action,
                    date: log.date,
                    details: log.details,
                    user: log.user
                }))
            };
        }));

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
                approvalLogs: { orderBy: { createdAt: 'asc' } },
                notes: { include: { author: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true } } }, orderBy: { created_at: 'desc' } }
            }
        });

        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        const unitUser = this.isUnitUser(user);

        if (!this.isAdmin(user)) {
            const auditViewPerm = user?.permissions?.find((p: any) =>
                (p.module === 'AUDIT' || p.module === 'ALL') &&
                (p.action === 'VIEW' || p.action === 'ALL')
            );
            let scope = auditViewPerm?.scope || 'OWN';
            if (unitUser) {
                scope = 'DEPARTMENT';
                if (!this.UNIT_VISIBLE_STATUSES.includes(finding.status)) {
                    throw new ForbiddenException('Bu bulgu henüz biriminize resmi olarak tebliğ edilmemiştir.');
                }
            }

            let hasAccess = false;
            if (scope === 'ALL') hasAccess = true;
            else if (scope === 'DEPARTMENT') {
                hasAccess = (Boolean(user?.department) && finding.department === user.department) || finding.assignedUserId === user?.id;
            } else if (scope === 'OWN') {
                hasAccess = finding.assignedUserId === user?.id ||
                    finding.submittedById === user?.id ||
                    finding.supervisorId === user?.id ||
                    finding.audit?.supervisorId === user?.id ||
                    finding.audit?.creatorId === user?.id ||
                    (Boolean(finding.audit?.supervisor) && finding.audit?.supervisor === user?.displayName) ||
                    (Boolean(finding.audit?.supervisor) && finding.audit?.supervisor === user?.username);
            }
            if (!hasAccess) throw new ForbiddenException('Bu bulguya erişim yetkiniz yok.');

            // KVKK: Gizli bulguya admin dışı erişim engeli
            if ((finding as any).isConfidential) {
                throw new ForbiddenException('Bu bulgu gizlilik sınıflandırmasına tabidir. Erişim yetkiniz yok.');
            }
        }

        const logs = await this.prisma.auditLog.findMany({
            where: { targetType: 'Finding', targetId: finding.id },
            orderBy: { date: 'desc' }
        });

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
            notes: unitUser ? [] : finding.notes,
            riskLevel: finding.risk,
            history: logs.map(log => ({
                action: log.action,
                date: log.date,
                details: log.details,
                user: log.user
            })),
            actions: mappedFollowUps.length > 0 ? mappedFollowUps : mappedFindingActions
        };
    }

    async createFinding(data: any, user: any) {
        try {
            const audit = await this.prisma.audit.findUnique({
                where: { id: data.auditId },
                include: { AuditableUnit: true }
            });

            if (!audit) throw new NotFoundException('Denetim bulunamadı');

            if (audit.status === 'Tamamlandı' || audit.status === 'İptal' || audit.status === 'Kapalı' || audit.status === 'Raporlandı') {
                throw new BadRequestException('Rapor Bütünlüğü Zafiyeti (Sealing): Tamamlanmış, İptal edilmiş veya Raporlanmış bir denetime geçmişe dönük gizlice yeni bulgu eklenemez.');
            }

            let code = data.code;
            let maxSequence = 0;

            if (!code) {
                const currentYear = new Date().getFullYear();
                const unitCode = audit.AuditableUnit?.code || audit.AuditableUnit?.name?.substring(0, 3).toUpperCase() || 'AUD';

                const existingFindings = await this.prisma.finding.findMany({
                    where: { code: { startsWith: `${unitCode}-${currentYear}-` } },
                    select: { code: true }
                });

                for (const ef of existingFindings) {
                    if (!ef.code) continue;
                    const parts = ef.code.split('-');
                    if (parts.length >= 3) {
                        const seqStr = parts[parts.length - 1];
                        const seq = parseInt(seqStr, 10);
                        if (!isNaN(seq) && seq > maxSequence) maxSequence = seq;
                    }
                }
                const sequence = (maxSequence + 1).toString().padStart(3, '0');
                code = `${unitCode}-${currentYear}-${sequence}`;
            }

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
                        autoRecurringNote = `Otomatik Tekerrür Tespiti: Önceki bulgu ${topMatch.code || topMatch.id} (${topMatch.title}) ile %${Math.round(topMatch.similarity * 100)} benzerlik.`;
                    }
                } catch {
                    // Tekerrür kontrolü başarısız olursa bulgu oluşturmayı bloklamaz
                }
            }

            const findingData: any = {
                auditId: data.auditId,
                title: data.title,
                code: code,
                risk: data.risk,
                category: categoryStr,
                status: data.status === 'Mutabakat Bekliyor' ? 'Taslak' : (data.status || 'Taslak'),
                dueDate: data.dueDate ? new Date(data.dueDate) : null,
                description: data.description || null,
                assignedUserId: data.assignedUserId || null,
                department: effectiveDepartment,
                criteria: data.criteria || null,
                rootCause: data.rootCause || null,
                financialImpact: data.financialImpact !== undefined && data.financialImpact !== '' && data.financialImpact !== null ? Number(data.financialImpact) : null,
                recommendation: data.recommendation || null,
                actionPlan: data.actionPlan || null,
                isAgreed: data.isAgreed !== undefined ? data.isAgreed : null,
                disagreementReason: data.disagreementReason || null,
                closingRemarks: data.finalInspectorOpinion || data.closingRemarks || null,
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

            const finding = await this.prisma.finding.create({ data: findingData });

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
                await this.syncActionsAndObjection(
                    finding.id,
                    data.actions,
                    data.isAgreed,
                    data.disagreementReason,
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
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        const unitUser = this.isUnitUser(user);
        if (unitUser) {
            const hasDeptAccess = (Boolean(user?.department) && finding.department === user.department) || finding.assignedUserId === user?.id;
            if (!hasDeptAccess || !this.UNIT_VISIBLE_STATUSES.includes(finding.status)) {
                throw new ForbiddenException('Bu bulgu üzerinde işlem yapma yetkiniz bulunmamaktadır.');
            }
            // Bulgu Takip Prosedürü Madde 49-55: Birim kullanıcısı yalnızca "Tamamlandı" veya "Devam Ediyor" seçebilir.
            // "Kapatıldı", "Tarihi Geçmiş", "Risk Kabul Edildi" sadece Teftiş Kurulu yetkisindedir.
            const allowedUnitStatuses = ['Tamamlandı', 'Devam Ediyor', 'Birim Yanıtladı', 'Takip Ediliyor', 'Doğrulama Bekliyor'];
            if (data.status && data.status !== finding.status && !allowedUnitStatuses.includes(data.status)) {
                throw new ForbiddenException(`Bulgu Takip Prosedürü Uyarınca: Birim kullanıcısı bulgu durumunu "${data.status}" olarak değiştiremez. Yalnızca "Tamamlandı" veya "Devam Ediyor" seçilebilir.`);
            }
        }

        // Bulgu Takip Prosedürü Süre ve Yıl Sonu Validasyonu
        if (data.dueDate) {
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
                category: data.solutionCategory || (data.category !== undefined ? (Array.isArray(data.category) ? data.category[0] : data.category) : finding.category),
                isBranch
            });
        }

        const updateData: any = {};
        const nullableFkFields = new Set([
            'assignedUserId', 'processId', 'riskId', 'controlId',
            'workpaperId', 'auditTestId', 'reviewerId', 'recurringFindingId'
        ]);
        const auditorFields = [
            'title', 'risk', 'category', 'status', 'dueDate', 'description', 'assignedUserId',
            'department', 'evidence', 'departmentResponse', 'criteria', 'rootCause',
            'financialImpact', 'recommendation', 'actionPlan', 'isAgreed',
            'disagreementReason', 'closingRemarks', 'lastEditedAt',
            'processId', 'riskId', 'controlId', 'workpaperId', 'auditTestId',
            'reviewerId', 'isRiskAccepted', 'riskAcceptanceJustification',
            'isRecurring', 'recurringFindingId', 'recurringNote',
            'isConfidential', 'confidentialityNote'
        ];
        const unitAllowedFields = [
            'status', 'evidence', 'departmentResponse', 'rootCause',
            'actionPlan', 'isAgreed', 'disagreementReason'
        ];
        const fields = unitUser ? unitAllowedFields : auditorFields;

        fields.forEach(field => {
            if (data[field] !== undefined) {
                if (field === 'category') {
                    updateData.category = Array.isArray(data.category) ? data.category.join(', ') : data.category;
                } else if (field === 'dueDate' || field === 'lastEditedAt') {
                    updateData[field] = data[field] ? new Date(data[field]) : null;
                } else if (field === 'financialImpact') {
                    updateData.financialImpact = data.financialImpact !== '' && data.financialImpact !== null ? Number(data.financialImpact) : null;
                } else if (nullableFkFields.has(field)) {
                    updateData[field] = data[field] || null;
                } else {
                    updateData[field] = data[field];
                }
            }
        });

        if (!unitUser) {
            if (data.finalInspectorOpinion !== undefined) updateData.closingRemarks = data.finalInspectorOpinion || null;
            if (data.workingPaperRef !== undefined && updateData.workpaperId === undefined) updateData.workpaperId = data.workingPaperRef || null;
            if (data.isRepeatFinding !== undefined && updateData.isRecurring === undefined) updateData.isRecurring = Boolean(data.isRepeatFinding);
            if (data.relatedFindingId !== undefined && updateData.recurringFindingId === undefined) updateData.recurringFindingId = data.relatedFindingId || null;
            if (data.status === 'Mutabakat Bekliyor') updateData.status = 'Taslak';
        }

        if (!unitUser && data.notificationDate) updateData.notificationDate = new Date(data.notificationDate);
        if (data.responseDate) updateData.responseDate = new Date(data.responseDate);

        // Y4: BİRLEŞTİRİLMİŞ 10 ADIMLI BULGU DURUM GEÇİŞ DOĞRULAMASI (STATE MACHINE)
        const FINDING_TRANSITIONS: Record<string, string[]> = {
            'Taslak': ['Gözden Geçirme Bekliyor', 'Gözetim Onayında', 'Onay Bekliyor', 'Açık', 'İptal', 'Silinme Onayı Bekliyor'],
            'Gözden Geçirme Bekliyor': ['Onay Bekliyor', 'Müdür Onayında', 'Revizyon Gerekli', 'Revize İste', 'Taslak', 'Onaylandı', 'Silinme Onayı Bekliyor'],
            'Gözetim Onayında': ['Müdür Onayında', 'Onay Bekliyor', 'Revizyon Gerekli', 'Taslak', 'Silinme Onayı Bekliyor'],
            'Onay Bekliyor': ['Onaylandı', 'Tebliğe Hazır', 'Revizyon Gerekli', 'Revize İste', 'Taslak', 'Silinme Onayı Bekliyor'],
            'Müdür Onayında': ['Tebliğe Hazır', 'Onaylandı', 'Revizyon Gerekli', 'Taslak', 'Silinme Onayı Bekliyor'],
            'Revizyon Gerekli': ['Taslak', 'Gözden Geçirme Bekliyor', 'Gözetim Onayında', 'Onay Bekliyor', 'Birim Yanıtladı', 'Takip Ediliyor', 'Silinme Onayı Bekliyor'],
            'Revize İste': ['Taslak', 'Gözden Geçirme Bekliyor', 'Onay Bekliyor', 'Silinme Onayı Bekliyor'],
            'Tebliğe Hazır': ['Tebliğ Edildi', 'Onaylandı', 'Taslak', 'Silinme Onayı Bekliyor'],
            'Onaylandı': ['Tebliğ Edildi', 'Tebliğe Hazır', 'Açık', 'Silinme Onayı Bekliyor'],
            'Tebliğ Edildi': ['Birim Yanıtladı', 'Takip Ediliyor', 'Açık', 'Onaylandı', 'Denetim Esnasında Giderildi'],
            'Birim Yanıtladı': ['Takip Ediliyor', 'Doğrulama Bekliyor', 'Revizyon Gerekli', 'Risk Kabul Edildi', 'Tamamlandı', 'Kapalı'],
            'Takip Ediliyor': ['Doğrulama Bekliyor', 'Tamamlandı', 'Kapalı', 'Risk Kabul Edildi', 'Revizyon Gerekli', 'Süresi Geçti'],
            'Doğrulama Bekliyor': ['Tamamlandı', 'Kapalı', 'Takip Ediliyor', 'Revizyon Gerekli'],
            'Açık': ['Birim Yanıtladı', 'Takip Ediliyor', 'Doğrulama Bekliyor', 'Tamamlandı', 'Kapalı', 'Risk Kabul Edildi', 'Süresi Geçti', 'Denetim Esnasında Giderildi', 'Silinme Onayı Bekliyor'],
            'Süresi Geçti': ['Açık', 'Takip Ediliyor', 'Doğrulama Bekliyor', 'Tamamlandı', 'Kapalı', 'Risk Kabul Edildi'],
            'Risk Kabul Edildi': ['Tamamlandı', 'Kapalı'],
            'Denetim Esnasında Giderildi': ['Tamamlandı', 'Kapalı'],
            'Tamamlandı': ['Kapalı'],
            'Kapalı': [],
            'Silinme Onayı Bekliyor': ['Silindi', 'Taslak', 'Açık', 'Onaylandı']
        };

        if (data.status && data.status !== finding.status) {
            const allowedTargets = FINDING_TRANSITIONS[finding.status] || [];
            if (!allowedTargets.includes(data.status) && !this.isAdmin(user)) {
                throw new BadRequestException(`Geçersiz bulgu durum geçişi: "${finding.status}" → "${data.status}" geçişine izin verilmiyor. İzin verilen: ${allowedTargets.join(', ')}`);
            }
        }

        // Görevler Ayrılığı Kontrolleri
        if ((data.status === 'Onaylandı' || data.status === 'Tebliğe Hazır') &&
            (finding.status === 'Onay Bekliyor' || finding.status === 'Gözden Geçirme Bekliyor') &&
            (finding.assignedUserId === user.id || finding.submittedById === user.id) &&
            !this.isAdmin(user)) {
            throw new ForbiddenException('Görevler Ayrılığı İlkesi: Kendi hazırladığınız bulguyu onaylayamazsınız.');
        }

        if ((data.status === 'Tamamlandı' || data.status === 'Kapalı') && finding.status !== 'Tamamlandı' && finding.status !== 'Kapalı') {
            const isCriticalOrHigh = finding.risk === 'Kritik' || finding.risk === 'Yüksek' || finding.risk === 'CRITICAL' || finding.risk === 'HIGH';
            const minCloseRole = getActiveGovernanceConfig().workflow?.criticalHighCloseMinRole || 'AUDIT_SUPERVISOR';
            if (isCriticalOrHigh) {
                if (minCloseRole === 'AUDIT_MANAGER' && !this.isAdmin(user)) {
                    throw new ForbiddenException('Kritik ve Yüksek risk seviyesindeki bulgular yönetişim politikası uyarınca yalnızca Teftiş Kurulu Müdürü veya Sistem Yöneticisi tarafından kapatılabilir.');
                }
                if (minCloseRole !== 'AUDIT_MANAGER' && !this.isSupervisorOrAbove(user)) {
                    throw new ForbiddenException('Kritik ve Yüksek risk seviyesindeki bulgular sadece Gözetim Sorumlusu, Kurul Yöneticisi veya Sistem Yöneticisi tarafından kapatılabilir.');
                }
            }

            const openFollowUps = await this.prisma.auditFollowUp.count({
                where: { findingId: id, status: { notIn: ['Kapalı', 'Tamamlandı'] } }
            });
            const openFindingActions = await this.prisma.findingAction.count({
                where: { findingId: id, durum: { notIn: ['TAMAMLANDI', 'KAPATILDI'] } }
            });
            const totalOpenActions = Math.max(openFollowUps, openFindingActions);
            if (totalOpenActions > 0 && !data.isRiskAccepted && !finding.isRiskAccepted) {
                throw new BadRequestException(`Bu bulgunun ${totalOpenActions} adet açık aksiyonu var. Kapatmadan önce aksiyonları tamamlayın veya Risk Kabul sürecini başlatın.`);
            }
            updateData.verifiedAt = new Date();
            updateData.verifiedBy = user.displayName || user.username;
        }

        updateData.lastEditedAt = new Date();
        const updatedFinding = await this.prisma.finding.update({ where: { id }, data: updateData });

        if (data.status !== undefined && data.status !== finding.status) {
            await this.auditLogService.createLog({ 
                user: user.displayName || user.username,
                action: 'Durum Güncellendi',
                details: `Bulgu "${updatedFinding.code}" durumu ${finding.status} -> ${data.status} olarak güncellendi.`,
                targetType: 'Finding',
                targetId: id
            });
            await this.auditRiskService.updateOpenFindingsCount(finding.auditId);
        }

        // Action Plan Sync (Follow-Ups & FindingActions + Objection Sync)
        if (data.actions && Array.isArray(data.actions)) {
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

        await this.syncActionsAndObjection(
            id,
            data.actions,
            data.isAgreed,
            data.disagreementReason || (data.isAgreed === false ? data.departmentResponse : undefined),
            user,
            data.department || finding.department || undefined,
            data.risk || finding.risk
        );

        return updatedFinding;
    }

    async deleteFinding(id: string, user: any, reason?: string, comment?: string) {
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        if (!this.isAdmin(user)) {
            // K6: Silme talebi log kaydı
            await this.prisma.finding.update({
                where: { id },
                data: { status: 'Silinme Onayı Bekliyor', deletionReason: reason, deletionComment: comment }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username,
                action: 'Bulgu Silme Talebi',
                details: `Bulgu "${finding.code || finding.title}" için silme talebi oluşturuldu. Gerekçe: ${reason || 'Belirtilmedi'}`,
                targetType: 'Finding',
                targetId: id,
                changeData: finding
            });

            return { success: true, message: 'Silme talebi yönetici onayına gönderildi.' };
        }

        await this.prisma.finding.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), deletedById: user.id, deletionReason: reason, deletionComment: comment, status: 'Silindi' }
        });

        // K6: Doğrudan silme log kaydı
        await this.auditLogService.createLog({ 
            user: user.displayName || user.username,
            action: 'Bulgu Silindi',
            details: `Bulgu "${finding.code || finding.title}" silindi.`,
            targetType: 'Finding',
            targetId: id,
            changeData: finding
        });

        await this.auditRiskService.updateOpenFindingsCount(finding.auditId);
        return { success: true, message: 'Bulgu silindi.' };
    }

    async approveDeleteFinding(id: string, user: any) {
        if (!this.isAdmin(user)) throw new ForbiddenException('Yetkiniz yok.');
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        await this.prisma.finding.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), deletedById: user.id, status: 'Silindi' }
        });

        // K6: Silme onayı log kaydı
        await this.auditLogService.createLog({ 
            user: user.displayName || user.username,
            action: 'Bulgu Silme Onaylandı',
            details: `Bulgu "${finding.code || finding.title}" silme talebi onaylandı.`,
            targetType: 'Finding',
            targetId: id,
            changeData: finding
        });

        await this.auditRiskService.updateOpenFindingsCount(finding.auditId);
        return { success: true, message: 'Bulgu silme onaylandı.' };
    }

    async rejectDeleteFinding(id: string, user: any) {
        if (!this.isAdmin(user)) throw new ForbiddenException('Yetkiniz yok.');
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        // K4: Önceki durumu koru — sabit 'Taslak' yerine güvenli varsayılan kullan
        const previousStatus = (finding as any).previousStatus || 'Taslak';
        await this.prisma.finding.update({
            where: { id },
            data: { status: previousStatus, deletionReason: null, deletionComment: null }
        });

        await this.auditLogService.createLog({ 
            user: user.displayName || user.username,
            action: 'Bulgu Silme Talebi Reddedildi',
            details: `Bulgu "${finding.code || finding.title}" silme talebi reddedildi. Durum "${previousStatus}" olarak geri alındı.`,
            targetType: 'Finding',
            targetId: id
        });

        return { success: true, message: 'Silme talebi reddedildi.' };
    }

    async acceptRisk(id: string, justification: string, file: any, user: any) {
        if (!this.isAdmin(user)) {
            throw new ForbiddenException('Risk Kabul işlemi sadece Denetim Yöneticisi veya Sistem Yöneticisi tarafından gerçekleştirilebilir.');
        }
        let finalJustification = justification;
        if (file) {
            const uploadDir = path.join(process.cwd(), 'uploads', 'findings', id, 'risk-acceptance');
            if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
            const fileName = `${Date.now()}-${file.originalname}`;
            fs.writeFileSync(path.join(uploadDir, fileName), file.buffer);
            finalJustification += `\n\n[Risk Kabul Belgesi: ${fileName}]`;
        }
        const updatedFinding = await this.prisma.finding.update({
            where: { id },
            data: { status: 'Risk Kabul Edildi', isRiskAccepted: true, riskAcceptanceJustification: finalJustification, riskAcceptedBy: user.displayName || user.username, riskAcceptedAt: new Date() }
        });

        await this.auditLogService.createLog({ 
            user: user.displayName || user.username,
            action: 'Risk Kabul Edildi',
            details: `Bulgu riski kabul edildi. Gerekçe: ${justification.substring(0, 50)}...`,
            targetType: 'Finding',
            targetId: id
        });

        return updatedFinding;
    }

    async notifyFinding(id: string, email: string, user: any) {
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        const wfCfg = getActiveGovernanceConfig().workflow;
        if (wfCfg?.requireManagerApprovalForNotification) {
            const unapprovedBeforeNotif = ['Taslak', 'Gözden Geçirme Bekliyor', 'Gözetim Onayında', 'Müdür Onayında', 'Onay Bekliyor', 'Revizyon Gerekli', 'Revize İste'];
            if (unapprovedBeforeNotif.includes(finding.status)) {
                throw new BadRequestException(`Bulgu tebliğ edilemez! Yönetişim politikası uyarınca tebliğ öncesi Müdür onayı tamamlanmalıdır (Mevcut durum: ${finding.status}).`);
            }
        }

        const allowedDomains = ['@emlakkatilimtfs.com.tr'];
        if (!allowedDomains.some(domain => email.endsWith(domain))) throw new ForbiddenException('Sadece kurum içi e-posta adreslerine bildirim gönderilebilir.');

        const magicToken = crypto.randomBytes(32).toString('hex');

        await this.prisma.finding.update({ where: { id }, data: { status: 'Tebliğ Edildi', notificationDate: new Date() } });
        await this.prisma.auditConciliation.upsert({
            where: { findingId: id },
            update: { status: 'Bekliyor', magicToken },
            create: { findingId: id, status: 'Bekliyor', magicToken }
        });

        // Use EmailService with a high-impact professional design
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

        await this.auditLogService.createLog({ 
            user: user.displayName || user.username,
            action: 'Bulgu Tebliğ Edildi',
            details: `${finding.code} kodlu bulgu birime tebliğ edildi. Alıcı: ${email} (Hızlı Mutabakat magicToken oluşturuldu)`,
            targetType: 'Finding',
            targetId: id
        });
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

    async getConciliationMessages(findingId: string) {
        return this.prisma.conciliationMessage.findMany({ where: { findingId }, orderBy: { created_at: 'asc' } });
    }

    async addConciliationMessage(findingId: string, data: any, user: any) {
        const finding = await this.prisma.finding.findUnique({ where: { id: findingId } });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı');

        const message = await this.prisma.conciliationMessage.create({
            data: {
                findingId, senderId: user?.id || 'system', senderName: user?.displayName || user?.username || 'System',
                senderRole: data.senderRole || 'Auditor', message: data.message, isAgreed: data.isAgreed,
                actionPlan: data.actionPlan, evidencePath: data.evidencePath, status: data.status || 'Submitted'
            }
        });

        if (data.status === 'Rejected') await this.prisma.finding.update({ where: { id: findingId }, data: { status: 'Açık' } });

        await this.auditLogService.createLog({ 
            user: user?.displayName || user?.username || 'System',
            action: 'Bulguya Mutabakat Yanıtı Eklendi',
            details: `Bulgu "${finding.code}" için yeni mutabakat yanıtı girildi.`,
            targetType: 'Finding', targetId: findingId, changeData: data
        });
        return message;
    }

    async getExtensionRequests(findingId?: string) {
        return this.prisma.extensionRequest.findMany({ where: findingId ? { findingId } : {}, include: { finding: true }, orderBy: { createdAt: 'desc' } });
    }

    async createExtensionRequest(data: any, user: any) {
        const finding = await this.prisma.finding.findUnique({
            where: { id: data.findingId }
        });

        const extension = await this.prisma.extensionRequest.create({
            data: {
                findingId: data.findingId,
                followUpId: data.followUpId,
                currentDeadline: data.currentDeadline,
                requestedDeadline: data.requestedDeadline,
                reason: data.reason,
                status: 'Beklemede',
                requestorId: user.id,
                requestorName: user.displayName || user.username
            }
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'BULGU_SURE_UZATMA_TALEBI_OLUSTURULDU',
            details: `Bulgu "${finding?.code || data.findingId}" için süre uzatma talep edildi. Yeni Bitiş: ${new Date(data.requestedDeadline).toLocaleDateString('tr-TR')}. Gerekçe: ${data.reason}`,
            targetType: 'Finding',
            targetId: data.findingId,
            changeData: JSON.stringify(data)
        });

        return extension;
    }

    async handleExtensionRequest(requestId: string, status: string, notes: string, user: any) {
        if (this.isUnitUser(user)) {
            throw new ForbiddenException('Süre uzatma taleplerini yalnızca denetim ekibi yöneticileri veya gözetim sorumluları onaylayabilir.');
        }
        const request = await this.prisma.extensionRequest.findUnique({ where: { id: requestId }, include: { finding: true } });
        if (!request) throw new NotFoundException('Talep bulunamadı');

        const actorId = user?.id || user?.sub || user?.userId;
        if (request.requestorId && actorId && request.requestorId === actorId) {
            throw new ForbiddenException('4-Göz Prensibi (SoD): Süre uzatma talebini oluşturan kullanıcı kendi talebini onaylayamaz.');
        }

        const updatedRequest = await this.prisma.extensionRequest.update({ where: { id: requestId }, data: { status, notes } });

        if (status === 'Onaylandı') {
            if (request.followUpId) await this.prisma.auditFollowUp.update({ where: { id: request.followUpId }, data: { deadline: request.requestedDeadline } });
            else await this.prisma.finding.update({ where: { id: request.findingId }, data: { dueDate: request.requestedDeadline } });
        }

        await this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'Sistem',
            action: `Süre Uzatma ${status}`,
            details: `Süre uzatma talebi ${status.toLocaleLowerCase('tr-TR')}. ${notes || ''}`,
            targetType: 'Finding',
            targetId: request.findingId
        });

        return updatedRequest;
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

        await this.syncActionsAndObjection(
            findingId,
            isAgreed ? actions : undefined,
            isAgreed,
            isAgreed ? undefined : response,
            { id: authContext.id, displayName: managerName, username },
            finding.department || undefined,
            finding.risk
        );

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

    private async notifyApprovalRecipients(userIds: Array<string | null | undefined>, payload: { title: string; description: string; type: string; category: string; link: string }) {
        const unique = Array.from(new Set(userIds.filter((id): id is string => Boolean(id))));
        if (unique.length === 0) return;
        await Promise.all(
            unique.map((uid) =>
                this.prisma.notification.create({
                    data: {
                        userId: uid,
                        title: payload.title,
                        description: payload.description,
                        type: payload.type,
                        category: payload.category,
                        module: 'audit',
                        link: payload.link,
                    },
                }).catch(() => null),
            ),
        );
    }

    async submitToSupervisor(findingId: string, user: any) {
        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId, isDeleted: false },
            include: { audit: true }
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');

        const submittable = ['Taslak', 'TASLAK', 'İade', 'IADE', 'Revizyon Gerekli', 'Revize İste'];
        if (!submittable.includes(finding.status)) {
            throw new ForbiddenException(`Yalnızca Taslak veya Revizyon Gerekli durumundaki bulgular gözetim onayına gönderilebilir. Mevcut durum: ${finding.status}`);
        }

        const updated = await this.prisma.finding.update({
            where: { id: findingId },
            data: {
                status: 'Gözetim Onayında',
                submittedToSupervisorAt: new Date(),
                submittedById: user.id
            }
        });

        const log = await this.prisma.findingApprovalLog.create({
            data: {
                findingId,
                stage: 'GOZETIM_ONAYINDA',
                decision: 'SUBMITTED',
                userId: user.id,
                userName: user.displayName || user.username,
                userRole: user.roles?.[0]?.code || user.role || 'MUFETTIS',
                note: finding.status === 'Revizyon Gerekli' ? 'Revizyon sonrası tekrar gözetim onayına gönderildi' : 'Gözetim onayına gönderildi'
            }
        });

        await this.auditLogService.createLog({
            action: 'BULGU_GOZETIM_ONAYINA_GUNDERILDI',
            details: `Bulgu (${finding.code || finding.title}) gözetim onayına sunuldu.`,
            targetType: 'Finding',
            targetId: findingId,
            user: user.username || user.displayName
        });

        const teamSupervisors = finding.auditId
            ? await this.prisma.auditTeamMember.findMany({
                  where: { auditId: finding.auditId, aktif: true, rol: { in: ['GOZETIM', 'EKIP_BASKANI'] } },
                  select: { userId: true },
              })
            : [];

        await this.notifyApprovalRecipients(
            [finding.audit?.supervisorId, ...teamSupervisors.map(t => t.userId)].filter(uid => uid !== user.id),
            {
                title: 'Gözetim Onayı Bekleyen Bulgu',
                description: `${finding.code || finding.title} başlıklı bulgu onayınıza sunuldu.`,
                type: 'warning',
                category: 'Bulgu Onayı',
                link: `/audit/findings/${findingId}`,
            },
        );

        return { ...updated, approvalLog: log };
    }

    async supervisorApprove(findingId: string, user: any, note?: string) {
        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId, isDeleted: false },
            include: { audit: true }
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');

        if (!this.isSupervisorOrAbove(user) && finding.audit?.supervisorId !== user.id) {
            throw new ForbiddenException('Bulguya gözetim onayı verme yetkisi yalnızca Gözetim Sorumlusu veya Kurul Yöneticisine aittir.');
        }

        if (!['Gözetim Onayında', 'Gözden Geçirme Bekliyor'].includes(finding.status)) {
            throw new ForbiddenException(`Bulgu gözetim onayında değil. Mevcut durum: ${finding.status}`);
        }

        const workflowCfg = getActiveGovernanceConfig().workflow;

        // Kendi bulgusunu onaylayamaz engeli (4 Göz İlkesi)
        if (workflowCfg.enforceFourEyesOnApprovals && (finding.submittedById === user.id || finding.assignedUserId === user.id) && !this.getRoleCodes(user).includes('ADMIN')) {
            throw new ForbiddenException('Kendi hazırladığınız bulguyu gözetim sorumlusu olarak onaylayamazsınız (4 Göz İlkesi).');
        }

        const nextStatus = workflowCfg.requireManagerApprovalForNotification ? 'Müdür Onayında' : 'Tebliğe Hazır';

        const updated = await this.prisma.finding.update({
            where: { id: findingId },
            data: {
                status: nextStatus,
                supervisorId: user.id,
                supervisorReviewAt: new Date(),
                supervisorDecision: 'ONAY',
                supervisorNote: note || null
            }
        });

        const log = await this.prisma.findingApprovalLog.create({
            data: {
                findingId,
                stage: 'MUDUR_ONAYINDA',
                decision: 'ONAY',
                userId: user.id,
                userName: user.displayName || user.username,
                userRole: 'GOZETIM_SORUMLUSU',
                note: note || 'Gözetim sorumlusu onayladı. Müdür onayına sevk edildi.'
            }
        });

        await this.auditLogService.createLog({
            action: 'BULGU_GOZETIM_ONAYLADI',
            details: `Bulgu (${finding.code || finding.title}) gözetim sorumlusu tarafından onaylandı.`,
            targetType: 'Finding',
            targetId: findingId,
            user: user.username || user.displayName
        });

        await this.notifyApprovalRecipients([finding.submittedById, finding.assignedUserId], {
            title: 'Bulgunuz Gözetim Onayından Geçti',
            description: `${finding.code || finding.title} başlıklı bulgu gözetim onayını tamamladı ve Müdür onayına iletildi.`,
            type: 'success',
            category: 'Bulgu Onayı',
            link: `/audit/findings/${findingId}`,
        });

        const managers = await this.prisma.userRole.findMany({
            where: { role: { code: { in: ['AUDIT_MANAGER', 'KURUL_BASKANI', 'TEFTIS_KURULU_BASKANI'] } } },
            select: { userId: true },
        });
        await this.notifyApprovalRecipients(
            managers.map(m => m.userId).filter(uid => uid !== user.id),
            {
                title: 'Müdür Onayı Bekleyen Bulgu',
                description: `${finding.code || finding.title} gözetim onayından geçti ve nihai onayınızı bekliyor.`,
                type: 'info',
                category: 'Bulgu Onayı',
                link: `/audit/findings/${findingId}`,
            },
        );

        return { ...updated, approvalLog: log };
    }

    async supervisorReturn(findingId: string, user: any, note: string) {
        if (!note || !note.trim()) {
            throw new ForbiddenException('Bulguyu iade ederken iade gerekçesi / notu yazılması zorunludur.');
        }

        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId, isDeleted: false },
            include: { audit: true },
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');

        if (!this.isSupervisorOrAbove(user) && finding.audit?.supervisorId !== user.id) {
            throw new ForbiddenException('Bulguyu gözetim aşamasında iade etme yetkiniz yok.');
        }

        if (!['Gözetim Onayında', 'Gözden Geçirme Bekliyor'].includes(finding.status)) {
            throw new ForbiddenException(`Bulgu gözetim onayında değil. Mevcut durum: ${finding.status}`);
        }

        const updated = await this.prisma.finding.update({
            where: { id: findingId },
            data: {
                status: 'Revizyon Gerekli',
                supervisorId: user.id,
                supervisorReviewAt: new Date(),
                supervisorDecision: 'IADE',
                supervisorNote: note.trim()
            }
        });

        await this.prisma.reviewNote.create({
            data: {
                text: `[Gözetim İadesi] ${note.trim()}`,
                authorId: user.id,
                authorName: user.displayName || user.username,
                type: 'BULGU',
                findingId,
            },
        });

        const log = await this.prisma.findingApprovalLog.create({
            data: {
                findingId,
                stage: 'REVIZYON_GEREKLI',
                decision: 'IADE',
                userId: user.id,
                userName: user.displayName || user.username,
                userRole: 'GOZETIM_SORUMLUSU',
                note: note.trim()
            }
        });

        await this.auditLogService.createLog({
            action: 'BULGU_GOZETIM_IADE_ETTI',
            details: `Bulgu (${finding.code || finding.title}) gözetim sorumlusu tarafından iade edildi: ${note.trim()}`,
            targetType: 'Finding',
            targetId: findingId,
            user: user.username || user.displayName
        });

        await this.notifyApprovalRecipients([finding.submittedById, finding.assignedUserId], {
            title: 'Bulgunuz Revizyon İçin İade Edildi',
            description: `${finding.code || finding.title} (${user.displayName || user.username}): ${note.trim()}`,
            type: 'error',
            category: 'Bulgu İade',
            link: `/audit/findings/${findingId}`,
        });

        return { ...updated, approvalLog: log };
    }

    async submitToManager(findingId: string, user: any) {
        if (this.isUnitUser(user)) {
            throw new ForbiddenException('Birim kullanıcıları bulguyu müdür onayına gönderemez.');
        }
        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId, isDeleted: false }
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');
        if (['Kapalı', 'Kapatıldı', 'Tamamlandı', 'Mühürlendi', 'İptal', 'İptal Edildi', 'Risk Kabul Edildi'].includes(finding.status)) {
            throw new BadRequestException(`Kapanmış veya mühürlenmiş bulgu (${finding.status}) tekrar müdür onayına gönderilemez.`);
        }

        const updated = await this.prisma.finding.update({
            where: { id: findingId },
            data: {
                status: 'Müdür Onayında'
            }
        });

        const log = await this.prisma.findingApprovalLog.create({
            data: {
                findingId,
                stage: 'MUDUR_ONAYINDA',
                decision: 'SUBMITTED',
                userId: user.id,
                userName: user.displayName || user.username,
                userRole: user.roles?.[0]?.code || 'GOZETIM_SORUMLUSU',
                note: 'Müdür / Kurul Başkanı onayına sunuldu'
            }
        });

        return { ...updated, approvalLog: log };
    }

    async managerApprove(findingId: string, user: any, note?: string) {
        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId, isDeleted: false }
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');

        if (!this.isAdmin(user)) {
            throw new ForbiddenException('Bulguya müdür / kurul başkanı onayı yalnızca Teftiş Kurulu Müdürü veya Yönetici tarafından verilebilir.');
        }

        if (!['Müdür Onayında', 'Onay Bekliyor'].includes(finding.status)) {
            throw new ForbiddenException(`Bulgu müdür onayında değil. Mevcut durum: ${finding.status}`);
        }

        // Kendi bulgusunu onaylayamaz engeli (4 Göz İlkesi & Farklı Kurum Ölçeklerine Uyumluluk)
        const enforceFourEyes = getActiveGovernanceConfig().workflow.enforceFourEyesOnApprovals;
        if (enforceFourEyes && !this.getRoleCodes(user).includes('ADMIN')) {
            if (finding.submittedById === user.id) {
                throw new ForbiddenException('Kendi hazırladığınız bulguyu müdür olarak onaylayamazsınız (4 Göz İlkesi).');
            }
            if (finding.supervisorId === user.id) {
                // Kurumda başka aktif Kurul Müdürü/Başkanı varsa gözetmen ile müdür aynı kişi olamaz;
                // ancak tek yöneticili kadrolarda (1 Müdür + Müfettişler) hazırlayan farklı olduğu sürece 4 göz ilkesi sağlanır.
                const otherManagersCount = await this.prisma.userRole.count({
                    where: {
                        userId: { not: user.id },
                        user: { isActive: true },
                        role: { code: { in: ['AUDIT_MANAGER', 'KURUL_BASKANI', 'TEFTIS_KURULU_BASKANI'] } }
                    }
                });
                if (otherManagersCount > 0) {
                    throw new ForbiddenException('Gözetmenlik yaptığınız bulguyu müdür olarak onaylayamazsınız; kurumda başka yetkili yönetici bulunmaktadır (Yetki Ayrışması).');
                }
            }
        }

        const updated = await this.prisma.finding.update({
            where: { id: findingId },
            data: {
                status: 'Tebliğe Hazır',
                managerId: user.id,
                managerApprovalAt: new Date(),
                managerDecision: 'ONAY',
                managerNote: note || null
            }
        });

        const log = await this.prisma.findingApprovalLog.create({
            data: {
                findingId,
                stage: 'TEBLIGE_HAZIR',
                decision: 'ONAY',
                userId: user.id,
                userName: user.displayName || user.username,
                userRole: 'KURUL_BASKANI',
                note: note || 'Kurul Başkanı / Müdür tarafından onaylandı. Bulgu Tebliğe Hazır durumuna geçti.'
            }
        });

        await this.auditLogService.createLog({
            action: 'BULGU_MUDUR_ONAYLADI',
            details: `Bulgu (${finding.code || finding.title}) Kurul Başkanı / Müdür tarafından onaylandı. Tebliğe hazır.`,
            targetType: 'Finding',
            targetId: findingId,
            user: user.username || user.displayName
        });

        await this.notifyApprovalRecipients([finding.submittedById, finding.assignedUserId, finding.supervisorId], {
            title: 'Bulgunuz Kurul Başkanı Tarafından Onaylandı',
            description: `${finding.code || finding.title} başlıklı bulgu tebliğe hazır durumuna getirildi.`,
            type: 'success',
            category: 'Bulgu Onayı',
            link: `/audit/findings/${findingId}`,
        });

        return { ...updated, approvalLog: log };
    }

    async managerReturn(findingId: string, user: any, note: string) {
        if (!note || !note.trim()) {
            throw new ForbiddenException('Bulguyu müdür aşamasında iade ederken iade gerekçesi / notu yazılması zorunludur.');
        }

        const finding = await this.prisma.finding.findUnique({
            where: { id: findingId, isDeleted: false }
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');

        if (!this.isAdmin(user)) {
            throw new ForbiddenException('Bulguyu müdür aşamasında iade etme yetkisi yalnızca Teftiş Kurulu Müdürüne aittir.');
        }

        if (!['Müdür Onayında', 'Onay Bekliyor'].includes(finding.status)) {
            throw new ForbiddenException(`Bulgu müdür onayında değil. Mevcut durum: ${finding.status}`);
        }

        const updated = await this.prisma.finding.update({
            where: { id: findingId },
            data: {
                status: 'Revizyon Gerekli',
                managerId: user.id,
                managerApprovalAt: new Date(),
                managerDecision: 'IADE',
                managerNote: note.trim()
            }
        });

        await this.prisma.reviewNote.create({
            data: {
                text: `[Müdür İadesi] ${note.trim()}`,
                authorId: user.id,
                authorName: user.displayName || user.username,
                type: 'BULGU',
                findingId,
            },
        });

        const log = await this.prisma.findingApprovalLog.create({
            data: {
                findingId,
                stage: 'REVIZYON_GEREKLI',
                decision: 'IADE',
                userId: user.id,
                userName: user.displayName || user.username,
                userRole: 'KURUL_BASKANI',
                note: note.trim()
            }
        });

        await this.auditLogService.createLog({
            action: 'BULGU_MUDUR_IADE_ETTI',
            details: `Bulgu (${finding.code || finding.title}) Kurul Başkanı / Müdür tarafından iade edildi: ${note.trim()}`,
            targetType: 'Finding',
            targetId: findingId,
            user: user.username || user.displayName
        });

        await this.notifyApprovalRecipients([finding.submittedById, finding.assignedUserId, finding.supervisorId], {
            title: 'Bulgunuz Kurul Başkanı Tarafından İade Edildi',
            description: `${finding.code || finding.title} (${user.displayName || user.username}): ${note.trim()}`,
            type: 'error',
            category: 'Bulgu İade',
            link: `/audit/findings/${findingId}`,
        });

        return { ...updated, approvalLog: log };
    }
}
