import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';
import { AuditLogService } from '../audit/audit-log.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

@Injectable()
export class AlertService {
    constructor(
        private prisma: PrismaService,
        private notificationService: NotificationService,
        private auditLogService: AuditLogService
    ) { }

    /**
     * Risk limitlerini kontrol et ve uyarı oluştur
     */
    async checkLimitsAndCreateAlerts(kpiCode: string, value: number, scenarioCode: string, riskLevel: string) {
        const limitler = await this.prisma.riskLimit.findMany({
            where: { kpi_kodu: kpiCode },
        });

        for (const limit of limitler) {
            const esikDeger = Number(limit.esik_deger);
            let limitAsimi = false;

            switch (limit.karsilastirma) {
                case 'GT':
                    limitAsimi = value > esikDeger;
                    break;
                case 'LT':
                    limitAsimi = value < esikDeger;
                    break;
                case 'EQ':
                    limitAsimi = Math.abs(value - esikDeger) < 0.0001;
                    break;
            }

            if (limitAsimi) {
                const yeniUyari = await this.prisma.uyari.create({
                    data: {
                        kpi_kodu: kpiCode,
                        senaryo_kodu: scenarioCode,
                        esik_deger: esikDeger,
                        gerceklesen_deger: value,
                        risk_seviyesi: limit.seviye,
                        durum: 'OPEN',
                        mesaj: `${kpiCode} limiti aşıldı: ${value.toFixed(4)} (Eşik: ${esikDeger})`,
                    },
                });

                await this.notificationService.notifyByPermission('RISK:ALERT_CLOSE', {
                    title: 'Risk Limiti Aşıldı',
                    description: `${kpiCode} göstergesinde limit aşımı tespit edildi. Gerçekleşen: ${value.toFixed(4)}, Sınır: ${esikDeger}`,
                    type: 'warning',
                    module: 'risk',
                    link: `/risk/alerts`
                });

                // IIA 2024 Üçlü Savunma Hattı İlkesi: 2. Hat (Risk Yönetimi) doğrudan 3. Hat (Teftiş Kurulu)
                // Audit/Finding tablolarına kayıt yazmaz; yalnızca kritik ihlallerde salt-okunur Birleşik Güvence bildirimi iletir.
                if (scenarioCode === 'BAZ' && (limit.seviye === 'KRITIK' || limit.seviye === 'YUKSEK' || limit.seviye === 'RED')) {
                    await this.notificationService.notifyByPermission('AUDIT:PLAN_APPROVE', {
                        title: 'Kritik Risk Limiti Aşımı (Birleşik Güvence Sinyali)',
                        description: `${kpiCode} göstergesinde ${limit.seviye} düzeyinde limit ihlali oluştu (Değer: ${value.toFixed(2)}, Eşik: ${esikDeger}). Risk-bazlı denetim değerlendirmesi için inceleyebilirsiniz.`,
                        type: 'warning',
                        module: 'risk',
                        link: `/risk/alerts`
                    }).catch(() => {});
                }
            }
        }
    }

    /**
     * Açık uyarıları listele
     */
    async getOpenAlerts(query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where = { durum: 'OPEN' };
        const total = await this.prisma.uyari.count({ where });
        const uyarilar = await this.prisma.uyari.findMany({
            where,
            include: {
                kpi: true,
                senaryo: true,
            },
            orderBy: query?.sortBy ? { [query.sortBy]: query.sortDir || 'desc' } : { tarih: 'desc' },
            skip,
            take,
        });

        return buildPaginatedResponse(uyarilar, total, page, pageSize);
    }

