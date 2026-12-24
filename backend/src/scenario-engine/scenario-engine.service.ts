import { AlertService, GERCEKLESEN } from '../alert-system/alert.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RiskEngineService } from '../risk-engine/risk-engine.service';
import { ScenarioParameters } from '../risk-engine/risk-engine.types';

@Injectable()
export class ScenarioEngineService {
    constructor(
        private prisma: PrismaService,
        private riskEngine: RiskEngineService,
        private auditLogService: AuditLogService,
        private alertService: AlertService,
    ) { }

    private readonly logger = new Logger(ScenarioEngineService.name);

    /**
     * Senaryo parametrelerini getir
     */
    async getScenarioParameters(scenarioCode: string): Promise<ScenarioParameters | null> {
        const senaryo = await this.prisma.senaryo.findUnique({
            where: { senaryo_kodu: scenarioCode },
        });

        if (!senaryo) return null;

        return senaryo.parametreler as any as ScenarioParameters;
    }

    /**
     * Tüm senaryoları çalıştır ve sonuçları kaydet
     */
    async runAllScenarios() {
        const bugun = new Date();
        bugun.setHours(0, 0, 0, 0);

        // Tüm senaryoları al
        const senaryolar = await this.prisma.senaryo.findMany();

        for (const senaryo of senaryolar) {
            // SQLite uyumluluğu: Parametreler string ise parse et
            let params: ScenarioParameters;
            if (typeof senaryo.parametreler === 'string') {
                try {
                    params = JSON.parse(senaryo.parametreler);
                } catch (e) {
                    this.logger.error(`Senaryo parametreleri parse edilemedi (${senaryo.senaryo_kodu}):`, e);
                    params = {} as any;
                }
            } else {
                params = senaryo.parametreler as any;
            }

            // Tüm KPI'ları hesapla
            const results = await this.riskEngine.calculateAllKpis(params);

            // Sonuçları veritabanına kaydet
            for (const result of results) {
                await this.prisma.gunlukRiskOzet.upsert({
                    where: {
                        tarih_senaryo_kodu_kpi_kodu: {
                            tarih: bugun,
                            senaryo_kodu: senaryo.senaryo_kodu,
                            kpi_kodu: result.kpi_kodu,
                        },
                    },
                    create: {
                        tarih: bugun,
                        deger: isNaN(Number(result.deger)) ? 0 : result.deger,
                        risk_seviyesi: result.risk_seviyesi,
                        senaryo: { connect: { senaryo_kodu: senaryo.senaryo_kodu } },
                        kpi: { connect: { kpi_kodu: result.kpi_kodu } },
                    },
                    update: {
                        deger: isNaN(Number(result.deger)) ? 0 : result.deger,
                        risk_seviyesi: result.risk_seviyesi,
                    },
                });

                // Uyarı yalnızca gerçekleşen değer için doğar; stres senaryoları kendi ekranında değerlendirilir.
                // Verisi girilmediği için sıfır görünen gösterge de limit aşımı sayılmaz.
                if (senaryo.senaryo_kodu === GERCEKLESEN && !result.veriYok) await this.alertService.degerlendir(result.kpi_kodu, Number(result.deger));
            }
        }

        await this.auditLogService.createLog({
            action: 'Senaryolar hesaplandı',
            details: `${senaryolar.map(s => s.ad || s.senaryo_kodu).join(', ')} senaryoları hesaplandı.`,
            targetType: 'Senaryo',
        });

        return { message: 'Tüm senaryolar çalıştırıldı', tarih: bugun };
    }

    /**
     * Belirli bir senaryo için özet getir
     */
    async getScenarioSummary(scenarioCode: string, date?: Date) {
        const tarih = date || new Date();

        const ozetler = await this.prisma.gunlukRiskOzet.findMany({
            where: {
                senaryo_kodu: scenarioCode,
                tarih: {
                    gte: new Date(tarih.setHours(0, 0, 0, 0)),
                    lte: new Date(tarih.setHours(23, 59, 59, 999)),
                },
            },
            include: {
                kpi: true,
            },
        });

        return ozetler;
    }
}
