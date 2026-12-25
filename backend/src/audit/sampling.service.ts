import { gorulebilirDenetim } from './audit-access.util';
import { DENETIM } from './denetim-durumu';
import { BULGU } from './finding-workflow';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomInt } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { buildPaginatedResponse, PaginationParams, parsePaginationParams } from '../common/pagination.util';
import { TabloSatiri, tabloSatirlariniOku } from '../common/spreadsheet.util';
import { AuditLogService } from '../common/logs/audit-log.service';
import { CalculateSampleSizeDto, DatabaseSampleDto, FileSampleConfigDto, RecordSampleResultsDto } from './dto/sampling.dto';
import {
    nitelikOrneklemBuyuklugu, nitelikUstSinir, parasalBirimOrneklemBuyuklugu, rngOlustur,
} from './sampling/sampling-math';
import {
    ISTATISTIKSEL_YONTEMLER, kurallariUygula, ornekleSec, OrneklemeYontemi, SecimKurali, yontemCoz,
} from './sampling/sampling-selection';
import { IHLAL_KOLONU, KuralEvreniService, SONUC_KOLONU, TUTAR_KOLONU } from './sampling/kural-evreni.service';
import { ornekleDenetlenebilir } from './sampling/rules/kural-motoru';
import { SAVINGS_FINANCE_RULES } from './savings-finance-rules';
import { KagitService } from './kagit/kagit.service';
import { aramaKosulu } from '../common/arama';

/** Örneklem oluşturma, sonuç girme ve bulguya dönüştürmenin serbest olduğu denetim durumları */
const ACIK_DENETIM_DURUMLARI: string[] = [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.SAHADA];

const DONEM_ETIKETLERI = {
    AUTO: 'sözleşme tarihine göre',
    PRE_2025: '30.05.2025 öncesi',
    POST_2025: '30.05.2025 ve sonrası',
} as const;

interface SecimParametreleri {
    kaynak: 'DOSYA' | 'VERITABANI';
    yontem: OrneklemeYontemi;
    istenen: number;
    kurallar?: SecimKurali[];
    grupKolonu?: string;
    tutarKolonu?: string;
    siralamaVar?: boolean;
    /** Yalnızca aykırı kayıtlardan seçim yapıldıysa sonuç evrene genellenemez. */
    yalnizcaAykirilar?: boolean;
}

export interface OrneklemDegerlendirmesi {
    observedDeviationRate: number;
    upperDeviationRate: number | null;
    precisionRate: number | null;
    confidenceIntervalLower: null;
    confidenceIntervalUpper: null;
    projectedPopulationErrors: number | null;
    sampleAdequacy: 'Yeterli' | 'Yetersiz' | null;
    /** null: seçim yöntemi istatistiksel sonuç çıkarmaya uygun değil */
    kabul: boolean | null;
}

/** Listede seçilen kayıtların kendisi taşınmaz; binlerce satırlık JSON olabilir. */
const LISTE_ALANLARI = Object.fromEntries(
    Object.keys(Prisma.AuditSampleScalarFieldEnum).filter(a => a !== 'selectedItems').map(a => [a, true]),
) as Record<Exclude<Prisma.AuditSampleScalarFieldEnum, 'selectedItems'>, true>;

