import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../audit/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import {
    CONTROL_COSO_META_CODE,
    COSO_COMPONENTS,
    COSO_PRINCIPLES,
    ControlCosoKciMeta,
    TFS_6361_CONTROL_LIBRARY,
    extractTestType,
    formatTestMethodWithType,
} from './control-coso.util';

@Injectable()
export class ControlService {
    private readonly logger = new Logger(ControlService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private notificationService: NotificationService,
    ) {}

    // ─── KONTROL ENVANTERİ ──────────────────────────────────────────────
    async getControlInventory(options?: PaginationParams & { search?: string; status?: string; department?: string }) {
        const { page, pageSize, skip, take } = parsePaginationParams(options);

        const where: any = { isDeleted: false };
        if (options?.status && options.status !== 'ALL') where.status = options.status;
        if (options?.department && options.department !== 'ALL') where.department = options.department;
        if (options?.search) {
            where.OR = [
                { title: { contains: options.search } },
                { code: { contains: options.search } },
                { processName: { contains: options.search } },
                { department: { contains: options.search } }
            ];
        }

        let total = await this.prisma.controlItem.count({ where });

        // Eğer veritabanı henüz boşsa başlangıç verilerini seed et (departman filtresi aktifken tetikleme!)
        if (total === 0 && !options?.search && !options?.status && !options?.department) {
            await this.seedInitialControls();
            total = await this.prisma.controlItem.count({ where });
        }

        const allowedControlSorts = new Set(['created_at', 'updated_at', 'code', 'title', 'department', 'status', 'frequency', 'type']);
        const safeSortBy = options?.sortBy && allowedControlSorts.has(options.sortBy) ? options.sortBy : undefined;
        const safeSortDir = options?.sortDir === 'asc' ? 'asc' : 'desc';

        const items = await this.prisma.controlItem.findMany({
            where,
            orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { created_at: 'desc' },
            take,
            skip,
            include: {
                tests: { orderBy: { testDate: 'desc' }, take: 1 },
                deficiencies: { where: { isDeleted: false } }
            }
        });

        const formatted = items.map(c => ({
            id: c.id,
            kod: c.code,
            ad: c.title,
            aciklama: c.description,
            surec: c.processName || 'Belirtilmedi',
            dayandigiRisk: c.riskTitle || 'Genel Süreç Riski',
            tur: c.type,
            yontem: c.method,
            siklik: c.frequency,
            sahip: c.owner || c.department,
            birim: c.department,
            durum: c.status,
            sonTestTarihi: c.tests[0]?.testDate ? c.tests[0].testDate.toISOString().split('T')[0] : null,
            sonTestSonucu: c.tests[0]?.result || 'Test Edilmedi',
            eksiklikSayisi: c.deficiencies.filter(d => d.status !== 'Kapalı').length,
        }));

        return buildPaginatedResponse(formatted, total, page, pageSize);
    }

    async getControlStats() {
        const [total, active, tests, deficienciesCount, totalAssessments, verifiedAssessments, latestAssessment] = await Promise.all([
            this.prisma.controlItem.count({ where: { isDeleted: false } }),
            this.prisma.controlItem.count({ where: { isDeleted: false, status: 'Aktif' } }),
            this.prisma.controlTest.findMany({ where: { isDeleted: false }, select: { result: true } }),
            this.prisma.controlDeficiency.count({ where: { isDeleted: false, status: { notIn: ['Kapalı', 'Kapatıldı'] } } }),
            this.prisma.controlSelfAssessment.count({ where: { isDeleted: false } }),
            this.prisma.controlSelfAssessment.count({ where: { isDeleted: false, verificationResult: 'Onaylandı' } }),
            this.prisma.controlSelfAssessment.findFirst({ where: { isDeleted: false }, orderBy: { created_at: 'desc' }, select: { created_at: true } }),
        ]);

        const effectiveCount = tests.filter(t => t.result === 'ETKIN' || t.result === 'Etkin').length;
        const partialCount = tests.filter(t => t.result === 'KISMEN_ETKIN' || t.result === 'Kısmen Etkin').length;
        const ineffectiveCount = tests.filter(t => t.result === 'ETKIN_DEGIL' || t.result === 'Etkin Değil').length;
        const totalTests = tests.length;
        const effectivenessRate = totalTests > 0 ? Number(((effectiveCount / totalTests) * 100).toFixed(1)) : 0;
        const selfAssessmentCompletion = totalAssessments > 0 ? Math.round((verifiedAssessments / totalAssessments) * 100) : 0;

        return {
            totalControls: total,
            activeControls: active,
            totalTests,
            effectiveControls: effectiveCount,
            needsImprovement: partialCount,
            ineffectiveControls: ineffectiveCount,
            effectivenessRate,
            openDeficiencies: deficienciesCount,
            selfAssessmentCompletion,
            lastSelfAssessmentDate: latestAssessment?.created_at
                ? latestAssessment.created_at.toISOString().split('T')[0]
                : null,
        };
    }

