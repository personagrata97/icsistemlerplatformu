import { NumaraService } from '../common/numara/numara.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException, InternalServerErrorException, OnModuleInit } from '@nestjs/common';
import { ZamanlanmisGorev } from '../common/request-context';
import { CronExpression } from '@nestjs/schedule';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../common/prisma.service';
import { EmailService } from '../email/email.service';
import { NotificationService } from '../common/notification/notification.service';
import { Prisma } from '@prisma/client';
import { sifrele, sifreCoz, sifreliMi, SIFRE_COZULEMEDI } from '../common/field-crypto';
import { TAKIP_KODU_BICIMI, takipKoduOzeti, takipKoduUret } from './ethics-code.util';
import { ElleEtikBildirimDto, EtikBildirimDto } from './dto/ethics.dto';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { aramaKosulu } from '../common/arama';
import { tarihYaz } from '../common/tarih';

/** Veritabanında şifreli duran bildirim alanları. */
const SIFRELI_ALANLAR = ['name', 'email', 'phone', 'description', 'closingSummary', 'disciplinaryActionDetails', 'internalNotes'] as const;
const dosyaAdi = (yol: string) => yol.split(/[\\/]/).pop() || '';

@Injectable()
export class EthicsService implements OnModuleInit {
    private readonly logger = new Logger(EthicsService.name);

    constructor(
        private prisma: PrismaService,
        private emailService: EmailService,
        private notificationService: NotificationService,
        private auditLogService: AuditLogService,
        private numaralar: NumaraService,
    ) { }

    // SLA days based on priority
    private readonly slaDays: Record<string, number> = {
        'Kritik': 7,
        'Yüksek': 15,
        'Orta': 30,
        'Düşük': 45
    };

    private maskText(text: string | null | undefined): string | null {
        if (!text) return null;
        if (text.length <= 2) return text;
        const visibleLen = Math.max(1, Math.floor(text.length * 0.2)); // Show 20%
        return text.substring(0, visibleLen) + '*'.repeat(text.length - visibleLen);
    }

    private maskEmail(email: string | null | undefined): string | null {
        if (!email) return null;
        const parts = email.split('@');
        if (parts.length !== 2) return this.maskText(email);
        const name = parts[0];
        const domain = parts[1];
        return this.maskText(name) + '@' + domain;
    }

    /**
     * Eski kayıtların kapalı hâle getirilmesi: açık duran takip kodunun yerine özeti yazılır, kayıt numarası verilir,
     * şifresiz metinler şifrelenir. Dönüştürülmüş kayıtlara dokunmaz.
     */
    async onModuleInit() {
        const eskiler = await this.prisma.ethicsReport.findMany({ where: { recordNo: null }, orderBy: { created_at: 'asc' } });
        for (const r of eskiler) {
            await this.prisma.ethicsReport.update({
                where: { id: r.id },
                data: {
                    recordNo: await this.numaralar.sonraki('ETIK_BILDIRIM', { yil: r.created_at.getFullYear() }),
                    trackingCode: TAKIP_KODU_BICIMI.test(r.trackingCode) ? takipKoduOzeti(r.trackingCode) : r.trackingCode,
                    ...Object.fromEntries(SIFRELI_ALANLAR.map(alan => [alan, sifrele(sifreCoz(r[alan]))])),
                },
            });
            for (const m of await this.prisma.ethicsMessage.findMany({ where: { reportId: r.id } })) {
                if (!sifreliMi(m.content)) await this.prisma.ethicsMessage.update({ where: { id: m.id }, data: { content: sifrele(m.content)! } });
            }
            for (const n of await this.prisma.ethicsInvestigationNote.findMany({ where: { reportId: r.id } })) {
                if (!sifreliMi(n.content)) await this.prisma.ethicsInvestigationNote.update({ where: { id: n.id }, data: { content: sifrele(n.content)! } });
            }
        }
        if (eskiler.length) this.logger.log(`${eskiler.length} eski etik bildirim yeni kayıt düzenine geçirildi.`);
    }

    /** Kurum içine dönen bildirim: şifreli alanlar açılır, takip kodunun özeti ve e-posta kimliği çıkarılır. */
    private bildirimDisi<T extends Record<string, any>>(kayit: T) {
        const { trackingCode: _kod, emailMessageId: _eposta, emailThreadId: _dizi, ...alanlar } = kayit;
        const sonuc: Record<string, any> = alanlar;
        for (const alan of SIFRELI_ALANLAR) if (alan in sonuc) sonuc[alan] = sifreCoz(sonuc[alan]);
        return sonuc as Omit<T, 'trackingCode' | 'emailMessageId' | 'emailThreadId'>;
    }

