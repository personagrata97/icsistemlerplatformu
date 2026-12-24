import { Injectable, Logger } from '@nestjs/common';
import { ZamanlanmisGorev } from '../common/request-context';
import { PrismaService } from '../common/prisma.service';
import { EmailService } from '../email/email.service';
import { getActiveGovernanceConfig } from '../common/governance-config.types';

import { BULGU, TERMIN_IZLENEN } from './finding-workflow';
import { FindingWorkflowService } from './finding-workflow.service';

@Injectable()
export class CronService {
    private readonly logger = new Logger(CronService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly emailService: EmailService,
        private readonly findingWorkflow: FindingWorkflowService,
    ) { }

    @ZamanlanmisGorev('0 9 * * *', 'Bulgu takibi') // Her gün sabah 09:00'da çalışır
    async handleCron() {
        this.logger.log('Follow-up CronJob başliyor: Vadesi yaklaşan ve geciken bulgular kontrol ediliyor...');

        try {
            await this.checkApproachingDeadlines();
            await this.checkOverdueDeadlines();
            await this.checkQualityAssessments();
            await this.checkQualityActions();
        } catch (error) {
            this.logger.error('CronJob Sirasinda Hata:', error);
        }
    }

    private async checkApproachingDeadlines() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Vadesine 1 veya 3 gün kalanları bul (Takip Ediliyor statüsündeki bulgular)
        const targetDays = [1, 3];