    /**
     * Tüm uyarıları listele (filtreleme ile)
     */
    async getAllAlerts(filters?: { durum?: string; risk_seviyesi?: string; birimId?: string }, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = {};

        if (filters?.durum) where.durum = filters.durum;
        if (filters?.risk_seviyesi) where.risk_seviyesi = filters.risk_seviyesi;
        if (filters?.birimId) where.birimId = filters.birimId;

        const total = await this.prisma.uyari.count({ where });
        const items = await this.prisma.uyari.findMany({
            where,
            include: {
                kpi: true,
                senaryo: true,
            },
            orderBy: query?.sortBy ? { [query.sortBy]: query.sortDir || 'desc' } : { tarih: 'desc' },
            skip,
            take,
        });

        // Fetch actions for each alert
        const alertIds = items.map(i => i.uyari_id);
        const actions = await this.prisma.riskAction.findMany({
            where: { alertId: { in: alertIds } },
            include: { evidences: true }
        });

        const actionsMap = new Map();
        actions.forEach(a => {
            if (!actionsMap.has(a.alertId)) actionsMap.set(a.alertId, []);
            actionsMap.get(a.alertId).push(a);
        });

        const itemsWithActions = items.map(item => ({
            ...item,
            actions: actionsMap.get(item.uyari_id) || []
        }));

        return buildPaginatedResponse(itemsWithActions, total, page, pageSize);
    }

    /**
     * Uyarıyı sorumlu birime ata
     */
    async assignAlert(alertId: string, birimId: string, atananId?: string, userId?: string) {
        const alert = await this.prisma.uyari.update({
            where: { uyari_id: alertId },
            data: {
                birimId,
                atananId,
                durum: 'ASSIGNED'
            }
        });

        await this.auditLogService.createLog({
            user: userId || 'SYSTEM',
            action: 'RISK_ALERT_ASSIGNED',
            details: `Risk uyarısı (${alertId}) ${birimId} birimine atandı.`,
            targetType: 'RiskAlert',
            targetId: alertId
        });

        await this.notificationService.notifyByPermission('RISK:EDIT', {
            title: 'Risk Uyarısı Atandı',
            description: `Risk uyarısı ${birimId} birimine atandı.`,
            type: 'info',
            module: 'risk',
            link: '/risk/alerts'
        });

        return alert;
    }

    private assertAlertOpen(alert: any) {
        if (!alert) throw new NotFoundException('Risk uyarısı bulunamadı.');
        if (alert.durum === 'CLOSED' || alert.durum === 'Kapalı') {
            throw new BadRequestException('Kapatılmış (mühürlü) risk uyarısı üzerinde değişiklik yapılamaz.');
        }
    }

    private assertAlertDepartment(alert: any, actorDepartment?: string) {
        if (!actorDepartment) return;
        const normActor = actorDepartment.trim().toLocaleLowerCase('tr-TR');
        const normUnit = String(alert?.birimId || '').trim().toLocaleLowerCase('tr-TR');
        if (!normUnit || normActor !== normUnit) {
            throw new ForbiddenException('Yalnızca kendi biriminize atanmış risk uyarıları üzerinde işlem yapabilirsiniz.');
        }
    }

    /**
     * Birim yanıtı gönderme
     */
    async submitUnitResponse(alertId: string, birimYaniti: string, yanitGerekcesi?: string, userId?: string, actorDepartment?: string) {
        const existing = await this.prisma.uyari.findUnique({ where: { uyari_id: alertId } });
        this.assertAlertOpen(existing);
        this.assertAlertDepartment(existing, actorDepartment);

        const alert = await this.prisma.uyari.update({
            where: { uyari_id: alertId },
            data: {
                birimYaniti,
                yanitGerekcesi,
                yanitTarihi: new Date(),
                durum: 'RESPONSE_SUBMITTED'
            }
        });

        await this.auditLogService.createLog({
            user: userId || 'SYSTEM',
            action: 'RISK_ALERT_UNIT_RESPONSE',
            details: `Risk uyarısına birim yanıtı verildi: ${birimYaniti}`,
            targetType: 'RiskAlert',
            targetId: alertId
        });

        return alert;
    }

    /**
     * Aksiyon oluştur
     */
    async createAction(alertId: string, aksiyonTanimi: string, sorumluId?: string, sorumluBirimId?: string, terminTarihi?: Date, userId?: string, actorDepartment?: string) {
        const existing = await this.prisma.uyari.findUnique({ where: { uyari_id: alertId } });
        this.assertAlertOpen(existing);
        this.assertAlertDepartment(existing, actorDepartment);

        const action = await this.prisma.riskAction.create({
            data: {
                alertId,
                aksiyonTanimi,
                sorumluId,
                sorumluBirimId: sorumluBirimId || existing?.birimId,
                terminTarihi,
                durum: 'Planlandı',
                olusturanId: userId
            }
        });

        await this.prisma.uyari.update({
            where: { uyari_id: alertId },
            data: { durum: 'IN_ACTION' }
        });

        await this.auditLogService.createLog({
            user: userId || 'SYSTEM',
            action: 'RISK_ACTION_CREATED',
            details: `Risk uyarısına aksiyon eklendi: ${aksiyonTanimi}`,
            targetType: 'RiskAction',
            targetId: action.id
        });

        return action;
    }

