import { Injectable, Logger } from '@nestjs/common';
import { ZamanlanmisGorev } from '../common/request-context';
import { CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';

@Injectable()
export class ControlCronService {
  private readonly logger = new Logger(ControlCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  @ZamanlanmisGorev(CronExpression.EVERY_DAY_AT_MIDNIGHT, 'Kontrol eksikliği termin takibi')
  async checkDeficiencyDeadlines() {
    this.logger.log('Checking control deficiency deadlines...');
    const now = new Date();
    
    const ACTIVE_WORKFLOW_STATUSES = [
      'Açık',
      'Gecikmiş',
      'Mutabakata Gönderildi',
      'Uzlaşıldı',
      'Uyuşmazlık',
      'Üst Yönetim Değerlendirmesinde',
      'Tebliğ Edildi',
      'Aksiyonda',
    ];

    const todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);

    // 7 gün yaklaşanlar
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    const approachingDeficiencies = await this.prisma.controlDeficiency.findMany({
      where: {
        status: { in: ACTIVE_WORKFLOW_STATUSES },
        isDeleted: false,
        dueDate: {
            gte: todayMidnight,
            lte: new Date(sevenDaysLater.setHours(23, 59, 59, 999))
        }
      }
    });

    for (const def of approachingDeficiencies) {
      if (def.responsibleUnit) {
        await this.notificationService.notifyByDepartment(def.responsibleUnit, {
          title: 'Aksiyon Termini Yaklaştı',
          description: `${def.code || def.id} numaralı eksiklik aksiyon termini 7 günden az kaldı.`,
          type: 'warning',
          module: 'control',
          link: `/control/deficiencies?id=${def.id}`
        });
      }
    }

    // Geçenler
    const pastDeficiencies = await this.prisma.controlDeficiency.findMany({
        where: {
          status: { in: ACTIVE_WORKFLOW_STATUSES },
          isDeleted: false,
          dueDate: {
              lt: todayMidnight
          }
        }
    });

    const toMarkOverdueIds = pastDeficiencies
      .filter((def) => def.status !== 'Gecikmiş')
      .map((def) => def.id);

    if (toMarkOverdueIds.length > 0 && typeof this.prisma.controlDeficiency.updateMany === 'function') {
      await this.prisma.controlDeficiency.updateMany({
        where: { id: { in: toMarkOverdueIds } },
        data: { status: 'Gecikmiş' },
      });
      if (typeof (this.prisma as any).auditLog?.create === 'function') {
        await (this.prisma as any).auditLog.create({
          data: {
            user: 'SYSTEM',
            action: 'KONTROL_EKSIKLIGI_OTOMATIK_GECIKMIS',
            details: `Termini geçen ${toMarkOverdueIds.length} kontrol eksikliği otomatik olarak Gecikmiş durumuna alındı.`,
            targetType: 'ControlDeficiency',
            targetId: 'BATCH',
          },
        }).catch(() => {});
      }
    }

    for (const def of pastDeficiencies) {
        // Sorumluya ve yöneticiye
        if (def.responsibleUnit) {
          await this.notificationService.notifyByDepartment(def.responsibleUnit, {
              title: 'Aksiyon Termini Geçti',
              description: `${def.code || def.id} numaralı eksiklik aksiyon termini geçmiştir! Lütfen acil aksiyon alın.`,
              type: 'error',
              module: 'control',
              link: `/control/deficiencies?id=${def.id}`
          });
        }

        await this.notificationService.notifyByPermission('CONTROL:DEFICIENCY_DECIDE', {
            title: 'Gecikmiş Eksiklik',
            description: `${def.responsibleUnit || 'Birim'} birimine ait ${def.code || def.id} numaralı eksikliğin termini geçmiştir.`,
            type: 'error',
            module: 'control',
            link: `/control/deficiencies?id=${def.id}`
        });
    }

    this.logger.log(`Notified ${approachingDeficiencies.length} approaching, ${pastDeficiencies.length} past deadlines.`);
  }
}