        for (const daysLeft of targetDays) {
            const targetDate = new Date(today);
            targetDate.setDate(today.getDate() + daysLeft);
            const targetDateString = targetDate.toISOString().split('T')[0];

            const findings = await this.prisma.finding.findMany({
                where: {
                    status: 'Takip Ediliyor',
                    dueDate: {
                        gte: new Date(`${targetDateString}T00:00:00.000Z`),
                        lte: new Date(`${targetDateString}T23:59:59.999Z`)
                    },
                    isDeleted: false
                },
                include: {
                    audit: true
                }
            });

            for (const finding of findings) {
                // Determine recipient email
                let toEmail = null;
                if (finding.assignedUserId) {
                    const user = await this.prisma.user.findUnique({ where: { id: finding.assignedUserId } });
                    // Provide a default Emlak Katilim email structure if User model lacks email field but has username/displayName
                    toEmail = user?.email || null;
                }

                if (!toEmail && finding.audit?.supervisor) {
                    toEmail = 'teftiskurulumudurlugu@emlakkatilimtfs.com.tr'; // Fallback
                }

                if (toEmail) {
                    await this.emailService.sendAuditReminderEmail(
                        toEmail,
                        finding.code || `BUL-${finding.id}`,
                        finding.title,
                        finding.dueDate ? finding.dueDate.toISOString().split('T')[0] : targetDateString,
                        'approaching',
                        daysLeft
                    );
                } else {
                    this.logger.warn(`Bulgu ${finding.code} için mail atilamadi, atanan kullanici e-postasi eksik.`);
                }
            }
        }
    }

    private async checkOverdueDeadlines() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayString = today.toISOString().split('T')[0];

        // Termin tarihi geçen bulgular "Tarihi Geçmiş" durumuna alınır.
        const gecikenler = await this.prisma.finding.findMany({
            where: { status: { in: TERMIN_IZLENEN }, isDeleted: false, dueDate: { lt: today } }
        });
        for (const f of gecikenler) {
            const gecikmeGunu = Math.floor((today.getTime() - f.dueDate!.getTime()) / 86400000);
            await this.findingWorkflow.kendiliginden(
                f.id, TERMIN_IZLENEN, BULGU.TARIHI_GECMIS,
                `Termin tarihi (${f.dueDate!.toLocaleDateString('tr-TR')}) geçtiği için bulgu "${BULGU.TARIHI_GECMIS}" durumuna alındı.`,
                { escalationLevel: gecikmeGunu >= 30 ? 2 : 1 },
            );
        }
        // ----------------------------------------------------------------------------

        // Yönetişim Motorunda tanımlı vade aşımı hatırlatma günlerini kullan
        const configuredReminderDays = getActiveGovernanceConfig().findingPolicy?.overdueReminderDays;
        const targetDays = Array.isArray(configuredReminderDays) && configuredReminderDays.length > 0
            ? configuredReminderDays
            : [1, 3, 7];

        for (const daysOverdue of targetDays) {
            const targetDate = new Date(today);
            targetDate.setDate(today.getDate() - daysOverdue);
            const targetDateString = targetDate.toISOString().split('T')[0];

            const findings = await this.prisma.finding.findMany({
                where: {
                    status: {
                        in: [BULGU.TAKIPTE, BULGU.DOGRULAMADA, BULGU.TARIHI_GECMIS]
                    },
                    dueDate: {
                        gte: new Date(`${targetDateString}T00:00:00.000Z`),
                        lte: new Date(`${targetDateString}T23:59:59.999Z`)
                    },
                    isDeleted: false
                },
                include: {
                    audit: true
                }
            });

            for (const finding of findings) {
                // Determine recipient email
                let toEmail = null;
                if (finding.assignedUserId) {
                    const user = await this.prisma.user.findUnique({ where: { id: finding.assignedUserId } });
                    toEmail = user?.email || null;
                }

                if (!toEmail) {
                    toEmail = 'teftiskurulumudurlugu@emlakkatilimtfs.com.tr'; // Fallback
                }

                if (toEmail) {
                    await this.emailService.sendAuditReminderEmail(
                        toEmail,
                        finding.code || `BUL-${finding.id}`,
                        finding.title,
                        finding.dueDate ? finding.dueDate.toISOString().split('T')[0] : targetDateString,
                        'overdue',
                        daysOverdue
                    );
                }
            }
        }
    }

    private async checkQualityAssessments() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const targetDays = [30, 15, 7];

        for (const daysLeft of targetDays) {
            const targetDate = new Date(today);
            targetDate.setDate(today.getDate() + daysLeft);
            const targetDateNext = new Date(targetDate);
            targetDateNext.setDate(targetDate.getDate() + 1);

            const assessments = await this.prisma.qualityAssessment.findMany({
                where: {
                    nextDueDate: {
                        gte: targetDate,
                        lt: targetDateNext
                    }
                }
            });

            for (const assessment of assessments) {
                await this.emailService.sendQualityReminderEmail(
                    'teftiskurulumudurlugu@emlakkatilimtfs.com.tr',
                    assessment.type,
                    assessment.nextDueDate?.toLocaleDateString('tr-TR') || 'Belirtilmedi',
                    daysLeft
                );
                this.logger.log(`[KALİTE CRON] Değerlendirme hatırlatması gönderildi: ${assessment.type} (${daysLeft} gün kala)`);
            }
        }
    }

    private async checkQualityActions() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const targetDays = [5, 2, 1];

        for (const daysLeft of targetDays) {
            const targetDate = new Date(today);
            targetDate.setDate(today.getDate() + daysLeft);
            const targetDateNext = new Date(targetDate);
            targetDateNext.setDate(targetDate.getDate() + 1);

            const actions = await this.prisma.qualityAction.findMany({
                where: {
                    status: 'Açık',
                    dueDate: {
                        gte: targetDate,
                        lt: targetDateNext
                    }
                }
            });

            for (const action of actions) {
                await this.emailService.sendGeneralEmail(
                    'teftiskurulumudurlugu@emlakkatilimtfs.com.tr',
                    `[KALİTE AKSİYON] Vade Hatırlatması: ${action.title}`,
                    `Kalite güvence programındaki "${action.title}" aksiyonunun vadesine ${daysLeft} gün kaldı.\n\nVade: ${action.dueDate.toLocaleDateString('tr-TR')}`
                );
                this.logger.log(`[KALİTE CRON] Aksiyon hatırlatması gönderildi: ${action.title} (${daysLeft} gün kala)`);
            }
        }
    }
}
