import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ControlService } from '../control/control.service';

@Injectable()
export class AuditRiskService {
    private readonly logger = new Logger(AuditRiskService.name);

    constructor(
        private prisma: PrismaService,
        private controlService: ControlService
    ) { }

    async updateOpenFindingsCount(auditId: string): Promise<void> {
        try {
            const audit = await this.prisma.audit.findUnique({
                where: { id: auditId },
                select: { unitId: true, auditableUnitId: true }
            });

            const targetUnitId = audit?.unitId || audit?.auditableUnitId;
            if (!targetUnitId) return;

            const unit = await this.prisma.auditableUnit.findUnique({
                where: { id: targetUnitId }
            });

            if (!unit) return;

            const openFindings = await this.prisma.finding.findMany({
                where: {
                    audit: {
                        OR: [
                            { unitId: targetUnitId },
                            { auditableUnitId: targetUnitId }
                        ]
                    },
                    isDeleted: false,
                    status: {
                        notIn: ['Tamamlandı', 'Kapalı', 'Kapatıldı', 'Risk Kabul Edildi', 'Denetim Esnasında Giderildi', 'İptal', 'İptal Edildi', 'Silindi']
                    }
                },
                select: { risk: true, controlId: true }
            });

            // KAPALI ÇEVRİM ENTEGRASYON (CLOSED-LOOP)
            // İlgili birime atanmış / ilişkilendirilmiş Etik Bildirimlerinin sayısını ve ciddiyetini çek
            const ethicsReports = await this.prisma.ethicsReport.findMany({
                where: {
                    targetUnitId: targetUnitId,
                    status: { notIn: ['Kapatıldı', 'Reddedildi'] } // Aktif/Açık bildirimler
                },
                select: { priority: true, type: true }
            });

            // KAPALI ÇEVRİM ENTEGRASYON (CLOSED-LOOP) 2
            // Kapanan geçmiş bulguların kalıntı risk / tarihçe cezası
            const closedFindings = await this.prisma.finding.findMany({
                where: {
                    audit: {
                        OR: [
                            { unitId: targetUnitId },
                            { auditableUnitId: targetUnitId }
                        ]
                    },
                    isDeleted: false,
                    status: { in: ['Tamamlandı', 'Kapalı', 'Kapatıldı', 'Denetim Esnasında Giderildi'] }
                },
                select: { risk: true }
            });

            const impactScore: any = { 'Yüksek': 3, 'Orta': 2, 'Düşük': 1 };
            const controlScore: any = { 'Zayıf': 3, 'Orta': 2, 'Güçlü': 1 };

            const financialVal = impactScore[unit.financialImpact || 'Düşük'] || 1;
            const volumeVal = impactScore[unit.transactionVolume || 'Düşük'] || 1;
            const inherentVal = impactScore[unit.inherentRisk || 'Düşük'] || 1;
            const controlVal = controlScore[unit.controlEffectiveness || 'Güçlü'] || 1;
            const criticalityVal = impactScore[unit.businessCriticality || 'Düşük'] || 1;
            const changeVal = unit.changeRisk ? 1.2 : 1;
            const mandatoryVal = unit.mandatoryAudit ? 1.1 : 1;

            let employeeVal = 1;
            if (unit.employeeCount) {
                if (unit.employeeCount > 50) employeeVal = 3;
                else if (unit.employeeCount >= 20) employeeVal = 2;
            }

            const baseScore = (financialVal * 3 + volumeVal * 2 + inherentVal * 2 + controlVal * 2 + criticalityVal + employeeVal) / 33 * 100;
            let adjustedScore = Math.round(baseScore * changeVal * mandatoryVal);

            let findingsPenalty = 0;
            for (const finding of openFindings) {
                if (finding.controlId) {
                    if (finding.risk === 'Kritik') findingsPenalty += 15;
                    else if (finding.risk === 'Yüksek') findingsPenalty += 10;
                    else if (finding.risk === 'Orta') findingsPenalty += 5;
                    else if (finding.risk === 'Düşük') findingsPenalty += 2;
                } else {
                    if (finding.risk === 'Kritik') findingsPenalty += 5;
                    else if (finding.risk === 'Yüksek') findingsPenalty += 3;
                    else if (finding.risk === 'Orta') findingsPenalty += 1;
                }
            }

            let ethicsPenalty = 0;
            for (const report of ethicsReports) {
                // Öncelik bazlı ceza puanı
                if (report.priority === 'Kritik') ethicsPenalty += 20;
                else if (report.priority === 'Yüksek') ethicsPenalty += 15;
                else if (report.priority === 'Orta') ethicsPenalty += 8;
                else if (report.priority === 'Düşük') ethicsPenalty += 3;

                // Konu bazlı ceza puanı (Zimmet/Yolsuzluk ihbarı en ağır skoru getirir)
                const t = report.type.toLowerCase();
                if (t.includes('zimmet') || t.includes('yolsuzluk') || t.includes('rüşvet') || t.includes('hırsızlık')) {
                    ethicsPenalty += 25; 
                } else if (t.includes('çıkar çatışması') || t.includes('mobbing')) {
                    ethicsPenalty += 10;
                }
            }

            let historyPenalty = 0;
            for (const f of closedFindings) {
                // Kapatılmış olsa bile, geçmişte kritik hata yapan şubenin inherent riski yüksektir
                if (f.risk === 'Kritik') historyPenalty += 3;
                else if (f.risk === 'Yüksek') historyPenalty += 1;
                // Orta ve Düşük bulguları tarihçe cezasına katmıyoruz
            }

            // --- ELITE & 3 HAT ENTEGRASYONU: DİNAMİK İÇ KONTROL TEST SONUCU ---
            const unitTests = await this.prisma.auditTest.findMany({
                where: {
                    control: {
                        risk: {
                            process: {
                                unitId: targetUnitId
                            }
                        }
                    }
                },
                orderBy: { testDate: 'desc' },
                select: { testResult: true }
            });

            let testPenalty = 0;
            if (unitTests.length > 0) {
                const negativeTests = unitTests.filter(t => t.testResult === 'Olumsuz' || t.testResult === 'ETKIN_DEGIL').length;
                const failRate = negativeTests / unitTests.length;
                
                if (failRate > 0.5) testPenalty = 20;
                else if (negativeTests > 0) testPenalty = 10;
            }

            // Pharos Control 2. Hat entegrasyonu: Etkin olmayan kontrol testleri riski yükseltir
            const cosoControlTests = await this.controlService.getFailedTestsByDepartment(unit.name);
            
            // Ayarlardan ağırlığı al, yoksa 15 varsay
            let controlPenaltyWeight = 15;
            const controlParam = await this.prisma.auditParameter.findUnique({ where: { code: 'CONTROL_FAIL_WEIGHT' } }).catch(() => null);
            if (controlParam) controlPenaltyWeight = parseInt(controlParam.value, 10);

            if (cosoControlTests.length > 0) {
                testPenalty += cosoControlTests.length * controlPenaltyWeight;
            }

            // --- MEVZUAT & RİSK MOTORU ALARMLARI ENTEGRASYONU ---
            let riskPenaltyWeight = 15;
            const riskParam = await this.prisma.auditParameter.findUnique({ where: { code: 'RISK_RED_WEIGHT' } }).catch(() => null);
            if (riskParam) riskPenaltyWeight = parseInt(riskParam.value, 10);

            // Mevzuat göstergesi -> denetim riski (birimId, mesaj veya Hazine/Risk/Uyum makro KRI eşleşmesi)
            const unitNorm = (unit.name || '').toLocaleLowerCase('tr-TR');
            const isSystemicRiskTarget = /hazine|finans|risk|operasyon|uyum|genel/.test(unitNorm);
            const openRedAlerts = await this.prisma.uyari.findMany({
                where: {
                    durum: { notIn: ['CLOSED', 'ARCHIVED'] },
                    risk_seviyesi: { in: ['KRITIK', 'YUKSEK', 'RED'] },
                },
                select: {
                    uyari_id: true,
                    kpi_kodu: true,
                    birimId: true,
                    mesaj: true,
                    risk_seviyesi: true,
                },
            }).catch(() => []);

            const matchingAlerts = openRedAlerts.filter((a: any) => {
                if (a.birimId && (a.birimId === targetUnitId || a.birimId === unit.name)) return true;
                if (a.mesaj && unit.name && String(a.mesaj).toLocaleLowerCase('tr-TR').includes(unitNorm)) return true;
                if (isSystemicRiskTarget && ['LCR', 'OZKAYNAK_YETERLILIK', 'FINANSMAN_LIMITI', 'MALI_YUKUMLULUK', 'NPL'].includes(a.kpi_kodu)) {
                    return true;
                }
                return false;
            });

            let riskAlertPenalty = matchingAlerts.length * riskPenaltyWeight;

            // Uyum / Sanction / MASAK sinyali (Uyum, Operasyon, Şube, Tahsisat birimleri için ek risk puanı)
            if (/uyum|masak|sube|şube|operasyon|musteri|müşteri|tahsisat/.test(unitNorm)) {
                const [openSanctions, openMasak] = await Promise.all([
                    typeof (this.prisma as any).sanctionMatch?.count === 'function'
                        ? (this.prisma as any).sanctionMatch.count({ where: { durum: { in: ['ACIK', 'DOGRULANDI'] } } }).catch(() => 0)
                        : Promise.resolve(0),
                    typeof (this.prisma as any).suspiciousTransaction?.count === 'function'
                        ? (this.prisma as any).suspiciousTransaction.count({ where: { status: { notIn: ['Kapatıldı', 'KAPATILDI', 'Tamamlandı'] } } }).catch(() => 0)
                        : Promise.resolve(0),
                ]);
                if (openSanctions > 0 || openMasak > 0) {
                    riskAlertPenalty += Math.min(20, openSanctions * 3 + openMasak * 5);
                }
            }

            // Eski uyarı log kontrolünü de tutuyoruz (geriye dönük uyumluluk için)
            const activeRiskLogs = await this.prisma.auditLog.findMany({
                where: {
                    action: 'RISK_ERKEN_UYARI',
                    date: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } // Son 30 gün
                },
                select: { details: true }
            });

            for (const log of activeRiskLogs) {
                const details = log.details || '';
                const matchesUnit = details.includes(targetUnitId) || (unit.name && details.includes(unit.name));
                const isSevere = details.includes('RED') || details.includes('LİMİT İHLALİ') || details.includes('KRİTİK');
                if (matchesUnit && isSevere) {
                    riskAlertPenalty += 15;
                }
            }

            const finalRiskScore = Math.min(100, Math.max(0, adjustedScore + findingsPenalty + ethicsPenalty + historyPenalty + testPenalty + riskAlertPenalty));
            const controlDiscount: any = { 'Güçlü': 0.4, 'Orta': 0.7, 'Zayıf': 1.0 };
            const discount = controlDiscount[unit.controlEffectiveness || 'Orta'] || 0.7;
            const residualRiskScore = Math.min(100, Math.max(0, Math.round(finalRiskScore * discount)));

            await this.prisma.auditableUnit.update({
                where: { id: targetUnitId },
                data: {
                    openFindingsCount: openFindings.length,
                    riskScore: finalRiskScore,
                    residualRiskScore: residualRiskScore
                }
            });

            this.logger.log(`Update Metrics for unit ${targetUnitId}: openFindings=${openFindings.length}, riskScore=${finalRiskScore}`);
        } catch (error) {
            this.logger.error('Failed to update unit scores:', error);
        }
    }
}