@Injectable()
export class SamplingService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly kagitlar: KagitService,
        private readonly auditLogService: AuditLogService,
        private readonly kuralEvreni: KuralEvreniService,
    ) { }

    async getAll(filtre: PaginationParams & { auditId?: string; method?: string; status?: string; conclusions?: string; search?: string }, user: any) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(filtre);
        const siralanabilir = new Set(['created_at', 'title', 'method', 'status', 'sampleSize', 'populationSize', 'deviationsFound']);
        const yontemler = filtre.method?.split(',').filter(Boolean).map(yontemCoz);
        const durumlar = filtre.status?.split(',').filter(Boolean);
        const where: Prisma.AuditSampleWhereInput = {
            audit: gorulebilirDenetim(user),
            ...(filtre.auditId && { auditId: filtre.auditId }),
            ...(yontemler?.length && { method: { in: yontemler } }),
            ...(durumlar?.length && { status: { in: durumlar } }),
            ...(filtre.conclusions && { conclusions: { in: filtre.conclusions.split(',') } }),
            ...aramaKosulu(filtre.search, ['title', 'audit.title', 'audit.auditCode']),
        };
        const [items, total] = await Promise.all([
            this.prisma.auditSample.findMany({
                where, skip, take,
                select: { ...LISTE_ALANLARI, audit: { select: { id: true, title: true, auditCode: true } } },
                orderBy: sortBy && siralanabilir.has(sortBy) ? { [sortBy]: sortDir } : { created_at: 'desc' },
            }),
            this.prisma.auditSample.count({ where }),
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getById(id: string, user: any) {
        const sample = await this.prisma.auditSample.findFirst({
            where: { id, audit: gorulebilirDenetim(user) },
            include: { audit: { select: { id: true, title: true, auditCode: true, status: true, department: true } } },
        });
        if (!sample) throw new NotFoundException('Örneklem bulunamadı.');
        return sample;
    }

    async getStats() {
        const [toplam, durumlar, kabul] = await Promise.all([
            this.prisma.auditSample.count(),
            this.prisma.auditSample.groupBy({ by: ['status'], _count: { _all: true } }),
            this.prisma.auditSample.count({ where: { conclusions: 'Kabul' } }),
        ]);
        const say = (d: string) => durumlar.find(x => x.status === d)?._count._all ?? 0;
        return { total: toplam, selected: say('Seçildi'), completed: say('Tamamlandı'), convertedToFinding: say('Bulguya Dönüştürüldü'), accepted: kabul };
    }

    getRules() {
        return SAVINGS_FINANCE_RULES.map(k => ({ ...k, ornekleDenetlenebilir: ornekleDenetlenebilir(k.id) }));
    }

    calculateSampleSize(dto: CalculateSampleSizeDto) {
        const guvenDuzeyi = dto.guvenDuzeyi / 100;
        if (dto.yontem === 'PARASAL') {
            const orneklem = parasalBirimOrneklemBuyuklugu({
                guvenDuzeyi, defterDegeri: dto.defterDegeri as number,
                tolereEdilebilirTutar: dto.tolereEdilebilirTutar as number, beklenenTutar: dto.beklenenTutar ?? 0,
            });
            return { sampleSize: dto.evren ? Math.min(orneklem, dto.evren) : orneklem, allowedDeviations: null };
        }
        const sonuc = nitelikOrneklemBuyuklugu({
            guvenDuzeyi, tolereEdilebilirOran: (dto.tolereEdilebilirOran as number) / 100,
            beklenenOran: (dto.beklenenOran ?? 0) / 100, evren: dto.evren,
        });
        return { sampleSize: sonuc.orneklem, allowedDeviations: sonuc.izinVerilenSapma };
    }

    /** Yüklenen evren dosyasından örneklem seçer ve dosyayı denetimin çalışma kâğıtlarına ekler. */
    async createFromFile(config: FileSampleConfigDto, file: Express.Multer.File, user: any) {
        await this.acikDenetim(config.auditId);
        const satirlar = tabloSatirlariniOku(file.buffer, file.originalname);
        const kurallar = config.rules ?? [];
        const parametreler: SecimParametreleri = {
            kaynak: 'DOSYA', yontem: yontemCoz(config.method), istenen: config.sampleSize, kurallar,
            grupKolonu: config.stratifiedColumn || undefined, tutarKolonu: config.monetaryColumn || undefined,
            siralamaVar: kurallar.some(k => k.type === 'sort'),
        };
        const tohum = randomInt(1, 2 ** 31 - 1);
        const secim = this.sec(satirlar, parametreler, tohum);
        const calismaKagidi = await this.kagitlar.evreniSakla(config.auditId, file, config.title, user);

        const sample = await this.prisma.auditSample.create({
            data: {
                ...this.ortakAlanlar(config, parametreler, tohum, satirlar, user),
                title: config.title,
                populationSize: secim.evren.length,
                sampleSize: secim.secilen.length,
                selectedItems: JSON.stringify(secim.secilen),
                notes: `${kurallar.some(k => k.type === 'filter')
                    ? `Dosyadaki ${this.adet(satirlar.length)} kayıttan filtreye uyan ${this.adet(secim.evren.length)} kayıt evreni oluşturdu.`
                    : `Dosyadaki ${this.adet(satirlar.length)} kaydın tamamı evrene alındı.`} ${secim.aciklama}`,
                populationWorkpaperId: calismaKagidi.id,
            },
        });
        await this.logla(user, 'Örneklem Oluşturuldu', `"${sample.title}": ${this.adet(sample.populationSize)} kayıttan ${sample.method} yöntemiyle ${sample.sampleSize} kayıt seçildi.`, sample);
        return sample;
    }

    /** Sözleşme, teslimat veya ödeme tablosunu mevzuat kurallarıyla denetleyip örneklem seçer. */
    async createFromDatabase(dto: DatabaseSampleDto, user: any) {
        await this.acikDenetim(dto.auditId);
        const kuralId = dto.ruleId && dto.ruleId !== 'ALL' ? dto.ruleId : undefined;
        const kural = kuralId ? SAVINGS_FINANCE_RULES.find(k => k.id === kuralId) : undefined;
        const donemModu = dto.periodMode ?? 'AUTO';
        const { satirlar, kapsamDisi } = await this.kuralEvreni.olustur({
            kaynak: dto.sourceTable, durumFiltresi: dto.statusFilter, kuralId, donemModu,
        });
        if (satirlar.length === 0) {
            throw new BadRequestException(kapsamDisi > 0
                ? `Taranan ${this.adet(kapsamDisi)} kaydın hiçbiri seçilen kuralın kapsamında değil.`
                : 'Seçilen veri kaynağında kayıt bulunamadı.');
        }

        const aykirilar = satirlar.filter(s => s[SONUC_KOLONU] === 'AYKIRI');
        const eksikler = satirlar.filter(s => s[SONUC_KOLONU] === 'VERİ EKSİK').length;
        if (dto.onlyViolations && aykirilar.length === 0) {
            throw new BadRequestException(`Kurala aykırı kayıt bulunamadı (${this.adet(satirlar.length)} kayıt tarandı${eksikler > 0 ? `, ${this.adet(eksikler)} kayıtta karar için gereken veri eksik` : ''}).`);
        }

        const tutarKolonu = TUTAR_KOLONU[dto.sourceTable];
        const yontem = dto.onlyViolations ? 'Yargısal' : yontemCoz(dto.method);
        const parametreler: SecimParametreleri = {
            kaynak: 'VERITABANI', yontem, istenen: dto.sampleSize, tutarKolonu,
            grupKolonu: dto.stratifiedColumn || undefined, yalnizcaAykirilar: Boolean(dto.onlyViolations),
            ...(yontem === 'Yargısal' && { siralamaVar: true, kurallar: [{ type: 'sort' as const, column: tutarKolonu, direction: 'desc' as const }] }),
        };
        const evren = dto.onlyViolations ? aykirilar : satirlar;
        const tohum = randomInt(1, 2 ** 31 - 1);
        const secim = this.sec(evren, parametreler, tohum);
        const say = (sonuc: string) => secim.secilen.filter(s => s[SONUC_KOLONU] === sonuc).length;
        const sapma = say('AYKIRI');
        const eksik = say('VERİ EKSİK');

        const temel = this.ortakAlanlar(dto, parametreler, tohum, evren, user);
        const taslak = { ...temel, populationSize: evren.length, sampleSize: secim.secilen.length };
        // Verisi eksik kayıtlar incelenmeden sapma oranı hesaplanmaz.
        const degerlendirme = eksik === 0 ? this.degerlendir(taslak, sapma) : null;
        const kaynakAdi = { SOZLESME: 'Sözleşme', TESLIMAT: 'Teslimat', ODEME: 'Ödeme' }[dto.sourceTable];

        const sample = await this.prisma.auditSample.create({
            data: {
                ...taslak,
                title: kural ? `[${kural.code}] ${kural.title} — ${kaynakAdi} Örneklemi` : `Mevzuat Kuralları: ${kaynakAdi} Örneklemi`,
                selectedItems: JSON.stringify(secim.secilen),
                ruleId: kural?.id,
                deviationsFound: sapma,
                testResult: [
                    sapma > 0 ? `${sapma} kayıtta kural aykırılığı var.` : 'İncelenebilen kayıtlarda kural aykırılığı yok.',
                    eksik > 0 ? `${eksik} kayıtta karar için gereken veri eksik; bu kayıtları dosyasından inceleyin.` : '',
                ].filter(Boolean).join(' '),
                notes: [
                    `Taranan kayıt: ${this.adet(satirlar.length)}; aykırı: ${this.adet(aykirilar.length)}; veri eksik: ${this.adet(eksikler)}.`,
                    kapsamDisi > 0 ? `Kural kapsamı dışındaki ${this.adet(kapsamDisi)} kayıt evrene alınmadı.` : '',
                    `Kural dönemi: ${DONEM_ETIKETLERI[donemModu]}.`,
                    secim.aciklama,
                ].filter(Boolean).join(' '),
                ...(degerlendirme && this.istatistikAlanlari(degerlendirme)),
            },
        });
        await this.logla(user, 'Veritabanından Örneklem Oluşturuldu', `"${sample.title}": ${this.adet(evren.length)} kayıttan ${sample.sampleSize} kayıt seçildi, ${sapma} aykırılık.`, sample);
        return sample;
    }

    /** Evren dosyası yeniden yüklendiğinde aynı tohumla seçimi tekrarlar ve sonucu karşılaştırır. */
    async verifySelection(id: string, file: Express.Multer.File, user: any) {
        const sample = await this.getById(id, user);
        if (!sample.secimParametreleri || sample.tohum === null || !sample.selectedItems) {
            throw new BadRequestException('Bu örneklemin seçim bilgileri kayıtlı değil; doğrulama yapılamaz.');
        }
        const parametreler: SecimParametreleri = JSON.parse(sample.secimParametreleri);
        if (parametreler.kaynak !== 'DOSYA') {
            throw new BadRequestException('Seçim doğrulama yalnızca dosyadan oluşturulan örneklemlerde yapılabilir.');
        }
        const satirlar = tabloSatirlariniOku(file.buffer, file.originalname);
        if (this.ozet(satirlar) !== sample.evrenOzeti) {
            return { verified: false, message: 'Seçim doğrulanamadı: yüklenen dosya, örneklemin seçildiği evrenle aynı değil.' };
        }
        const ayni = JSON.stringify(this.sec(satirlar, parametreler, sample.tohum).secilen) === sample.selectedItems;
        return {
            verified: ayni,
            message: ayni ? `Seçim doğrulandı: aynı ${sample.sampleSize} kayıt seçildi.` : 'Seçim doğrulanamadı: kayıtlı örneklem yeniden üretilen seçimden farklı.',
        };
    }

    async recordResults(id: string, dto: RecordSampleResultsDto, user: any) {
        const sample = await this.getById(id, user);
        this.acikDurum(sample.audit.status);
        if (sample.findingId) throw new ConflictException('Bulguya dönüştürülmüş örneklemin sonucu değiştirilemez.');

        const duzeltme = sample.status === 'Tamamlandı';
        const gerekce = dto.gerekce?.trim() ?? '';
        if (duzeltme && gerekce.length < 10) throw new BadRequestException('Kaydedilmiş sonucu değiştirmek için en az 10 karakterlik gerekçe yazın.');

        const degerlendirme = this.degerlendir(sample, dto.deviationsFound);
        const oneri = degerlendirme.kabul === null ? null : degerlendirme.kabul ? 'Kabul' : 'Red';
        const kanaat = dto.conclusions || oneri;
        if (!kanaat) {
            throw new BadRequestException('Bu seçim yöntemi istatistiksel sonuç üretmez; kanaatinizi belirtin.');
        }
        if (oneri && kanaat !== oneri && (dto.testResult ?? '').length < 20) {
            throw new BadRequestException(`İstatistiksel sonuç "${oneri}" iken "${kanaat}" kanaati veriyorsunuz; gerekçenizi değerlendirme alanına yazın (en az 20 karakter).`);
        }
        const guncel = await this.prisma.auditSample.update({
            where: { id },
            data: {
                deviationsFound: dto.deviationsFound, testResult: dto.testResult || null, conclusions: kanaat,
                status: 'Tamamlandı', ...this.istatistikAlanlari(degerlendirme),
            },
        });
        await this.logla(user, duzeltme ? 'Örneklem Sonucu Düzeltildi' : 'Örneklem Sonucu Kaydedildi', `"${sample.title}": ${dto.deviationsFound} sapma, kanaat: ${kanaat}.${duzeltme ? ` Önceki: ${sample.deviationsFound ?? 0} sapma, ${sample.conclusions ?? '-'}. Gerekçe: ${gerekce}` : ''}`, sample);
        return guncel;
    }

    async delete(id: string, user: any) {
        const sample = await this.getById(id, user);
        this.acikDurum(sample.audit.status);
        if (sample.status !== 'Seçildi') {
            throw new ConflictException('Sonucu kaydedilmiş veya bulguya dönüştürülmüş örneklem silinemez.');
        }
        await this.prisma.auditSample.delete({ where: { id } });
        await this.logla(user, 'Örneklem Silindi', `"${sample.title}" başlıklı, ${sample.method} yöntemiyle seçilen örneklem silindi.`, sample);
        return { id };
    }

    async convertToFinding(id: string, user: any) {
        const sample = await this.getById(id, user);
        if (sample.findingId) throw new ConflictException('Bu örneklem için zaten bir bulgu oluşturulmuş.');
        this.acikDurum(sample.audit.status);
        if (!sample.deviationsFound) throw new BadRequestException('Sapma bulunmayan örneklemden bulgu oluşturulamaz.');

        const kural = SAVINGS_FINANCE_RULES.find(r => r.id === sample.ruleId);
        const kayitlar: TabloSatiri[] = sample.selectedItems ? JSON.parse(sample.selectedItems) : [];
        const aykirilar = kayitlar.filter(k => k && k[SONUC_KOLONU] === 'AYKIRI');
        const liste = aykirilar.slice(0, 10)
            .map((k, i) => `${i + 1}. ${k['Teslimat No'] ?? k['İşlem No'] ?? k['Sözleşme No']} — ${k[IHLAL_KOLONU]}`).join('\n');
        const testOzeti = `${sample.method} yöntemiyle ${this.adet(sample.populationSize)} kayıtlık evrenden seçilen ${this.adet(sample.sampleSize)} kayıtta ${sample.deviationsFound} sapma tespit edilmiştir.`;
        const aciklama = [
            kural?.findingTemplate.conditionTemplate,
            testOzeti,
            liste && `Aykırı kayıtlar${aykirilar.length > 10 ? ` (ilk 10 / ${aykirilar.length})` : ''}:\n${liste}`,
            sample.testResult && `Değerlendirme: ${sample.testResult}`,
        ].filter(Boolean).join('\n\n');

        const finding = await this.prisma.$transaction(async tx => {
            const bulgu = await tx.finding.create({
                data: {
                    auditId: sample.auditId,
                    title: kural ? kural.findingTemplate.title : `Örneklem Sapması: ${sample.title}`,
                    description: aciklama,
                    criteria: kural?.findingTemplate.criteria,
                    rootCause: kural?.findingTemplate.rootCause,
                    effect: kural?.findingTemplate.effect,
                    recommendation: kural?.findingTemplate.recommendation,
                    risk: kural?.riskLevel ?? 'Orta',
                    category: kural?.categoryLabel,
                    status: BULGU.TASLAK,
                    createdById: user.id,
                    department: sample.audit.department,
                    assignedUserId: user.id,
                },
            });
            const { count } = await tx.auditSample.updateMany({
                where: { id, findingId: null }, data: { findingId: bulgu.id, status: 'Bulguya Dönüştürüldü' },
            });
            if (count === 0) throw new ConflictException('Bu örneklem için zaten bir bulgu oluşturulmuş.');
            await tx.evidence.create({
                data: {
                    kaynakTuru: 'BULGU', kaynakId: bulgu.id, ad: `Örneklem sonucu — ${sample.title}`,
                    aciklama: [testOzeti, liste].filter(Boolean).join('\n'), kanitTuru: 'Sistem Çıktısı',
                    eldeEdilmeYontemi: `${sample.method} örnekleme`, kaynagi: 'İç Sistemler Platformu örnekleme ekranı', yukleyenId: user.id,
                },
            });
            return bulgu;
        });
        await this.logla(user, 'Örneklemden Bulgu Taslağı Oluşturuldu', `"${sample.title}" örnekleminden taslak bulgu ve kanıt kaydı oluşturuldu.`, sample);
        return finding;
    }

    /** Sapma sayısının istatistiksel anlamı. Kabul koşulu: üst sapma sınırı ≤ tolere edilebilir oran. */
    degerlendir(
        sample: { populationSize: number; sampleSize: number; method: string; confidenceLevel: unknown; errorRate: unknown; secimParametreleri?: string | null },
        sapma: number,
    ): OrneklemDegerlendirmesi {
        const { populationSize: evren, sampleSize: orneklem } = sample;
        const guvenDuzeyi = Number(sample.confidenceLevel ?? 95) / 100;
        const tolere = Number(sample.errorRate ?? 5) / 100;
        const ust = nitelikUstSinir({ orneklem, sapma, guvenDuzeyi, evren });
        const gozlenen = sapma / orneklem;
        const yalnizcaAykirilar = sample.secimParametreleri ? Boolean(JSON.parse(sample.secimParametreleri).yalnizcaAykirilar) : false;
        const istatistiksel = !yalnizcaAykirilar && (ISTATISTIKSEL_YONTEMLER.includes(sample.method) || (orneklem === evren && !yalnizcaAykirilar));
        const temel = { observedDeviationRate: Math.round(gozlenen * 10000) / 100, confidenceIntervalLower: null, confidenceIntervalUpper: null } as const;
        if (!istatistiksel) {
            return { ...temel, upperDeviationRate: null, precisionRate: null, projectedPopulationErrors: null, sampleAdequacy: null, kabul: null };
        }
        // Yuvarlama kabul kararını tersine çevirmesin diye üst sınır yukarı yuvarlanır.
        const ustYuzde = Math.ceil(ust * 10000 - 1e-6) / 100;
        const asgari = nitelikOrneklemBuyuklugu({ guvenDuzeyi, tolereEdilebilirOran: tolere, beklenenOran: 0, evren }).orneklem;
        return {
            ...temel,
            upperDeviationRate: ustYuzde,
            precisionRate: Math.round((ustYuzde - temel.observedDeviationRate) * 100) / 100,
            projectedPopulationErrors: Math.round(ust * evren),
            sampleAdequacy: orneklem >= asgari ? 'Yeterli' : 'Yetersiz',
            kabul: ust <= tolere + 1e-9,
        };
    }

    private istatistikAlanlari({ kabul: _kabul, ...alanlar }: OrneklemDegerlendirmesi) {
        return alanlar;
    }

    private sec(satirlar: TabloSatiri[], p: SecimParametreleri, tohum: number) {
        const evren = kurallariUygula(satirlar, p.kurallar ?? []);
        if (evren.length === 0) throw new BadRequestException('Kurallara uyan kayıt kalmadı. Filtreleri genişletin.');
        const n = Math.min(p.istenen, evren.length);
        const { secilen, aciklama } = ornekleSec(p.yontem, evren, n, p, rngOlustur(tohum));
        return { evren, secilen, aciklama };
    }

    private ortakAlanlar(
        dto: { auditId: string; confidenceLevel?: number; errorRate?: number; expectedErrorRate?: number },
        parametreler: SecimParametreleri, tohum: number, evren: TabloSatiri[], user: any,
    ) {
        return {
            auditId: dto.auditId,
            method: parametreler.yontem as string,
            confidenceLevel: dto.confidenceLevel ?? 95,
            errorRate: dto.errorRate ?? 5,
            expectedErrorRate: dto.expectedErrorRate ?? 0,
            status: 'Seçildi',
            tohum,
            evrenOzeti: this.ozet(evren),
            secimParametreleri: JSON.stringify(parametreler),
            creatorId: user.id as string,
            creatorName: (user.displayName || user.username) as string,
        };
    }

    private async acikDenetim(auditId: string) {
        const denetim = await this.prisma.audit.findUnique({ where: { id: auditId }, select: { status: true, isDeleted: true } });
        if (!denetim || denetim.isDeleted) throw new NotFoundException('Denetim bulunamadı.');
        this.acikDurum(denetim.status);
    }

    private acikDurum(durum: string) {
        if (!ACIK_DENETIM_DURUMLARI.includes(durum)) {
            throw new BadRequestException(`Denetim "${durum}" durumunda olduğu için örneklem işlemi yapılamaz.`);
        }
    }

    private ozet(satirlar: TabloSatiri[]): string {
        const h = createHash('sha256');
        for (const s of satirlar) h.update(JSON.stringify(s)).update('\n');
        return h.digest('hex');
    }

    private adet(n: number): string {
        return n.toLocaleString('tr-TR');
    }

    private logla(user: any, action: string, details: string, sample: { id: string; auditId: string }) {
        return this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'Sistem', action, details,
            targetType: 'AuditSample', targetId: sample.id, auditId: sample.auditId,
        });
    }
}
