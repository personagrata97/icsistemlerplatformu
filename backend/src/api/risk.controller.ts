import { Controller, Get, Post, Put, Delete, Param, Query, UploadedFile, UseInterceptors, Body, UseGuards, Request, BadRequestException, NotFoundException, Optional } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ScenarioEngineService } from '../scenario-engine/scenario-engine.service';
import { AlertService } from '../alert-system/alert.service';
import * as xlsx from 'xlsx';
import { PrismaService } from '../common/prisma.service';
import { BddkExportService } from '../risk-engine/bddk-export.service';
import { DataIngestionService } from '../risk-engine/data-ingestion.service';
import { RiskEngineService } from '../risk-engine/risk-engine.service';
import {
    BALANCE_SHEET_HISTORY_CODE,
    BALANCE_SHEET_PARAM_CODE,
    computeEquityFromSnapshot,
    computeLyoRegulatoryTrackers,
    saveBalanceSheetSnapshot,
} from '../risk-engine/balance-sheet.util';
import { SanctionService } from '../sanction/sanction.service';
import { MasakService } from '../sanction/masak.service';
import { AuditLogService } from '../audit/audit-log.service';
import { validateUploadedFileSecurity } from '../common/file-security.validator';
import { JobProgressService } from '../common/job-progress.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { parsePaginationParams, buildPaginatedResponse } from '../common/pagination.util';

const ALLOWED_LIMIT_SORT_FIELDS = new Set(['kpi_kodu', 'seviye', 'esik_deger', 'karsilastirma', 'created_at']);

