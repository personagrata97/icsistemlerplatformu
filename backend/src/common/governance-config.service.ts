import { Injectable, Logger, OnModuleInit, BadRequestException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from './prisma.service';
import {
    GovernanceConfig,
    DEFAULT_GOVERNANCE_CONFIG,
    RuleDiffProposal,
    getActiveGovernanceConfig,
    setActiveGovernanceConfig,
    deepMergeConfig,
} from './governance-config.types';
import { computeAuditLogHash } from './audit-log-chain.util';
import { ORG, syncOrgFromGovernance } from './org-config';
import { syncReportTypesFromGovernance } from './report-types';

const MONTHS_TR: Record<string, number> = {
    'ocak': 1, 'şubat': 2, 'subat': 2, 'mart': 3, 'nisan': 4,
    'mayıs': 5, 'mayis': 5, 'haziran': 6, 'temmuz': 7, 'ağustos': 8,
    'agustos': 8, 'eylül': 9, 'eylul': 9, 'ekim': 10, 'kasım': 11, 'kasim': 11, 'aralık': 12, 'aralik': 12,
};

@Injectable()
export class GovernanceConfigService implements OnModuleInit {
    private readonly logger = new Logger(GovernanceConfigService.name);

    constructor(private readonly prisma: PrismaService) {}

    async onModuleInit() {
        await this.reloadActiveConfig();
    }

    private computeHash(config: GovernanceConfig): string {
        return crypto.createHash('sha256').update(JSON.stringify(config)).digest('hex');
    }

    private validateConfig(config: GovernanceConfig): void {
        if (!config.identity?.companyName?.trim() || !config.identity?.companyFullName?.trim()) {
            throw new BadRequestException('Kurum kısa adı ve tam ünvanı boş olamaz.');
        }
        if (config.identity.bodyFontSizePt < 8 || config.identity.bodyFontSizePt > 14) {
            throw new BadRequestException('Gövde yazı puntosu 8 ile 14 arasında olmalıdır.');
        }
        if (config.workflow.coolingOffAssignmentYears < 0 || config.workflow.coolingOffConsultingYears < 0) {
            throw new BadRequestException('Bağımsızlık bekleme süreleri negatif olamaz.');
        }
        const seenPrefixes = new Set<string>();
        for (const rt of config.reportTypes || []) {
            if (!rt.key || !rt.label) {
                throw new BadRequestException('Rapor türü tanımında key ve label zorunludur.');
            }
            if (rt.prefix !== null && rt.prefix !== '') {
                const p = rt.prefix.trim().toLocaleUpperCase('tr-TR');
                if (p.length !== 3) {
                    throw new BadRequestException(`Rapor öneki ("${p}") yeknesaklık gereği tam 3 karakter olmalıdır (veya numarasız raporlar için boş bırakılmalıdır).`);
                }
                if (seenPrefixes.has(p)) {
                    throw new BadRequestException(`Tekrarlayan rapor öneki tespit edildi: "${p}".`);
                }
                seenPrefixes.add(p);
                rt.prefix = p;
            } else {
                rt.prefix = null;
            }
        }
    }

    private applyConfigToRuntime(config: GovernanceConfig): void {
        setActiveGovernanceConfig(config);
        const active = getActiveGovernanceConfig();
        syncOrgFromGovernance(active.identity);
        syncReportTypesFromGovernance(active.reportTypes);
    }

    async reloadActiveConfig(): Promise<GovernanceConfig> {
        try {
            const activeRow = await this.prisma.governanceConfigVersion.findFirst({
                where: { status: 'ACTIVE' },
                orderBy: { versionNumber: 'desc' },
            });

            if (activeRow) {
                const parsed = JSON.parse(activeRow.configJson);
                const merged = deepMergeConfig(DEFAULT_GOVERNANCE_CONFIG, parsed);
                this.applyConfigToRuntime(merged);
                return merged;
            }

            // İlk kurulumda varsayılan v1 aktif konfigürasyonu veritabanına seed et
            const initialHash = this.computeHash(DEFAULT_GOVERNANCE_CONFIG);
            await this.prisma.governanceConfigVersion.create({
                data: {
                    versionNumber: 1,
                    title: 'Varsayılan Kurumsal Mevzuat Konfigürasyonu (v1.0)',
                    status: 'ACTIVE',
                    configJson: JSON.stringify(DEFAULT_GOVERNANCE_CONFIG),
                    configHash: initialHash,
                    changeSummary: 'Başlangıç mevzuat kuralları otomatik yüklendi (Bulgu Takip, Politika, Metodoloji).',
                    createdByName: 'Sistem',
                    publishedByName: 'Sistem',
                    publishedAt: new Date(),
                },
            });
            this.applyConfigToRuntime(DEFAULT_GOVERNANCE_CONFIG);
            return DEFAULT_GOVERNANCE_CONFIG;
        } catch (err: any) {
            this.logger.warn(`Aktif yönetişim konfigürasyonu yüklenemedi, güvenli varsayılan kullanılıyor: ${err.message}`);
            this.applyConfigToRuntime(DEFAULT_GOVERNANCE_CONFIG);
            return DEFAULT_GOVERNANCE_CONFIG;
        }
    }

    async getActiveConfigWithMeta() {
        const activeRow = await this.prisma.governanceConfigVersion.findFirst({
            where: { status: 'ACTIVE' },
            orderBy: { versionNumber: 'desc' },
        });
        return {
            config: getActiveGovernanceConfig(),
            meta: activeRow
                ? {
                      id: activeRow.id,
                      versionNumber: activeRow.versionNumber,
                      title: activeRow.title,
                      status: activeRow.status,
                      configHash: activeRow.configHash,
                      sourceDocumentId: activeRow.sourceDocumentId,
                      changeSummary: activeRow.changeSummary,
                      publishedByName: activeRow.publishedByName,
                      publishedAt: activeRow.publishedAt,
                  }
                : null,
        };
    }

    async getVersions() {
        return this.prisma.governanceConfigVersion.findMany({
            orderBy: { versionNumber: 'desc' },
            take: 50,
            select: {
                id: true,
                versionNumber: true,
                title: true,
                status: true,
                configHash: true,
                sourceDocumentId: true,
                changeSummary: true,
                createdByName: true,
                publishedByName: true,
                publishedAt: true,
                createdAt: true,
            },
        });
    }

    async getVersionDetail(id: string) {
        const row = await this.prisma.governanceConfigVersion.findUnique({ where: { id } });
        if (!row) throw new NotFoundException('Konfigürasyon versiyonu bulunamadı.');
        return { ...row, config: JSON.parse(row.configJson) };
    }

    async saveOrPublishConfig(
        payload: {
            config: Partial<GovernanceConfig>;
            title?: string;
            changeSummary?: string;
            sourceDocumentId?: string;
            publish?: boolean;
        },
        user: any,
    ) {
        const current = getActiveGovernanceConfig();
        const merged = deepMergeConfig(current, payload.config);
        this.validateConfig(merged);

        const maxVer = await this.prisma.governanceConfigVersion.aggregate({ _max: { versionNumber: true } });
        const nextVersion = (maxVer._max.versionNumber || 0) + 1;
        const hash = this.computeHash(merged);
        const publishNow = payload.publish !== false;
        const actorName = user?.displayName || user?.username || 'Yönetici';

        const createOp = this.prisma.governanceConfigVersion.create({
            data: {
                versionNumber: nextVersion,
                title: payload.title || `Kurumsal Parametre Güncellemesi v${nextVersion}`,
                status: publishNow ? 'ACTIVE' : 'DRAFT',
                configJson: JSON.stringify(merged),
                configHash: hash,
                sourceDocumentId: payload.sourceDocumentId || null,
                changeSummary: payload.changeSummary || 'Yönetici tarafından güncellendi.',
                createdById: user?.id || null,
                createdByName: actorName,
                ...(publishNow
                    ? {
                          publishedById: user?.id || null,
                          publishedByName: actorName,
                          publishedAt: new Date(),
                      }
                    : {}),
            },
        });

        const txResults = publishNow
            ? await this.prisma.$transaction([
                  this.prisma.governanceConfigVersion.updateMany({
                      where: { status: 'ACTIVE' },
                      data: { status: 'ARCHIVED' },
                  }),
                  createOp,
              ])
            : [null, await createOp];
        const created = txResults[txResults.length - 1] as any;

        if (publishNow) {
            this.applyConfigToRuntime(merged);
        }

        await this.prisma.auditLog.create({
            data: {
                user: actorName,
                action: publishNow ? 'Yönetişim Parametreleri Yayınlandı' : 'Yönetişim Taslağı Oluşturuldu',
                details: `Versiyon #${nextVersion}: ${created.title} (${created.changeSummary || ''})`,
                targetType: 'GovernanceConfig',
                targetId: created.id,
            },
        });

        return { version: created, config: merged };
    }

    async publishDraftOrRollback(versionId: string, user: any, isRollback = false) {
        const target = await this.prisma.governanceConfigVersion.findUnique({ where: { id: versionId } });
        if (!target) throw new NotFoundException('Hedef konfigürasyon versiyonu bulunamadı.');
        if (!isRollback && target.status !== 'DRAFT') throw new BadRequestException('Yalnızca taslak sürüm yayımlanabilir.');

        const parsed = JSON.parse(target.configJson);
        const merged = deepMergeConfig(DEFAULT_GOVERNANCE_CONFIG, parsed);
        this.validateConfig(merged);

        const actorName = user?.displayName || user?.username || 'Yönetici';

        if (isRollback) {
            // Rollback'i geçmiş silmeden yeni versiyon numarası ile yayınlayarak tam denetim izi tut
            return this.saveOrPublishConfig(
                {
                    config: merged,
                    title: `Geri Alma (v${target.versionNumber} Restorasyonu)`,
                    changeSummary: `v${target.versionNumber} (${target.title}) konfigürasyonuna geri dönüldü.`,
                    sourceDocumentId: target.sourceDocumentId || undefined,
                    publish: true,
                },
                user,
            );
        }

        await this.prisma.$transaction([
            this.prisma.governanceConfigVersion.updateMany({
                where: { status: 'ACTIVE' },
                data: { status: 'ARCHIVED' },
            }),
            this.prisma.governanceConfigVersion.update({
                where: { id: versionId },
                data: {
                    status: 'ACTIVE',
                    publishedById: user?.id || null,
                    publishedByName: actorName,
                    publishedAt: new Date(),
                },
            }),
        ]);

        this.applyConfigToRuntime(merged);
        await this.prisma.auditLog.create({
            data: {
                user: actorName,
                action: 'Yönetişim Taslağı Yayınlandı',
                details: `v${target.versionNumber} (${target.title}) canlıya alındı.`,
                targetType: 'GovernanceConfig',
                targetId: versionId,
            },
        });

        return { version: target, config: merged };
    }

    async exportConfigBundle() {
        const { config, meta } = await this.getActiveConfigWithMeta();
        const bundle = {
            format: 'ICSISTEMLER_AIRGAPPED_GOVERNANCE_BUNDLE',
            exportedAt: new Date().toISOString(),
            schemaVersion: config.schemaVersion,
            versionNumber: meta?.versionNumber || 1,
            sha256: this.computeHash(config),
            config,
        };
        return bundle;
    }

    async importConfigBundle(bundle: any, user: any) {
        if (!bundle || !bundle.config) {
            throw new BadRequestException('Geçersiz konfigürasyon paketi (.json): "config" alanı bulunamadı.');
        }
        const merged = deepMergeConfig(DEFAULT_GOVERNANCE_CONFIG, bundle.config);
        this.validateConfig(merged);

        if (!bundle.sha256 || typeof bundle.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(bundle.sha256)) {
            throw new BadRequestException('Konfigürasyon paketinde geçerli SHA-256 bütünlük özeti (sha256) zorunludur.');
        }
        const actualHash = crypto.createHash('sha256').update(JSON.stringify(bundle.config)).digest('hex');
        if (actualHash !== bundle.sha256) {
            throw new BadRequestException('Konfigürasyon paketi bütünlük doğrulaması (SHA-256) başarısız! Dosya değiştirilmiş veya bozulmuş olabilir.');
        }

        return this.saveOrPublishConfig(
            {
                config: merged,
                title: `İçe Aktarılan Kurumsal Paket (v${bundle.versionNumber || '?'})`,
                changeSummary: `Air-gapped JSON paketinden içe aktarıldı (${bundle.exportedAt || 'tarihsiz'}).`,
                publish: true,
            },
            user,
        );
    }

    // =========================================================================
    // %100 ŞİRKET İÇİ (AIR-GAPPED) DETERMINİSTİK MEVZUAT DOKÜMANI AYRIŞTIRICI
    // =========================================================================
    // Dış internet, OpenAI, Anthropic, Gemini vb. HİÇBİR dış servise bağlanmaz.
    // Yalnızca sunucu RAM'inde mammoth (.docx) ve pdf-parse (.pdf) kullanır.
    // Tespit ettiği farkları öneri paketi (RuleDiffProposal[]) olarak döner.
    // =========================================================================
    async extractPlainTextLocal(buffer: Buffer, originalName: string): Promise<string> {
        const ext = path.extname(originalName).toLowerCase();
        if (ext === '.docx') {
            const mammoth = require('mammoth');
            const res = await mammoth.extractRawText({ buffer });
            return res?.value || '';
        }
        if (ext === '.pdf') {
            const pdfParseMod = require('pdf-parse');
            if (typeof pdfParseMod === 'function') {
                const res = await pdfParseMod(buffer);
                return res?.text || '';
            }
            if (pdfParseMod?.PDFParse) {
                const parser = new pdfParseMod.PDFParse({ data: buffer });
                const res = await parser.getText();
                return res?.text || '';
            }
            return '';
        }
        if (ext === '.txt' || ext === '.md') {
            return buffer.toString('utf8');
        }
        throw new BadRequestException('Desteklenen doküman formatları: .docx, .pdf, .txt, .md');
    }

    analyzeProcedureTextDeterministically(rawText: string): {
        extractedCharCount: number;
        diffs: RuleDiffProposal[];
        matchedSections: string[];
    } {
        const text = (rawText || '').replace(/\r/g, '\n').replace(/[ \t]+/g, ' ');
        const current = getActiveGovernanceConfig();
        const diffs: RuleDiffProposal[] = [];
        const matchedSections: string[] = [];

        // 1. Bağımsızlık Bekleme Süreleri
        const assignMatch = text.match(/(?:görev\s+yaptığı|görevlendirildiği|çalıştığı)\s+birim[^.\n]{0,80}?(\d+)\s*yıl/i);
        if (assignMatch) {
            matchedSections.push('Bağımsızlık (Görev Bekleme Süresi)');
            const val = parseInt(assignMatch[1], 10);
            if (!isNaN(val) && val > 0 && val <= 10 && val !== current.workflow.coolingOffAssignmentYears) {
                diffs.push({
                    path: 'workflow.coolingOffAssignmentYears',
                    section: 'İş Akışı & Bağımsızlık',
                    label: 'Görev Yapılan Birimde Denetim Bekleme Süresi (Yıl)',
                    currentValue: current.workflow.coolingOffAssignmentYears,
                    proposedValue: val,
                    evidenceSnippet: assignMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
        }

        const consultMatch = text.match(/danışmanlık[^.\n]{0,80}?(\d+)\s*yıl/i);
        if (consultMatch) {
            matchedSections.push('Bağımsızlık (Danışmanlık Bekleme Süresi)');
            const val = parseInt(consultMatch[1], 10);
            if (!isNaN(val) && val > 0 && val <= 10 && val !== current.workflow.coolingOffConsultingYears) {
                diffs.push({
                    path: 'workflow.coolingOffConsultingYears',
                    section: 'İş Akışı & Bağımsızlık',
                    label: 'Danışmanlık Sonrası Güvence Denetimi Bekleme Süresi (Yıl)',
                    currentValue: current.workflow.coolingOffConsultingYears,
                    proposedValue: val,
                    evidenceSnippet: consultMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
        }

        // 2. Yıl Sonu Blackout Dönemi (örn: 1 Aralık - 15 Ocak)
        const blackoutMatch = text.match(/(\d{1,2})\s*(Aralık|Kasım)\s*[-–—ila]+\s*(\d{1,2})\s*(Ocak|Şubat)/i);
        if (blackoutMatch) {
            matchedSections.push('Bulgu Takip (Yıl Sonu Raporlama Kısıtı)');
            const sDay = parseInt(blackoutMatch[1], 10);
            const sMonth = MONTHS_TR[blackoutMatch[2].toLocaleLowerCase('tr-TR')] || 12;
            const eDay = parseInt(blackoutMatch[3], 10);
            const eMonth = MONTHS_TR[blackoutMatch[4].toLocaleLowerCase('tr-TR')] || 1;
            if (
                sDay !== current.findingPolicy.yearEndBlackoutStartDay ||
                sMonth !== current.findingPolicy.yearEndBlackoutStartMonth ||
                eDay !== current.findingPolicy.yearEndBlackoutEndDay ||
                eMonth !== current.findingPolicy.yearEndBlackoutEndMonth
            ) {
                diffs.push({
                    path: 'findingPolicy.yearEndBlackout',
                    section: 'Bulgu Takip Prosedürü',
                    label: 'Yıl Sonu Aksiyon Tarihi Kısıt Dönemi',
                    currentValue: `${current.findingPolicy.yearEndBlackoutStartDay}.${current.findingPolicy.yearEndBlackoutStartMonth} – ${current.findingPolicy.yearEndBlackoutEndDay}.${current.findingPolicy.yearEndBlackoutEndMonth}`,
                    proposedValue: { yearEndBlackoutStartDay: sDay, yearEndBlackoutStartMonth: sMonth, yearEndBlackoutEndDay: eDay, yearEndBlackoutEndMonth: eMonth },
                    evidenceSnippet: blackoutMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
        }

        // 3. Yazı Tipi / Punto (Arial 10)
        const fontMatch = text.match(/\b(Arial|Calibri|Times New Roman)\b[^.\n]{0,40}?(\d{1,2})\s*(?:pt|punto)/i);
        if (fontMatch) {
            matchedSections.push('Raporlama Biçim Standardı (Yazı Tipi & Punto)');
            const fontName = fontMatch[1] as 'Arial' | 'Calibri' | 'Times New Roman';
            const fontSize = parseInt(fontMatch[2], 10);
            if (fontName !== current.identity.fontFamily) {
                diffs.push({
                    path: 'identity.fontFamily',
                    section: 'Kurumsal Rapor Standardı',
                    label: 'Rapor Gövde Yazı Tipi',
                    currentValue: current.identity.fontFamily,
                    proposedValue: fontName,
                    evidenceSnippet: fontMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
            if (fontSize >= 8 && fontSize <= 14 && fontSize !== current.identity.bodyFontSizePt) {
                diffs.push({
                    path: 'identity.bodyFontSizePt',
                    section: 'Kurumsal Rapor Standardı',
                    label: 'Rapor Gövde Punto Boyutu',
                    currentValue: current.identity.bodyFontSizePt,
                    proposedValue: fontSize,
                    evidenceSnippet: fontMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
        }

        // 4. Resmi 3-Harfli Rapor Önekleri (Örn: ŞUB-YYYY-NN veya ŞUB-2026-01)
        const prefixRegex = /\b([A-ZÇĞİÖŞÜ]{3})-(?:YYYY|20\d{2})-(?:NN|\d{2})\b/g;
        const foundPrefixes = new Set<string>();
        let m: RegExpExecArray | null;
        while ((m = prefixRegex.exec(text)) !== null) {
            foundPrefixes.add(m[1].toLocaleUpperCase('tr-TR'));
        }
        if (foundPrefixes.size > 0) {
            matchedSections.push(`Rapor Kod Formatı (${Array.from(foundPrefixes).join(', ')})`);
            const existingPrefixes = new Set(current.reportTypes.map(r => r.prefix).filter(Boolean));
            const newPrefixes = Array.from(foundPrefixes).filter(p => !existingPrefixes.has(p));
            if (newPrefixes.length > 0) {
                diffs.push({
                    path: 'reportTypes.newPrefixes',
                    section: 'Rapor Numaralandırma Standardı',
                    label: 'Dokümanda Yeni 3-Harfli Rapor Öneği Tespit Edildi',
                    currentValue: Array.from(existingPrefixes),
                    proposedValue: newPrefixes,
                    evidenceSnippet: `Dokümanda geçen yeni kodlar: ${newPrefixes.join(', ')}`,
                    confidence: 'MEDIUM',
                });
            }
        }

        // 5. Kalite Güvence Periyotları (Dış değerlendirme X yıl)
        const extQaMatch = text.match(/(?:dış\s+kalite|bağımsız\s+dış\s+değerlendirme)[^.\n]{0,80}?(\d+)\s*yıl/i);
        if (extQaMatch) {
            matchedSections.push('Kalite Güvence Periyodu');
            const val = parseInt(extQaMatch[1], 10);
            if (!isNaN(val) && val > 0 && val <= 10 && val !== current.samplingAndRisk.externalQualityReviewYears) {
                diffs.push({
                    path: 'samplingAndRisk.externalQualityReviewYears',
                    section: 'Kalite Güvence',
                    label: 'Dış Kalite Değerlendirme Periyodu (Yıl)',
                    currentValue: current.samplingAndRisk.externalQualityReviewYears,
                    proposedValue: val,
                    evidenceSnippet: extQaMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
        }

        // 6. Birim Aksiyon Yanıt Süresi (iş günü / gün)
        const respDaysMatch = text.match(/(?:aksiyon\s+plan[ıi]|mutabakat\s+yanıt)[^.\n]{0,80}?(\d+)\s*(?:iş\s*)?gün/i);
        if (respDaysMatch) {
            matchedSections.push('Mutabakat / Aksiyon Planı Süresi');
            const val = parseInt(respDaysMatch[1], 10);
            if (!isNaN(val) && val >= 1 && val <= 60 && val !== current.findingPolicy.unitResponseDeadlineDays) {
                diffs.push({
                    path: 'findingPolicy.unitResponseDeadlineDays',
                    section: 'Bulgu Takip Prosedürü',
                    label: 'Birim Yanıt / Aksiyon Planı Süresi (Gün)',
                    currentValue: current.findingPolicy.unitResponseDeadlineDays,
                    proposedValue: val,
                    evidenceSnippet: respDaysMatch[0].trim(),
                    confidence: 'MEDIUM',
                });
            }
        }

        // 7. İç Kalite Güvence Periyodu (Yıl)
        const intQaMatch = text.match(/(?:iç\s+kalite|periyodik\s+iç\s+değerlendirme)[^.\n]{0,80}?(\d+)\s*yıl/i);
        if (intQaMatch) {
            matchedSections.push('İç Kalite Değerlendirme Periyodu');
            const val = parseInt(intQaMatch[1], 10);
            if (!isNaN(val) && val >= 1 && val <= 10 && val !== current.samplingAndRisk.internalQualityReviewYears) {
                diffs.push({
                    path: 'samplingAndRisk.internalQualityReviewYears',
                    section: 'Kalite Güvence',
                    label: 'İç Kalite Değerlendirme Periyodu (Yıl)',
                    currentValue: current.samplingAndRisk.internalQualityReviewYears,
                    proposedValue: val,
                    evidenceSnippet: intQaMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
        }

        // 8. Yıllık Sürekli Eğitim (CPE) Hedefi (Saat)
        const cpeMatch = text.match(/(?:sürekli\s+eğitim|CPE)[^.\n]{0,80}?(\d+)\s*saat/i);
        if (cpeMatch) {
            matchedSections.push('Yıllık Eğitim (CPE) Hedefi');
            const val = parseInt(cpeMatch[1], 10);
            if (!isNaN(val) && val >= 10 && val <= 200 && val !== current.samplingAndRisk.annualCpeTargetHours) {
                diffs.push({
                    path: 'samplingAndRisk.annualCpeTargetHours',
                    section: 'Yetkinlik & Eğitim',
                    label: 'Yıllık CPE Eğitim Hedefi (Saat)',
                    currentValue: current.samplingAndRisk.annualCpeTargetHours,
                    proposedValue: val,
                    evidenceSnippet: cpeMatch[0].trim(),
                    confidence: 'HIGH',
                });
            }
        }

        // 9. Şube Denetimlerinde Azami Bulgu Süresi (60 + ek gün)
        const branchMaxMatch = text.match(/şube\s+denetim[^.\n]{0,80}?(?:azami|en\s+fazla)\s*(\d+)\s*gün/i);
        if (branchMaxMatch) {
            matchedSections.push('Şube Bulgu Azami Süresi');
            const totalDays = parseInt(branchMaxMatch[1], 10);
            if (!isNaN(totalDays) && totalDays >= 60 && totalDays <= 180) {
                const bonus = totalDays - 60;
                if (bonus !== current.findingPolicy.branchBonusDays) {
                    diffs.push({
                        path: 'findingPolicy.branchBonusDays',
                        section: 'Bulgu Takip Prosedürü',
                        label: 'Şube Denetimi Ek Gün Payı (60 + Ek Gün)',
                        currentValue: current.findingPolicy.branchBonusDays,
                        proposedValue: bonus,
                        evidenceSnippet: branchMaxMatch[0].trim(),
                        confidence: 'MEDIUM',
                    });
                }
            }
        }

        return {
            extractedCharCount: text.length,
            diffs,
            matchedSections,
        };
    }

    // =========================================================================
    // KENDİ KENDİNİ DENETLEYEN & ONARAN BÜTÜNLÜK MOTORU (SELF-HEALING WATCHDOG)
    // =========================================================================
    async runSystemIntegrityAuditAndRepair(dryRun: boolean, user: any) {
        const findings: Array<{
            code: string;
            severity: 'CRITICAL' | 'WARNING' | 'INFO';
            title: string;
            affectedCount: number;
            repairedCount: number;
            details: string;
        }> = [];
        const actorName = user?.displayName || user?.username || 'Oto-Onarım Motoru';

        // 1. AuditLog kriptografik hash zinciri kontrolü (1000'lik parçalarla bellek-dostu sayfalama)
        let brokenLinks = 0;
        let expectedPrevHash = '0';
        let checkedLogCount = 0;
        let lastLogId: string | undefined = undefined;
        const BATCH_SIZE = 1000;
        while (true) {
            const batch: any[] = await this.prisma.auditLog.findMany({
                orderBy: { id: 'asc' },
                take: BATCH_SIZE,
                ...(lastLogId ? { cursor: { id: lastLogId }, skip: 1 } : {}),
            });
            if (batch.length === 0) break;
            for (const log of batch) {
                if (!log.hash || log.hash === '0') continue;
                const prevInvalid = Boolean(log.previousHash && log.previousHash !== expectedPrevHash);
                const contentInvalid = computeAuditLogHash(log.previousHash || expectedPrevHash, log) !== log.hash;
                if (prevInvalid || contentInvalid) brokenLinks++;
                expectedPrevHash = log.hash;
                checkedLogCount++;
            }
            lastLogId = batch[batch.length - 1].id;
            if (batch.length < BATCH_SIZE) break;
        }
        findings.push({
            code: 'LOG_CHAIN_INTEGRITY',
            severity: brokenLinks > 0 ? 'CRITICAL' : 'INFO',
            title: 'Denetim İzi (AuditLog) Kriptografik Zincir Bütünlüğü',
            affectedCount: brokenLinks,
            repairedCount: 0, // Zincir bütünlüğü manuel müdahale gerektirir; sessizce değiştirilmez
            details: brokenLinks > 0
                ? `${checkedLogCount} kayıttan ${brokenLinks} adedinde hash zinciri veya içerik uyuşmazlığı tespit edildi.`
                : `${checkedLogCount} log kaydı doğrulandı.`,
        });

        // 2. Gözden Geçirme Süresi Geçen Şirket Mevzuat Dokümanlarını Revizyonda Olarak İşaretle
        const activeDocs = await this.prisma.companyDocument.findMany({ where: { durum: 'Yürürlükte' } });
        const now = new Date();
        const expiredDocIds: string[] = [];
        for (const d of activeDocs) {
            const baseDate = d.sonGozdenGecirmeTarihi || d.yururlukTarihi;
            const nextReview = new Date(baseDate);
            nextReview.setMonth(nextReview.getMonth() + (d.gozdenGecirmePeriyodu || 12));
            if (nextReview < now) expiredDocIds.push(d.id);
        }
        let repairedDocs = 0;
        if (!dryRun && expiredDocIds.length > 0) {
            const res = await this.prisma.companyDocument.updateMany({
                where: { id: { in: expiredDocIds } },
                data: { durum: 'Revizyonda' },
            });
            repairedDocs = res.count;
        }
        findings.push({
            code: 'EXPIRED_COMPANY_DOCS',
            severity: expiredDocIds.length > 0 ? 'WARNING' : 'INFO',
            title: 'Gözden Geçirme Süresi Dolmuş Mevzuat Dokümanları',
            affectedCount: expiredDocIds.length,
            repairedCount: repairedDocs,
            details: expiredDocIds.length > 0 ? `${expiredDocIds.length} dokümanın periyodik gözden geçirme tarihi geçmiş.` : 'Tüm yürürlükteki dokümanlar güncel.',
        });

        // 3. Audit.team JSON ile AuditTeamMember tablosu senkronizasyonu (toplu sorgu, N+1 yok)
        const audits = await this.prisma.audit.findMany({
            where: { isDeleted: false },
            include: { teamMembers: { where: { aktif: true } } },
            take: 1000,
        });
        let teamMismatchCount = 0;
        let syncedTeamCount = 0;
        const missingPairs: Array<{ auditId: string; userId: string }> = [];
        const candidateUserIds = new Set<string>();
        for (const a of audits) {
            let teamIds: string[] = [];
            if (typeof a.team === 'string' && a.team.trim()) {
                try {
                    const parsed = JSON.parse(a.team);
                    if (Array.isArray(parsed)) {
                        teamIds = parsed.map((m: any) => (typeof m === 'string' ? m : m?.id)).filter(Boolean);
                    }
                } catch {}
            }
            const existingIds = new Set(a.teamMembers.map(tm => tm.userId));
            const missingIds = teamIds.filter(uid => !existingIds.has(uid));
            if (missingIds.length > 0) {
                teamMismatchCount += missingIds.length;
                for (const uid of missingIds) {
                    candidateUserIds.add(uid);
                    missingPairs.push({ auditId: a.id, userId: uid });
                }
            }
        }
        if (!dryRun && missingPairs.length > 0) {
            const validUsers = await this.prisma.user.findMany({
                where: { id: { in: Array.from(candidateUserIds) } },
                select: { id: true },
            });
            const validUserSet = new Set(validUsers.map((u) => u.id));
            const toInsert = missingPairs
                .filter((p) => validUserSet.has(p.userId))
                .map((p) => ({ auditId: p.auditId, userId: p.userId, rol: 'MUFETTIS', planlananGun: 0, aktif: true }));
            if (toInsert.length > 0) {
                const res = await this.prisma.auditTeamMember.createMany({ data: toInsert });
                syncedTeamCount = res.count;
            }
        }
        findings.push({
            code: 'AUDIT_TEAM_SYNC',
            severity: teamMismatchCount > 0 ? 'WARNING' : 'INFO',
            title: 'Denetim Ekibi (JSON <-> İlişkisel Tablo) Senkronizasyonu',
            affectedCount: teamMismatchCount,
            repairedCount: syncedTeamCount,
            details: teamMismatchCount > 0 ? `${teamMismatchCount} eksik ekip üyesi ilişkisi tespit edildi.` : 'Tüm denetim ekipleri senkronize.',
        });

        // 4. Vadesi Geçmiş Takip/Açık Bulguların Eskalasyon / Durum Kontrolü
        const overdueFindings = await this.prisma.finding.findMany({
            where: {
                isDeleted: false,
                dueDate: { lt: now },
                status: { in: ['Açık', 'Takip Ediliyor'] },
            },
            select: { id: true },
        });
        let overdueRepaired = 0;
        if (!dryRun && overdueFindings.length > 0) {
            const res = await this.prisma.finding.updateMany({
                where: { id: { in: overdueFindings.map(f => f.id) } },
                data: { status: 'Süresi Geçti' },
            });
            overdueRepaired = res.count;
        }
        findings.push({
            code: 'OVERDUE_FINDINGS_SYNC',
            severity: overdueFindings.length > 0 ? 'WARNING' : 'INFO',
            title: 'Vadesi Geçmiş Açık Bulgular',
            affectedCount: overdueFindings.length,
            repairedCount: overdueRepaired,
            details: overdueFindings.length > 0 ? `${overdueFindings.length} bulgunun aksiyon vadesi geçmiş durumda.` : 'Vadesi gecikmiş güncellenmemiş bulgu yok.',
        });

        if (!dryRun) {
            await this.prisma.auditLog.create({
                data: {
                    user: actorName,
                    action: 'Sistem Bütünlük & Oto-Onarım Çalıştırıldı',
                    details: JSON.stringify(findings.map(f => `${f.code}: ${f.repairedCount}/${f.affectedCount}`)),
                    targetType: 'System',
                    targetId: 'GOVERNANCE_WATCHDOG',
                },
            });
        }

        return {
            checkedAt: now.toISOString(),
            dryRun,
            summary: {
                totalChecks: findings.length,
                issuesFound: findings.reduce((s, f) => s + f.affectedCount, 0),
                repaired: findings.reduce((s, f) => s + f.repairedCount, 0),
            },
            findings,
        };
    }
}