    /** Bildirimi yazar. Aynı anda gelen bildirimlerde kayıt numarası çakışırsa yeni numarayla yeniden dener. */
    private async bildirimYaz(alanlar: Omit<Prisma.EthicsReportUncheckedCreateInput, 'trackingCode' | 'recordNo' | 'status' | 'slaDeadline'>) {
        const slaDeadline = new Date();
        slaDeadline.setDate(slaDeadline.getDate() + (this.slaDays[alanlar.priority] || 30));
        for (let deneme = 1; ; deneme++) {
            const trackingCode = takipKoduUret();
            try {
                const kayit = await this.prisma.ethicsReport.create({
                    data: {
                        ...alanlar,
                        ...Object.fromEntries(SIFRELI_ALANLAR.filter(a => alanlar[a]).map(a => [a, sifrele(alanlar[a] as string)])),
                        status: 'Yeni',
                        slaDeadline,
                        trackingCode: takipKoduOzeti(trackingCode),
                        recordNo: await this.numaralar.sonraki('ETIK_BILDIRIM'),
                    } as Prisma.EthicsReportUncheckedCreateInput,
                });
                // Kodun kendisi yalnızca bu dönüşte vardır; bildirim sahibine iletilir, saklanmaz.
                return { id: kayit.id, recordNo: kayit.recordNo, status: kayit.status, trackingCode };
            } catch (e: any) {
                if (e?.code !== 'P2002' || deneme >= 10) throw e;
            }
        }
    }

    /** Etik Hat formundan gelen bildirim; form girişsiz olduğu için kaynağını gönderen belirleyemez. */
    createReport = (data: EtikBildirimDto) => this.bildirimAc(data, data.anonymous ?? true, 'Etik Hat', 'ANONYMOUS');

    /** Adı yazılmayan bildirim isimsiz sayılır. */
    elleKaydet = ({ source, ...data }: ElleEtikBildirimDto, user: any) => this.bildirimAc(data, !data.name?.trim(), source, user.displayName || user.username);

    private async bildirimAc(data: EtikBildirimDto, anonymous: boolean, source: string, kaydeden: string) {
        let bildirim: { id: string; recordNo: string | null; status: string; trackingCode: string };
        try {
            bildirim = await this.bildirimYaz({
                type: data.type,
                anonymous,
                // Anonim bildirimde kimlik alanları gönderilmiş olsa bile saklanmaz.
                name: anonymous ? null : data.name,
                email: anonymous ? null : data.email,
                phone: anonymous ? null : data.phone,
                description: data.description,
                priority: data.priority || 'Orta',
                source,
            });
        } catch (error: any) {
            // Bildirimin içeriği sunucu günlüğüne yazılmaz.
            this.logger.error('Etik bildirim kaydedilemedi', error?.code || error?.name);
            throw new InternalServerErrorException('Bildiriminiz kaydedilemedi. Daha sonra yeniden deneyin.');
        }

        await this.prisma.auditLog.create({
            data: { action: 'ETHICS_SUBMITTED', details: `Etik bildirim kaydedildi. Geliş yolu: ${source}.`, user: kaydeden, targetType: 'ETHICS', targetId: bildirim.id },
        });
        try {
            await this.emailService.notifyEthicsCommittee();
            if (!anonymous && data.email) await this.emailService.sendReceiptConfirmation(data.email, bildirim.trackingCode);
        } catch (hata) {
            this.logger.error('Etik bildirim e-postası gönderilemedi', hata);
        }
        return bildirim;
    }

    /**
     * Bütün bildirimleri görme yetkisi olmayan inceleyici yalnızca kendisine atanan bildirime erişir.
     * Bildirim üzerinde işlem yapabilmesi için çıkar çatışması olmadığını da beyan etmiş olmalıdır.
     */
    private async bildirimeErisim(id: string, user: any, islemMi = false): Promise<void> {
        const bildirim = await this.prisma.ethicsReport.findUnique({ where: { id }, select: { assigneeId: true, assigneeConflictDeclared: true } });
        if (!bildirim) throw new NotFoundException('Bildirim bulunamadı');
        const atanan = bildirim.assigneeId === user.id;
        if (!atanan && !yetkiliMi(user, 'ETHICS:VIEW_ALL')) {
            throw new ForbiddenException('Yalnızca size atanan etik bildirimlere erişebilirsiniz.');
        }
        if (islemMi && atanan && !bildirim.assigneeConflictDeclared) {
            throw new ForbiddenException('İşlem yapabilmek için önce bu bildirimle ilgili çıkar çatışmanız olmadığını beyan etmelisiniz.');
        }
    }