    /**
     * Aksiyonları getirme
     */
    async getActions(filters?: { alertId?: string; durum?: string; sorumluBirimId?: string }, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = {};

        if (filters?.alertId) where.alertId = filters.alertId;
        if (filters?.durum) where.durum = filters.durum;
        if (filters?.sorumluBirimId) where.sorumluBirimId = filters.sorumluBirimId;

        const total = await this.prisma.riskAction.count({ where });
        const items = await this.prisma.riskAction.findMany({
            where,
            include: { evidences: true },
            orderBy: { created_at: 'desc' },
            skip,
            take,
        });

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    /**
     * Aksiyon durumunu güncelleme
     */
    async updateActionStatus(actionId: string, durum: string, tamamlanmaTarihi?: Date, userId?: string, actorDepartment?: string) {
        const existing = await this.prisma.riskAction.findUnique({
            where: { id: actionId },
            include: { evidences: true }
        });
        if (!existing) throw new NotFoundException('Risk aksiyonu bulunamadı.');
        if (actorDepartment) {
            const normActor = actorDepartment.trim().toLocaleLowerCase('tr-TR');
            const normUnit = String(existing.sorumluBirimId || '').trim().toLocaleLowerCase('tr-TR');
            if (!normUnit || normActor !== normUnit) {
                throw new ForbiddenException('Yalnızca kendi biriminize ait aksiyonları güncelleyebilirsiniz.');
            }
        }
        if (durum === 'Tamamlandı') {
            const hasApprovedEvidence = (existing.evidences || []).some((e) => e.onayDurumu === 'ONAYLANDI');
            if (!hasApprovedEvidence) {
                throw new BadRequestException('Onaylanmış aksiyon kanıtı olmadan aksiyon "Tamamlandı" durumuna alınamaz.');
            }
        }

        const action = await this.prisma.riskAction.update({
            where: { id: actionId },
            data: {
                durum,
                tamamlanmaTarihi: durum === 'Tamamlandı' ? (tamamlanmaTarihi || new Date()) : null
            }
        });

        await this.auditLogService.createLog({
            user: userId || 'SYSTEM',
            action: 'RISK_ACTION_STATUS_UPDATED',
            details: `Risk aksiyon durumu güncellendi: ${durum}`,
            targetType: 'RiskAction',
            targetId: actionId
        });

        return action;
    }

    /**
     * Aksiyon kanıtı yükleme
     */
    async uploadActionEvidence(actionId: string, dosyaId: string, aciklama: string, userId: string, actorDepartment?: string) {
        const existingAction = await this.prisma.riskAction.findUnique({ where: { id: actionId } });
        if (!existingAction) throw new NotFoundException('Risk aksiyonu bulunamadı.');
        if (actorDepartment) {
            const normActor = actorDepartment.trim().toLocaleLowerCase('tr-TR');
            const normUnit = String(existingAction.sorumluBirimId || '').trim().toLocaleLowerCase('tr-TR');
            if (!normUnit || normActor !== normUnit) {
                throw new ForbiddenException('Yalnızca kendi biriminize ait aksiyonlara kanıt yükleyebilirsiniz.');
            }
        }

        const evidence = await this.prisma.riskActionEvidence.create({
            data: {
                actionId,
                dosyaId,
                aciklama,
                yukleyenId: userId,
                onayDurumu: 'BEKLEMEDE'
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'RISK_ACTION_EVIDENCE_UPLOADED',
            details: `Risk aksiyonuna kanıt yüklendi: ${dosyaId}`,
            targetType: 'RiskActionEvidence',
            targetId: evidence.id
        });

        return evidence;
    }

    /**
     * Aksiyon kanıtı onaylama / reddetme (Self-approval prohibition rule)
     */
    async approveActionEvidence(evidenceId: string, onayDurumu: 'ONAYLANDI' | 'REDDEDILDI', rejectionReason?: string, userId?: string) {
        if (!userId) throw new ForbiddenException('Onaylayıcı kullanıcı kimliği zorunludur.');
        const existing = await this.prisma.riskActionEvidence.findUnique({ where: { id: evidenceId } });
        if (!existing) throw new NotFoundException('Kanıt kaydı bulunamadı.');
        if (existing.onayDurumu !== 'BEKLEMEDE') {
            throw new BadRequestException(`Bu kanıt zaten "${existing.onayDurumu}" olarak değerlendirilmiştir.`);
        }
        if (existing.yukleyenId === userId) {
            throw new BadRequestException('4-Göz Prensibi (SoD): Kanıtı yükleyen kişi kendi kanıtını onaylayamaz veya reddedemez.');
        }

        const evidence = await this.prisma.riskActionEvidence.update({
            where: { id: evidenceId },
            data: {
                onayDurumu,
                onaylayanId: userId,
                onayTarihi: new Date(),
                rejectionReason: onayDurumu === 'REDDEDILDI' ? rejectionReason : null
            }
        });

        if (onayDurumu === 'ONAYLANDI') {
            const pendingOthers = await this.prisma.riskActionEvidence.count({
                where: { actionId: evidence.actionId, onayDurumu: 'BEKLEMEDE' }
            });
            if (pendingOthers === 0) {
                await this.prisma.riskAction.update({
                    where: { id: evidence.actionId },
                    data: { durum: 'Tamamlandı', tamamlanmaTarihi: new Date() }
                });
            }
        }

        await this.auditLogService.createLog({
            user: userId,
            action: 'RISK_ACTION_EVIDENCE_APPROVED',
            details: `Risk kanıtı kararı: ${onayDurumu}`,
            targetType: 'RiskActionEvidence',
            targetId: evidenceId
        });

        return evidence;
    }

    /**
     * Kanıtlı Uyarı Kapatma (Gerekçe zorunlu, aksiyonlar tamamlanmış ve kanıtlı olmalı)
     */
    async closeAlertWithEvidence(alertId: string, kapanisGerekcesi: string, userId?: string) {
        const existing = await this.prisma.uyari.findUnique({ where: { uyari_id: alertId } });
        this.assertAlertOpen(existing);

        if (!kapanisGerekcesi || !kapanisGerekcesi.trim()) {
            throw new BadRequestException('Uyarı kapatılırken gerekçe yazılması zorunludur.');
        }

        const actions = await this.prisma.riskAction.findMany({
            where: { alertId },
            include: { evidences: true }
        });

        if (actions.length === 0) {
            throw new BadRequestException('En az bir aksiyon planı ve onaylı kanıt olmadan uyarı kapatılamaz.');
        }

        const pendingActions = actions.filter(a => a.durum !== 'Tamamlandı');
        if (pendingActions.length > 0) {
            throw new BadRequestException('Tamamlanmamış aksiyonlar bulunmaktadır. Uyarı kapatılamaz.');
        }

        const alert = await this.prisma.uyari.update({
            where: { uyari_id: alertId },
            data: {
                durum: 'CLOSED',
                kapanisGerekcesi: kapanisGerekcesi.trim()
            }
        });

        await this.auditLogService.createLog({
            user: userId || 'SYSTEM',
            action: 'RISK_ALERT_CLOSED',
            details: `Risk uyarısı kapatıldı. Gerekçe: ${kapanisGerekcesi}`,
            targetType: 'RiskAlert',
            targetId: alertId
        });

        await this.notificationService.notifyByPermission('RISK:ALERT_CLOSE', {
            title: 'Risk Uyarısı Kapatıldı',
            description: `Risk uyarısı (${alertId}) başarıyla kapatıldı.`,
            type: 'info',
            module: 'risk',
            link: '/risk/alerts'
        });

        return alert;
    }

    /**
     * Güvenli kapatma metodu (kanıt/gerekçe kontrolü ve WORM loglama ile)
     */
    async closeAlert(uyariId: string, kapanisGerekcesi?: string, userId?: string) {
        return this.closeAlertWithEvidence(uyariId, kapanisGerekcesi || '', userId);
    }
}
