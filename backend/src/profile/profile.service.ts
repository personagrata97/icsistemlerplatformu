import {
    Injectable,
    BadRequestException,
    NotFoundException,
    ForbiddenException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../audit/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';

export type ProfileModuleKey = 'audit' | 'control' | 'risk' | 'sanction' | 'portal';

const VALID_MODULES = new Set<ProfileModuleKey>(['audit', 'control', 'risk', 'sanction', 'portal']);

function daysBetween(start?: Date | string | null, end?: Date | string | null): number | null {
    if (!start || !end) return null;
    const s = new Date(start);
    const e = new Date(end);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
    const diff = (e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24);
    return diff >= 0 ? diff : null;
}

function hoursBetween(start?: Date | string | null, end?: Date | string | null): number | null {
    if (!start || !end) return null;
    const s = new Date(start);
    const e = new Date(end);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
    const diff = (e.getTime() - s.getTime()) / (1000 * 60 * 60);
    return diff >= 0 ? diff : null;
}

function calcAverage(values: Array<number | null | undefined>, decimals = 1): number | null {
    const clean = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (clean.length === 0) return null;
    const avg = clean.reduce((a, b) => a + b, 0) / clean.length;
    const factor = Math.pow(10, decimals);
    return Math.round(avg * factor) / factor;
}

function calcWorkdays(startDate: Date, endDate: Date): number {
    if (endDate < startDate) return 0;
    let count = 0;
    const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const last = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    while (cur <= last) {
        const day = cur.getDay();
        if (day !== 0 && day !== 6) count++;
        cur.setDate(cur.getDate() + 1);
    }
    return Math.max(1, count);
}

/**
 * 4857 Sayılı İş Kanunu Madde 53 Kıdem Bazlı Yıllık Ücretli İzin Hak Edişi
 */
export function calculateAnnualLeaveEntitlement(jobStartDate?: string | null): {
    seniorityYears: number;
    seniorityLabel: string;
    entitledDays: number;
} {
    if (!jobStartDate) {
        return { seniorityYears: 0, seniorityLabel: 'Belirtilmemiş', entitledDays: 14 };
    }
    const start = new Date(jobStartDate);
    if (Number.isNaN(start.getTime())) {
        return { seniorityYears: 0, seniorityLabel: 'Belirtilmemiş', entitledDays: 14 };
    }
    const now = new Date();
    const totalMonths = Math.max(
        0,
        (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()),
    );
    const years = Math.floor(totalMonths / 12);
    const months = totalMonths % 12;
    const seniorityLabel =
        years > 0
            ? `${years} yıl${months > 0 ? ` ${months} ay` : ''}`
            : months > 0
                ? `${months} ay`
                : 'Yeni Başlayan';

    let entitledDays = 14;
    if (years >= 15) entitledDays = 26;
    else if (years >= 5) entitledDays = 20;
    else if (years >= 1) entitledDays = 14;
    else entitledDays = 0;

    return { seniorityYears: years, seniorityLabel, entitledDays };
}

const MODULE_MANAGER_ROLES: Record<ProfileModuleKey, string[]> = {
    audit: ['ADMIN', 'SUPER_ADMIN', 'AUDIT_MANAGER', 'AUDIT_ADMIN'],
    control: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_MANAGER', 'CONTROL_ADMIN'],
    risk: ['ADMIN', 'SUPER_ADMIN', 'RISK_MANAGER', 'RISK_ADMIN'],
    sanction: ['ADMIN', 'SUPER_ADMIN', 'SANCTION_MANAGER', 'SANCTION_ADMIN', 'COMPLIANCE_ADMIN'],
    portal: ['ADMIN', 'SUPER_ADMIN', 'UNIT_MANAGER', 'AUDIT_MANAGER', 'CONTROL_MANAGER'],
};

const MODULE_LEAVE_ROUTES: Record<ProfileModuleKey, { managerLink: string; proxyLink: string }> = {
    audit: { managerLink: '/audit/executive', proxyLink: '/audit/profile' },
    control: { managerLink: '/control/executive', proxyLink: '/control/profile' },
    risk: { managerLink: '/risk/staff', proxyLink: '/risk/profile' },
    sanction: { managerLink: '/sanction/profile', proxyLink: '/sanction/profile' },
    portal: { managerLink: '/portal/profile', proxyLink: '/portal/profile' },
};

@Injectable()
export class ProfileService {
    private readonly logger = new Logger(ProfileService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly auditLogService: AuditLogService,
        private readonly notificationService: NotificationService,
    ) {}

    private resolveModuleKey(requestedModule?: string, reqUser?: any): ProfileModuleKey {
        const normalized = String(requestedModule || '').toLowerCase() as ProfileModuleKey;
        if (VALID_MODULES.has(normalized)) return normalized;
        const roles = this.extractRoleCodes(reqUser);
        if (roles.some((r) => r.startsWith('RISK_'))) return 'risk';
        if (roles.some((r) => r.startsWith('CONTROL_'))) return 'control';
        if (roles.some((r) => r.startsWith('SANCTION_') || r.startsWith('COMPLIANCE_'))) return 'sanction';
        if (roles.some((r) => r === 'UNIT_MANAGER' || r === 'UNIT_USER' || r === 'AUDIT_UNIT')) return 'portal';
        return 'audit';
    }

    private async notifyManagers(
        reqUser: any,
        payload: {
            title: string;
            description: string;
            type?: 'success' | 'warning' | 'info' | 'error';
            category: string;
            link?: string;
            module?: ProfileModuleKey;
        },
    ) {
        try {
            const targetModule: ProfileModuleKey =
                payload.module && VALID_MODULES.has(payload.module) ? payload.module : 'audit';
            const roleCodes = MODULE_MANAGER_ROLES[targetModule] || MODULE_MANAGER_ROLES.audit;
            const managers = await this.prisma.user.findMany({
                where: {
                    isActive: true,
                    isDeleted: false,
                    id: { not: reqUser.id },
                    roles: {
                        some: {
                            role: {
                                code: {
                                    in: roleCodes,
                                },
                            },
                        },
                    },
                },
                select: { id: true },
            });
            for (const m of managers) {
                await this.notificationService.create({
                    userId: m.id,
                    title: payload.title,
                    description: payload.description,
                    type: payload.type || 'info',
                    category: payload.category,
                    link: payload.link,
                    module: targetModule,
                });
            }
        } catch (err) {
            this.logger.warn('Yönetici bildirimi gönderilemedi:', err);
        }
    }

    private extractRoleCodes(user: any): string[] {
        if (!user?.roles) return [];
        return user.roles
            .map((r: any) => (typeof r === 'string' ? r : r.code || r.role?.code))
            .filter(Boolean);
    }

    private normalizeModule(mod?: string): ProfileModuleKey {
        const key = String(mod || 'audit').toLowerCase() as ProfileModuleKey;
        return VALID_MODULES.has(key) ? key : 'audit';
    }

    async getWorkspace(reqUser: any, rawModule?: string) {
        const userId = reqUser?.id;
        if (!userId) throw new ForbiddenException('Geçersiz kullanıcı oturumu.');
        const moduleKey = this.normalizeModule(rawModule);
        const currentYear = new Date().getFullYear();
        const yearStart = new Date(currentYear, 0, 1);
        const yearEnd = new Date(currentYear, 11, 31, 23, 59, 59);

        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            include: {
                roles: { include: { role: true } },
                promotions: { where: { isDeleted: false }, orderBy: { promotionDate: 'desc' } },
                experiences: { where: { isDeleted: false }, orderBy: { startDate: 'desc' } },
                education: { where: { isDeleted: false }, orderBy: { graduationYear: 'desc' } },
                certificates: { where: { isDeleted: false }, orderBy: { created_at: 'desc' } },
                trainings: { where: { isDeleted: false }, orderBy: { startDate: 'desc' } },
                leaves: {
                    where: { isDeleted: false },
                    include: { proxyUser: { select: { id: true, displayName: true, title: true } } },
                    orderBy: { startDate: 'desc' },
                },
                proxyLeaves: {
                    where: { isDeleted: false, status: { not: 'İptal Edildi' } },
                    include: { user: { select: { id: true, displayName: true, title: true, department: true } } },
                    orderBy: { startDate: 'desc' },
                },
                declarations: {
                    include: { audit: { select: { id: true, title: true, auditCode: true } } },
                    orderBy: { created_at: 'desc' },
                },
                timesheets: {
                    include: { audit: { select: { id: true, title: true, auditCode: true } } },
                    orderBy: { date: 'desc' },
                    take: 100,
                },
            },
        });

        if (!user) throw new NotFoundException('Kullanıcı profili bulunamadı.');

        const roleCodes = user.roles.map((ur) => ur.role?.code).filter(Boolean) as string[];
        const roleNames = user.roles.map((ur) => ur.role?.name).filter(Boolean) as string[];

        // Kıdem & Yıllık İzin Özeti
        const entitlement = calculateAnnualLeaveEntitlement(user.jobStartDate);
        const yearlyAnnualLeaves = user.leaves.filter(
            (l) =>
                l.type === 'Yıllık İzin' &&
                l.status !== 'İptal Edildi' &&
                l.status !== 'Reddedildi' &&
                new Date(l.startDate).getFullYear() === currentYear,
        );
        const usedLeaveDays = yearlyAnnualLeaves
            .filter((l) => l.status === 'Onaylandı' || l.status === 'Tamamlandı')
            .reduce((acc, l) => acc + calcWorkdays(new Date(l.startDate), new Date(l.endDate)), 0);
        const pendingLeaveDays = yearlyAnnualLeaves
            .filter((l) => l.status === 'Beklemede' || l.status === 'Planlandı')
            .reduce((acc, l) => acc + calcWorkdays(new Date(l.startDate), new Date(l.endDate)), 0);
        const remainingLeaveDays = Math.max(0, entitlement.entitledDays - usedLeaveDays);

        // Yıllık CPE / Eğitim Özeti
        const cpeTargetHours = 40;
        const yearlyCompletedTrainings = user.trainings.filter(
            (t) =>
                t.status === 'Tamamlandı' &&
                new Date(t.startDate) >= yearStart &&
                new Date(t.startDate) <= yearEnd,
        );
        const cpeCompletedHours = yearlyCompletedTrainings.reduce((acc, t) => acc + (t.hours || 0), 0);
        const cpePlannedHours = user.trainings
            .filter((t) => t.status === 'Planlandı' && new Date(t.startDate).getFullYear() === currentYear)
            .reduce((acc, t) => acc + (t.hours || 0), 0);

        // Yıllık Efor Özeti
        const yearlyTimesheets = user.timesheets.filter((ts) => String(ts.date || '').startsWith(String(currentYear)));
        const yearlyTimesheetHours = Math.round(
            yearlyTimesheets.reduce((acc, ts) => acc + Number(ts.hours || 0), 0) * 10,
        ) / 10;

        // Vekil seçimi için aktif meslektaş listesi
        const colleagues = await this.prisma.user.findMany({
            where: { isActive: true, isDeleted: false, id: { not: userId } },
            select: { id: true, displayName: true, title: true, department: true },
            orderBy: { displayName: 'asc' },
            take: 100,
        });

        // Modüle Özgü Tam İzole Veriler & Ortalama Süre Hesaplamaları
        let moduleData: any = {};
        if (moduleKey === 'audit') {
            moduleData = await this.buildAuditModuleData(user, roleCodes, yearlyTimesheetHours);
        } else if (moduleKey === 'control') {
            moduleData = await this.buildControlModuleData(user, roleCodes, yearlyTimesheetHours);
        } else if (moduleKey === 'risk') {
            moduleData = await this.buildRiskModuleData(user, roleCodes);
        } else if (moduleKey === 'sanction') {
            moduleData = await this.buildSanctionModuleData(user, roleCodes);
        } else {
            moduleData = await this.buildPortalModuleData(user);
        }

        // Beceriler JSON veya virgülle ayrılmış dizi
        let parsedSkills: string[] = [];
        if (user.skills) {
            try {
                const parsed = JSON.parse(user.skills);
                parsedSkills = Array.isArray(parsed) ? parsed.map(String) : [];
            } catch {
                parsedSkills = user.skills.split(',').map((s) => s.trim()).filter(Boolean);
            }
        }

        return {
            module: moduleKey,
            profile: {
                id: user.id,
                username: user.username,
                displayName: user.displayName,
                email: user.email,
                department: user.department,
                title: user.title,
                registerNumber: user.registerNumber,
                phoneNumber: user.phoneNumber,
                jobStartDate: user.jobStartDate,
                photoUrl: user.photoUrl,
                summary: user.summary,
                jobDescription: user.jobDescription,
                skills: parsedSkills,
                lastLoginAt: user.lastLoginAt,
                isAdUser: user.isAdUser,
                roles: roleCodes,
                roleNames,
                seniorityYears: entitlement.seniorityYears,
                seniorityLabel: entitlement.seniorityLabel,
            },
            leaveSummary: {
                year: currentYear,
                entitledDays: entitlement.entitledDays,
                usedDays: usedLeaveDays,
                pendingDays: pendingLeaveDays,
                remainingDays: remainingLeaveDays,
                leaves: user.leaves.map((l) => ({
                    ...l,
                    workdays: calcWorkdays(new Date(l.startDate), new Date(l.endDate)),
                })),
                proxyAssignments: user.proxyLeaves.map((l) => ({
                    ...l,
                    workdays: calcWorkdays(new Date(l.startDate), new Date(l.endDate)),
                })),
            },
            trainingSummary: {
                year: currentYear,
                cpeTargetHours,
                cpeCompletedHours,
                cpePlannedHours,
                cpeProgressPercent: Math.min(100, Math.round((cpeCompletedHours / cpeTargetHours) * 100)),
                trainings: user.trainings,
                certificates: user.certificates,
            },
            cv: {
                experiences: user.experiences,
                education: user.education,
                promotions: user.promotions,
                certificates: user.certificates,
            },
            timesheets: {
                yearlyHours: yearlyTimesheetHours,
                entries: user.timesheets.map((t) => ({
                    ...t,
                    hours: Number(t.hours || 0),
                })),
            },
            declarations: user.declarations,
            colleagues,
            moduleData,
        };
    }

    // =========================================================================
    // MODÜL 1: PHAROS AUDIT (TEFTİŞ KURULU MÜDÜRLÜĞÜ)
    // =========================================================================
    private async buildAuditModuleData(user: any, roleCodes: string[], yearlyTimesheetHours: number) {
        const userId = user.id;
        const isSupervisor = roleCodes.some((r) => ['AUDIT_SUPERVISOR', 'AUDIT_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(r));
        const isManager = roleCodes.some((r) => ['AUDIT_MANAGER', 'AUDIT_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(r));

        const [teamLinks, supervisedAudits, allMyFindings, myWorkpapers, myPrograms, myActions, myEthics, myExtensions] =
            await Promise.all([
                this.prisma.auditTeamMember.findMany({
                    where: { userId, aktif: true, audit: { isDeleted: false } },
                    include: { audit: { include: { AuditableUnit: { select: { name: true } } } } },
                    orderBy: { atanmaTarihi: 'desc' },
                }),
                this.prisma.audit.findMany({
                    where: { supervisorId: userId, isDeleted: false },
                    include: { AuditableUnit: { select: { name: true } } },
                    orderBy: { created_at: 'desc' },
                }),
                this.prisma.finding.findMany({
                    where: {
                        isDeleted: false,
                        OR: [
                            { assignedUserId: userId },
                            { submittedById: userId },
                            { reviewerId: userId },
                            { supervisorId: userId },
                        ],
                    },
                    include: { audit: { select: { id: true, title: true, auditCode: true } } },
                    orderBy: { created_at: 'desc' },
                    take: 100,
                }),
                this.prisma.auditWorkpaper.findMany({
                    where: { isDeleted: false, OR: [{ preparerId: userId }, { reviewerId: userId }] },
                    include: { audit: { select: { id: true, title: true, auditCode: true } } },
                    orderBy: { updated_at: 'desc' },
                    take: 50,
                }),
                this.prisma.auditProgram.findMany({
                    where: { OR: [{ sorumluId: userId }, { kontrolEdenId: userId }, { onaylayanId: userId }] },
                    include: { audit: { select: { id: true, title: true, auditCode: true } } },
                    orderBy: { updatedAt: 'desc' },
                    take: 50,
                }),
                this.prisma.findingAction.findMany({
                    where: { OR: [{ olusturanId: userId }, { sorumluId: userId }] },
                    include: { finding: { select: { id: true, code: true, title: true, risk: true } } },
                    orderBy: { terminTarihi: 'asc' },
                    take: 50,
                }),
                this.prisma.ethicsReport.findMany({
                    where: { assigneeId: userId },
                    select: { id: true, trackingCode: true, type: true, priority: true, status: true, created_at: true },
                    orderBy: { created_at: 'desc' },
                    take: 30,
                }),
                this.prisma.auditExtensionRequest.findMany({
                    where: { requestedById: userId },
                    include: { audit: { select: { id: true, title: true, auditCode: true } } },
                    orderBy: { createdAt: 'desc' },
                    take: 20,
                }),
            ]);

        // Tekilleştirilmiş denetimler
        const auditMap = new Map<string, any>();
        for (const tl of teamLinks) {
            if (tl.audit) {
                auditMap.set(tl.audit.id, {
                    id: tl.audit.id,
                    code: tl.audit.auditCode || tl.audit.id.slice(-6).toUpperCase(),
                    title: tl.audit.title,
                    type: tl.audit.type,
                    department: tl.audit.department || tl.audit.AuditableUnit?.name || '-',
                    status: tl.audit.status,
                    riskLevel: tl.audit.riskLevel || 'Orta',
                    myRole: tl.rol || 'Müfettiş',
                    plannedStartDate: tl.audit.plannedStartDate || tl.audit.startDate,
                    plannedEndDate: tl.audit.plannedEndDate || tl.audit.endDate,
                    actualStartDate: tl.audit.actualStartDate,
                    actualEndDate: tl.audit.actualEndDate,
                    progress: tl.audit.progress || 0,
                    href: `/audit/audits/${tl.audit.id}`,
                });
            }
        }
        for (const a of supervisedAudits) {
            if (!auditMap.has(a.id)) {
                auditMap.set(a.id, {
                    id: a.id,
                    code: a.auditCode || a.id.slice(-6).toUpperCase(),
                    title: a.title,
                    type: a.type,
                    department: a.department || a.AuditableUnit?.name || '-',
                    status: a.status,
                    riskLevel: a.riskLevel || 'Orta',
                    myRole: 'Gözetim Sorumlusu',
                    plannedStartDate: a.plannedStartDate || a.startDate,
                    plannedEndDate: a.plannedEndDate || a.endDate,
                    actualStartDate: a.actualStartDate,
                    actualEndDate: a.actualEndDate,
                    progress: a.progress || 0,
                    href: `/audit/audits/${a.id}`,
                });
            }
        }
        const myAudits = Array.from(auditMap.values());

        // Onay kuyrukları (rol bazlı)
        const [awaitingSupervisorFindings, awaitingManagerFindings, awaitingCaeAudits] = await Promise.all([
            isSupervisor
                ? this.prisma.finding.findMany({
                      where: { isDeleted: false, status: { in: ['Gözetim Onayında', 'Gözden Geçirme Bekliyor'] } },
                      select: { id: true, code: true, title: true, status: true, risk: true, auditId: true, created_at: true },
                      take: 30,
                  })
                : Promise.resolve([]),
            isManager
                ? this.prisma.finding.findMany({
                      where: { isDeleted: false, status: { in: ['Müdür Onayında', 'Onay Bekliyor'] } },
                      select: { id: true, code: true, title: true, status: true, risk: true, auditId: true, created_at: true },
                      take: 30,
                  })
                : Promise.resolve([]),
            isManager
                ? this.prisma.audit.findMany({
                      where: { isDeleted: false, status: 'CAE Onayı Bekliyor' },
                      select: { id: true, auditCode: true, title: true, status: true, created_at: true },
                      take: 20,
                  })
                : Promise.resolve([]),
        ]);

        // Revizyon bekleyenlerim
        const myRevisionFindings = allMyFindings.filter((f) =>
            ['Revizyon Gerekli', 'Revize İste', 'Revizyon Bekliyor'].includes(f.status),
        );
        const myRevisionPrograms = myPrograms.filter((p) => p.onayDurumu === 'Revizyon Gerekli');
        const myRevisionWorkpapers = myWorkpapers.filter((w) => w.status === 'Revizyon Bekliyor');

        // Gerçek Ortalama Süre Hesaplamaları
        const avgAuditDays = calcAverage(
            myAudits.map((a) =>
                daysBetween(a.actualStartDate || a.plannedStartDate, a.actualEndDate),
            ),
        );
        const closedFindings = allMyFindings.filter((f) => ['Kapalı', 'Tamamlandı', 'Kapatıldı'].includes(f.status));
        const avgFindingCloseDays = calcAverage(
            closedFindings.map((f) => daysBetween(f.created_at, f.verifiedAt || f.updated_at)),
        );
        const findingsWithDue = allMyFindings.filter((f) => f.dueDate);
        const onTimeFindings = findingsWithDue.filter((f) => {
            if (['Kapalı', 'Tamamlandı', 'Kapatıldı'].includes(f.status)) {
                const closeDt = f.verifiedAt || f.updated_at;
                return new Date(closeDt) <= new Date(f.dueDate!);
            }
            return new Date() <= new Date(f.dueDate!);
        });
        const onTimeRate =
            findingsWithDue.length > 0 ? Math.round((onTimeFindings.length / findingsWithDue.length) * 100) : null;

        const queue = {
            assignedCount: myAudits.filter((a) => !['Tamamlandı', 'İptal'].includes(a.status)).length,
            revisionCount: myRevisionFindings.length + myRevisionPrograms.length + myRevisionWorkpapers.length,
            approvalCount: awaitingSupervisorFindings.length + awaitingManagerFindings.length + awaitingCaeAudits.length,
            revisions: [
                ...myRevisionFindings.map((f) => ({
                    id: `f-${f.id}`,
                    type: 'Bulgu',
                    code: f.code || '-',
                    title: f.title,
                    status: f.status,
                    note: f.supervisorNote || f.managerNote || 'Revizyon Gerekli',
                    href: `/audit/findings/${f.id}`,
                })),
                ...myRevisionPrograms.map((p) => ({
                    id: `p-${p.id}`,
                    type: 'Program',
                    code: p.audit?.auditCode || '-',
                    title: p.baslik,
                    status: p.onayDurumu,
                    note: p.revisionNote || 'Revizyon Gerekli',
                    href: `/audit/audits/${p.auditId}`,
                })),
                ...myRevisionWorkpapers.map((w) => ({
                    id: `w-${w.id}`,
                    type: 'Çalışma Kağıdı',
                    code: w.audit?.auditCode || '-',
                    title: w.title || 'Çalışma Kağıdı',
                    status: w.status,
                    note: 'Revizyon Bekliyor',
                    href: `/audit/audits/${w.auditId}`,
                })),
            ],
            approvals: [
                ...awaitingSupervisorFindings.map((f) => ({
                    id: `sf-${f.id}`,
                    type: 'Bulgu (Gözetim)',
                    code: f.code || '-',
                    title: f.title,
                    status: f.status,
                    risk: f.risk,
                    href: `/audit/findings/${f.id}`,
                })),
                ...awaitingManagerFindings.map((f) => ({
                    id: `mf-${f.id}`,
                    type: 'Bulgu (Müdür)',
                    code: f.code || '-',
                    title: f.title,
                    status: f.status,
                    risk: f.risk,
                    href: `/audit/findings/${f.id}`,
                })),
                ...awaitingCaeAudits.map((a) => ({
                    id: `ca-${a.id}`,
                    type: 'Denetim (CAE)',
                    code: a.auditCode || '-',
                    title: a.title,
                    status: a.status,
                    risk: null,
                    href: `/audit/audits/${a.id}`,
                })),
            ],
        };

        return {
            kpis: [
                { key: 'activeTasks', label: 'Aktif Denetimlerim', value: queue.assignedCount, unit: 'görev', color: 'emerald', tooltip: 'Üzerinize atanan veya gözetim sorumlusu olduğunuz aktif denetimler' },
                { key: 'openFindings', label: 'Açık Bulgularım', value: allMyFindings.filter((f) => !['Kapalı', 'Tamamlandı', 'Kapatıldı', 'İptal'].includes(f.status)).length, unit: 'bulgu', color: 'amber', tooltip: 'Hazırladığınız, atandığınız veya incelediğiniz açık bulgular' },
                { key: 'avgDuration', label: 'Ort. Denetim / Kapatma Sürem', value: avgAuditDays !== null ? `${avgAuditDays} gün` : (avgFindingCloseDays !== null ? `${avgFindingCloseDays} gün` : '-'), unit: avgFindingCloseDays !== null && avgAuditDays !== null ? `Bulgu: ${avgFindingCloseDays} gün` : 'gerçekleşen', color: 'blue', tooltip: 'Tamamlanan denetim ve bulgu kayıtlarınızın ortalama gerçekleşme süresi' },
                { key: 'onTime', label: 'Zamanında Tamamlama / Efor', value: onTimeRate !== null ? `%${onTimeRate}` : `${yearlyTimesheetHours} saat`, unit: onTimeRate !== null ? `${yearlyTimesheetHours} saat efor` : 'bu yıl', color: 'indigo', tooltip: 'Termin tarihine uyum oranınız ve yıllık toplam efor saatiniz' },
            ],
            metrics: {
                avgAuditDays,
                avgFindingCloseDays,
                onTimeRate,
                yearlyTimesheetHours,
            },
            queue,
            tasks: myAudits,
            workpapers: myWorkpapers.map((w) => ({
                id: w.id,
                title: w.title || 'Çalışma Kağıdı',
                auditCode: w.audit?.auditCode || '-',
                auditTitle: w.audit?.title || '-',
                status: w.status,
                updatedAt: w.updated_at,
                href: `/audit/audits/${w.auditId}`,
            })),
            ethicsCases: myEthics,
            findings: allMyFindings.map((f) => ({
                id: f.id,
                code: f.code || '-',
                title: f.title,
                risk: f.risk,
                status: f.status,
                dueDate: f.dueDate,
                department: f.department || '-',
                auditTitle: f.audit?.title || '-',
                href: `/audit/findings/${f.id}`,
            })),
            actions: myActions.map((a) => ({
                id: a.id,
                title: a.aksiyonTanimi,
                parentCode: a.finding?.code || '-',
                parentTitle: a.finding?.title || '-',
                risk: a.finding?.risk || 'Orta',
                status: a.durum,
                dueDate: a.terminTarihi,
                href: `/audit/findings/${a.findingId}`,
            })),
            extensions: myExtensions,
            availableAudits: myAudits.map((a) => ({ id: a.id, title: `${a.code} — ${a.title}` })),
        };
    }

    // =========================================================================
    // MODÜL 2: PHAROS CONTROL (İÇ KONTROL VE UYUM MÜDÜRLÜĞÜ)
    // =========================================================================
    private async buildControlModuleData(user: any, _roleCodes: string[], yearlyTimesheetHours: number) {
        const userId = user.id;
        const displayName = user.displayName;

        const [myControls, myTests, myDeficiencies, pendingEvidences] = await Promise.all([
            this.prisma.controlItem.findMany({
                where: {
                    isDeleted: false,
                    OR: [{ creatorId: userId }, { owner: displayName }],
                },
                orderBy: { updated_at: 'desc' },
                take: 80,
            }),
            this.prisma.controlTest.findMany({
                where: {
                    isDeleted: false,
                    OR: [{ testerId: userId }, { testerName: displayName }],
                },
                include: { control: { select: { code: true, title: true, department: true } } },
                orderBy: { testDate: 'desc' },
                take: 80,
            }),
            this.prisma.controlDeficiency.findMany({
                where: {
                    isDeleted: false,
                    OR: [
                        { sentToUnitById: userId },
                        { evaluatedById: userId },
                        { notifiedById: userId },
                        { test: { testerId: userId } },
                    ],
                },
                include: { control: { select: { code: true, title: true } } },
                orderBy: { created_at: 'desc' },
                take: 80,
            }),
            this.prisma.controlActionEvidence.findMany({
                where: { approvalStatus: 'BEKLEMEDE' },
                include: { deficiency: { select: { id: true, code: true, title: true, severity: true } } },
                orderBy: { uploadedAt: 'desc' },
                take: 30,
            }),
        ]);

        const effectiveTests = myTests.filter((t) => t.result === 'ETKIN').length;
        const testEffectivenessRate = myTests.length > 0 ? Math.round((effectiveTests / myTests.length) * 100) : null;
        const closedDefs = myDeficiencies.filter((d) => ['Kapalı', 'Kapatıldı'].includes(d.status));
        const avgDeficiencyCloseDays = calcAverage(
            closedDefs.map((d) => daysBetween(d.created_at, d.closedAt || d.updated_at)),
        );
        const defsWithDue = myDeficiencies.filter((d) => d.dueDate);
        const onTimeDefs = defsWithDue.filter((d) => {
            if (['Kapalı', 'Kapatıldı'].includes(d.status)) {
                return new Date(d.closedAt || d.updated_at) <= new Date(d.dueDate!);
            }
            return new Date() <= new Date(d.dueDate!);
        });
        const onTimeRate = defsWithDue.length > 0 ? Math.round((onTimeDefs.length / defsWithDue.length) * 100) : null;

        const openDefs = myDeficiencies.filter((d) => !['Kapalı', 'Kapatıldı', 'İptal'].includes(d.status));
        const conflictDefs = myDeficiencies.filter((d) => d.conciliationStatus === 'UYUSMAZLIK');

        return {
            kpis: [
                { key: 'controls', label: 'Kontrollerim & Testlerim', value: `${myControls.length} / ${myTests.length}`, unit: 'kontrol / test', color: 'emerald', tooltip: 'Sorumluluğunuzdaki kontrol maddeleri ve yürüttüğünüz kontrol testleri' },
                { key: 'deficiencies', label: 'Açık Eksikliklerim', value: openDefs.length, unit: 'eksiklik', color: 'amber', tooltip: 'Takip ettiğiniz açık iç kontrol eksiklikleri' },
                { key: 'avgClose', label: 'Ort. Eksiklik Kapatma Sürem', value: avgDeficiencyCloseDays !== null ? `${avgDeficiencyCloseDays} gün` : '-', unit: 'ortalama', color: 'blue', tooltip: 'Kapanan kontrol eksikliklerinin ortalama çözüm süresi' },
                { key: 'effectiveness', label: 'Test Etkinlik / Efor', value: testEffectivenessRate !== null ? `%${testEffectivenessRate}` : `${yearlyTimesheetHours} saat`, unit: onTimeRate !== null ? `%${onTimeRate} zamanında` : `${yearlyTimesheetHours} saat efor`, color: 'indigo', tooltip: 'Etkin sonuçlanan test oranınız ve zamanında kapanma oranı' },
            ],
            metrics: { avgDeficiencyCloseDays, testEffectivenessRate, onTimeRate, yearlyTimesheetHours },
            queue: {
                assignedCount: myControls.length + myTests.length,
                revisionCount: conflictDefs.length,
                approvalCount: pendingEvidences.length,
                revisions: conflictDefs.map((d) => ({
                    id: d.id,
                    type: 'Uyuşmazlık',
                    code: d.code || '-',
                    title: d.title,
                    status: d.conciliationStatus,
                    note: d.unitResponseReason || 'Birim uyuşmazlığı inceleme bekliyor',
                    href: '/control/conciliation',
                })),
                approvals: pendingEvidences.map((ev) => ({
                    id: ev.id,
                    type: 'Kanıt Onayı',
                    code: ev.deficiency?.code || '-',
                    title: `${ev.deficiency?.title || 'Eksiklik'} — ${ev.fileName}`,
                    status: ev.approvalStatus,
                    risk: ev.deficiency?.severity || 'Orta',
                    href: '/control/deficiencies',
                })),
            },
            tasks: [
                ...myControls.map((c) => ({
                    id: c.id,
                    code: c.code,
                    title: c.title,
                    type: `Kontrol (${c.frequency})`,
                    department: c.department,
                    status: c.status,
                    riskLevel: 'Orta',
                    myRole: 'Kontrol Sorumlusu',
                    plannedEndDate: null,
                    href: '/control/inventory',
                })),
                ...myTests.map((t) => ({
                    id: t.id,
                    code: t.control?.code || '-',
                    title: `${t.control?.title || 'Kontrol Testi'} (${t.period})`,
                    type: t.testMethod,
                    department: t.control?.department || '-',
                    status: t.result,
                    riskLevel: t.result === 'ETKIN_DEGIL' ? 'Yüksek' : t.result === 'KISMEN_ETKIN' ? 'Orta' : 'Düşük',
                    myRole: 'Test Uzmanı',
                    plannedEndDate: t.testDate,
                    href: '/control/testing',
                })),
            ],
            findings: myDeficiencies.map((d) => ({
                id: d.id,
                code: d.code || '-',
                title: d.title,
                risk: d.severity,
                status: d.status,
                dueDate: d.dueDate,
                department: d.responsibleUnit || '-',
                auditTitle: d.control?.title || '-',
                href: '/control/deficiencies',
            })),
            actions: [],
            availableAudits: [],
        };
    }

    // =========================================================================
    // MODÜL 3: PHAROS RISK (RİSK YÖNETİMİ MÜDÜRLÜĞÜ)
    // =========================================================================
    private async buildRiskModuleData(user: any, _roleCodes: string[]) {
        const userId = user.id;

        const [myAlerts, myActions, pendingEvidences] = await Promise.all([
            this.prisma.uyari.findMany({
                where: { atananId: userId },
                include: { kpi: { select: { aciklama: true } } },
                orderBy: { tarih: 'desc' },
                take: 80,
            }),
            this.prisma.riskAction.findMany({
                where: { OR: [{ sorumluId: userId }, { olusturanId: userId }] },
                orderBy: { terminTarihi: 'asc' },
                take: 80,
            }),
            this.prisma.riskActionEvidence.findMany({
                where: { onayDurumu: 'BEKLEMEDE' },
                include: { action: { select: { id: true, aksiyonTanimi: true, durum: true } } },
                orderBy: { yuklemeTarihi: 'desc' },
                take: 30,
            }),
        ]);

        const avgAlertResponseDays = calcAverage(
            myAlerts.map((a) => daysBetween(a.created_at, a.yanitTarihi)),
        );
        const closedActions = myActions.filter((a) => ['Tamamlandı', 'Kapalı'].includes(a.durum));
        const avgActionCloseDays = calcAverage(
            closedActions.map((a) => daysBetween(a.created_at, a.tamamlanmaTarihi || a.updated_at)),
        );
        const actionsWithDue = myActions.filter((a) => a.terminTarihi);
        const onTimeActions = actionsWithDue.filter((a) => {
            if (['Tamamlandı', 'Kapalı'].includes(a.durum)) {
                return new Date(a.tamamlanmaTarihi || a.updated_at) <= new Date(a.terminTarihi!);
            }
            return new Date() <= new Date(a.terminTarihi!);
        });
        const onTimeRate = actionsWithDue.length > 0 ? Math.round((onTimeActions.length / actionsWithDue.length) * 100) : null;

        const mapRiskLevel = (r: string) =>
            r === 'RED' ? 'Kritik' : r === 'YELLOW' ? 'Orta' : r === 'GREEN' ? 'Düşük' : r;

        return {
            kpis: [
                { key: 'alerts', label: 'Üzerimdeki Uyarılar', value: myAlerts.filter((a) => a.durum !== 'KAPALI').length, unit: 'açık uyarı', color: 'amber', tooltip: 'Tarafınıza atanan açık risk limit aşımı uyarıları' },
                { key: 'actions', label: 'Risk Aksiyonlarım', value: myActions.filter((a) => !['Tamamlandı', 'Kapalı'].includes(a.durum)).length, unit: 'aktif aksiyon', color: 'emerald', tooltip: 'Sorumlu veya oluşturucu olduğunuz aktif risk aksiyonları' },
                { key: 'avgResponse', label: 'Ort. Uyarı / Aksiyon Sürem', value: avgAlertResponseDays !== null ? `${avgAlertResponseDays} gün` : (avgActionCloseDays !== null ? `${avgActionCloseDays} gün` : '-'), unit: avgActionCloseDays !== null && avgAlertResponseDays !== null ? `Aksiyon: ${avgActionCloseDays} gün` : 'ortalama', color: 'blue', tooltip: 'Risk uyarılarına ortalama yanıt ve aksiyon kapatma süreniz' },
                { key: 'onTime', label: 'Zamanında Tamamlama', value: onTimeRate !== null ? `%${onTimeRate}` : '-', unit: `${pendingEvidences.length} onay bekleyen kanıt`, color: 'indigo', tooltip: 'Termin tarihine uygun tamamlanan aksiyon oranınız' },
            ],
            metrics: { avgAlertResponseDays, avgActionCloseDays, onTimeRate },
            queue: {
                assignedCount: myAlerts.filter((a) => a.durum !== 'KAPALI').length,
                revisionCount: 0,
                approvalCount: pendingEvidences.length,
                revisions: [],
                approvals: pendingEvidences.map((ev) => ({
                    id: ev.id,
                    type: 'Kanıt Onayı',
                    code: ev.actionId.slice(-6).toUpperCase(),
                    title: `${ev.action?.aksiyonTanimi || 'Risk Aksiyonu'} — ${ev.aciklama}`,
                    status: ev.onayDurumu,
                    risk: 'Yüksek',
                    href: '/risk/actions',
                })),
            },
            tasks: myAlerts.map((a) => ({
                id: a.uyari_id,
                code: a.kpi_kodu,
                title: a.mesaj || a.kpi?.aciklama || a.kpi_kodu,
                type: `Senaryo: ${a.senaryo_kodu}`,
                department: 'Risk Yönetimi Müdürlüğü',
                status: a.durum,
                riskLevel: mapRiskLevel(a.risk_seviyesi),
                myRole: 'Risk Uzmanı',
                plannedEndDate: a.tarih,
                href: '/risk/alerts',
            })),
            findings: myActions.map((act) => ({
                id: act.id,
                code: act.id.slice(-6).toUpperCase(),
                title: act.aksiyonTanimi,
                risk: 'Yüksek',
                status: act.durum,
                dueDate: act.terminTarihi,
                department: 'Risk Yönetimi Müdürlüğü',
                auditTitle: `Uyarı #${act.alertId.slice(-6).toUpperCase()}`,
                href: '/risk/actions',
            })),
            actions: [],
            availableAudits: [],
        };
    }

    // =========================================================================
    // MODÜL 4: PHAROS SANCTION (İÇ KONTROL VE UYUM MÜDÜRLÜĞÜ — UYUM BİRİMİ)
    // =========================================================================
    private async buildSanctionModuleData(user: any, _roleCodes: string[]) {
        const displayName = user.displayName;
        const username = user.username;

        const [myMatches, openMatches, myEddRecords, pendingEddApprovals, myScreenings] = await Promise.all([
            this.prisma.sanctionMatch.findMany({
                where: { OR: [{ karariVeren: displayName }, { karariVeren: username }] },
                include: {
                    musteri: { select: { ad_soyad: true, musteri_id: true } },
                    entity: { select: { adSoyad: true } },
                },
                orderBy: { kararTarihi: 'desc' },
                take: 80,
            }),
            this.prisma.sanctionMatch.findMany({
                where: { durum: { in: ['ACIK', 'INCELEMEDE'] } },
                include: {
                    musteri: { select: { ad_soyad: true, musteri_id: true } },
                    entity: { select: { adSoyad: true } },
                },
                orderBy: { created_at: 'desc' },
                take: 40,
            }),
            this.prisma.enhancedDueDiligence.findMany({
                where: {
                    OR: [
                        { inceleyenUser: displayName },
                        { inceleyenUser: username },
                        { onaylayanUser: displayName },
                    ],
                },
                orderBy: { updated_at: 'desc' },
                take: 50,
            }),
            this.prisma.enhancedDueDiligence.findMany({
                where: { ustOnayGerekli: true, OR: [{ ustOnayDurumu: null }, { ustOnayDurumu: 'BEKLEMEDE' }] },
                orderBy: { created_at: 'desc' },
                take: 30,
            }),
            this.prisma.sanctionScreening.findMany({
                where: { OR: [{ calistiran: displayName }, { calistiran: username }] },
                orderBy: { baslangic: 'desc' },
                take: 40,
            }),
        ]);

        const avgMatchDecisionHours = calcAverage(
            myMatches.map((m) => hoursBetween(m.created_at, m.kararTarihi)),
        );
        const avgEddDays = calcAverage(
            myEddRecords.map((e) => daysBetween(e.created_at, e.updated_at)),
        );

        return {
            kpis: [
                { key: 'openMatches', label: 'İnceleme Bekleyen Eşleşme', value: openMatches.length, unit: 'açık kayıt', color: 'amber', tooltip: 'Uyum Birimi incelemesi bekleyen açık yaptırım eşleşmeleri' },
                { key: 'decisions', label: 'Karar Verdiğim Eşleşmeler', value: myMatches.length, unit: 'karar', color: 'emerald', tooltip: 'Tarafınızca sonuçlandırılan toplam yaptırım eşleşmesi sayısı' },
                { key: 'avgDecision', label: 'Ort. Eşleşme Karar Sürem', value: avgMatchDecisionHours !== null ? `${avgMatchDecisionHours} saat` : '-', unit: 'ortalama', color: 'blue', tooltip: 'Eşleşme kaydının oluşması ile kararınız arasındaki ortalama süre' },
                { key: 'edd', label: 'EDD Dosyalarım & Taramalar', value: `${myEddRecords.length} / ${myScreenings.length}`, unit: 'EDD / tarama', color: 'indigo', tooltip: 'İncelediğiniz EDD dosyaları ve başlattığınız tarama sayısı' },
            ],
            metrics: { avgMatchDecisionHours, avgEddDays, totalDecisions: myMatches.length },
            queue: {
                assignedCount: openMatches.length,
                revisionCount: 0,
                approvalCount: pendingEddApprovals.length,
                revisions: [],
                approvals: pendingEddApprovals.map((e) => ({
                    id: e.id,
                    type: 'EDD Üst Onay',
                    code: e.musteriId.slice(-6).toUpperCase(),
                    title: `${e.iddiaTuru} — ${e.kaynakAd}`,
                    status: e.ustOnayDurumu || 'BEKLEMEDE',
                    risk: 'Yüksek',
                    href: '/sanction/edd',
                })),
            },
            tasks: [
                ...openMatches.map((m) => ({
                    id: m.id,
                    code: m.musteri?.musteri_id?.slice(-6).toUpperCase() || m.id.slice(-6).toUpperCase(),
                    title: `${m.musteri?.ad_soyad || 'Müşteri'} ↔ ${m.entity?.adSoyad || 'Liste Kaydı'} (%${m.skor})`,
                    type: m.eslesmeTuru,
                    department: 'Uyum Birimi',
                    status: m.durum,
                    riskLevel: m.skor >= 90 ? 'Kritik' : m.skor >= 75 ? 'Yüksek' : 'Orta',
                    myRole: 'Uyum Uzmanı',
                    plannedEndDate: m.created_at,
                    href: '/sanction/results',
                })),
                ...myScreenings.slice(0, 15).map((s) => ({
                    id: s.id,
                    code: s.id.slice(-6).toUpperCase(),
                    title: `Tarama (${s.tetikleyici}) — ${s.tarananKayitSayisi} kayıt / ${s.eslesmeSayisi} eşleşme`,
                    type: 'Yaptırım Taraması',
                    department: 'Uyum Birimi',
                    status: s.bitis ? 'Tamamlandı' : 'Devam Ediyor',
                    riskLevel: s.eslesmeSayisi > 0 ? 'Orta' : 'Düşük',
                    myRole: 'Başlatan',
                    plannedEndDate: s.baslangic,
                    href: '/sanction/history',
                })),
            ],
            findings: myEddRecords.map((e) => ({
                id: e.id,
                code: e.id.slice(-6).toUpperCase(),
                title: `${e.iddiaTuru} (${e.kaynakAd})`,
                risk: e.karar === 'ISLEMI_REDDET' ? 'Kritik' : 'Yüksek',
                status: e.karar,
                dueDate: e.updated_at,
                department: 'Uyum Birimi',
                auditTitle: `EDD — ${e.iddiaAsamasi}`,
                href: '/sanction/edd',
            })),
            actions: [],
            availableAudits: [],
        };
    }

    // =========================================================================
    // MODÜL 5: BİRİM PORTALI (İŞ BİRİMLERİ)
    // =========================================================================
    private async buildPortalModuleData(user: any) {
        const dept = user.department || '__NONE__';
        const UNIT_VISIBLE = [
            'Tebliğ Edildi', 'Birim Yanıtladı', 'Takip Ediliyor', 'Doğrulama Bekliyor',
            'Devam Ediyor', 'Tamamlandı', 'Kapatıldı', 'Kapalı', 'Tarihi Geçmiş', 'Risk Kabul Edildi', 'Açık',
        ];

        const [unitFindings, unitDefs] = await Promise.all([
            this.prisma.finding.findMany({
                where: { isDeleted: false, department: dept, status: { in: UNIT_VISIBLE } },
                include: { audit: { select: { title: true, auditCode: true } } },
                orderBy: { dueDate: 'asc' },
                take: 80,
            }),
            this.prisma.controlDeficiency.findMany({
                where: { isDeleted: false, responsibleUnit: dept },
                include: { control: { select: { title: true, code: true } } },
                orderBy: { dueDate: 'asc' },
                take: 80,
            }),
        ]);

        const avgUnitResponseDays = calcAverage(
            unitFindings.map((f) => daysBetween(f.notificationDate || f.created_at, f.responseDate)),
        );
        const now = new Date();
        const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const upcomingDeadlines = [
            ...unitFindings.filter((f) => f.dueDate && new Date(f.dueDate) >= now && new Date(f.dueDate) <= in7Days),
            ...unitDefs.filter((d) => d.dueDate && new Date(d.dueDate) >= now && new Date(d.dueDate) <= in7Days),
        ].length;

        const openUnitFindings = unitFindings.filter((f) => !['Kapalı', 'Kapatıldı', 'Tamamlandı'].includes(f.status));
        const openUnitDefs = unitDefs.filter((d) => !['Kapalı', 'Kapatıldı', 'İptal'].includes(d.status));

        return {
            kpis: [
                { key: 'findings', label: 'Birim Açık Bulguları', value: openUnitFindings.length, unit: 'bulgu', color: 'amber', tooltip: 'Biriminize tebliğ edilen açık denetim bulguları' },
                { key: 'defs', label: 'Birim Kontrol Eksiklikleri', value: openUnitDefs.length, unit: 'eksiklik', color: 'orange', tooltip: 'Biriminize iletilen açık iç kontrol eksiklikleri' },
                { key: 'upcoming', label: '7 Gün İçindeki Terminler', value: upcomingDeadlines, unit: 'kayıt', color: 'rose', tooltip: 'Önümüzdeki 7 gün içinde vadesi dolacak aksiyonlar' },
                { key: 'avgReply', label: 'Ort. Birim Yanıt Süresi', value: avgUnitResponseDays !== null ? `${avgUnitResponseDays} gün` : '-', unit: 'ortalama', color: 'blue', tooltip: 'Tebliğ edilen bulgulara ortalama yanıt verme süreniz' },
            ],
            metrics: { avgUnitResponseDays, upcomingDeadlines },
            queue: {
                assignedCount: openUnitFindings.length + openUnitDefs.length,
                revisionCount: 0,
                approvalCount: 0,
                revisions: [],
                approvals: [],
            },
            tasks: openUnitFindings.map((f) => ({
                id: f.id,
                code: f.code || '-',
                title: f.title,
                type: 'Denetim Bulgusu',
                department: dept,
                status: f.status,
                riskLevel: f.risk,
                myRole: 'Birim Sorumlusu',
                plannedEndDate: f.dueDate,
                href: `/audit/findings/${f.id}`,
            })),
            findings: openUnitDefs.map((d) => ({
                id: d.id,
                code: d.code || '-',
                title: d.title,
                risk: d.severity,
                status: d.status,
                dueDate: d.dueDate,
                department: dept,
                auditTitle: d.control?.title || '-',
                href: '/control/unit/deficiencies',
            })),
            actions: [],
            availableAudits: [],
        };
    }

    // =========================================================================
    // SELF-SERVICE GÜNCELLEMELER (Yalnızca req.user.id — IDOR Korumalı)
    // =========================================================================

    async updateMyProfile(reqUser: any, data: {
        phoneNumber?: string;
        summary?: string;
        skills?: string[] | string;
        jobDescription?: string;
    }) {
        const userId = reqUser.id;
        const skillsValue = Array.isArray(data.skills)
            ? JSON.stringify(data.skills.map((s) => String(s).trim()).filter(Boolean))
            : typeof data.skills === 'string'
                ? JSON.stringify(data.skills.split(',').map((s) => s.trim()).filter(Boolean))
                : undefined;

        const updated = await this.prisma.user.update({
            where: { id: userId },
            data: {
                ...(data.phoneNumber !== undefined ? { phoneNumber: data.phoneNumber.trim() } : {}),
                ...(data.summary !== undefined ? { summary: data.summary.trim() } : {}),
                ...(data.jobDescription !== undefined ? { jobDescription: data.jobDescription.trim() } : {}),
                ...(skillsValue !== undefined ? { skills: skillsValue } : {}),
            },
            select: {
                id: true,
                displayName: true,
                phoneNumber: true,
                summary: true,
                jobDescription: true,
                skills: true,
            },
        });

        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'Kişisel Profil Güncellendi',
            details: 'Kullanıcı kendi iletişim, özet ve yetkinlik bilgilerini güncelledi.',
            targetType: 'User',
            targetId: userId,
        });

        return updated;
    }

    async createMyLeave(reqUser: any, data: {
        type: string;
        startDate: string;
        endDate: string;
        proxyUserId?: string;
        description?: string;
        module?: string;
    }) {
        if (!data.type || !data.startDate || !data.endDate) {
            throw new BadRequestException('İzin türü, başlangıç ve bitiş tarihi zorunludur.');
        }
        const start = new Date(data.startDate);
        const end = new Date(data.endDate);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
            throw new BadRequestException('Geçersiz tarih formatı.');
        }
        if (end < start) {
            throw new BadRequestException('İzin bitiş tarihi başlangıç tarihinden önce olamaz.');
        }
        if (data.proxyUserId && data.proxyUserId === reqUser.id) {
            throw new BadRequestException('Kendinizi vekil olarak atayamazsınız.');
        }

        const leave = await this.prisma.userLeave.create({
            data: {
                userId: reqUser.id,
                type: data.type.trim(),
                startDate: start,
                endDate: end,
                status: 'Beklemede',
                proxyUserId: data.proxyUserId || null,
                description: data.description?.trim() || null,
            },
            include: { proxyUser: { select: { id: true, displayName: true, title: true } } },
        });

        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'İzin Talebi Oluşturuldu',
            details: `${leave.type} (${data.startDate} - ${data.endDate}) talebi oluşturuldu.`,
            targetType: 'UserLeave',
            targetId: leave.id,
        });

        const targetModule = this.resolveModuleKey(data.module, reqUser);
        const routes = MODULE_LEAVE_ROUTES[targetModule] || MODULE_LEAVE_ROUTES.audit;
        const requesterName = reqUser.displayName || reqUser.username;
        await this.notifyManagers(reqUser, {
            title: 'Onay Bekleyen Yeni İzin Talebi',
            description: `${requesterName}, ${data.startDate} – ${data.endDate} tarihleri arası "${leave.type}" talebinde bulundu.`,
            type: 'info',
            category: 'İZİN ONAYI',
            link: routes.managerLink,
            module: targetModule,
        });

        if (data.proxyUserId) {
            try {
                await this.notificationService.create({
                    userId: data.proxyUserId,
                    title: 'Vekalet Ataması Bilgilendirmesi',
                    description: `${requesterName}, ${data.startDate} – ${data.endDate} tarihleri arasındaki izin talebinde sizi vekil olarak belirledi.`,
                    type: 'info',
                    category: 'VEKALET',
                    link: routes.proxyLink,
                    module: targetModule,
                });
            } catch (err) {
                this.logger.warn('Vekil bildirimi gönderilemedi:', err);
            }
        }

        return { ...leave, workdays: calcWorkdays(start, end) };
    }

    async cancelMyLeave(reqUser: any, leaveId: string) {
        const leave = await this.prisma.userLeave.findFirst({
            where: { id: leaveId, userId: reqUser.id, isDeleted: false },
        });
        if (!leave) throw new NotFoundException('İzin kaydı bulunamadı.');
        if (leave.status === 'Onaylandı' || leave.status === 'Tamamlandı') {
            throw new BadRequestException('Onaylanmış izin kaydı kendi ekranınızdan iptal edilemez. Lütfen yöneticinizle iletişime geçiniz.');
        }

        const updated = await this.prisma.userLeave.update({
            where: { id: leaveId },
            data: { status: 'İptal Edildi', isDeleted: true, deletedAt: new Date(), deletedById: reqUser.id, deleteReason: 'Kullanıcı tarafından geri çekildi' },
        });

        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'İzin Talebi İptal Edildi',
            details: `"${leave.type}" izin talebi kullanıcı tarafından geri çekildi.`,
            targetType: 'UserLeave',
            targetId: leaveId,
        });

        return updated;
    }

    async createMyTraining(reqUser: any, data: {
        name: string;
        provider?: string;
        startDate: string;
        endDate?: string;
        hours?: number;
        status?: string;
        description?: string;
    }) {
        if (!data.name?.trim() || !data.startDate) {
            throw new BadRequestException('Eğitim adı ve başlangıç tarihi zorunludur.');
        }
        const start = new Date(data.startDate);
        const end = data.endDate ? new Date(data.endDate) : start;
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
            throw new BadRequestException('Geçerli bir eğitim tarih aralığı giriniz.');
        }

        const training = await this.prisma.userTraining.create({
            data: {
                userId: reqUser.id,
                name: data.name.trim(),
                provider: data.provider?.trim() || null,
                startDate: start,
                endDate: end,
                hours: data.hours ? Number(data.hours) : 0,
                status: data.status || 'Tamamlandı',
                description: data.description?.trim() || null,
            },
        });

        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'Kişisel Eğitim Kaydı Eklendi',
            details: `"${training.name}" (${training.hours || 0} saat) eğitimi kaydedildi.`,
            targetType: 'UserTraining',
            targetId: training.id,
        });

        return training;
    }

    async deleteMyTraining(reqUser: any, id: string) {
        const training = await this.prisma.userTraining.findFirst({
            where: { id, userId: reqUser.id, isDeleted: false },
        });
        if (!training) throw new NotFoundException('Eğitim kaydı bulunamadı.');
        if (training.batchId) {
            throw new BadRequestException('Kurum tarafından toplu atanan eğitim kaydı silinemez.');
        }
        return this.prisma.userTraining.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), deletedById: reqUser.id },
        });
    }

    async createMyCertificate(reqUser: any, data: { name: string; provider?: string; date?: string }) {
        if (!data.name?.trim()) throw new BadRequestException('Sertifika adı zorunludur.');
        const cert = await this.prisma.userCertificate.create({
            data: {
                userId: reqUser.id,
                name: data.name.trim(),
                provider: data.provider?.trim() || null,
                date: data.date?.trim() || null,
            },
        });
        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'Sertifika Eklendi',
            details: `"${cert.name}" sertifikası profile eklendi.`,
            targetType: 'UserCertificate',
            targetId: cert.id,
        });
        return cert;
    }

    async deleteMyCertificate(reqUser: any, id: string) {
        const cert = await this.prisma.userCertificate.findFirst({ where: { id, userId: reqUser.id, isDeleted: false } });
        if (!cert) throw new NotFoundException('Sertifika bulunamadı.');
        return this.prisma.userCertificate.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), deletedById: reqUser.id },
        });
    }

    async createMyExperience(reqUser: any, data: {
        companyName: string;
        position: string;
        department?: string;
        startDate: string;
        endDate?: string;
        isCurrent?: boolean;
        description?: string;
    }) {
        if (!data.companyName?.trim() || !data.position?.trim() || !data.startDate) {
            throw new BadRequestException('Kurum adı, pozisyon ve başlangıç tarihi zorunludur.');
        }
        const start = new Date(data.startDate);
        const end = !data.isCurrent && data.endDate ? new Date(data.endDate) : null;
        if (Number.isNaN(start.getTime()) || (end && (Number.isNaN(end.getTime()) || end < start))) {
            throw new BadRequestException('Geçerli bir deneyim tarih aralığı giriniz.');
        }
        const exp = await this.prisma.userExperience.create({
            data: {
                userId: reqUser.id,
                companyName: data.companyName.trim(),
                position: data.position.trim(),
                department: data.department?.trim() || null,
                startDate: start,
                endDate: end,
                isCurrent: Boolean(data.isCurrent),
                description: data.description?.trim() || null,
            },
        });
        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'CV Deneyim Eklendi',
            details: `"${exp.companyName} — ${exp.position}" deneyimi özgeçmişe eklendi.`,
            targetType: 'UserExperience',
            targetId: exp.id,
        });
        return exp;
    }

    async deleteMyExperience(reqUser: any, id: string) {
        const exp = await this.prisma.userExperience.findFirst({ where: { id, userId: reqUser.id, isDeleted: false } });
        if (!exp) throw new NotFoundException('İş deneyimi kaydı bulunamadı.');
        return this.prisma.userExperience.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), deletedById: reqUser.id },
        });
    }

    async createMyEducation(reqUser: any, data: {
        schoolName: string;
        faculty?: string;
        department: string;
        degree?: string;
        graduationYear?: number;
    }) {
        if (!data.schoolName?.trim() || !data.department?.trim()) {
            throw new BadRequestException('Okul ve bölüm adı zorunludur.');
        }
        const edu = await this.prisma.userEducation.create({
            data: {
                userId: reqUser.id,
                schoolName: data.schoolName.trim(),
                faculty: data.faculty?.trim() || null,
                department: data.department.trim(),
                degree: data.degree?.trim() || 'Lisans',
                graduationYear: data.graduationYear ? Number(data.graduationYear) : null,
            },
        });
        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'CV Öğrenim Eklendi',
            details: `"${edu.schoolName} — ${edu.department}" öğrenim bilgisi eklendi.`,
            targetType: 'UserEducation',
            targetId: edu.id,
        });
        return edu;
    }

    async deleteMyEducation(reqUser: any, id: string) {
        const edu = await this.prisma.userEducation.findFirst({ where: { id, userId: reqUser.id, isDeleted: false } });
        if (!edu) throw new NotFoundException('Öğrenim kaydı bulunamadı.');
        return this.prisma.userEducation.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), deletedById: reqUser.id },
        });
    }

    async createMyTimesheet(reqUser: any, data: {
        auditId?: string;
        date: string;
        hours: number;
        activityType: string;
        description?: string;
    }) {
        if (!data.date || !data.activityType?.trim()) {
            throw new BadRequestException('Tarih ve aktivite türü zorunludur.');
        }
        const hrs = Number(data.hours);
        if (!Number.isFinite(hrs) || hrs <= 0 || hrs > 24) {
            throw new BadRequestException('Efor süresi 0 ile 24 saat arasında olmalıdır.');
        }
        const entry = await this.prisma.auditTimesheet.create({
            data: {
                userId: reqUser.id,
                auditId: data.auditId || null,
                date: data.date,
                hours: hrs,
                activityType: data.activityType.trim(),
                description: data.description?.trim() || null,
                status: 'Taslak',
            },
            include: { audit: { select: { id: true, title: true, auditCode: true } } },
        });
        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'Kişisel Efor Kaydı Eklendi',
            details: `${data.date} tarihinde ${hrs} saat "${data.activityType}" eforu kaydedildi.`,
            targetType: 'Timesheet',
            targetId: entry.id,
        });
        return { ...entry, hours: Number(entry.hours) };
    }

    async deleteMyTimesheet(reqUser: any, id: string) {
        const entry = await this.prisma.auditTimesheet.findFirst({ where: { id, userId: reqUser.id } });
        if (!entry) throw new NotFoundException('Efor kaydı bulunamadı.');
        if (entry.status === 'Onaylandı') {
            throw new BadRequestException('Onaylanmış efor kaydı silinemez.');
        }
        await this.prisma.auditTimesheet.delete({ where: { id } });
        return { deleted: true };
    }

    async submitMyTimesheet(reqUser: any, id: string) {
        const entry = await this.prisma.auditTimesheet.findFirst({ where: { id, userId: reqUser.id } });
        if (!entry) throw new NotFoundException('Efor kaydı bulunamadı.');
        if (entry.status !== 'Taslak') {
            throw new BadRequestException('Yalnızca "Taslak" durumundaki efor kayıtları onaya gönderilebilir.');
        }
        const updated = await this.prisma.auditTimesheet.update({
            where: { id },
            data: { status: 'Onay Bekliyor' },
            include: { audit: { select: { id: true, title: true, auditCode: true } } },
        });
        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'Efor Kaydı Onaya Gönderildi',
            details: `${entry.date} tarihli ${entry.hours} saatlik "${entry.activityType}" eforu yönetici onayına sunuldu.`,
            targetType: 'Timesheet',
            targetId: id,
        });
        await this.notifyManagers(reqUser, {
            title: 'Onay Bekleyen Efor Kaydı',
            description: `${reqUser.displayName || reqUser.username}, ${entry.date} tarihli ${Number(entry.hours)} saatlik "${entry.activityType}" eforunu onayınıza sundu.`,
            type: 'info',
            category: 'EFOR ONAYI',
            link: '/audit/staff/timesheet',
            module: 'audit',
        });
        return { ...updated, hours: Number(updated.hours) };
    }

    async createMyIndependence(reqUser: any, data: {
        declarationType: string;
        year?: number;
        auditId?: string;
        hasConflict?: boolean;
        conflictDetails?: string;
        hasFinancialLink?: boolean;
        hasFamilyLink?: boolean;
        hasPreviousRole?: boolean;
    }) {
        const hasAny = Boolean(data.hasConflict || data.hasFinancialLink || data.hasFamilyLink || data.hasPreviousRole);
        if (hasAny && !data.conflictDetails?.trim()) {
            throw new BadRequestException('Çıkar çatışması veya ilişki beyan edildiğinde açıklama girilmesi zorunludur.');
        }
        const resolvedAuditId = data.declarationType === 'Görev Bazlı' ? (data.auditId || null) : null;
        if (resolvedAuditId) {
            const targetAudit = await this.prisma.audit.findFirst({
                where: { id: resolvedAuditId, isDeleted: false },
                select: { id: true },
            });
            if (!targetAudit) {
                throw new BadRequestException('Seçilen denetim kaydı bulunamadı.');
            }
        }
        const dec = await this.prisma.independenceDeclaration.create({
            data: {
                userId: reqUser.id,
                declarationType: data.declarationType || 'Yıllık',
                year: data.year || new Date().getFullYear(),
                auditId: resolvedAuditId,
                hasConflict: hasAny,
                hasFinancialLink: Boolean(data.hasFinancialLink),
                hasFamilyLink: Boolean(data.hasFamilyLink),
                hasPreviousRole: Boolean(data.hasPreviousRole),
                conflictDetails: data.conflictDetails?.trim() || null,
                status: hasAny ? 'İnceleme Bekliyor' : 'Onaylandı',
                declaredAt: new Date(),
            },
            include: { audit: { select: { id: true, title: true, auditCode: true } } },
        });
        const scopeLabel = dec.audit ? `${dec.audit.auditCode || ''} ${dec.audit.title}`.trim() : `${dec.year} ${dec.declarationType}`;
        await this.auditLogService.createLog({
            user: reqUser.displayName || reqUser.username,
            action: 'Bağımsızlık Beyanı İmzalandı',
            details: `${dec.declarationType} (${scopeLabel}) bağımsızlık beyanı imzalandı. Çatışma: ${hasAny ? 'Var' : 'Yok'}.`,
            targetType: 'IndependenceDeclaration',
            targetId: dec.id,
        });
        if (hasAny) {
            await this.notifyManagers(reqUser, {
                title: 'Çıkar Çatışması Beyanı — İnceleme Bekliyor',
                description: `${reqUser.displayName || reqUser.username}, ${scopeLabel} bağımsızlık beyanında çıkar çatışması / ilişki bildiriminde bulundu.`,
                type: 'warning',
                category: 'BAĞIMSIZLIK',
                link: '/audit/executive',
                module: 'audit',
            });
        }
        return dec;
    }
}
