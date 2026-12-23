import { Injectable, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

@Injectable()
export class CommunicationService {
    private readonly logger = new Logger(CommunicationService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
    ) {}

    // ===========================
    // COMMUNICATIONS (Mektuplar vs)
    // ===========================
    async getCommunications(auditId: string, params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { auditId };
        const [items, total] = await Promise.all([
            this.prisma.auditCommunication.findMany({
                where,
                skip,
                take,
                include: {
                    sentBy: { select: { id: true, displayName: true, title: true } }
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'desc' }
            }),
            this.prisma.auditCommunication.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getCommunicationById(id: string) {
        return this.prisma.auditCommunication.findUnique({
            where: { id },
            include: {
                sentBy: { select: { id: true, displayName: true, title: true } },
                audit: { select: { id: true, title: true, auditCode: true } }
            }
        });
    }

    async createCommunication(auditId: string, userId: string, data: any) {
        const result = await this.prisma.auditCommunication.create({
            data: {
                auditId,
                type: data.type,
                subject: data.subject,
                content: data.content,
                status: data.status || 'Taslak',
                sentById: data.status === 'Gönderildi' ? userId : null,
                sentAt: data.status === 'Gönderildi' ? new Date() : null,
            },
        });

        await this.auditLogService.createLog({
            user: userId || 'SYSTEM',
            action: 'Resmi Yazışma Oluşturuldu',
            details: `Denetim ${auditId} için ${data.type || 'Resmi Yazı'} oluşturuldu: "${data.subject}"`,
            targetType: 'Audit',
            targetId: auditId,
        });

        return result;
    }

    async updateCommunication(id: string, userId: string, data: any) {
        const existing = await this.prisma.auditCommunication.findUnique({
            where: { id },
            include: { audit: { select: { status: true } } }
        });
        if (!existing) throw new NotFoundException('Yazışma kaydı bulunamadı.');
        if (['Tamamlandı', 'Raporlandı', 'İptal', 'İptal Edildi'].includes(existing.audit?.status || '')) {
            throw new ForbiddenException('Mühürlenmiş veya tamamlanmış denetimdeki resmi yazışmalar değiştirilemez.');
        }
        if (existing.status === 'Gönderildi') {
            throw new ForbiddenException('Gönderilmiş resmi yazışma üzerinde değişiklik yapılamaz.');
        }

        const result = await this.prisma.auditCommunication.update({
            where: { id },
            data: {
                subject: data.subject,
                content: data.content,
                status: data.status,
                sentById: data.status === 'Gönderildi' ? userId : undefined,
                sentAt: data.status === 'Gönderildi' ? new Date() : undefined,
            }
        });

        await this.auditLogService.createLog({
            user: userId || 'SYSTEM',
            action: 'Resmi Yazışma Güncellendi',
            details: `Yazışma ${id} güncellendi — Durum: ${data.status}`,
            targetType: 'Audit',
            targetId: result.auditId,
        });

        return result;
    }

    async deleteCommunication(id: string) {
        const comm = await this.prisma.auditCommunication.findUnique({
            where: { id },
            include: { audit: { select: { status: true } } }
        });
        if (!comm) throw new NotFoundException('Yazışma kaydı bulunamadı.');
        if (['Tamamlandı', 'Raporlandı', 'İptal', 'İptal Edildi'].includes(comm.audit?.status || '')) {
            throw new ForbiddenException('Mühürlenmiş veya tamamlanmış denetimdeki resmi yazışmalar silinemez.');
        }
        if (comm.status === 'Gönderildi') {
            throw new ForbiddenException('Gönderilmiş resmi yazışma denetim izi bütünlüğü gereği silinemez.');
        }
        const result = await this.prisma.auditCommunication.delete({
            where: { id }
        });

        if (comm) {
            await this.auditLogService.createLog({
                user: 'SYSTEM',
                action: 'Resmi Yazışma Silindi',
                details: `Yazışma ${id} (${comm.subject}) silindi`,
                targetType: 'Audit',
                targetId: comm.auditId,
            });
        }

        return result;
    }

    // ===========================
    // MEETINGS (Açılış/Kapanış)
    // ===========================
    async getMeetings(auditId: string, params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { auditId };
        const [items, total] = await Promise.all([
            this.prisma.auditMeeting.findMany({
                where,
                skip,
                take,
                orderBy: sortBy ? { [sortBy]: sortDir } : { meetingDate: 'asc' }
            }),
            this.prisma.auditMeeting.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async createMeeting(auditId: string, data: any) {
        const result = await this.prisma.auditMeeting.create({
            data: {
                auditId,
                type: data.type,
                title: data.title,
                meetingDate: data.meetingDate ? new Date(data.meetingDate) : null,
                location: data.location,
                agenda: data.agenda,
                minutes: data.minutes,
                attendees: data.attendees,
                status: data.status || 'Planlandı'
            }
        });

        await this.auditLogService.createLog({
            user: 'SYSTEM',
            action: 'Toplantı Kaydı Oluşturuldu',
            details: `Denetim ${auditId} için ${data.type || 'Toplantı'} kaydı eklendi: "${data.title}"`,
            targetType: 'Audit',
            targetId: auditId,
        });

        return result;
    }

    async updateMeeting(id: string, data: any) {
        const result = await this.prisma.auditMeeting.update({
            where: { id },
            data: {
                type: data.type,
                title: data.title,
                meetingDate: data.meetingDate ? new Date(data.meetingDate) : null,
                location: data.location,
                agenda: data.agenda,
                minutes: data.minutes,
                attendees: data.attendees,
                status: data.status,
            }
        });

        await this.auditLogService.createLog({
            user: 'SYSTEM',
            action: 'Toplantı Kaydı Güncellendi',
            details: `Toplantı ${id} tutanağı/durumu güncellendi`,
            targetType: 'Audit',
            targetId: result.auditId,
        });

        return result;
    }

    async deleteMeeting(id: string) {
        const meeting = await this.prisma.auditMeeting.findUnique({ where: { id } });
        const result = await this.prisma.auditMeeting.delete({
            where: { id }
        });

        if (meeting) {
            await this.auditLogService.createLog({
                user: 'SYSTEM',
                action: 'Toplantı Kaydı Silindi',
                details: `Toplantı ${id} (${meeting.title}) silindi`,
                targetType: 'Audit',
                targetId: meeting.auditId,
            });
        }

        return result;
    }
}