@Controller('risk')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RiskController {
    constructor(
        private scenarioEngine: ScenarioEngineService,
        private alertService: AlertService,
        private prisma: PrismaService,
        private bddkService: BddkExportService,
        private dataIngestionService: DataIngestionService,
        private auditLogService: AuditLogService,
        @Optional() private riskEngine?: RiskEngineService,
        @Optional() private sanctionService?: SanctionService,
        @Optional() private masakService?: MasakService,
        @Optional() private jobProgress?: JobProgressService,
    ) { }

    /**
     * GET /risk/summary?senaryo=BAZ
     * Belirli bir senaryo için risk özetini döner
     */
    @Get('summary')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskSummary(@Query('senaryo') senaryo: string = 'BAZ') {
        const ozet = await this.scenarioEngine.getScenarioSummary(senaryo);
        return {
            senaryo_kodu: senaryo,
            ozet,
        };
    }

    /**
     * GET /risk/run
     * Tüm senaryoları çalıştırır ve sonuçları kaydeder
     */
    @Get('run')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'CREATE' })
    async runAllScenarios() {
        const result = await this.scenarioEngine.runAllScenarios();

        // Her senaryo için uyarıları kontrol et
        const senaryolar = await this.scenarioEngine['prisma'].senaryo.findMany();

        for (const senaryo of senaryolar) {
            const ozetler = await this.scenarioEngine.getScenarioSummary(senaryo.senaryo_kodu);

            for (const ozet of ozetler) {
                await this.alertService.checkLimitsAndCreateAlerts(
                    ozet.kpi_kodu,
                    Number(ozet.deger),
                    senaryo.senaryo_kodu,
                    ozet.risk_seviyesi,
                );
            }
        }

        return result;
    }

    /**
     * POST /risk/upload-excel
     * Akıllı Excel Yükleme ve Validasyon Endpoint'i
     */
    @Post('upload-excel')
    @RequirePermissions({ module: 'RISK', action: 'CREATE' }, { module: 'RISK', action: 'EDIT' })
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 50 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(xlsx|xls|csv)$/i;
            if (!file.originalname.match(allowed)) {
                return callback(new Error('Sadece Excel (XLSX, XLS) veya CSV verileri yüklenebilir!'), false);
            }
            callback(null, true);
        }
    }))
    async uploadExcelData(
        @UploadedFile() file: Express.Multer.File,
        @Query('confirm') confirm: string,
        @Query('jobId') jobId?: string,
        @Request() req?: any
    ) {
        if (!file) {
            return { basari: false, mesaj: 'Dosya bulunamadı' };
        }
        validateUploadedFileSecurity(file, ['.xlsx', '.xls', '.csv']);
        const activeJobId = confirm === 'true'
            ? (jobId?.trim() || (typeof req?.headers?.['x-job-id'] === 'string' ? req.headers['x-job-id'].trim() : undefined))
            : undefined;
        const ownerId = req?.user?.id || '';

        try {
            if (activeJobId && this.jobProgress) {
                this.jobProgress.start(activeJobId, ownerId, 'Veri Entegrasyonu', 'Excel dosyası doğrulanıyor...');
                this.jobProgress.update(activeJobId, { percent: 8, stage: 'Excel dosyası okunuyor ve doğrulanıyor...' });
            }

            // Adım 1: Ön İnceleme (Pre-flight Check)
            const { report, mappedData } = await this.dataIngestionService.validateExcelData(file.buffer);

            // Eğer "confirm=true" parametresi gelmediyse (Sadece Rapor İsteği)
            if (confirm !== 'true') {
                return {
                    basari: report.is_valid,
                    mesaj: report.is_valid ? 'Dosya doğrulaması başarılı. Kaydetmek için onay verin.' : 'Dosya doğrulama hataları içeriyor.',
                    report: report
                };
            }

            // Adım 2: Kullanıcı Onayladıysa Kaydet
            if (!report.is_valid) {
                if (activeJobId && this.jobProgress) {
                    this.jobProgress.fail(activeJobId, 'Veri kalitesi doğrulamasını geçemeyen dosya yüklenemez.');
                }
                return {
                    basari: false,
                    mesaj: 'Veri kalitesi doğrulamasını geçemeyen dosya yüklenemez.',
                    report: report
                };
            }

            const totalRows = report.toplam_satir || (Array.isArray(mappedData) ? mappedData.length : mappedData?.rows?.length || 0);
            if (activeJobId && this.jobProgress) {
                this.jobProgress.update(activeJobId, {
                    percent: 12,
                    totalItems: totalRows,
                    processedItems: 0,
                    stage: `Kayıtlar veritabanına işleniyor (0 / ${totalRows.toLocaleString('tr-TR')})...`,
                });
            }

            const actor = req?.user?.displayName || req?.user?.username || 'Excel Veri Yükleme';
            const ingestionResult = await this.dataIngestionService.processAndLoadDataWithDetails(
                mappedData,
                actor,
                (processed, total) => {
                    if (!activeJobId || !this.jobProgress || total <= 0) return;
                    const ratio = Math.min(1, processed / total);
                    const pct = Math.round(12 + ratio * 50); // %12 -> %62
                    this.jobProgress.update(activeJobId, {
                        percent: pct,
                        processedItems: processed,
                        totalItems: total,
                        stage: `Kayıtlar veritabanına işleniyor (${processed.toLocaleString('tr-TR')} / ${total.toLocaleString('tr-TR')})...`,
                    });
                },
            );
            const basariliKayit = ingestionResult.processedCount;

            let complianceSummary: { screenedCustomers: number; sanctionMatches: number; masakNewCases: number } | undefined;
            if (ingestionResult.customerIds.length > 0 && (this.sanctionService || this.masakService)) {
                let screenedCustomers = 0;
                let sanctionMatches = 0;
                let masakNewCases = 0;
                try {
                    if (this.sanctionService) {
                        if (activeJobId && this.jobProgress) {
                            this.jobProgress.update(activeJobId, {
                                percent: 65,
                                stage: `Yaptırım listeleri taranıyor (${ingestionResult.customerIds.length.toLocaleString('tr-TR')} müşteri)...`,
                            });
                        }
                        const sanRes = await this.sanctionService.screenCustomersBatch(
                            ingestionResult.customerIds,
                            actor,
                            'VERI_YUKLEME_OTOMATIK'
                        );
                        screenedCustomers = sanRes?.tarananKayitSayisi || 0;
                        sanctionMatches = sanRes?.eslesmeSayisi || 0;
                    }
                    if (this.masakService) {
                        if (activeJobId && this.jobProgress) {
                            this.jobProgress.update(activeJobId, {
                                percent: 80,
                                stage: 'MASAK şüpheli işlem senaryoları analiz ediliyor...',
                            });
                        }
                        const masakRes = await this.masakService.scanForSuspiciousTransactions({
                            persist: true,
                            actor,
                        });
                        masakNewCases = masakRes?.yeni_vaka_sayisi || 0;
                    }
                    complianceSummary = { screenedCustomers, sanctionMatches, masakNewCases };
                } catch {
                    // Uyum taraması hatası veri yüklemeyi bloklamaz
                }
            }

            // Hesaplamaları otomatik olarak tetikleyelim ki arayüzde veriler güncellensin
            try {
                if (activeJobId && this.jobProgress) {
                    this.jobProgress.update(activeJobId, {
                        percent: 90,
                        stage: 'Risk göstergeleri ve stres senaryoları hesaplanıyor...',
                    });
                }
                await this.scenarioEngine.runAllScenarios();
            } catch (calcError) {
                const msg = `${basariliKayit} adet kayıt yüklendi fakat hesaplamalar tetiklenirken hata oluştu: ${calcError.message}`;
                if (activeJobId && this.jobProgress) {
                    this.jobProgress.complete(activeJobId, msg, { complianceSummary });
                }
                // Hata olsa dahi kayıtların yüklendiğini bildirmeliyiz
                return {
                    basari: true,
                    mesaj: msg,
                    report: report,
                    complianceSummary,
                };
            }

            const okMsg = `${basariliKayit} adet kayıt başarıyla sisteme yüklendi ve tüm risk göstergeleri yeniden hesaplandı.`;
            if (activeJobId && this.jobProgress) {
                this.jobProgress.complete(activeJobId, okMsg, { complianceSummary });
            }

            return {
                basari: true,
                mesaj: okMsg,
                report: report,
                complianceSummary,
            };

        } catch (error) {
            if (activeJobId && this.jobProgress) {
                this.jobProgress.fail(activeJobId, error?.message || 'Excel işlenirken beklenmeyen hata oluştu');
            }
            return {
                basari: false,
                mesaj: 'Excel işlenirken beklenmeyen hata oluştu',
                hata: error.message
            };
        }
    }

    /**
     * GET /risk/bddk-export/lyo
     * BDDK Haftalık LYO Cetveli
     */
    @Get('bddk-export/lyo')
    @RequirePermissions({ module: 'RISK', action: 'EXPORT' }, { module: 'RISK', action: 'VIEW' })
    async getBddkLyoExport() {
        return this.bddkService.generateWeeklyLiquidityReport();
    }

    /**
     * GET /risk/bddk-export/npl
     * BDDK Aylık NPL Cetveli
     */
    @Get('bddk-export/npl')
    @RequirePermissions({ module: 'RISK', action: 'EXPORT' }, { module: 'RISK', action: 'VIEW' })
    async getBddkNplExport() {
        return this.bddkService.generateMonthlyNplReport();
    }

    // ─── HAFTALIK LİKİDİTE YETERLİLİK ORANI (LYO) POZİSYON YÖNETİMİ ────

    private enrichLiquidityPosition(pos: any) {
        const nakit = Number(pos.nakit || 0);
        const likitVarlik = Number(pos.likit_varlik || 0);
        const kisaVadeli = Number(pos.kisa_vadeli_yukumluluk || 0);
        const teslimat30 = Number(pos.teslimat_yukumlulugu_30gun || 0);
        const toplamGiris = nakit + likitVarlik;
        const toplamCikis = kisaVadeli + teslimat30;
        const gunlukLyo = toplamCikis > 0 ? (toplamGiris / toplamCikis) * 100 : (toplamGiris > 0 ? 999 : 100);

        let riskSeviyesi: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
        let bddkMesaji = 'LYO Sağlıklı (Mevzuat Uyumlu)';
        if (gunlukLyo < 100) {
            riskSeviyesi = 'RED';
            bddkMesaji = 'KRİTİK İHLAL: Günlük LYO %100 asgari sınırının altında.';
        } else if (gunlukLyo < 120) {
            riskSeviyesi = 'YELLOW';
            bddkMesaji = 'BDDK BİLDİRİM EŞİĞİ: LYO %120 sınırının altında.';
        } else if (gunlukLyo < 200) {
            riskSeviyesi = 'YELLOW';
            bddkMesaji = 'ERKEN UYARI EŞİĞİ: LYO %200 sınırının altında.';
        }

        return {
            id: pos.id,
            tarih: pos.tarih,
            nakit,
            likit_varlik: likitVarlik,
            kisa_vadeli_yukumluluk: kisaVadeli,
            teslimat_yukumlulugu_30gun: teslimat30,
            toplam_giris: toplamGiris,
            toplam_cikis: toplamCikis,
            gunluk_lyo: Number(gunlukLyo.toFixed(2)),
            risk_seviyesi: riskSeviyesi,
            bddk_mesaji: bddkMesaji,
        };
    }

    private buildWeeklyLyoSummary(enrichedPositions: ReturnType<RiskController['enrichLiquidityPosition']>[]) {
        // Tarihe göre en güncel 7 günlük pozisyonun basit aritmetik ortalaması (BDDK Tebliğ Md. 4)
        const latestSeven = enrichedPositions.slice(0, 7);
        const gunSayisi = latestSeven.length;
        if (gunSayisi === 0) {
            return {
                haftalik_ortalama_lyo: 0,
                gun_sayisi: 0,
                uyum_durumu: 'VERI_YOK',
                risk_seviyesi: 'YELLOW',
                bddk_uyari_mesaji: 'Henüz günlük likidite pozisyonu girilmedi.',
                son_tarih: null,
            };
        }

        const avgLyo = latestSeven.reduce((acc, row) => acc + row.gunluk_lyo, 0) / gunSayisi;
        let uyumDurumu = 'UYUMLU';
        let riskSeviyesi: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
        let bddkMesaji = 'Haftalık basit aritmetik LYO ortalaması %200 üzerindedir (Mevzuat Uyumlu).';

        if (avgLyo < 100) {
            uyumDurumu = 'IHLAL';
            riskSeviyesi = 'RED';
            bddkMesaji = 'KRİTİK İHLAL: Haftalık ortalama LYO %100 asgari sınırının altında! 2 hafta içinde giderilmelidir (yılda en fazla 6 ihlal).';
        } else if (avgLyo < 120) {
            uyumDurumu = 'BDDK_BILDIRIM';
            riskSeviyesi = 'YELLOW';
            bddkMesaji = 'BDDK BİLDİRİM EŞİĞİ: Haftalık ortalama LYO %120 altında. Alınacak önlemlerle birlikte ivedilikle BDDK\'ya bildirilmelidir.';
        } else if (avgLyo < 200) {
            uyumDurumu = 'ERKEN_UYARI';
            riskSeviyesi = 'YELLOW';
            bddkMesaji = 'ERKEN UYARI EŞİĞİ: Haftalık ortalama LYO %200 altında. 6 hafta üst üste sürerse gerekçeler BDDK\'ya bildirilmelidir.';
        }

        return {
            haftalik_ortalama_lyo: Number(avgLyo.toFixed(2)),
            gun_sayisi: gunSayisi,
            uyum_durumu: uyumDurumu,
            risk_seviyesi: riskSeviyesi,
            bddk_uyari_mesaji: bddkMesaji,
            son_tarih: latestSeven[0].tarih,
        };
    }

    @Get('liquidity-positions')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getLiquidityPositions(@Query('days') days?: string) {
        const requestedTake = Math.min(Math.max(parseInt(days || '30', 10) || 30, 1), 365);
        const rows = await this.prisma.likiditePozisyonu.findMany({
            orderBy: { tarih: 'desc' },
            take: 365,
        });
        const allEnriched = rows.map((r) => this.enrichLiquidityPosition(r));
        const trackers = computeLyoRegulatoryTrackers(allEnriched);
        const weeklySummary = {
            ...this.buildWeeklyLyoSummary(allEnriched),
            ...trackers,
        };
        return { positions: allEnriched.slice(0, requestedTake), weeklySummary };
    }

    @Post('liquidity-positions')
    @RequirePermissions({ module: 'RISK', action: 'CREATE' }, { module: 'RISK', action: 'EDIT' })
    async saveLiquidityPosition(@Body() body: any, @Request() req?: any) {
        const dateRaw = String(body?.tarih || '').trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
            throw new BadRequestException('Geçerli bir tarih giriniz (YYYY-AA-GG).');
        }
        const tarih = new Date(`${dateRaw}T00:00:00.000Z`);
        if (isNaN(tarih.getTime())) {
            throw new BadRequestException('Tarih çözümlenemedi.');
        }

        const nakit = Number(body?.nakit ?? 0);
        const likit_varlik = Number(body?.likit_varlik ?? 0);
        const kisa_vadeli_yukumluluk = Number(body?.kisa_vadeli_yukumluluk ?? 0);
        const teslimat_yukumlulugu_30gun = Number(body?.teslimat_yukumlulugu_30gun ?? 0);

        for (const [k, v] of Object.entries({ nakit, likit_varlik, kisa_vadeli_yukumluluk, teslimat_yukumlulugu_30gun })) {
            if (!Number.isFinite(v) || v < 0) {
                throw new BadRequestException(`${k} alanı sıfır veya pozitif geçerli bir tutar olmalıdır.`);
            }
        }

        const saved = await this.prisma.likiditePozisyonu.upsert({
            where: { tarih },
            update: { nakit, likit_varlik, kisa_vadeli_yukumluluk, teslimat_yukumlulugu_30gun },
            create: { tarih, nakit, likit_varlik, kisa_vadeli_yukumluluk, teslimat_yukumlulugu_30gun },
        });

        try {
            await this.scenarioEngine.runAllScenarios();
            const lyoEnriched = this.enrichLiquidityPosition(saved);
            await this.alertService.checkLimitsAndCreateAlerts('LCR', lyoEnriched.gunluk_lyo, 'BAZ', lyoEnriched.risk_seviyesi);
        } catch {
            // Hesaplama motorunda uyarı hatası olsa dahi pozisyon kaydı korunur
        }

        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.username || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_LIKIDITE_POZISYONU_KAYDEDILDI',
            details: `${dateRaw} tarihli günlük likidite pozisyonu kaydedildi (Nakit+Likit: ₺${(nakit + likit_varlik).toLocaleString('tr-TR')}, Çıkış: ₺${(kisa_vadeli_yukumluluk + teslimat_yukumlulugu_30gun).toLocaleString('tr-TR')}).`,
            targetType: 'RiskLiquidity',
            targetId: saved.id,
        });

        const latestRows = await this.prisma.likiditePozisyonu.findMany({ orderBy: { tarih: 'desc' }, take: 365 });
        const allEnriched = latestRows.map((r) => this.enrichLiquidityPosition(r));
        const trackers = computeLyoRegulatoryTrackers(allEnriched);
        return {
            position: this.enrichLiquidityPosition(saved),
            weeklySummary: {
                ...this.buildWeeklyLyoSummary(allEnriched),
                ...trackers,
            },
        };
    }

    @Delete('liquidity-positions/:id')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'DELETE' }, { module: 'RISK', action: 'APPROVE' })
    async deleteLiquidityPosition(@Param('id') id: string, @Request() req?: any) {
        const existing = await this.prisma.likiditePozisyonu.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Likidite pozisyonu bulunamadı.');
        await this.prisma.likiditePozisyonu.delete({ where: { id } });

        try {
            await this.scenarioEngine.runAllScenarios();
        } catch {
            // Sessizce geç
        }

        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.username || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_LIKIDITE_POZISYONU_SILINDI',
            details: `${existing.tarih.toISOString().split('T')[0]} tarihli likidite pozisyonu silindi.`,
            targetType: 'RiskLiquidity',
            targetId: id,
        });

        return { deleted: true };
    }

    // ─── GERÇEK TFŞ BİLANÇO / ÖZ KAYNAK & ÇOKLU STRES KARŞILAŞTIRMA ─────

    @Get('balance-sheet')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getBalanceSheet() {
        const [latestRow, historyRow, latestLyoRows, activeContractsCount] = await Promise.all([
            this.prisma.auditParameter.findUnique({ where: { code: BALANCE_SHEET_PARAM_CODE } }),
            this.prisma.auditParameter.findUnique({ where: { code: BALANCE_SHEET_HISTORY_CODE } }),
            this.prisma.likiditePozisyonu.findMany({ orderBy: { tarih: 'desc' }, take: 7 }),
            this.prisma.sozlesme.count({ where: { durum: 'AKTIF' } }),
        ]);

        let current: any = null;
        if (latestRow?.value) {
            try {
                current = JSON.parse(latestRow.value);
            } catch {
                current = null;
            }
        }

        let history: any[] = [];
        if (historyRow?.value) {
            try {
                const parsed = JSON.parse(historyRow.value);
                if (Array.isArray(parsed)) history = parsed;
            } catch {
                history = [];
            }
        }

        let previewKpis: Record<string, any> = {};
        if (this.riskEngine) {
            const [eq, fin, liab] = await Promise.all([
                this.riskEngine.calculateSingleKpi('OZKAYNAK_YETERLILIK'),
                this.riskEngine.calculateSingleKpi('FINANSMAN_LIMITI'),
                this.riskEngine.calculateSingleKpi('MALI_YUKUMLULUK_OZKAYNAK'),
            ]);
            previewKpis = {
                OZKAYNAK_YETERLILIK: eq,
                FINANSMAN_LIMITI: fin,
                MALI_YUKUMLULUK_OZKAYNAK: liab,
            };
        }

        return {
            current,
            history,
            previewKpis,
            dataCompleteness: {
                hasBalanceSheet: Boolean(current && Number(current.hesaplananOzkaynak) > 0),
                lyoDaysLast7: latestLyoRows.length,
                hasCompleteWeeklyLyo: latestLyoRows.length >= 7,
                activeContractsCount,
            },
        };
    }

    @Post('balance-sheet')
    @RequirePermissions({ module: 'RISK', action: 'CREATE' }, { module: 'RISK', action: 'EDIT' })
    async saveBalanceSheet(@Body() body: any, @Request() req?: any) {
        const dateRaw = String(body?.donemTarihi || new Date().toISOString().split('T')[0]).trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
            throw new BadRequestException('Geçerli bir bilanço dönem tarihi giriniz (YYYY-AA-GG).');
        }

        const odenmisSermaye = Number(body?.odenmisSermaye ?? 0);
        const yedekAkceler = Number(body?.yedekAkceler ?? 0);
        const gecmisYilKarZarar = Number(body?.gecmisYilKarZarar ?? 0);
        const donemNetKarZarar = Number(body?.donemNetKarZarar ?? 0);
        const sermayeBenzeriKrediler = Number(body?.sermayeBenzeriKrediler ?? 0);
        const indirimKalemleri = Number(body?.indirimKalemleri ?? 0);
        const tasarrufFonHavuzu = Number(body?.tasarrufFonHavuzu ?? 0);
        const bankaVeDisMaliYukumluluk = Number(body?.bankaVeDisMaliYukumluluk ?? 0);

        if (!Number.isFinite(odenmisSermaye) || odenmisSermaye <= 0) {
            throw new BadRequestException('Ödenmiş sermaye sıfırdan büyük geçerli bir tutar olmalıdır.');
        }

        for (const [key, val] of Object.entries({
            yedekAkceler,
            sermayeBenzeriKrediler,
            indirimKalemleri,
            tasarrufFonHavuzu,
            bankaVeDisMaliYukumluluk,
        })) {
            if (!Number.isFinite(val) || val < 0) {
                throw new BadRequestException(`${key} alanı negatif olmayan geçerli bir tutar olmalıdır.`);
            }
        }
        if (!Number.isFinite(gecmisYilKarZarar) || !Number.isFinite(donemNetKarZarar)) {
            throw new BadRequestException('Kâr/Zarar kalemleri geçerli sayısal tutar olmalıdır.');
        }

        const computedEquity = computeEquityFromSnapshot({
            odenmisSermaye,
            yedekAkceler,
            gecmisYilKarZarar,
            donemNetKarZarar,
            sermayeBenzeriKrediler,
            indirimKalemleri,
        });
        if (computedEquity <= 0) {
            throw new BadRequestException('Hesaplanan net öz kaynak tutarı sıfırdan büyük olmalıdır.');
        }

        const actor = req?.user?.displayName || req?.user?.username || req?.user?.id || 'Risk Yöneticisi';
        const snapshot = await saveBalanceSheetSnapshot(
            this.prisma,
            {
                donemTarihi: dateRaw,
                odenmisSermaye,
                yedekAkceler,
                gecmisYilKarZarar,
                donemNetKarZarar,
                sermayeBenzeriKrediler,
                indirimKalemleri,
                tasarrufFonHavuzu,
                bankaVeDisMaliYukumluluk,
                kaynak: 'GERCEK_BILANCO',
            },
            actor
        );

        try {
            await this.scenarioEngine.runAllScenarios();
            if (this.riskEngine) {
                for (const kpiCode of ['OZKAYNAK_YETERLILIK', 'FINANSMAN_LIMITI', 'MALI_YUKUMLULUK_OZKAYNAK']) {
                    const res = await this.riskEngine.calculateSingleKpi(kpiCode);
                    if (res) {
                        await this.alertService.checkLimitsAndCreateAlerts(kpiCode, Number(res.deger), 'BAZ', res.risk_seviyesi);
                    }
                }
            }
        } catch {
            // Hesaplama motorundaki ikincil uyarı hatası bilanço kaydını bozmaz
        }

        await this.auditLogService.createLog({
            user: actor,
            action: 'RISK_BILANCO_OZKAYNAK_KAYDEDILDI',
            details: `${dateRaw} dönemli TFŞ bilanço verisi kaydedildi (Öz Kaynak: ₺${snapshot.hesaplananOzkaynak.toLocaleString('tr-TR')}, Fon Havuzu: ₺${snapshot.tasarrufFonHavuzu.toLocaleString('tr-TR')}, Dış Borç: ₺${snapshot.bankaVeDisMaliYukumluluk.toLocaleString('tr-TR')}).`,
            targetType: 'RiskBalanceSheet',
            targetId: dateRaw,
        });

        return this.getBalanceSheet();
    }

    @Get('scenarios/compare')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async compareStressScenarios() {
        if (!this.riskEngine) {
            return { scenarios: [], rows: [], bilanco_kaynagi: 'LIKIDITE_FALLBACK' };
        }

        const profiles = [
            { code: 'BAZ', label: 'Baz Senaryo', params: { iptal_artis: 0, gecikme_artis: 0, teslimat_artis: 0, likidite_dusus: 0 } },
            { code: 'ILIMLI_STRES', label: 'Ilımlı Makro Stres', params: { iptal_artis: 0.15, gecikme_artis: 0.15, teslimat_artis: 0.15, likidite_dusus: 0.10 } },
            { code: 'AGIR_STRES', label: 'Ağır Konjonktürel Stres', params: { iptal_artis: 0.30, gecikme_artis: 0.35, teslimat_artis: 0.30, likidite_dusus: 0.25 } },
        ];

        const [bazList, ilimliList, agirList] = await Promise.all(
            profiles.map((p) => this.riskEngine!.calculateAllKpis(p.params))
        );

        const byCode = (list: any[]) => new Map(list.map((r) => [r.kpi_kodu, r]));
        const ilimliMap = byCode(ilimliList);
        const agirMap = byCode(agirList);

        const rank = (lvl?: string) => (lvl === 'RED' ? 3 : lvl === 'YELLOW' ? 2 : 1);
        const rows = bazList.map((b) => {
            const m = ilimliMap.get(b.kpi_kodu);
            const a = agirMap.get(b.kpi_kodu);
            const bazVal = Number(b.deger || 0);
            const agirVal = Number(a?.deger || 0);
            const maxRank = Math.max(rank(b.risk_seviyesi), rank(m?.risk_seviyesi), rank(a?.risk_seviyesi));
            const worstLevel = maxRank === 3 ? 'RED' : maxRank === 2 ? 'YELLOW' : 'GREEN';
            return {
                kpi_kodu: b.kpi_kodu,
                baz: { deger: Number(bazVal.toFixed(2)), risk_seviyesi: b.risk_seviyesi },
                ilimli: { deger: Number(Number(m?.deger || 0).toFixed(2)), risk_seviyesi: m?.risk_seviyesi || 'GREEN' },
                agir: { deger: Number(agirVal.toFixed(2)), risk_seviyesi: a?.risk_seviyesi || 'GREEN' },
                delta_agir: Number((agirVal - bazVal).toFixed(2)),
                en_kritik_seviye: worstLevel,
                ozkaynak_kaynagi: b.detay?.ozkaynak_kaynagi || null,
            };
        });

        const equityRow = bazList.find((r) => r.kpi_kodu === 'OZKAYNAK_YETERLILIK');
        return {
            scenarios: profiles.map((p) => ({ code: p.code, label: p.label, params: p.params })),
            rows,
            bilanco_kaynagi: equityRow?.detay?.ozkaynak_kaynagi || 'LIKIDITE_FALLBACK',
        };
    }
    /**
     * GET /risk/limits
     * Risk limit listesini döner
     */
    @Get('limits')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getLimits(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        const { page: p, pageSize: ps, skip, take } = parsePaginationParams({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });

        const safeSortBy = sortBy && ALLOWED_LIMIT_SORT_FIELDS.has(sortBy) ? sortBy : undefined;
        const safeSortDir = sortDir === 'desc' ? 'desc' : 'asc';
        const total = await this.prisma.riskLimit.count();
        const items = await this.prisma.riskLimit.findMany({
            include: { kpi: true },
            orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { kpi_kodu: 'asc' },
            skip,
            take,
        });

        return buildPaginatedResponse(items, total, p, ps);
    }

    /**
     * POST /risk/limits
     * Belirli limit eşik değerlerini günceller (girdi doğrulama + WORM AuditLog)
     */
    @Post('limits')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'APPROVE' })
    async updateLimit(@Body() body: { id: string; esik_deger: number }, @Request() req?: any) {
        const { id, esik_deger } = body || {};
        if (!id || typeof id !== 'string') {
            throw new BadRequestException('Limit ID zorunludur.');
        }
        const numericVal = Number(esik_deger);
        if (!Number.isFinite(numericVal) || numericVal < 0) {
            throw new BadRequestException('Geçerli ve sıfırdan küçük olmayan bir eşik değeri giriniz.');
        }
        const existing = await this.prisma.riskLimit.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Risk limiti bulunamadı.');

        const updated = await this.prisma.riskLimit.update({
            where: { id },
            data: { esik_deger: numericVal },
            include: { kpi: true }
        });

        const actor = req?.user?.displayName || req?.user?.username || req?.user?.id || 'Risk Yöneticisi';
        await this.auditLogService.createLog({
            user: actor,
            action: 'RISK_LIMIT_GUNCELLENDI',
            details: `${updated.kpi_kodu} (${updated.seviye}) eşik değeri ${Number(existing.esik_deger)} → ${numericVal} olarak güncellendi.`,
            targetType: 'RiskLimit',
            targetId: id,
        });

        return updated;
    }

    // ─── RİSK YÖNETİMİ KADROSU (TEFTİŞ MODÜLÜNDEN BAĞIMSIZ) ──────────
    @Get('staff')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskStaff() {
        const users = await this.prisma.user.findMany({
            where: {
                isDeleted: false,
                OR: [
                    { department: { contains: 'Risk' } },
                    {
                        roles: {
                            some: {
                                role: {
                                    code: { in: ['RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'RISK_VIEWER', 'RISK_YONETICISI', 'RISK_UZMANI'] }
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
                certifications: true,
                trainings: { where: { isDeleted: false }, select: { hours: true } },
            },
            orderBy: { displayName: 'asc' }
        });

        return users.map((u) => ({
            id: u.id,
            username: u.username,
            displayName: u.displayName,
            name: u.displayName,
            email: u.email,
            department: u.department || 'Risk Yönetimi Müdürlüğü',
            title: u.title || 'Risk Yönetimi Uzmanı',
            phoneNumber: u.phoneNumber || '',
            registerNumber: u.registerNumber || '',
            jobStartDate: u.jobStartDate || '',
            isActive: u.isActive,
            status: u.isActive ? 'Aktif' : 'Pasif',
            certifications: u.certifications,
            cpeHours: (u.trainings || []).reduce((acc, t) => acc + Number(t.hours || 0), 0),
        }));
    }

    @Post('staff')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async createRiskStaff(@Body() body: any, @Request() req?: any) {
        const displayName = (body.displayName || body.name || '').trim();
        if (!displayName) throw new BadRequestException('Ad Soyad zorunludur.');
        const trMap: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u' };
        const baseUsername = (body.username || displayName)
            .split('')
            .map((c: string) => trMap[c] || c)
            .join('')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '.')
            .replace(/^\.+|\.+$/g, '') || `risk_${Date.now()}`;
        const dup = await this.prisma.user.findUnique({ where: { username: baseUsername } });
        const username = dup ? `${baseUsername}.${Date.now().toString().slice(-4)}` : baseUsername;

        const created = await this.prisma.user.create({
            data: {
                username,
                displayName,
                email: body.email || `${username}@emlakkatilimtfs.com.tr`,
                department: body.department || 'Risk Yönetimi Müdürlüğü',
                title: body.title || 'Risk Yönetimi Uzmanı',
                phoneNumber: body.phoneNumber || null,
                registerNumber: body.registerNumber || null,
                jobStartDate: body.jobStartDate || new Date().toISOString().split('T')[0],
                certifications: typeof body.certifications === 'string' ? body.certifications : (Array.isArray(body.certifications) ? JSON.stringify(body.certifications) : null),
                isActive: true,
            }
        });

        const role = await this.prisma.role.findFirst({ where: { code: { in: [body.roleCode || 'RISK_ANALYST', 'RISK_ANALYST', 'RISK_MANAGER'] } } });
        if (role) {
            await this.prisma.userRole.create({ data: { userId: created.id, roleId: role.id } }).catch(() => {});
        }

        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_PERSONELI_EKLENDI',
            details: `Risk Yönetimi Müdürlüğü kadrosuna yeni personel eklendi: ${created.displayName}`,
            targetType: 'RiskStaff',
            targetId: created.id,
        });
        return created;
    }

    @Put('staff/:id')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async updateRiskStaff(@Param('id') id: string, @Body() body: any, @Request() req?: any) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user || user.isDeleted) throw new NotFoundException('Personel bulunamadı.');
        const data: any = {};
        if (body.displayName || body.name) data.displayName = body.displayName || body.name;
        if (body.title !== undefined) data.title = body.title;
        if (body.department !== undefined) data.department = body.department;
        if (body.email !== undefined) data.email = body.email;
        if (body.phoneNumber !== undefined) data.phoneNumber = body.phoneNumber;
        if (body.registerNumber !== undefined) data.registerNumber = body.registerNumber;
        if (body.jobStartDate !== undefined) data.jobStartDate = body.jobStartDate;
        if (body.certifications !== undefined) {
            data.certifications = typeof body.certifications === 'string' ? body.certifications : JSON.stringify(body.certifications);
        }
        if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);

        const updated = await this.prisma.user.update({ where: { id }, data });
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_PERSONELI_GUNCELLENDI',
            details: `Risk personeli güncellendi: ${updated.displayName}`,
            targetType: 'RiskStaff',
            targetId: id,
        });
        return updated;
    }

    // ─── RİSK İŞLEM LOGLARI (TEFTİŞ /audit/logs BAĞIMSIZ) ────────────
    @Get('logs')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskLogs(@Query('limit') limit?: string) {
        const take = Math.min(Math.max(parseInt(limit || '100', 10) || 100, 1), 500);
        const items = await this.prisma.auditLog.findMany({
            where: {
                OR: [
                    { targetType: { startsWith: 'Risk' } },
                    { action: { startsWith: 'RISK_' } },
                    { action: { contains: 'SENARYO' } },
                ]
            },
            orderBy: { date: 'desc' },
            take,
        });
        return { data: items, total: items.length };
    }

    @Post('logs')
    @RequirePermissions({ module: 'RISK', action: 'EDIT' }, { module: 'RISK', action: 'CREATE' }, { module: 'RISK', action: 'VIEW' })
    async createRiskLog(@Body() body: { action: string; details: string; targetType?: string; targetId?: string }, @Request() req?: any) {
        const actor = req?.user?.displayName || req?.user?.username || req?.user?.id || 'Risk Kullanıcısı';
        return this.auditLogService.createLog({
            user: actor,
            action: body.action || 'RISK_ISLEM',
            details: body.details || '',
            targetType: body.targetType || 'RiskScenario',
            targetId: body.targetId,
        });
    }

    // ─── RİSK ÇÖP KUTUSU (GERÇEK ARŞİV / KAPALI KAYITLAR) ─────────────
    @Get('trash')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' })
    async getRiskTrash() {
        const archivedAlerts = await this.prisma.uyari.findMany({
            where: { durum: 'ARCHIVED' },
            orderBy: { tarih: 'desc' },
            take: 100,
        });
        return archivedAlerts.map((a) => ({
            id: a.uyari_id,
            entityType: 'alert',
            type: 'Risk Uyarısı',
            code: a.kpi_kodu,
            title: a.mesaj,
            deletedBy: 'Risk Yöneticisi',
            deletedAt: a.tarih,
            reason: a.kapanisGerekcesi || 'Arşivlendi',
        }));
    }

    @Post('trash/:entityType/:id/restore')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'EDIT' })
    async restoreRiskTrash(@Param('entityType') entityType: string, @Param('id') id: string, @Request() req?: any) {
        if (entityType === 'alert') {
            await this.prisma.uyari.update({ where: { uyari_id: id }, data: { durum: 'OPEN' } });
        } else {
            throw new BadRequestException('Geçersiz kayıt türü.');
        }
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_KAYIT_GERI_YUKLENDI',
            details: `Risk çöp kutusundan geri yüklendi (${entityType}:${id})`,
            targetType: 'RiskTrash',
            targetId: id,
        });
        return { restored: true };
    }

    @Delete('trash/empty')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'DELETE' })
    async emptyRiskTrash(@Request() req?: any) {
        const res = await this.prisma.uyari.deleteMany({ where: { durum: 'ARCHIVED' } });
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_COP_KUTUSU_BOSALTILDI',
            details: `Risk çöp kutusu boşaltıldı (${res.count} kayıt).`,
            targetType: 'RiskTrash',
            targetId: 'EMPTY',
        });
        return { totalDeleted: res.count };
    }

    @Delete('trash/:entityType/:id/permanent')
    @RequirePermissions({ module: 'RISK', action: 'APPROVE' }, { module: 'RISK', action: 'DELETE' })
    async permanentDeleteRiskTrash(@Param('entityType') entityType: string, @Param('id') id: string, @Request() req?: any) {
        if (entityType === 'alert') {
            const rec = await this.prisma.uyari.findFirst({ where: { uyari_id: id, durum: 'ARCHIVED' } });
            if (!rec) throw new NotFoundException('Arşivlenmiş uyarı bulunamadı.');
            await this.prisma.uyari.delete({ where: { uyari_id: id } });
        } else {
            throw new BadRequestException('Geçersiz kayıt türü.');
        }
        await this.auditLogService.createLog({
            user: req?.user?.displayName || req?.user?.id || 'Risk Yöneticisi',
            action: 'RISK_KAYIT_KALICI_SILINDI',
            details: `Risk çöp kutusundan kalıcı silindi (${entityType}:${id})`,
            targetType: 'RiskTrash',
            targetId: id,
        });
        return { deleted: true };
    }
}