    async getReports(filters: any, user: any) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(filters);
        const where: any = yetkiliMi(user, 'ETHICS:VIEW_ALL') ? {} : { assigneeId: user.id };
        if (filters?.status) where.status = filters.status;
        if (filters?.priority) where.priority = filters.priority;
        Object.assign(where, aramaKosulu(filters?.search, ['recordNo', 'type']));

        const [reports, total] = await Promise.all([
            this.prisma.ethicsReport.findMany({
                where,
                skip,
                take,
                orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'desc' },
                include: {
                    reporter: { select: { id: true, displayName: true } },
                    assignee: { select: { id: true, displayName: true, title: true } },
                    _count: { select: { linkedAudits: true } },
                }
            }),
            this.prisma.ethicsReport.count({ where })
        ]);

        const items = reports.map(r => this.bildirimDisi(r));

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getReportStats() {
        const total = await this.prisma.ethicsReport.count();
        const open = await this.prisma.ethicsReport.count({ where: { status: 'Yeni' } });
        const investigating = await this.prisma.ethicsReport.count({ where: { status: 'İnceleniyor' } });
        const closed = await this.prisma.ethicsReport.count({ where: { status: 'Kapatıldı' } });

        // Category breakdown
        const byCategory = await this.prisma.ethicsReport.groupBy({
            by: ['type'],
            _count: { type: true }
        });

        // Outcome breakdown (Results of closed cases)
        const byOutcome = await this.prisma.ethicsReport.groupBy({
            by: ['investigationOutcome'],
            where: { status: 'Kapatıldı', investigationOutcome: { not: null } },
            _count: { investigationOutcome: true }
        });

        // Recent reports
        const recent = await this.prisma.ethicsReport.findMany({
            take: 5,
            orderBy: { created_at: 'desc' },
            include: { assignee: { select: { displayName: true } } }
        });

        return {
            totalReports: total,
            openReports: open,
            investigating: investigating,
            closedReports: closed,

            categoryBreakdown: byCategory.map(c => ({
                category: c.type,
                count: c._count.type
            })),

            outcomeBreakdown: byOutcome.map(o => ({
                outcome: o.investigationOutcome,
                count: o._count.investigationOutcome
            })),

            recentReports: recent.map(r => ({
                id: r.id,
                recordNo: r.recordNo,
                type: r.type,
                title: r.type,
                date: tarihYaz(r.created_at),
                status: r.status,
                priority: r.priority,
                source: r.source || 'Etik Hat',
                slaDeadline: r.slaDeadline,
                assignee: r.assignee?.displayName || 'Atanmadı'
            }))
        };
    }

    async updateStatus(id: string, status: string, user: any) {
        await this.bildirimeErisim(id, user, true);
        const userId = user.id;
        // Kapatma, gerekçe ve sonuç istediği için ayrı uçtan yapılır.
        const validStatuses = ['Yeni', 'İnceleniyor', 'Beklemede'];
        if (!validStatuses.includes(status)) {
            throw new BadRequestException(`Geçersiz durum değeri: ${status}`);
        }

        const report = await this.prisma.ethicsReport.findUnique({ where: { id } });
        if (!report) throw new NotFoundException('Bildirim bulunamadı');

        if (report.status === 'Kapatıldı') {
            throw new BadRequestException('Kapatılmış bildirimin durumu değiştirilemez.');
        }

        const updatedReport = await this.prisma.ethicsReport.update({
            where: { id },
            data: {
                status,
                updated_at: new Date()
            }
        });

        // Audit Log
        await this.prisma.auditLog.create({
            data: {
                action: 'STATUS_CHANGE',
                details: `Bildirim durumu güncellendi: ${status}`,
                user: userId,
                targetType: 'ETHICS',
                targetId: id
            }
        });

        return this.bildirimDisi(updatedReport);
    }

    async assignReport(id: string, assigneeId: string, conflictDeclared: boolean, userId: string) {
        // Atamayı yönetici yapar; çıkar çatışması beyanını atanan müfettiş kendisi verir.
        if (!(await this.prisma.user.count({ where: { AND: [etkinYetkili('ETHICS:INVESTIGATE'), { id: assigneeId || '' }] } }))) throw new BadRequestException('Seçilen kişi etik bildirim inceleyemez.');
        const mevcut = await this.prisma.ethicsReport.findUnique({ where: { id }, select: { closedAt: true } });
        if (!mevcut) throw new NotFoundException('Bildirim bulunamadı.');
        if (mevcut.closedAt) throw new BadRequestException('Kapanan bildirim atanamaz. Önce yeniden açın.');

        const report = await this.prisma.ethicsReport.update({
            where: { id },
            data: {
                assigneeId,
                assigneeConflictDeclared: false,
                status: 'İnceleniyor',
                assignedAt: new Date(),
                updated_at: new Date()
            },
            include: { assignee: { select: { id: true, displayName: true, title: true } } }
        });

        // Audit Log
        await this.prisma.auditLog.create({
            data: {
                action: 'ASSIGNMENT',
                details: `Bildirim müfettişe atandı: ${report.assignee?.displayName}. Çıkar çatışması beyanı bekleniyor.`,
                user: userId,
                targetType: 'ETHICS',
                targetId: id
            }
        });

        // K4: Atanan müfettişe in-app bildirim gönder
        try {
            await this.notificationService.create({
                userId: assigneeId,
                title: 'Etik bildirim size atandı',
                description: 'İncelemeye başlamadan önce çıkar çatışması beyanınızı verin.',
                type: 'warning',
                category: 'Etik',
                link: `/audit/ethics?id=${id}`
            });
        } catch (notifyError) {
            this.logger.error('Etik atama bildirimi gönderilemedi', notifyError as Error);
        }

        return this.bildirimDisi(report);
    }

    /** Atanan müfettiş, bildirimle ilgili çıkar çatışması olmadığını beyan eder. */
    async declareConflict(id: string, userId: string) {
        const report = await this.prisma.ethicsReport.findUnique({ where: { id } });
        if (!report) throw new NotFoundException('Bildirim bulunamadı');

        if (report.assigneeId !== userId) {
            throw new ForbiddenException('Bu beyanı yalnızca atanan müfettiş verebilir.');
        }

        if (report.assigneeConflictDeclared) {
            throw new BadRequestException('Bu beyan daha önce verilmiş.');
        }

        const updatedReport = await this.prisma.ethicsReport.update({
            where: { id },
            data: {
                assigneeConflictDeclared: true,
                updated_at: new Date()
            },
            include: { assignee: { select: { id: true, displayName: true, title: true } } }
        });

        // Audit Log
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
        await this.prisma.auditLog.create({
            data: {
                action: 'ETHICS_CONFLICT_DECLARED',
                details: `Müfettiş ${user?.displayName || userId} çıkar çatışması bulunmadığını beyan etti.`,
                user: userId,
                targetType: 'ETHICS',
                targetId: id
            }
        });

        return this.bildirimDisi(updatedReport);
    }

    async closeReport(id: string, data: {
        investigationOutcome: string;
        closingSummary: string;
        disciplinaryAction: boolean;
        disciplinaryActionDetails?: string;
        linkedFindingId?: string;
        linkedAuditIds?: string[];
    }, user: any) {
        await this.bildirimeErisim(id, user, true);
        const userId = user.id;
        const report = await this.prisma.ethicsReport.findUnique({ where: { id } });
        if (!report) throw new NotFoundException('Bildirim bulunamadı');

        if (report.status === 'Kapatıldı') {
            throw new BadRequestException('Bu bildirim zaten kapatılmış.');
        }

        const updateData: any = {
            status: 'Kapatıldı',
            investigationOutcome: data.investigationOutcome,
            closingSummary: sifrele(data.closingSummary),
            disciplinaryAction: data.disciplinaryAction,
            disciplinaryActionDetails: data.disciplinaryAction ? sifrele(data.disciplinaryActionDetails) : null,
            linkedFindingId: data.linkedFindingId || null,
            closedAt: new Date(),
            closedById: userId,
            updated_at: new Date()
        };

        // Handle M-N Relationship for audits
        if (data.linkedAuditIds && data.linkedAuditIds.length > 0) {
            updateData.linkedAudits = {
                connect: data.linkedAuditIds.map(auditId => ({ id: auditId }))
            };
        }

        const updatedReport = await this.prisma.ethicsReport.update({
            where: { id },
            data: updateData
        });

        // Audit Log
        await this.prisma.auditLog.create({
            data: {
                action: 'ETHICS_CLOSED',
                details: `Etik bildirim kapatıldı. Sonuç: ${data.investigationOutcome}, Disiplin: ${data.disciplinaryAction ? 'Evet' : 'Hayır'}`,
                user: userId,
                targetType: 'ETHICS',
                targetId: id
            }
        });

        // RECIPROCAL INTEGRATION: Update the linked finding to point back to this ethics report
        if (data.linkedFindingId) {
            await this.prisma.finding.update({
                where: { id: data.linkedFindingId },
                data: { linkedEthicsReportId: id }
            });
        }

        return this.bildirimDisi(updatedReport);
    }

    /** Kapatılan bildirim gerekçeyle yeniden açılır. Önceki sonuç ve kapatma özeti inceleme notu olarak saklanır. */
    async yenidenAc(id: string, gerekce: string, user: any) {
        await this.bildirimeErisim(id, user, true);
        const b = await this.prisma.ethicsReport.findUniqueOrThrow({ where: { id } });
        const { count } = await this.prisma.ethicsReport.updateMany({
            where: { id, status: 'Kapatıldı' },
            data: {
                status: b.assigneeId ? 'İnceleniyor' : 'Yeni', closedAt: null, closedById: null, investigationOutcome: null, closingSummary: null,
                disciplinaryAction: null, disciplinaryActionDetails: null,
            },
        });
        if (!count) throw new BadRequestException('Yalnızca kapatılmış bildirim yeniden açılabilir.');
        const onceki = [`Önceki sonuç: ${b.investigationOutcome ?? '-'}`, b.closingSummary && sifreCoz(b.closingSummary), b.disciplinaryAction && `Disiplin işlemi: ${sifreCoz(b.disciplinaryActionDetails) || 'Evet'}`];
        await this.addInvestigationNote(id, [`Bildirim yeniden açıldı. Gerekçe: ${gerekce}`, ...onceki].filter(Boolean).join('\n'), user.id);
        await this.auditLogService.createLog({ action: 'Etik bildirim yeniden açıldı', details: `Gerekçe: ${gerekce}`, targetType: 'ETHICS', targetId: id });
        if (b.assigneeId && b.assigneeId !== user.id) {
            await this.prisma.notification.create({
                data: { userId: b.assigneeId, title: 'Etik bildirim yeniden açıldı', description: `${b.recordNo ?? 'Size atanan bildirim'} yeniden incelemenizde.`, type: 'warning', category: 'Etik', module: 'audit', link: '/audit/ethics' },
            });
        }
        return { success: true };
    }

    async addMessage(reportId: string, content: string, sender?: any, isFromReporter = false) {
        const senderId: string | undefined = sender?.id;
        const report = await this.prisma.ethicsReport.findUnique({
            where: { id: reportId }
        });
        if (!report) throw new NotFoundException('Bildirim bulunamadı');

        if (report.status === 'Kapatıldı') {
            throw new BadRequestException('Kapatılmış bildirimlere yeni mesaj eklenemez.');
        }

        if (!isFromReporter) {
            // Admin/Staff message
            if (!report.assigneeId) {
                throw new BadRequestException('Bildirime henüz müfettiş atanmamış. Önce atama yapın.');
            }
            await this.bildirimeErisim(reportId, sender, true);
        }

        const message = await this.prisma.ethicsMessage.create({
            data: {
                reportId,
                content: sifrele(content)!,
                senderId,
                isFromReporter,
                created_at: new Date()
            }
        });

        // Mesajın metni ve takip kodu işlem kaydına yazılmaz; kaydı görebilen herkes etik yetkilisi değildir.
        const gonderen = senderId ? await this.prisma.user.findUnique({ where: { id: senderId }, select: { displayName: true, username: true } }) : null;
        const logDetail = isFromReporter ? 'Bildirim sahibi mesaj gönderdi.' : `${gonderen?.displayName || gonderen?.username || 'Müfettiş'} bildirim sahibine mesaj gönderdi.`;

        await this.prisma.auditLog.create({
            data: {
                action: 'MESSAGE_SENT',
                details: logDetail,
                user: senderId || 'SYSTEM_ANONYMOUS',
                targetType: 'ETHICS',
                targetId: reportId
            }
        });

        const eposta = isFromReporter ? null : sifreCoz(report.email);
        if (eposta && eposta !== SIFRE_COZULEMEDI) {
            try {
                await this.emailService.sendReplyEmail(eposta, 'Bildiriminiz hakkında', content, report.emailMessageId || undefined, report.recordNo || undefined);
            } catch (emailError) {
                this.logger.error('Bildirim sahibine e-posta gönderilemedi', emailError);
            }
        }

        const messageJson = JSON.parse(JSON.stringify(message));
        return {
            ...messageJson,
            content,
            createdAt: message.created_at || messageJson.created_at
        };
    }

    private async addInvestigationNote(reportId: string, content: string, userId: string) {
        const report = await this.prisma.ethicsReport.findUnique({
            where: { id: reportId }
        });

        if (!report) throw new NotFoundException('Bildirim bulunamadı');

        const note = await this.prisma.ethicsInvestigationNote.create({
            data: {
                reportId,
                authorId: userId,
                content: sifrele(content)!,
                created_at: new Date()
            },
            include: {
                author: { select: { displayName: true } }
            }
        });

        // Audit log
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
        await this.prisma.auditLog.create({
            data: {
                action: 'ETHICS_NOTE_ADDED',
                details: 'İnceleme notu eklendi.',
                user: user?.displayName || userId,
                targetType: 'ETHICS',
                targetId: reportId
            }
        });

        return { ...note, content };
    }

    async updateInternalNotes(id: string, notes: string, user: any) {
        await this.bildirimeErisim(id, user, true);
        if (!String(notes ?? '').trim()) throw new BadRequestException('Not boş olamaz.');
        return this.addInvestigationNote(id, String(notes).trim(), user.id);
    }

    async getReportWithHistory(id: string, user: any) {
        await this.bildirimeErisim(id, user);
        const userId = user.id;
        const report = await this.prisma.ethicsReport.findUnique({
            where: { id },
            include: {
                messages: {
                    orderBy: { created_at: 'asc' },
                    include: { sender: { select: { displayName: true } } }
                },
                evidences: true,
                assignee: { select: { displayName: true, title: true } },
                linkedAudits: { where: { isDeleted: false }, select: { id: true, auditCode: true, title: true } },
                investigationNotes: {
                    orderBy: { created_at: 'desc' },
                    include: { author: { select: { displayName: true } } }
                }
            }
        });

        if (!report) return null;

        // Audit Log for Viewing
        await this.prisma.auditLog.create({
            data: {
                action: 'ETHICS_VIEWED',
                details: 'Etik bildirim incelendi.',
                user: userId,
                targetType: 'ETHICS',
                targetId: id
            }
        });

        // Etik bildirimde kaydı kimin ne zaman açtığı da geçmişte görünür.
        const logs = await this.auditLogService.getHistory({ targetId: id, targetType: 'ETHICS' }, true);

        const linkedFinding = report.linkedFindingId
            ? await this.prisma.finding.findFirst({ where: { id: report.linkedFindingId, isDeleted: false }, select: { id: true, code: true, title: true } })
            : null;

        const bildirim = this.bildirimDisi(report);
        const BILDIRIM_SAHIBI = ['Bildirim sahibi', 'ANONYMOUS', 'SYSTEM_ANONYMOUS'];
        const enrichedLogs = logs.map(k => ({
            ...k,
            // Eski kayıtlarda kalan IP özeti, tarayıcı bilgisi, takip kodu ve mesaj parçası gösterilmez.
            details: (k.details || '').replace(/\.? ?(IP Hash|Uploader Hash):.*$/, '.').replace(/ ?\(?Takip Kodu:.*$/, '').replace(/(mesaj gönderildi|notu eklendi): ".*$/s, '$1.'),
            user: BILDIRIM_SAHIBI.includes(k.user) ? (!bildirim.anonymous && bildirim.name) || 'Bildirim sahibi' : k.user,
        }));

        return {
            ...bildirim,
            linkedFinding,
            messages: report.messages.map(m => ({ ...m, content: sifreCoz(m.content) })),
            investigationNotes: report.investigationNotes.map(n => ({ ...n, content: sifreCoz(n.content) })),
            evidences: report.evidences.map(e => ({ ...e, fileUrl: dosyaAdi(e.fileUrl) })),
            logs: enrichedLogs,
        };
    }

    /** Takip koduyla gelen isteklerde bildirimi bulur; yalnızca kimliğini döndürür. */
    async findIdByCode(trackingCode: string): Promise<string> {
        const report = await this.prisma.ethicsReport.findUnique({ where: { trackingCode: takipKoduOzeti(trackingCode) }, select: { id: true } });
        if (!report) throw new NotFoundException('Bu takip koduyla kayıtlı bir bildirim yok.');
        return report.id;
    }

    /**
     * Bildirim sahibinin takip koduyla gördüğü kayıt. Yalnızca burada sayılan alanlar döner;
     * inceleme notları, görevlendirilen müfettiş ve kurum içi mesajlar dışarı verilmez.
     */
    async queryReportByCode(trackingCode: string) {
        const report = await this.prisma.ethicsReport.findUnique({
            where: { trackingCode: takipKoduOzeti(trackingCode) },
            select: {
                id: true, type: true, anonymous: true, description: true, priority: true, status: true,
                name: true, email: true, phone: true, created_at: true, updated_at: true, closedAt: true,
                messages: { where: { isInternal: false }, orderBy: { created_at: 'asc' }, select: { id: true, content: true, senderId: true, created_at: true } },
                evidences: { where: { isInternal: false }, orderBy: { created_at: 'asc' }, select: { id: true, fileName: true, fileUrl: true, fileType: true, fileSize: true, created_at: true } },
            },
        });
        if (!report) throw new NotFoundException('Bu takip koduyla kayıtlı bir bildirim yok.');

        await this.prisma.auditLog.create({
            data: { action: 'ETHICS_QUERY', details: 'Bildirim takip koduyla görüntülendi.', user: 'ANONYMOUS', targetType: 'ETHICS', targetId: report.id },
        }).catch(hata => this.logger.error('Takip kodu sorgusu kayda geçirilemedi', hata));

        const { id, messages, evidences, created_at, updated_at, ...alanlar } = report;
        return {
            ...alanlar,
            name: this.maskText(sifreCoz(report.name)),
            email: this.maskEmail(sifreCoz(report.email)),
            phone: this.maskText(sifreCoz(report.phone)),
            description: sifreCoz(report.description),
            createdAt: created_at,
            updatedAt: updated_at,
            messages: messages.map(m => ({ id: m.id, content: sifreCoz(m.content), createdAt: m.created_at, isAdmin: !!m.senderId })),
            evidences: evidences.map(({ created_at: tarih, fileUrl, ...e }) => ({ ...e, fileUrl: dosyaAdi(fileUrl), createdAt: tarih })),
        };
    }

    async addEvidence(reportId: string, file: any) {
        // 0. Handle Filename Encoding (Multer headers are latin1 by default)
        const fileName = Buffer.from(file.originalname, 'latin1').toString('utf8');

        // 1. Create Evidence Record
        const evidence = await this.prisma.ethicsEvidence.create({
            data: {
                reportId,
                fileName,
                fileUrl: file.path, // In a real scenario, this would be a relative path or cloud URL
                fileType: file.mimetype,
                fileSize: file.size,
                created_at: new Date()
            }
        });

        // 2. Log Action
        await this.prisma.auditLog.create({
            data: {
                action: 'EVIDENCE_UPLOADED',
                details: 'Bildirime kanıt eklendi.',
                user: 'ANONYMOUS',
                targetType: 'ETHICS',
                targetId: reportId
            }
        });

        return evidence;
    }

    // ==========================================
    // EMAIL INTEGRATION METHODS
    // ==========================================

    /**
     * Handle incoming email event from IMAP service
     */
    @OnEvent('ethics.email.received')
    async handleEmailReceived(emailData: {
        messageId: string;
        from: string;
        fromName?: string;
        subject: string;
        textContent: string;
        htmlContent?: string;
        date: Date;
        attachments: Array<{ filename: string; contentType: string; size: number; content: Buffer }>;
    }) {
        this.logger.log('Etik hat adresine e-posta geldi.');

        try {
            const fs = require('fs');
            const path = require('path');

            // Save attachments and get paths
            const uploadDir = path.resolve(process.cwd(), 'private_uploads', 'ethics');
            if (!fs.existsSync(uploadDir)) {
                fs.mkdirSync(uploadDir, { recursive: true });
            }

            const savedAttachments = emailData.attachments?.map((att, idx) => {
                const safeAttName = path.basename(att.filename || `attachment_${idx}.bin`).replace(/[\\/:*?"<>|]/g, '_');
                const uniqueFilename = `${Date.now()}_${idx}_${safeAttName}`;
                const filePath = path.resolve(uploadDir, uniqueFilename);
                if (!filePath.startsWith(uploadDir + path.sep)) {
                    throw new BadRequestException('Geçersiz ek dosya yolu.');
                }
                try {
                    fs.writeFileSync(filePath, att.content);
                } catch (writeErr) {
                    this.logger.error(`Failed to save email attachment ${safeAttName}:`, writeErr);
                }
                return {
                    filename: safeAttName,
                    path: filePath,
                    contentType: att.contentType,
                    size: att.size
                };
            }) || [];

            const report = await this.createReportFromEmail({
                from: emailData.from,
                fromName: emailData.fromName,
                subject: emailData.subject,
                textContent: emailData.textContent,
                htmlContent: emailData.htmlContent,
                messageId: emailData.messageId,
                attachments: savedAttachments
            });

            // Send confirmation email to reporter
            await this.emailService.sendReceiptConfirmation(emailData.from, report.trackingCode);

            // Notify ethics committee
            await this.emailService.notifyEthicsCommittee();

            this.logger.log('E-postadan etik bildirim oluşturuldu.');
        } catch (error) {
            this.logger.error('Failed to process incoming email:', error);
        }
    }

    /**
     * Create ethics report from incoming email
     */
    async createReportFromEmail(emailData: {
        from: string;
        fromName?: string;
        subject: string;
        textContent: string;
        htmlContent?: string;
        messageId: string;
        attachments?: Array<{ filename: string; path: string; contentType: string; size: number }>;
    }) {
        try {
            const report = await this.bildirimYaz({
                type: this.detectReportType(emailData.subject, emailData.textContent),
                anonymous: false,
                name: emailData.fromName || emailData.from.split('@')[0],
                email: emailData.from,
                description: emailData.textContent || emailData.subject,
                priority: 'Orta',
                source: 'E-posta',
                emailMessageId: emailData.messageId,
            });

            // Create evidences from attachments
            if (emailData.attachments && emailData.attachments.length > 0) {
                for (const attachment of emailData.attachments) {
                    await this.prisma.ethicsEvidence.create({
                        data: {
                            reportId: report.id,
                            fileName: attachment.filename,
                            fileUrl: attachment.path,
                            fileType: attachment.contentType,
                            fileSize: attachment.size,
                            created_at: new Date()
                        }
                    });
                }
            }

            // Audit Log
            await this.prisma.auditLog.create({
                data: {
                    action: 'ETHICS_EMAIL_RECEIVED',
                    details: 'E-posta ile etik bildirim alındı.',
                    user: 'SYSTEM_EMAIL',
                    targetType: 'ETHICS',
                    targetId: report.id
                }
            });

            return report;
        } catch (error) {
            this.logger.error('Failed to create ethics report from email', error);
            throw error;
        }
    }

    /**
     * Detect report type from email subject/content
     */
    private detectReportType(subject: string, content: string): string {
        const text = `${subject} ${content}`.toLowerCase();

        if (text.includes('rüşvet') || text.includes('yolsuzluk')) return 'Yolsuzluk';
        if (text.includes('taciz') || text.includes('mobbing')) return 'Taciz';
        if (text.includes('hırsızlık') || text.includes('zimmet')) return 'Hırsızlık/Zimmet';
        if (text.includes('çıkar çatışması')) return 'Çıkar Çatışması';
        if (text.includes('bilgi güvenliği') || text.includes('veri ihlali')) return 'Bilgi Güvenliği';
        if (text.includes('ayrımcılık')) return 'Ayrımcılık';

        return 'Genel Şikayet';
    }

    /**
     * Check SLA Deadlines and Warn Assignees
     */
    @ZamanlanmisGorev(CronExpression.EVERY_DAY_AT_9AM, 'Etik bildirim süre takibi')
    async checkSlaWarnings() {
        const warningThreshold = new Date();
        warningThreshold.setDate(warningThreshold.getDate() + 3); // 3 days from now

        const reports = await this.prisma.ethicsReport.findMany({
            where: {
                status: { not: 'Kapatıldı' },
                slaDeadline: { lte: warningThreshold }
            },
            include: { assignee: true }
        });

        for (const report of reports) {
            const daysLeft = Math.ceil((report.slaDeadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

            // Log Warning
            this.logger.warn(`Etik bildirim süresi doluyor (${report.id}): ${daysLeft} gün`);

            // Send Email to Assignee
            if (report.assignee?.email) {
                await this.emailService.sendGeneralEmail(
                    report.assignee.email,
                    'Etik bildirimin süresi doluyor',
                    daysLeft >= 0
                        ? `Size atanan bir etik bildirimin sonuçlandırılması için ${daysLeft} gün kaldı. Bildirimi sistem üzerinden görebilirsiniz.`
                        : `Size atanan bir etik bildirimin süresi ${-daysLeft} gün önce doldu. Bildirimi sistem üzerinden görebilirsiniz.`,
                );
            }
        }
    }
}