    async createControlItem(data: any, userId: string) {
        const count = await this.prisma.controlItem.count();
        const code = data.code || `KNT-2026-${String(count + 1).padStart(3, '0')}`;

        const item = await this.prisma.controlItem.create({
            data: {
                code,
                title: data.title,
                description: data.description,
                processName: data.processName,
                riskTitle: data.riskTitle,
                type: data.type || 'Önleyici',
                method: data.method || 'Otomatik',
                frequency: data.frequency || 'Sürekli',
                owner: data.owner,
                department: data.department || 'İç Kontrol Birimi',
                status: data.status || 'Aktif',
                creatorId: userId,
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'KONTROL_TANIMI_OLUSTURULDU',
            details: `Yeni kontrol eklendi: "${item.code} - ${item.title}" (${item.department})`,
            targetType: 'Control',
            targetId: item.id
        });

        return item;
    }

    // ─── KONTROL TESTLERİ (OTOMATİK EKSİKLİK OLUŞTURMA) ────────────────
    async getControlTests(controlId?: string, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = { isDeleted: false };
        if (controlId) where.controlId = controlId;

        const allowedTestSorts = new Set(['testDate', 'created_at', 'period', 'result', 'deviationCount', 'sampleSize']);
        const safeSortBy = query?.sortBy && allowedTestSorts.has(query.sortBy) ? query.sortBy : undefined;
        const safeSortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.controlTest.count({ where });
        const items = await this.prisma.controlTest.findMany({
            where,
            orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { testDate: 'desc' },
            skip,
            take,
            include: {
                control: { select: { id: true, code: true, title: true, department: true } },
                deficiencies: true
            }
        });

        return buildPaginatedResponse(
            items.map((t) => ({ ...t, testType: extractTestType(t.testMethod) })),
            total,
            page,
            pageSize
        );
    }

    async createControlTest(data: {
        controlId: string;
        period: string;
        testMethod: string;
        testType?: 'ToD' | 'ToE';
        sampleSize?: number;
        testerId?: string;
        testerName?: string;
        result: 'ETKIN' | 'KISMEN_ETKIN' | 'ETKIN_DEGIL';
        deviationCount?: number;
        description?: string;
    }, userId: string) {
        const control = await this.prisma.controlItem.findUnique({ where: { id: data.controlId } });
        if (!control) throw new NotFoundException('Kontrol tanımı bulunamadı');

        const storedMethod = formatTestMethodWithType(data.testMethod || 'Örneklem', data.testType);
        const test = await this.prisma.controlTest.create({
            data: {
                controlId: data.controlId,
                period: data.period || '2026-Q2',
                testMethod: storedMethod,
                sampleSize: data.sampleSize || 25,
                testerId: userId,
                testerName: data.testerName || 'Kontrolör',
                result: data.result,
                deviationCount: data.deviationCount || 0,
                description: data.description,
            }
        });

        let autoDeficiency = null;
        // KURAL (ADIM 4): Kontrol testi sonucu ETKIN_DEGIL veya KISMEN_ETKIN ise OTOMATİK EKSİKLİK KAYDI OLUŞTUR
        if (data.result === 'ETKIN_DEGIL' || data.result === 'KISMEN_ETKIN') {
            const defCount = await this.prisma.controlDeficiency.count();
            const defCode = `EKS-2026-${String(defCount + 1).padStart(3, '0')}`;

            autoDeficiency = await this.prisma.controlDeficiency.create({
                data: {
                    code: defCode,
                    controlId: data.controlId,
                    testId: test.id,
                    severity: data.result === 'ETKIN_DEGIL' ? 'Yüksek' : 'Orta',
                    title: `Test Sapması: ${control.title}`,
                    description: `Yapılan ${test.period} dönemi kontrol testinde ${data.deviationCount || 1} adet sapma/uyumsuzluk tespit edilmiştir: "${data.description || 'Kontrol etkin çalışmamaktadır.'}"`,
                    rootCause: 'Sistemsel/Operasyonel kontrol zafiyeti',
                    responsibleUnit: control.department,
                    status: 'Açık',
                    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 gün termin
                }
            });

            await this.auditLogService.createLog({
                user: userId,
                action: 'OTOMATIK_KONTROL_EKSIKLIGI_OLUSTURULDU',
                details: `Kontrol testi başarısız oldu (${data.result}). Otomatik eksiklik kaydı açıldı: "${autoDeficiency.code}" — Birim: ${control.department}`,
                targetType: 'Control',
                targetId: control.id
            });

            const resultLabel = data.result === 'ETKIN_DEGIL' ? 'Etkin Değil' : 'Kısmen Etkin';
            await this.notificationService.notifyByRole('Kontrol Yöneticisi', {
                title: 'Kontrol Testi Başarısız',
                description: `${control.code} numaralı kontrol testi "${resultLabel}" sonuçlandı ve otomatik eksiklik kaydı oluşturuldu.`,
                type: 'error',
                module: 'control',
                link: `/control/deficiencies?id=${autoDeficiency.id}`
            });
        }

        await this.auditLogService.createLog({
            user: userId,
            action: 'KONTROL_TESTI_KAYDEDILDI',
            details: `Kontrol ${control.code} için test sonucu kaydedildi: ${data.result}`,
            targetType: 'Control',
            targetId: control.id
        });

        return { test, autoDeficiency };
    }

    // ─── KONTROL EKSİKLİKLERİ ──────────────────────────────────────────
    async getControlDeficiencies(filters?: { status?: string; severity?: string; department?: string }, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = { isDeleted: false };
        if (filters?.status && filters.status !== 'ALL') where.status = filters.status;
        if (filters?.severity && filters.severity !== 'ALL') where.severity = filters.severity;
        if (filters?.department && filters.department !== 'ALL') where.responsibleUnit = filters.department;

        const allowedDefSorts = new Set(['created_at', 'updated_at', 'code', 'title', 'severity', 'status', 'dueDate', 'responsibleUnit']);
        const safeSortBy = query?.sortBy && allowedDefSorts.has(query.sortBy) ? query.sortBy : undefined;
        const safeSortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.controlDeficiency.count({ where });
        const items = await this.prisma.controlDeficiency.findMany({
            where,
            orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { created_at: 'desc' },
            skip,
            take,
            include: {
                control: { select: { id: true, code: true, title: true, department: true } },
                test: true,
                evidences: true
            }
        });

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    // ─── MUTABAKAT & TEBLİĞ İŞ AKIŞI ─────────────────────────────────────
    private assertNotClosed(def: any) {
        if (['Kapalı', 'Kapatıldı', 'İptal'].includes(def?.status)) {
            throw new BadRequestException('Kapatılmış veya iptal edilmiş kontrol eksikliği üzerinde değişiklik yapılamaz.');
        }
    }

    private assertDepartmentOwnership(def: any, actorDepartment?: string) {
        if (!actorDepartment) return;
        const normActor = actorDepartment.trim().toLocaleLowerCase('tr-TR');
        const normUnit = (def?.responsibleUnit || def?.control?.department || '').trim().toLocaleLowerCase('tr-TR');
        if (!normUnit || normActor !== normUnit) {
            throw new ForbiddenException('Yalnızca kendi biriminize ait kontrol eksiklikleri üzerinde işlem yapabilirsiniz.');
        }
    }

    async sendToConciliation(deficiencyId: string, userId: string) {
        const def = await this.prisma.controlDeficiency.findUnique({ where: { id: deficiencyId } });
        if (!def) throw new NotFoundException('Eksiklik kaydı bulunamadı');
        this.assertNotClosed(def);

        const updated = await this.prisma.controlDeficiency.update({
            where: { id: deficiencyId },
            data: {
                status: 'Mutabakata Gönderildi',
                sentToUnitAt: new Date(),
                sentToUnitById: userId,
                replyDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 gün yanıt süresi
                unitResponse: 'BEKLEMEDE',
                conciliationStatus: 'BEKLEMEDE'
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'KONTROL_EKSIKLIGI_MUTABAKATA_GONDERILDI',
            details: `Eksiklik kaydı "${def.code || def.id}" sorumlu birime mutabakat için gönderildi.`,
            targetType: 'Control',
            targetId: def.controlId
        });

        await this.notificationService.notifyByDepartment(def.responsibleUnit, {
            title: 'Eksiklik Mutabakata Gönderildi',
            description: `${def.code || def.id} numaralı kontrol eksikliği biriminize mutabakat için gönderildi.`,
            type: 'warning',
            module: 'control',
            link: `/control/deficiencies?id=${def.id}`
        });

        return updated;
    }

    async submitUnitResponse(
        deficiencyId: string,
        response: 'KATILIYOR' | 'KISMEN_KATILIYOR' | 'KATILMIYOR',
        reason: string,
        userId: string,
        actorDepartment?: string
    ) {
        const def = await this.prisma.controlDeficiency.findUnique({ where: { id: deficiencyId }, include: { test: true, control: true } });
        if (!def) throw new NotFoundException('Eksiklik kaydı bulunamadı');
        this.assertNotClosed(def);
        this.assertDepartmentOwnership(def, actorDepartment);

        const updated = await this.prisma.controlDeficiency.update({
            where: { id: deficiencyId },
            data: {
                unitResponse: response,
                unitResponseReason: reason,
                unitResponseById: userId,
                unitRespondedAt: new Date(),
                status: response === 'KATILIYOR' ? 'Uzlaşıldı' : 'Uyuşmazlık',
                conciliationStatus: response === 'KATILIYOR' ? 'UZLASILDI' : 'UYUSMAZLIK'
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'MUTABAKAT_BIRIM_YANITI_GIRILDI',
            details: `Sorumlu birim yanıt verdi: ${response} — Gerekçe: ${reason}`,
            targetType: 'Control',
            targetId: def.controlId
        });

        if (def.test?.testerId) {
            await this.notificationService.create({
                userId: def.test.testerId,
                title: 'Birim Yanıtı Geldi',
                description: `${def.code || def.id} eksikliği için ${def.responsibleUnit} birimi yanıt verdi: ${response}`,
                type: 'info',
                module: 'control',
                link: `/control/deficiencies?id=${def.id}`
            });
        }

        return updated;
    }

    async submitUnitActionPlan(
        deficiencyId: string,
        actionPlan: string,
        dueDate: string | undefined,
        userId: string,
        actorDepartment?: string
    ) {
        const def = await this.prisma.controlDeficiency.findUnique({ where: { id: deficiencyId }, include: { control: true } });
        if (!def) throw new NotFoundException('Eksiklik kaydı bulunamadı');
        this.assertNotClosed(def);
        this.assertDepartmentOwnership(def, actorDepartment);

        if (!actionPlan || !actionPlan.trim()) {
            throw new BadRequestException('Aksiyon planı metni zorunludur.');
        }

        const updated = await this.prisma.controlDeficiency.update({
            where: { id: deficiencyId },
            data: {
                actionPlan: actionPlan.trim(),
                dueDate: dueDate ? new Date(dueDate) : def.dueDate,
                status: 'Aksiyonda',
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'BIRIM_AKSIYON_PLANI_GIRILDI',
            details: `${def.code || deficiencyId} için birim aksiyon planı kaydedildi.`,
            targetType: 'Control',
            targetId: def.controlId
        });

        return updated;
    }

    async decideConciliation(deficiencyId: string, decision: 'UZLASILDI' | 'UST_YONETIM', reason: string, userId: string) {
        const existing = await this.prisma.controlDeficiency.findUnique({ where: { id: deficiencyId } });
        if (!existing) throw new NotFoundException('Eksiklik kaydı bulunamadı');
        this.assertNotClosed(existing);

        const updated = await this.prisma.controlDeficiency.update({
            where: { id: deficiencyId },
            data: {
                conciliationStatus: decision,
                evaluationReason: reason,
                evaluatedById: userId,
                status: decision === 'UZLASILDI' ? 'Uzlaşıldı' : 'Üst Yönetim Değerlendirmesinde'
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'MUTABAKAT_KARARI_VERILDI',
            details: `İç Kontrol Müdürü mutabakat kararı verdi: ${decision}`,
            targetType: 'Control',
            targetId: updated.controlId
        });

        return updated;
    }

    async officiallyNotify(deficiencyId: string, userId: string) {
        const def = await this.prisma.controlDeficiency.findUnique({ where: { id: deficiencyId } });
        if (!def) throw new NotFoundException('Eksiklik kaydı bulunamadı');
        this.assertNotClosed(def);

        const updated = await this.prisma.controlDeficiency.update({
            where: { id: deficiencyId },
            data: {
                status: 'Tebliğ Edildi',
                notifiedAt: new Date(),
                notifiedById: userId
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'KONTROL_EKSIKLIGI_RESMEN_TEBLIG_EDILDI',
            details: `Eksiklik kaydı "${def.code || def.id}" birime resmen tebliğ edildi. Aksiyon süreci başladı.`,
            targetType: 'Control',
            targetId: def.controlId
        });

        await this.notificationService.notifyByDepartment(def.responsibleUnit, {
            title: 'Eksiklik Tebliğ Edildi',
            description: `${def.code || def.id} numaralı eksiklik biriminize tebliğ edilmiştir. Aksiyon süreci başlamıştır.`,
            type: 'error',
            module: 'control',
            link: `/control/deficiencies?id=${def.id}`
        });

        return updated;
    }

    async uploadEvidence(
        deficiencyId: string,
        fileName: string,
        description: string,
        userId: string,
        filePath?: string,
        actorDepartment?: string
    ) {
        const def = await this.prisma.controlDeficiency.findUnique({ where: { id: deficiencyId }, include: { control: true } });
        if (!def) throw new NotFoundException('Eksiklik kaydı bulunamadı');
        this.assertNotClosed(def);
        this.assertDepartmentOwnership(def, actorDepartment);

        if (filePath && (filePath.includes('..') || /^https?:\/\//i.test(filePath) || filePath.includes('\\'))) {
            throw new BadRequestException('Geçersiz dosya yolu.');
        }

        const evidence = await this.prisma.controlActionEvidence.create({
            data: {
                deficiencyId,
                fileName,
                filePath,
                description,
                uploadedById: userId,
                approvalStatus: 'BEKLEMEDE'
            }
        });

        await this.prisma.controlDeficiency.update({
            where: { id: deficiencyId },
            data: { status: 'Aksiyonda' }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'TEST_KANITI_YUKLENDI',
            details: `Aksiyon/Test kanıtı yüklendi: "${fileName}"`,
            targetType: 'Control',
            targetId: deficiencyId
        });

        return evidence;
    }

    async approveEvidence(evidenceId: string, approvalStatus: 'ONAYLANDI' | 'REDDEDILDI', rejectionReason: string, userId: string) {
        const existing = await this.prisma.controlActionEvidence.findUnique({ where: { id: evidenceId } });
        if (!existing) throw new NotFoundException('Kanıt kaydı bulunamadı');
        if (existing.uploadedById === userId) {
            throw new BadRequestException('Kanıtı yükleyen kişi kendi kanıtını onaylayamaz');
        }

        const evidence = await this.prisma.controlActionEvidence.update({
            where: { id: evidenceId },
            data: {
                approvalStatus,
                approvedById: userId,
                approvedAt: new Date(),
                rejectionReason: approvalStatus === 'REDDEDILDI' ? rejectionReason : null
            }
        });

        if (approvalStatus === 'ONAYLANDI') {
            await this.prisma.controlDeficiency.update({
                where: { id: evidence.deficiencyId },
                data: { status: 'Kapalı', closedAt: new Date() }
            });
        }

        await this.auditLogService.createLog({
            user: userId,
            action: 'TEST_KANITI_DEGERLENDIRILDI',
            details: `Kanıt kararı: ${approvalStatus}`,
            targetType: 'Control',
            targetId: evidence.deficiencyId
        });

        return evidence;
    }

    async updateDeficiencyStatus(id: string, status: string, userId: string, actionPlan?: string) {
        const def = await this.prisma.controlDeficiency.findUnique({ where: { id } });
        if (!def) throw new NotFoundException('Kontrol eksikliği bulunamadı');
        this.assertNotClosed(def);

        const updated = await this.prisma.controlDeficiency.update({
            where: { id },
            data: {
                status,
                actionPlan: actionPlan || def.actionPlan,
                closedAt: status === 'Kapalı' ? new Date() : null
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'KONTROL_EKSIKLIGI_GUNCELLESTI',
            details: `Eksiklik kaydı ${def.code || id} durumu: "${def.status}" → "${status}"`,
            targetType: 'Control',
            targetId: def.controlId
        });

        return updated;
    }

    // ─── ÖZ DEĞERLENDİRME (SELF ASSESSMENT) ────────────────────────────
    async getSelfAssessments(department?: string, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = { isDeleted: false };
        if (department) where.department = department;

        const allowedSaSorts = new Set(['created_at', 'updated_at', 'department', 'period', 'selfRating', 'verificationResult']);
        const safeSortBy = query?.sortBy && allowedSaSorts.has(query.sortBy) ? query.sortBy : undefined;
        const safeSortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.controlSelfAssessment.count({ where });
        const items = await this.prisma.controlSelfAssessment.findMany({
            where,
            orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { created_at: 'desc' },
            skip,
            take,
            include: {
                control: { select: { id: true, code: true, title: true } }
            }
        });

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async createSelfAssessment(data: {
        controlId: string;
        department: string;
        period: string;
        selfRating: 'Etkin' | 'Kısmen Etkin' | 'Etkin Değil';
        justification?: string;
    }, userId: string) {
        const assessment = await this.prisma.controlSelfAssessment.create({
            data: {
                controlId: data.controlId,
                department: data.department,
                period: data.period || '2026-Yıllık',
                selfRating: data.selfRating,
                justification: data.justification,
                verificationResult: 'BEKLEMEDE'
            }
        });

        await this.auditLogService.createLog({
            user: userId,
            action: 'BIRIM_OZ_DEGERLENDIRMESI_GIRILDI',
            details: `${data.department} birimi ${data.period} için öz değerlendirme girdi: ${data.selfRating}`,
            targetType: 'Control',
            targetId: data.controlId
        });

        return assessment;
    }

    async verifySelfAssessment(id: string, result: 'Onaylandı' | 'Revize İste' | 'Reddedildi', verifierId: string, verifierName: string) {
        if (typeof (this.prisma.controlSelfAssessment as any).findUnique === 'function') {
            const existing = await this.prisma.controlSelfAssessment.findUnique({ where: { id } });
            if (!existing || existing.isDeleted) throw new NotFoundException('Öz değerlendirme kaydı bulunamadı.');
            if (existing.verificationResult === 'Onaylandı') {
                throw new BadRequestException('Onaylanmış (mühürlenmiş) öz değerlendirme kaydı tekrar değiştirilemez.');
            }
        }

        const updated = await this.prisma.controlSelfAssessment.update({
            where: { id },
            data: {
                verificationResult: result,
                verifierId,
                verifierName,
                verifiedAt: new Date()
            }
        });

        await this.auditLogService.createLog({
            user: verifierId,
            action: 'OZ_DEGERLENDIRME_DOGRULANDI',
            details: `Kontrol birimi öz değerlendirmeyi doğruladı: ${result}`,
            targetType: 'Control',
            targetId: updated.controlId
        });

        return updated;
    }

    // ─── İÇ KONTROL KADRO, EĞİTİM, TAKVİM, EFOR & BAĞIMSIZLIK ─────────
    async getControlStaff() {
        const users = await this.prisma.user.findMany({
            where: {
                isDeleted: false,
                OR: [
                    { department: { contains: 'Kontrol' } },
                    { department: { contains: 'Uyum' } },
                    {
                        roles: {
                            some: {
                                role: {
                                    code: {
                                        in: ['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI', 'KONTROL_UZMANI']
                                    }
                                }
                            }
                        }
                    }
                ]
            },
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                department: true,
                title: true,
                phoneNumber: true,
                registerNumber: true,
                jobStartDate: true,
                isActive: true,
                skills: true,
                certifications: true,
                roles: { include: { role: { select: { code: true, name: true } } } },
                trainings: { where: { isDeleted: false }, orderBy: { startDate: 'desc' } },
                leaves: { where: { isDeleted: false }, orderBy: { startDate: 'desc' } },
                declarations: { orderBy: { declaredAt: 'desc' }, take: 5 },
            },
            orderBy: { displayName: 'asc' }
        });

        return users.map((u) => {
            const cpeHours = (u.trainings || []).reduce((acc, t) => acc + Number(t.hours || 0), 0);
            const activeLeaves = (u.leaves || []).filter((l) => l.status !== 'İptal Edildi');
            const latestDecl = u.declarations?.[0] || null;
            return {
                id: u.id,
                userId: u.id,
                username: u.username,
                name: u.displayName,
                displayName: u.displayName,
                email: u.email,
                department: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
                title: u.title || 'İç Kontrol Uzmanı',
                phone: u.phoneNumber || '',
                phoneNumber: u.phoneNumber || '',
                registerNumber: u.registerNumber || '',
                jobStartDate: u.jobStartDate || '',
                hireDate: u.jobStartDate || '',
                isActive: u.isActive,
                status: u.isActive ? 'Aktif' : 'Pasif',
                skills: u.skills,
                certifications: u.certifications,
                roles: u.roles.map((r) => r.role.code),
                trainings: u.trainings,
                leaves: activeLeaves,
                cpeHours,
                latestDeclaration: latestDecl,
            };
        });
    }

    async createControlStaff(data: any, actorId: string) {
        const displayName = (data.displayName || data.name || `${data.firstName || ''} ${data.lastName || ''}`).trim();
        if (!displayName) throw new BadRequestException('Ad Soyad zorunludur.');

        const trMap: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u' };
        const baseUsername = (data.username || displayName)
            .split('')
            .map((ch: string) => trMap[ch] || ch)
            .join('')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '.')
            .replace(/^\.+|\.+$/g, '') || `kontrol_${Date.now()}`;

        const existing = await this.prisma.user.findUnique({ where: { username: baseUsername } });
        const username = existing ? `${baseUsername}.${Date.now().toString().slice(-4)}` : baseUsername;

        const created = await this.prisma.user.create({
            data: {
                username,
                displayName,
                email: data.email || `${username}@emlakkatilimtfs.com.tr`,
                department: data.department || 'İç Kontrol ve Uyum Müdürlüğü',
                title: data.title || 'İç Kontrol Uzmanı',
                phoneNumber: data.phoneNumber || data.phone || null,
                registerNumber: data.registerNumber || data.employeeId || null,
                jobStartDate: data.jobStartDate || data.hireDate || new Date().toISOString().split('T')[0],
                isActive: data.isActive !== false && data.status !== 'Pasif',
            }
        });

        const targetRoleCode = data.roleCode || 'CONTROL_OFFICER';
        const role = await this.prisma.role.findFirst({
            where: { code: { in: [targetRoleCode, 'CONTROL_OFFICER', 'COMPLIANCE_ADMIN'] } }
        });
        if (role) {
            await this.prisma.userRole.create({ data: { userId: created.id, roleId: role.id } }).catch(() => {});
        }

        await this.auditLogService.createLog({
            user: actorId,
            action: 'KONTROL_PERSONELI_EKLENDI',
            details: `İç Kontrol ve Uyum Müdürlüğü kadrosuna yeni personel eklendi: ${created.displayName}`,
            targetType: 'ControlStaff',
            targetId: created.id,
        });

        return created;
    }

    async updateControlStaff(id: string, data: any, actorId: string) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user || user.isDeleted) throw new NotFoundException('Personel bulunamadı.');

        const updateData: any = {};
        if (data.displayName || data.name) updateData.displayName = data.displayName || data.name;
        if (data.email !== undefined) updateData.email = data.email;
        if (data.title !== undefined) updateData.title = data.title;
        if (data.department !== undefined) updateData.department = data.department;
        if (data.phoneNumber !== undefined || data.phone !== undefined) updateData.phoneNumber = data.phoneNumber ?? data.phone;
        if (data.registerNumber !== undefined) updateData.registerNumber = data.registerNumber;
        if (data.jobStartDate !== undefined || data.hireDate !== undefined) updateData.jobStartDate = data.jobStartDate ?? data.hireDate;
        if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);
        if (data.status !== undefined) updateData.isActive = data.status !== 'Pasif';
        if (data.skills !== undefined) {
            updateData.skills = typeof data.skills === 'string' ? data.skills : JSON.stringify(data.skills);
        }

        const updated = await this.prisma.user.update({ where: { id }, data: updateData });

        await this.auditLogService.createLog({
            user: actorId,
            action: 'KONTROL_PERSONELI_GUNCELLENDI',
            details: `İç Kontrol personeli güncellendi: ${updated.displayName}${data.justification ? ` — Gerekçe: ${data.justification}` : ''}`,
            targetType: 'ControlStaff',
            targetId: id,
        });

        return updated;
    }

    async addControlStaffTraining(staffId: string, data: any, actorId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: staffId } });
        if (!user || user.isDeleted) throw new NotFoundException('Personel bulunamadı.');

        const startDate = new Date(data.startDate || data.date || new Date());
        const endDate = new Date(data.endDate || data.startDate || data.date || new Date());
        const training = await this.prisma.userTraining.create({
            data: {
                userId: staffId,
                name: data.name || data.title || 'Mesleki Eğitim',
                provider: data.provider || 'Kurum İçi',
                startDate: isNaN(startDate.getTime()) ? new Date() : startDate,
                endDate: isNaN(endDate.getTime()) ? new Date() : endDate,
                hours: Number(data.hours || data.cpeHours || 0),
                status: data.status || 'Tamamlandı',
                description: data.description || data.notes || null,
            }
        });

        await this.auditLogService.createLog({
            user: actorId,
            action: 'KONTROL_EGITIM_EKLENDI',
            details: `${user.displayName} için eğitim kaydı eklendi: ${training.name} (${training.hours || 0} saat)`,
            targetType: 'ControlStaff',
            targetId: staffId,
        });

        return training;
    }

    async getControlTimesheets() {
        const staff = await this.getControlStaff();
        const userIds = staff.map((s) => s.id);
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const startStr = thirtyDaysAgo.toISOString().split('T')[0];

        const [timesheets, tests] = await Promise.all([
            userIds.length > 0
                ? this.prisma.auditTimesheet.findMany({
                    where: { userId: { in: userIds }, date: { gte: startStr } },
                    orderBy: { date: 'desc' }
                })
                : [],
            this.prisma.controlTest.findMany({
                where: { isDeleted: false, testDate: { gte: thirtyDaysAgo } },
                select: { testerId: true, testDate: true, controlId: true }
            }),
        ]);

        return staff.map((s) => {
            const userEntries = timesheets.filter((t) => t.userId === s.id);
            const totalHours = userEntries.reduce((acc, e) => acc + Number(e.hours || 0), 0);
            const adminHours = userEntries
                .filter((e) => e.activityType === 'İdari / İzin' || e.activityType === 'Eğitim')
                .reduce((acc, e) => acc + Number(e.hours || 0), 0);
            const controlHours = Math.max(0, totalHours - adminHours);
            const testCount = tests.filter((t) => t.testerId === s.id).length;
            const pendingCount = userEntries.filter((e) => e.status === 'Onay Bekliyor').length;
            const approvedCount = userEntries.filter((e) => e.status === 'Onaylandı').length;
            let status = 'Kayıt Yok';
            if (pendingCount > 0) status = 'Onay Bekliyor';
            else if (approvedCount > 0) status = 'Onaylandı';
            else if (totalHours > 0) status = 'Gönderildi';

            return {
                id: s.id,
                name: s.name,
                title: s.title,
                department: s.department,
                totalHours: Math.round(totalHours * 10) / 10,
                controlHours: Math.round(controlHours * 10) / 10,
                adminHours: Math.round(adminHours * 10) / 10,
                testCount,
                status,
            };
        });
    }

    // ─── İÇ KONTROL ÇÖP KUTUSU (GERÇEK SOFT-DELETE VERİTABANI) ────────
    async getControlTrash() {
        const [controls, tests, deficiencies, assessments] = await Promise.all([
            this.prisma.controlItem.findMany({ where: { isDeleted: true }, orderBy: { deletedAt: 'desc' }, take: 100 }),
            this.prisma.controlTest.findMany({ where: { isDeleted: true }, include: { control: { select: { code: true, title: true } } }, orderBy: { deletedAt: 'desc' }, take: 100 }),
            this.prisma.controlDeficiency.findMany({ where: { isDeleted: true }, orderBy: { deletedAt: 'desc' }, take: 100 }),
            this.prisma.controlSelfAssessment.findMany({ where: { isDeleted: true }, include: { control: { select: { code: true, title: true } } }, orderBy: { deletedAt: 'desc' }, take: 100 }),
        ]);

        return [
            ...controls.map((c) => ({ id: c.id, entityType: 'control', type: 'Kontrol Noktası', code: c.code, title: c.title, deletedBy: c.deletedById || 'Sistem', deletedAt: c.deletedAt || c.updated_at, reason: c.deleteReason || '-' })),
            ...tests.map((t) => ({ id: t.id, entityType: 'test', type: 'Kontrol Testi', code: t.control?.code || t.id.slice(0, 8), title: `${t.control?.title || 'Test'} (${t.period})`, deletedBy: t.deletedById || 'Sistem', deletedAt: t.deletedAt || t.updated_at, reason: t.deleteReason || '-' })),
            ...deficiencies.map((d) => ({ id: d.id, entityType: 'deficiency', type: 'Kontrol Eksikliği', code: d.code || d.id.slice(0, 8), title: d.title, deletedBy: d.deletedById || 'Sistem', deletedAt: d.deletedAt || d.updated_at, reason: d.deleteReason || '-' })),
            ...assessments.map((a) => ({ id: a.id, entityType: 'assessment', type: 'Öz Değerlendirme (RCSA)', code: a.control?.code || a.period, title: `${a.department} — ${a.control?.title || a.period}`, deletedBy: a.deletedById || 'Sistem', deletedAt: a.deletedAt || a.updated_at, reason: a.deleteReason || '-' })),
        ];
    }

    async restoreControlTrashItem(entityType: string, id: string, actorId: string) {
        const data = { isDeleted: false, deletedAt: null, deletedById: null, deleteReason: null };
        if (entityType === 'control') await this.prisma.controlItem.update({ where: { id }, data });
        else if (entityType === 'test') await this.prisma.controlTest.update({ where: { id }, data });
        else if (entityType === 'deficiency') await this.prisma.controlDeficiency.update({ where: { id }, data });
        else if (entityType === 'assessment') await this.prisma.controlSelfAssessment.update({ where: { id }, data });
        else throw new BadRequestException('Geçersiz kayıt türü.');

        await this.auditLogService.createLog({
            user: actorId,
            action: 'KONTROL_KAYIT_GERI_YUKLENDI',
            details: `Çöp kutusundan kayıt geri yüklendi (${entityType}:${id})`,
            targetType: 'Control',
            targetId: id,
        });
        return { restored: true, id, entityType };
    }

    async permanentDeleteControlTrashItem(entityType: string, id: string, actorId: string) {
        if (entityType === 'control') {
            const rec = await this.prisma.controlItem.findFirst({ where: { id, isDeleted: true } });
            if (!rec) throw new NotFoundException('Silinmiş kontrol kaydı bulunamadı.');
            await this.prisma.controlItem.delete({ where: { id } });
        } else if (entityType === 'test') {
            const rec = await this.prisma.controlTest.findFirst({ where: { id, isDeleted: true } });
            if (!rec) throw new NotFoundException('Silinmiş test kaydı bulunamadı.');
            await this.prisma.controlTest.delete({ where: { id } });
        } else if (entityType === 'deficiency') {
            const rec = await this.prisma.controlDeficiency.findFirst({ where: { id, isDeleted: true } });
            if (!rec) throw new NotFoundException('Silinmiş eksiklik kaydı bulunamadı.');
            if (rec.status === 'Kapalı') throw new BadRequestException('Kapatılmış (mühürlü) eksiklik kalıcı silinemez.');
            await this.prisma.controlDeficiency.delete({ where: { id } });
        } else if (entityType === 'assessment') {
            const rec = await this.prisma.controlSelfAssessment.findFirst({ where: { id, isDeleted: true } });
            if (!rec) throw new NotFoundException('Silinmiş öz değerlendirme bulunamadı.');
            await this.prisma.controlSelfAssessment.delete({ where: { id } });
        } else {
            throw new BadRequestException('Geçersiz kayıt türü.');
        }

        await this.auditLogService.createLog({
            user: actorId,
            action: 'KONTROL_KAYIT_KALICI_SILINDI',
            details: `Çöp kutusundan kayıt kalıcı olarak silindi (${entityType}:${id})`,
            targetType: 'Control',
            targetId: id,
        });
        return { deleted: true, id, entityType };
    }

    async emptyControlTrash(actorId: string) {
        const [a, d, t, c] = await this.prisma.$transaction([
            this.prisma.controlSelfAssessment.deleteMany({ where: { isDeleted: true } }),
            this.prisma.controlDeficiency.deleteMany({ where: { isDeleted: true, status: { notIn: ['Kapalı', 'Kapatıldı'] } } }),
            this.prisma.controlTest.deleteMany({ where: { isDeleted: true } }),
            this.prisma.controlItem.deleteMany({ where: { isDeleted: true } }),
        ]);

        const totalDeleted = a.count + d.count + t.count + c.count;
        await this.auditLogService.createLog({
            user: actorId,
            action: 'KONTROL_COP_KUTUSU_BOSALTILDI',
            details: `İç Kontrol çöp kutusu boşaltıldı (${totalDeleted} kayıt kalıcı silindi).`,
            targetType: 'Control',
            targetId: 'TRASH',
        });
        return { totalDeleted };
    }

    // ─── INITIAL SEED FOR DEV DEMO ────────────────────────────────────
    private async seedInitialControls() {
        const initial = [
            {
                code: 'KNT-KRE-001',
                title: 'Kredi Limit Aşımlarının Otomatik Blokaj Kontrolü',
                description: 'Sistem üzerinden tahsis limitini aşan kredi taleplerinin otomatik engellenmesi.',
                processName: 'Kredi Tahsis ve Operasyon',
                riskTitle: 'Yetkisiz Kredi Kullandırımı Riski',
                type: 'Önleyici',
                method: 'Otomatik',
                frequency: 'Sürekli',
                owner: 'Kredi Operasyonları Müdürlüğü',
                department: 'Kredi Operasyonları Müdürlüğü',
                status: 'Aktif'
            },
            {
                code: 'KNT-KVKK-008',
                title: 'Müşteri İzin Formu Girişi ve Onay Kontrolü',
                description: 'Müşteri açık rıza formlarının sisteme taranıp onaylanmasının haftalık kontrolü.',
                processName: 'Müşteri İlişkileri ve Gişe',
                riskTitle: 'KVKK İhlali ve İdari Para Cezası Riski',
                type: 'Tespit Edici',
                method: 'Elle',
                frequency: 'Haftalık',
                owner: 'Birim Uyum Sorumlusu',
                department: 'Müşteri İlişkileri ve Gişe Operasyonları',
                status: 'Aktif'
            },
            {
                code: 'KNT-MUH-012',
                title: 'Gün Sonu Genel Muhasebe Mutabakatı',
                description: 'Gün sonu genel mizan ve muavin hesapların otomatik mutabakat kontrolü.',
                processName: 'Mali İşler ve Muhasebe',
                riskTitle: 'Mali Tablo Hataları Riski',
                type: 'Tespit Edici',
                method: 'Otomatik',
                frequency: 'Günlük',
                owner: 'Genel Muhasebe Müdürlüğü',
                department: 'Mali İşler Müdürlüğü',
                status: 'Aktif'
            }
        ];

        for (const c of initial) {
            await this.prisma.controlItem.create({ data: c });
        }
    }

    async getFailedTestsByDepartment(department: string) {
        return this.prisma.controlTest.findMany({
            where: {
                isDeleted: false,
                result: 'ETKIN_DEGIL',
                control: {
                    department: department
                }
            }
        });
    }

    // ─── COSO 2013 / KCI / 5×5 RCSA & 6361 SK TFŞ KONTROL KÜTÜPHANESİ ────
    private async loadCosoMetadataMap(): Promise<Record<string, ControlCosoKciMeta>> {
        if (typeof this.prisma.auditParameter?.findUnique !== 'function') return {};
        try {
            const row = await this.prisma.auditParameter.findUnique({ where: { code: CONTROL_COSO_META_CODE } });
            if (row?.value) {
                const parsed = JSON.parse(row.value);
                if (parsed && typeof parsed === 'object') return parsed;
            }
        } catch {
            // Geçersiz JSON durumunda boş harita dön
        }
        return {};
    }

    private async saveCosoMetadataMap(map: Record<string, ControlCosoKciMeta>, userId: string) {
        if (typeof this.prisma.auditParameter?.upsert !== 'function') return;
        await this.prisma.auditParameter.upsert({
            where: { code: CONTROL_COSO_META_CODE },
            create: {
                code: CONTROL_COSO_META_CODE,
                name: 'İç Kontrol COSO 2013, KCI ve 5x5 RCSA Meta Verisi',
                value: JSON.stringify(map),
                description: 'Kontrol bazlı COSO bileşeni, ilke, KCI eşiği ve doğal/artık risk puanları',
                updatedBy: userId,
            },
            update: {
                value: JSON.stringify(map),
                updatedBy: userId,
            },
        });
    }

    async seedTfsControlLibrary(userId: string) {
        let created = 0;
        let skipped = 0;
        const metaMap = await this.loadCosoMetadataMap();

        for (const item of TFS_6361_CONTROL_LIBRARY) {
            const existing = await this.prisma.controlItem.findFirst({ where: { code: item.code } });
            let controlId: string;
            if (existing) {
                controlId = existing.id;
                skipped++;
            } else {
                const createdItem = await this.prisma.controlItem.create({
                    data: {
                        code: item.code,
                        title: item.title,
                        description: item.description,
                        processName: item.processName,
                        riskTitle: item.riskTitle,
                        type: item.type,
                        method: item.method,
                        frequency: item.frequency,
                        owner: item.owner,
                        department: item.department,
                        status: 'Aktif',
                        creatorId: userId,
                    }
                });
                controlId = createdItem.id;
                created++;
            }

            if (!metaMap[controlId]) {
                metaMap[controlId] = {
                    ...item.meta,
                    updatedAt: new Date().toISOString(),
                    updatedBy: userId,
                };
            }
        }

        await this.saveCosoMetadataMap(metaMap, userId);

        await this.auditLogService.createLog({
            user: userId,
            action: 'TFS_KONTROL_KUTUPHANESI_YUKLENDI',
            details: `6361 SK TFŞ kontrol kütüphanesi yüklendi (${created} yeni, ${skipped} mevcut, toplam ${TFS_6361_CONTROL_LIBRARY.length} kontrol).`,
            targetType: 'Control',
            targetId: 'TFS_LIBRARY',
        });

        return { created, skipped, total: TFS_6361_CONTROL_LIBRARY.length };
    }

    async updateControlCosoKci(
        controlId: string,
        payload: Partial<ControlCosoKciMeta>,
        userId: string
    ) {
        const control = await this.prisma.controlItem.findFirst({
            where: { id: controlId, isDeleted: false },
        });
        if (!control) throw new NotFoundException('Kontrol tanımı bulunamadı.');

        const clampScore = (v: any, fallback: number) => {
            const n = Number(v);
            if (!Number.isFinite(n)) return fallback;
            return Math.min(5, Math.max(1, Math.round(n)));
        };

        const metaMap = await this.loadCosoMetadataMap();
        const prev = metaMap[controlId] || {
            cosoComponent: 'Kontrol Faaliyetleri',
            cosoPrinciple: 10,
            kciName: 'Kontrol Sapma Oranı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 3,
            inherentImpact: 4,
            residualLikelihood: 2,
            residualImpact: 2,
        };

        const cosoComponent = COSO_COMPONENTS.includes(payload.cosoComponent as any)
            ? payload.cosoComponent!
            : prev.cosoComponent;
        const principleNum = Number(payload.cosoPrinciple ?? prev.cosoPrinciple);
        const cosoPrinciple = Number.isFinite(principleNum) && principleNum >= 1 && principleNum <= 17
            ? Math.round(principleNum)
            : prev.cosoPrinciple;

        const nextMeta: ControlCosoKciMeta = {
            cosoComponent,
            cosoPrinciple,
            kciName: payload.kciName !== undefined ? String(payload.kciName).trim() || prev.kciName : prev.kciName,
            kciThreshold: payload.kciThreshold !== undefined ? Number(payload.kciThreshold) : prev.kciThreshold,
            kciActual: payload.kciActual !== undefined ? Number(payload.kciActual) : prev.kciActual,
            kciUnit: payload.kciUnit !== undefined ? String(payload.kciUnit).trim() || prev.kciUnit : prev.kciUnit,
            inherentLikelihood: clampScore(payload.inherentLikelihood, prev.inherentLikelihood),
            inherentImpact: clampScore(payload.inherentImpact, prev.inherentImpact),
            residualLikelihood: clampScore(payload.residualLikelihood, prev.residualLikelihood),
            residualImpact: clampScore(payload.residualImpact, prev.residualImpact),
            updatedAt: new Date().toISOString(),
            updatedBy: userId,
        };

        metaMap[controlId] = nextMeta;
        await this.saveCosoMetadataMap(metaMap, userId);

        await this.auditLogService.createLog({
            user: userId,
            action: 'KONTROL_COSO_KCI_GUNCELLENDI',
            details: `${control.code} kontrolü için COSO/KCI/RCSA profili güncellendi (${nextMeta.cosoComponent} / İlke ${nextMeta.cosoPrinciple}).`,
            targetType: 'Control',
            targetId: controlId,
        });

        return { controlId, ...nextMeta };
    }

    async getCosoRcsaMatrix() {
        const [controls, tests, metaMap] = await Promise.all([
            this.prisma.controlItem.findMany({
                where: { isDeleted: false },
                orderBy: { code: 'asc' },
            }),
            this.prisma.controlTest.findMany({
                where: { isDeleted: false },
                orderBy: { testDate: 'desc' },
            }),
            this.loadCosoMetadataMap(),
        ]);

        const latestTestByControl = new Map<string, any>();
        let todCount = 0;
        let toeCount = 0;
        let todEffective = 0;
        let toeEffective = 0;

        for (const t of tests) {
            if (!latestTestByControl.has(t.controlId)) {
                latestTestByControl.set(t.controlId, t);
            }
            const tType = extractTestType(t.testMethod);
            if (tType === 'ToD') {
                todCount++;
                if (t.result === 'ETKIN') todEffective++;
            } else {
                toeCount++;
                if (t.result === 'ETKIN') toeEffective++;
            }
        }

        const buildGrid = () => {
            const cells: Array<{ likelihood: number; impact: number; score: number; count: number; controlCodes: string[] }> = [];
            for (let l = 5; l >= 1; l--) {
                for (let imp = 1; imp <= 5; imp++) {
                    cells.push({ likelihood: l, impact: imp, score: l * imp, count: 0, controlCodes: [] });
                }
            }
            return cells;
        };

        const inherentMatrix = buildGrid();
        const residualMatrix = buildGrid();
        const cosoBuckets = new Map<string, { controlCount: number; effectiveCount: number }>();
        for (const comp of COSO_COMPONENTS) {
            cosoBuckets.set(comp, { controlCount: 0, effectiveCount: 0 });
        }

        const kciAlerts: any[] = [];
        const controlsMeta: Record<string, any> = {};

        for (const c of controls) {
            const latestTest = latestTestByControl.get(c.id);
            const fallbackComp: ControlCosoKciMeta['cosoComponent'] =
                c.type === 'Tespit Edici' ? 'İzleme Faaliyetleri' : 'Kontrol Faaliyetleri';
            const meta: ControlCosoKciMeta = metaMap[c.id] || {
                cosoComponent: fallbackComp,
                cosoPrinciple: c.type === 'Tespit Edici' ? 16 : 10,
                kciName: 'Test Sapma Sayısı',
                kciThreshold: 0,
                kciActual: Number(latestTest?.deviationCount || 0),
                kciUnit: 'Adet',
                inherentLikelihood: 4,
                inherentImpact: 4,
                residualLikelihood: latestTest?.result === 'ETKIN_DEGIL' ? 4 : latestTest?.result === 'KISMEN_ETKIN' ? 3 : 2,
                residualImpact: latestTest?.result === 'ETKIN_DEGIL' ? 4 : 2,
            };

            const isEffective = latestTest ? latestTest.result === 'ETKIN' : c.status === 'Aktif';
            const bucket = cosoBuckets.get(meta.cosoComponent) || cosoBuckets.get('Kontrol Faaliyetleri')!;
            bucket.controlCount++;
            if (isEffective) bucket.effectiveCount++;

            const inhCell = inherentMatrix.find(
                (cell) => cell.likelihood === meta.inherentLikelihood && cell.impact === meta.inherentImpact
            );
            if (inhCell) {
                inhCell.count++;
                inhCell.controlCodes.push(c.code);
            }

            const resCell = residualMatrix.find(
                (cell) => cell.likelihood === meta.residualLikelihood && cell.impact === meta.residualImpact
            );
            if (resCell) {
                resCell.count++;
                resCell.controlCodes.push(c.code);
            }

            const isKciBreached = Number(meta.kciActual) > Number(meta.kciThreshold);
            if (isKciBreached) {
                kciAlerts.push({
                    controlId: c.id,
                    code: c.code,
                    title: c.title,
                    department: c.department,
                    kciName: meta.kciName,
                    kciActual: meta.kciActual,
                    kciThreshold: meta.kciThreshold,
                    kciUnit: meta.kciUnit,
                });
            }

            controlsMeta[c.id] = {
                ...meta,
                inherentScore: meta.inherentLikelihood * meta.inherentImpact,
                residualScore: meta.residualLikelihood * meta.residualImpact,
                isKciBreached,
                latestTestResult: latestTest?.result || null,
            };
        }

        const cosoSummary = COSO_COMPONENTS.map((component) => {
            const b = cosoBuckets.get(component)!;
            return {
                component,
                controlCount: b.controlCount,
                effectiveCount: b.effectiveCount,
                effectivenessRate: b.controlCount > 0 ? Math.round((b.effectiveCount / b.controlCount) * 100) : 0,
            };
        });

        return {
            cosoPrinciples: COSO_PRINCIPLES,
            cosoSummary,
            inherentMatrix,
            residualMatrix,
            kciAlerts,
            todToeSummary: {
                todCount,
                toeCount,
                todEffective,
                toeEffective,
            },
            controlsMeta,
        };
    }
}
