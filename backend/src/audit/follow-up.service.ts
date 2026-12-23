import { Injectable, Logger, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { BULGU, SONUCLANMIS } from './finding-workflow';
import { farkliKisiOlmali } from '../common/four-eyes.util';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { gorulebilirBulgu } from './audit-access.util';

const AKSIYON_BITTI = ['TAMAMLANDI', 'KAPATILDI'];
const AKSIYON_DURUMLARI = ['ACIK', 'DEVAM_EDIYOR', 'KANIT_BEKLENIYOR', ...AKSIYON_BITTI];

@Injectable()
export class FollowUpService {
    private readonly logger = new Logger(FollowUpService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private workflow: FindingWorkflowService,
    ) {}

    // ─── Aksiyon Listeleme ───────────────────────────────────────────────
    async getActionsByFinding(findingId: string, params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { findingId };
        const [items, total] = await Promise.all([
            this.prisma.findingAction.findMany({
                where,
                skip,
                take,
                include: {
                    sorumlu: { select: { id: true, displayName: true, title: true, department: true } },
                    olusturan: { select: { id: true, displayName: true } },
                    evidences: {
                        include: {
                            yukleyen: { select: { id: true, displayName: true } },
                            onaylayan: { select: { id: true, displayName: true } },
                        },
                        orderBy: { yuklemeTarihi: 'desc' },
                    },
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'desc' },
            }),
            this.prisma.findingAction.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    // Tüm aksiyonları listele (follow-up dashboard için)
    async getAllActions(filters?: PaginationParams & { durum?: string; sorumluId?: string; findingId?: string }, user?: any) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(filters);
        const where: any = {};
        if (filters?.durum) where.durum = filters.durum;
        if (filters?.sorumluId) where.sorumluId = filters.sorumluId;
        if (filters?.findingId) where.findingId = filters.findingId;

        // Birim kullanıcısı yalnızca kendi birimine tebliğ edilmiş bulguların aksiyonlarını görebilir
        if (user) where.finding = gorulebilirBulgu(user);

        const [items, total] = await Promise.all([
            this.prisma.findingAction.findMany({
                where,
                skip,
                take,
                include: {
                    finding: {
                        select: { id: true, code: true, title: true, risk: true, status: true, auditId: true, department: true },
                    },
                    sorumlu: { select: { id: true, displayName: true, title: true, department: true } },
                    olusturan: { select: { id: true, displayName: true } },
                    evidences: {
                        select: { id: true, onayDurumu: true, dosyaAdi: true, aciklama: true, dosyaYolu: true, yuklemeTarihi: true },
                    },
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { terminTarihi: 'asc' },
            }),
            this.prisma.findingAction.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    // ─── Aksiyon Oluşturma ──────────────────────────────────────────────
    async createAction(data: {
        findingId: string;
        aksiyonTanimi: string;
        sorumluId: string;
        terminTarihi: string;
        olusturanId: string;
        notlar?: string;
    }) {
        const finding = await this.prisma.finding.findUnique({ where: { id: data.findingId } });
        if (!finding || finding.isDeleted) throw new NotFoundException('Bulgu bulunamadı.');
        if (SONUCLANMIS.includes(finding.status)) throw new BadRequestException('Sonuçlanan bulguya aksiyon eklenemez.');

        const action = await this.prisma.findingAction.create({
            data: {
                findingId: data.findingId,
                aksiyonTanimi: data.aksiyonTanimi,
                sorumluId: data.sorumluId,
                terminTarihi: new Date(data.terminTarihi),
                olusturanId: data.olusturanId,
                notlar: data.notlar,
                durum: 'ACIK',
            },
            include: {
                sorumlu: { select: { id: true, displayName: true } },
            },
        });

        // AuditFollowUp tablosunu da senkronize tut
        await this.prisma.auditFollowUp.create({
            data: {
                id: action.id,
                findingId: data.findingId,
                action: data.aksiyonTanimi,
                deadline: new Date(data.terminTarihi).toISOString(),
                priority: finding.risk || 'Orta',
                assignee: action.sorumlu?.displayName || data.sorumluId,
                status: 'Açık',
                notes: data.notlar || null,
            }
        }).catch(() => null);

        // Denetim izi
        await this.auditLogService.createLog({
            user: data.olusturanId,
            action: 'Aksiyon Planı Oluşturuldu',
            details: `Bulgu ${finding.code || finding.id} için aksiyon planı tanımlandı: "${data.aksiyonTanimi}" — Sorumlu: ${action.sorumlu.displayName} — Termin: ${data.terminTarihi}`,
            targetType: 'Finding',
            targetId: data.findingId,
        });

        return action;
    }

    // ─── Aksiyon Durum Güncelleme ───────────────────────────────────────
    async updateActionStatus(actionId: string, durum: string, userId: string) {
        const action = await this.prisma.findingAction.findUnique({ where: { id: actionId } });
        if (!action) throw new NotFoundException('Aksiyon bulunamadı.');
        if (!AKSIYON_DURUMLARI.includes(durum)) throw new BadRequestException('Geçersiz aksiyon durumu.');
        const bitti = AKSIYON_BITTI.includes(durum);
        if (bitti) farkliKisiOlmali([action.sorumluId], userId, 'Sorumlusu olduğunuz aksiyonu kendiniz tamamlandı olarak işaretleyemezsiniz.');

        const updateData = { durum, tamamlanmaTarihi: bitti ? new Date() : null };

        const updated = await this.prisma.findingAction.update({
            where: { id: actionId },
            data: updateData,
        });

        // AuditFollowUp senkronizasyonu
        const mappedLegacyStatus = bitti ? 'Kapalı' : 'Açık';
        await this.prisma.auditFollowUp.updateMany({
            where: { OR: [{ id: actionId }, { findingId: action.findingId, action: action.aksiyonTanimi }] },
            data: { status: mappedLegacyStatus }
        }).catch(() => null);

        if (bitti) await this.dogrulamayaGecir(action.findingId);

        await this.auditLogService.createLog({
            user: userId,
            action: 'Aksiyon Durumu Güncellendi',
            details: `Aksiyon ${actionId} durumu "${action.durum}" → "${durum}" olarak güncellendi`,
            targetType: 'Finding',
            targetId: action.findingId,
            changeData: { oldStatus: action.durum, newStatus: durum },
        });

        return updated;
    }

    // ─── Kanıt Yükleme ─────────────────────────────────────────────────
    async uploadEvidence(data: {
        aksiyonId: string;
        dosyaAdi: string;
        dosyaYolu?: string;
        aciklama?: string;
        yukleyenId: string;
    }) {
        const action = await this.prisma.findingAction.findUnique({ where: { id: data.aksiyonId } });
        if (!action) throw new NotFoundException('Aksiyon bulunamadı');

        const evidence = await this.prisma.actionEvidence.create({
            data: {
                aksiyonId: data.aksiyonId,
                dosyaAdi: data.dosyaAdi,
                dosyaYolu: data.dosyaYolu,
                aciklama: data.aciklama,
                yukleyenId: data.yukleyenId,
                onayDurumu: 'BEKLEMEDE',
            },
        });

        // Aksiyonu kanıt bekleniyor durumuna çek
        await this.prisma.findingAction.update({
            where: { id: data.aksiyonId },
            data: { durum: 'KANIT_BEKLENIYOR' },
        });

        // Bağlı bulguyu "Doğrulama Bekliyor" durumuna çek
        await this.workflow.kendiliginden(
            action.findingId, [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], BULGU.DOGRULAMADA, `"${data.dosyaAdi}" kanıtı yüklendiği için bulgu doğrulamaya alındı.`,
        );

        await this.auditLogService.createLog({
            user: data.yukleyenId,
            action: 'Aksiyon Kanıtı Yüklendi',
            details: `Aksiyon ${data.aksiyonId} için kanıt yüklendi: "${data.dosyaAdi}"`,
            targetType: 'Finding',
            targetId: action.findingId,
        });

        return evidence;
    }

    // ─── Kanıt Onaylama (Müfettiş / Gözetim Sorumlusu) ────────────────────
    async approveEvidence(evidenceId: string, onaylayanId: string, onayDurumu: 'ONAYLANDI' | 'REDDEDILDI', redGerekce?: string) {
        const evidence = await this.prisma.actionEvidence.findUnique({
            where: { id: evidenceId },
            include: { aksiyon: true },
        });
        if (!evidence) throw new NotFoundException('Kanıt kaydı bulunamadı.');
        if (!['ONAYLANDI', 'REDDEDILDI'].includes(onayDurumu)) throw new BadRequestException('Geçersiz kanıt kararı.');
        const gerekce = redGerekce?.trim();
        if (onayDurumu === 'REDDEDILDI' && !gerekce) throw new BadRequestException('Ret gerekçesi zorunludur.');
        farkliKisiOlmali([evidence.yukleyenId], onaylayanId, 'Kendi yüklediğiniz kanıt hakkında karar veremezsiniz.');

        const { count } = await this.prisma.actionEvidence.updateMany({
            where: { id: evidenceId, onayDurumu: 'BEKLEMEDE' },
            data: {
                onayDurumu,
                onaylayanId,
                onayTarihi: new Date(),
                redGerekce: onayDurumu === 'REDDEDILDI' ? gerekce : null,
            },
        });
        if (count === 0) throw new ConflictException('Bu kanıt daha önce karara bağlanmış.');
        const updated = await this.prisma.actionEvidence.findUnique({ where: { id: evidenceId } });

        // Karar bekleyen başka kanıt kalmadıysa aksiyon tamamlanır; önceden reddedilen kanıtlar buna engel olmaz.
        if (onayDurumu === 'ONAYLANDI') {
            const bekleyen = await this.prisma.actionEvidence.count({ where: { aksiyonId: evidence.aksiyonId, onayDurumu: 'BEKLEMEDE' } });

            if (bekleyen === 0) {
                await this.prisma.findingAction.update({
                    where: { id: evidence.aksiyonId },
                    data: { durum: 'TAMAMLANDI', tamamlanmaTarihi: new Date() },
                });

                await this.prisma.auditFollowUp.updateMany({
                    where: { OR: [{ id: evidence.aksiyonId }, { findingId: evidence.aksiyon.findingId, action: evidence.aksiyon.aksiyonTanimi }] },
                    data: { status: 'Kapalı' }
                }).catch(() => null);

                await this.dogrulamayaGecir(evidence.aksiyon.findingId);
            }
        } else {
            // Reddedildiyse aksiyonu tekrar açık yap ve bulguyu Takip Ediliyor durumuna döndür
            await this.prisma.findingAction.update({
                where: { id: evidence.aksiyonId },
                data: { durum: 'ACIK' },
            });
            await this.workflow.kendiliginden(
                evidence.aksiyon.findingId, [BULGU.DOGRULAMADA], BULGU.TAKIPTE, `"${evidence.dosyaAdi}" kanıtı kabul edilmediği için bulgu takibe geri alındı.`,
            );
        }

        await this.auditLogService.createLog({
            user: onaylayanId,
            action: onayDurumu === 'ONAYLANDI' ? 'Kanıt Onaylandı' : 'Kanıt Reddedildi',
            details: `"${evidence.dosyaAdi}" kanıtı ${onayDurumu === 'ONAYLANDI' ? 'onaylandı' : 'reddedildi'}${gerekce ? ` Gerekçe: ${gerekce}` : ''}`,
            targetType: 'Finding',
            targetId: evidence.aksiyon.findingId,
        });

        return updated;
    }

    /** Bütün aksiyonlar tamamlanınca bulgu doğrulamaya geçer; kapatma kararı bulgu ekranında ayrıca verilir. */
    private async dogrulamayaGecir(findingId: string) {
        const acik = await this.prisma.findingAction.count({ where: { findingId, durum: { notIn: AKSIYON_BITTI } } });
        if (acik > 0) return;
        await this.workflow.kendiliginden(
            findingId, [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], BULGU.DOGRULAMADA, 'Bütün aksiyonlar tamamlandığı için bulgu doğrulamaya alındı.',
        );
    }
}
