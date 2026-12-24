import { Prisma } from '@prisma/client';
import { AuditLogService } from '../common/logs/audit-log.service';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { maskele } from './yaptirim-tarama.service';

/** Tarama ayarlarının adı, sınırları ve ilk değeri. Birimi EVET_HAYIR olan ayar 1 ya da 0 tutar. */
const TARAMA_AYARLARI = [
    { kod: 'eslesmeKesinEsigi', ad: 'Yüksek benzerlik eşiği', varsayilan: '95', birim: 'PUAN', minVal: 50, maxVal: 100, aciklama: 'Bu puan ve üstündeki eşleşmeler listenin başında, kırmızı gösterilir.' },
    { kod: 'eslesmeSupheliEsigi', ad: 'İnceleme eşiği', varsayilan: '85', birim: 'PUAN', minVal: 50, maxVal: 100, aciklama: 'Bu puanın altındaki benzerlikler eşleşme sayılmaz.' },
    { kod: 'listeEskimeUyariGun', ad: 'Liste yenileme süresi', varsayilan: '7', birim: 'GUN', minVal: 1, maxVal: 30, aciklama: 'Liste bu süre içinde yenilenmezse uyum ekibine bildirim gider.' },
    { kod: 'listeOtomatikAl', ad: 'Listeleri kaynağından al', varsayilan: '0', birim: 'EVET_HAYIR', minVal: 0, maxVal: 1, aciklama: 'Açıkken sunucu listeleri her gece yayımlandığı adresten indirir. Sunucunun bu adreslere erişimi gerekir.' },
    { kod: 'yuksekTutarEsigi', ad: 'Yüksek tutar eşiği', varsayilan: '500000', birim: 'TL', minVal: 10000, maxVal: 100000000, aciklama: 'Şüpheli işlem taramasında yüksek tutarlı sayılan işlemlerin alt sınırı.' },
];

const ALLOWED_MATCH_SORT_FIELDS = ['created_at', 'skor', 'durum', 'eslesmeTuru'];
const ALLOWED_HISTORY_SORT_FIELDS = ['baslangic', 'bitis', 'tarananKayitSayisi', 'eslesmeSayisi', 'tetikleyici'];
const ALLOWED_MATCH_DECISIONS = ['YANLIS_ESLESME', 'DOGRULANDI'] as const;
const HIGH_RISK_COUNTRIES = new Set(['IR', 'KP', 'MM', 'SY', 'AF', 'YE', 'LY', 'SO', 'SS', 'VE', 'RU', 'BY', 'LB', 'IQ', 'SD']);

@Injectable()
export class SanctionService {
    constructor(
        private prisma: PrismaService,
        private notificationService: NotificationService,
        private auditLogService: AuditLogService,
    ) {}

    async yenidenIncele(matchId: string, reason: string, username: string = 'Sistem') {
        if (!reason?.trim()) {
            throw new BadRequestException('Gerekçe yazın.');
        }

        const existing = await this.prisma.sanctionMatch.findUnique({ where: { id: matchId } });
        if (!existing) throw new NotFoundException('Eşleşme kaydı bulunamadı.');
        if (existing.durum !== 'YANLIS_ESLESME') {
            throw new BadRequestException('Yalnızca yanlış bulunan eşleşmeler yeniden incelemeye alınır.');
        }

        const cleanReason = reason.trim();
        const updatedGerekce = existing.gerekce
            ? `${existing.gerekce}\nYeniden incelemeye alındı (${username}): ${cleanReason}`
            : `Yeniden incelemeye alındı (${username}): ${cleanReason}`;

        const updated = await this.prisma.sanctionMatch.update({
            where: { id: matchId },
            data: {
                durum: 'INCELEMEDE',
                karar: null,
                karariVeren: null,
                kararTarihi: null,
                gerekce: updatedGerekce,
            },
        });

        await this.auditLogService.createLog({
            user: username,
            action: 'Yanlış bulunan eşleşme yeniden incelemeye alındı',
            details: `Gerekçe: ${cleanReason}`,
            targetType: 'SanctionMatch',
            targetId: matchId,
        });

        return updated;
    }

    // ============================================================
    // DİNAMİK MÜŞTERİ KYC / AML RİSK SKORLAMASI & OTOMATİK EDD
    // ============================================================
    async calculateCustomerKycRisks(options?: { persistAutoEdd?: boolean; limit?: number }) {
        const takeLimit = Math.min(Math.max(options?.limit || 200, 1), 1000);
        const musteriler = await this.prisma.musteri.findMany({
            include: {
                sozlesmeler: true,
                matches: { select: { id: true, durum: true, skor: true } },
            },
            take: takeLimit,
            orderBy: { created_at: 'desc' },
        });

        const musteriIds = musteriler.map((m) => m.musteri_id);
        const [openSignals, openMasakCases] = await Promise.all([
            typeof this.prisma.reputationSignal?.findMany === 'function' && musteriIds.length > 0
                ? this.prisma.reputationSignal.findMany({
                    where: { musteriId: { in: musteriIds }, durum: { in: ['ACIK', 'UST_ONAY_BEKLIYOR'] } },
                    select: { musteriId: true, kuralKodu: true },
                })
                : Promise.resolve([]),
            typeof this.prisma.suspiciousTransaction?.findMany === 'function' && musteriIds.length > 0
                ? this.prisma.suspiciousTransaction.findMany({
                    where: { customerId: { in: musteriIds }, status: { not: 'Kapatildi_Suphesiz' } },
                    select: { customerId: true },
                })
                : Promise.resolve([]),
        ]);

        const signalsByCustomer = new Map<string, Array<{ kuralKodu: string }>>();
        for (const s of openSignals) {
            const arr = signalsByCustomer.get(s.musteriId) || [];
            arr.push({ kuralKodu: s.kuralKodu });
            signalsByCustomer.set(s.musteriId, arr);
        }

        const masakCountByCustomer = new Map<string, number>();
        for (const c of openMasakCases) {
            if (!c.customerId) continue;
            masakCountByCustomer.set(c.customerId, (masakCountByCustomer.get(c.customerId) || 0) + 1);
        }

        let autoEddCreated = 0;
        const items: any[] = [];

        for (const m of musteriler) {
            let score = 0;
            const factors: string[] = [];

            const hasConfirmedMatch = m.matches.some((x) => x.durum === 'DOGRULANDI');
            const hasOpenMatch = m.matches.some((x) => x.durum === 'ACIK' || x.durum === 'INCELEMEDE');
            if (hasConfirmedMatch) {
                score += 60;
                factors.push('Doğrulanmış Yaptırım Eşleşmesi (+60)');
            } else if (hasOpenMatch) {
                score += 35;
                factors.push('Açık/İncelemede Yaptırım Uyarısı (+35)');
            }

            const masakCount = masakCountByCustomer.get(m.musteri_id) || 0;
            if (masakCount > 0) {
                score += 30;
                factors.push(`Aktif MASAK ŞİB Vakası (${masakCount} adet, +30)`);
            }

            const custSignals = signalsByCustomer.get(m.musteri_id) || [];
            if (custSignals.length > 0) {
                const sigPoints = Math.min(30, custSignals.length * 15);
                score += sigPoints;
                factors.push(`Açık İtibar/Uyum Sinyali (${custSignals.length} adet, +${sigPoints})`);
            }

            const uyruk = (m.uyruk || 'TR').trim().toUpperCase();
            if (HIGH_RISK_COUNTRIES.has(uyruk)) {
                score += 25;
                factors.push(`Yüksek Riskli Ülke/FATF Uyruk (${uyruk}, +25)`);
            }

            const toplamPortfoy = m.sozlesmeler.reduce((acc, s) => acc + Number(s.toplam_tutar || 0), 0);
            if (m.musteriTuru === 'TUZEL' && toplamPortfoy >= 2_000_000) {
                score += 15;
                factors.push('Yüksek Hacimli Tüzel Müşteri (+15)');
            } else if (toplamPortfoy >= 5_000_000) {
                score += 10;
                factors.push('Yüksek Tasarruf/Finansman Hacmi (+10)');
            }

            const hasEarlyDevirOrFesih = m.sozlesmeler.some((s) => Boolean(s.devirVarMi || s.fesihTalepTarihi));
            if (hasEarlyDevirOrFesih) {
                score += 15;
                factors.push('Sözleşme Devri veya Fesih/Cayma Geçmişi (+15)');
            }

            score = Math.min(100, score);
            const riskTier: 'YUKSEK' | 'ORTA' | 'DUSUK' =
                score >= 75 ? 'YUKSEK' : score >= 40 ? 'ORTA' : 'DUSUK';

            const alreadyHasAutoKycSignal = custSignals.some((s) => s.kuralKodu === 'KYC_YUKSEK_RISK');
            let eddTriggered = alreadyHasAutoKycSignal;

            if (options?.persistAutoEdd && score >= 75 && !alreadyHasAutoKycSignal && typeof this.prisma.reputationSignal?.create === 'function') {
                await this.prisma.reputationSignal.create({
                    data: {
                        musteriId: m.musteri_id,
                        kuralKodu: 'KYC_YUKSEK_RISK',
                        kuralAd: 'Yüksek Riskli Müşteri KYC/AML Skoru (Otomatik EDD)',
                        riskPuani: score,
                        onemDuzeyi: 'YUKSEK',
                        tetiklenmeSebebi: `Dinamik KYC/AML skoru ${score}/100 düzeyine ulaştı. Tetikleyiciler: ${factors.join(', ')}.`,
                        durum: 'ACIK',
                    }
                });
                autoEddCreated++;
                eddTriggered = true;

                await this.notificationService.notifyByPermission('SANCTION:MATCH_DECIDE', {
                    title: 'Otomatik EDD Tetiklendi (Yüksek KYC Riski)',
                    description: `${m.ad_soyad} için dinamik KYC skoru ${score}/100 olarak hesaplandı ve EDD incelemesine alındı.`,
                    type: 'warning',
                    module: 'sanction',
                    link: '/sanction/edd',
                }).catch(() => undefined);
            }

            items.push({
                musteriId: m.musteri_id,
                musteriAd: m.ad_soyad,
                tckn: maskele(m.vergiNo || m.tckn),
                musteriTuru: m.musteriTuru,
                uyruk,
                toplamPortfoy,
                score,
                riskTier,
                eddRequired: score >= 75,
                eddTriggered,
                factors,
            });
        }

        items.sort((a, b) => b.score - a.score);

        return {
            summary: {
                total: items.length,
                yuksek: items.filter((i) => i.riskTier === 'YUKSEK').length,
                orta: items.filter((i) => i.riskTier === 'ORTA').length,
                dusuk: items.filter((i) => i.riskTier === 'DUSUK').length,
                autoEddCreated,
            },
            items,
        };
    }

    async getDashboardStats() {
        const sayi = (durum: string) => this.prisma.sanctionMatch.count({ where: { durum } });
        const [musteri, yuksek, bekleyen, dogrulanan] = await Promise.all([this.prisma.musteri.count(), sayi('ACIK'), sayi('INCELEMEDE'), sayi('DOGRULANDI')]);
        return { musteri, yuksek, bekleyen, dogrulanan };
    }

    /** Müşteri ile listedeki kaydın karşılaştırılacak bilgileri birlikte döner. */
    async getMatches(sorgu: PaginationParams & { ara?: string; durum?: string; liste?: string }) {
        const { page, pageSize, skip, take } = parsePaginationParams(sorgu);
        const ara = sorgu.ara?.trim();
        const where: Prisma.SanctionMatchWhereInput = {
            ...(sorgu.durum ? { durum: { in: String(sorgu.durum).split(',') } } : {}),
            ...(sorgu.liste ? { entity: { list: { kod: { in: String(sorgu.liste).split(',') } } } } : {}),
            ...(ara ? { OR: [{ musteri: { ad_soyad: { contains: ara } } }, { eslesenAd: { contains: ara } }] } : {}),
        };
        const alan = ALLOWED_MATCH_SORT_FIELDS.includes(sorgu.sortBy ?? '') ? sorgu.sortBy! : 'skor';
        const [toplam, satirlar] = await Promise.all([
            this.prisma.sanctionMatch.count({ where }),
            this.prisma.sanctionMatch.findMany({ where, include: { musteri: true, entity: { include: { list: true } } }, orderBy: [{ [alan]: sorgu.sortDir === 'asc' ? 'asc' : 'desc' }, { id: 'asc' }], skip, take }),
        ]);
        const dizi = (json: string | null) => (json ? JSON.parse(json) : []);
        return buildPaginatedResponse(satirlar.map(m => ({
            id: m.id, skor: m.skor, eslesmeTuru: m.eslesmeTuru, durum: m.durum, created_at: m.created_at, karariVeren: m.karariVeren, kararTarihi: m.kararTarihi, gerekce: m.gerekce, eslesenAd: m.eslesenAd,
            musteri: { ad: m.musteri.ad_soyad, kimlik: maskele(m.musteri.tckn || m.musteri.vergiNo || m.musteri.pasaportNo), dogumTarihi: m.musteri.dogumTarihi, uyruk: m.musteri.uyruk, tur: m.musteri.musteriTuru },
            kayit: {
                ad: m.entity.adSoyad, digerAdlar: dizi(m.entity.takmaAdlar).map((a: { ad: string }) => a.ad), dogumTarihleri: dizi(m.entity.dogumTarihleri), uyruk: m.entity.uyruk, kararNo: m.entity.kararNo,
                aciklama: m.entity.aciklama, tur: m.entity.tur, liste: m.entity.list.ad, listedenCikti: !!m.entity.cikarilmaTarihi,
            },
        })), toplam, page, pageSize);
    }

    async decideMatch(id: string, decision: 'YANLIS_ESLESME' | 'DOGRULANDI', reason?: string, username: string = 'Sistem') {
        if (!ALLOWED_MATCH_DECISIONS.includes(decision)) {
            throw new BadRequestException(`Geçersiz yaptırım kararı: ${decision}`);
        }
        if (!reason?.trim()) {
            throw new BadRequestException('Yaptırım kararı için gerekçe yazılması zorunludur.');
        }

        const existing = await this.prisma.sanctionMatch.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Eşleşme kaydı bulunamadı.');
        if (existing.durum !== 'ACIK' && existing.durum !== 'INCELEMEDE') {
            throw new BadRequestException('Bu eşleşme karara bağlanmış, değiştirilemez.');
        }

        const match = await this.prisma.sanctionMatch.update({
            where: { id },
            data: {
                durum: decision,
                karar: decision,
                karariVeren: username,
                kararTarihi: new Date(),
                gerekce: reason.trim(),
            }
        });

        await this.auditLogService.createLog({
            user: username,
            action: decision === 'DOGRULANDI' ? 'Eşleşme doğrulandı' : 'Eşleşme yanlış bulundu',
            details: `Gerekçe: ${reason.trim()}`,
            targetType: 'SanctionMatch',
            targetId: id,
        });

        return match;
    }

    /** Doğrulanan eşleşme için İç Kontrolde eksiklik kaydı açar. Müşterinin adı ve kimliği yazılmaz: kayıt, MASAK yetkisi olmayanlara da açıktır. */
    async createFindingFromMatch(matchId: string, username: string = 'Sistem') {
        const match = await this.prisma.sanctionMatch.findUnique({
            where: { id: matchId },
            include: { musteri: true, entity: { include: { list: true } } }
        });

        if (!match) throw new NotFoundException('Eşleşme bulunamadı.');
        if (match.durum !== 'DOGRULANDI') {
            throw new BadRequestException('Yalnızca doğrulanan eşleşmeler için uyum eksikliği/bildirimi oluşturulabilir.');
        }

        const listeAd = match.entity?.list?.ad || 'Yaptırım Listesi';

        // 2. Hat İç Kontrol ve Uyum Müdürlüğü kapsamında kontrol eksikliği kaydı oluştur
        const currentYear = new Date().getFullYear();
        const sequenceCount = await this.prisma.controlDeficiency.count({
            where: { code: { startsWith: `UYM-${currentYear}-` } }
        });
        const code = `UYM-${currentYear}-${String(sequenceCount + 1).padStart(3, '0')}`;

        // İlgili bir uyum kontrolü bul veya temel MASAK uyum kontrolünü kullan
        let control = await this.prisma.controlItem.findFirst({
            where: { code: 'KNT-UYUM-MASAK' }
        });
        if (!control) {
            control = await this.prisma.controlItem.create({
                data: {
                    code: 'KNT-UYUM-MASAK',
                    title: 'MASAK, OFAC, BM ve AB Yaptırım Tarama Kontrolü',
                    description: '6415, 7262 ve 5549 sayılı Kanunlar kapsamında müşteri yaptırım taraması ve malvarlığı dondurma kontrolü',
                    type: 'Önleyici',
                    method: 'Otomatik',
                    frequency: 'Günlük',
                    department: 'İç Kontrol ve Uyum Müdürlüğü',
                    owner: 'Uyum Birimi',
                    status: 'Aktif',
                }
            });
        }

        const deficiency = await this.prisma.controlDeficiency.create({
            data: {
                controlId: control.id,
                code,
                title: 'Yaptırım listesinde doğrulanan müşteri eşleşmesi',
                description: `Bir müşterinin ${listeAd} listesindeki kayıtla aynı kişi olduğu doğrulandı. Müşteri bilgisi MASAK Uyum modülündeki eşleşme kaydındadır.`,
                severity: 'Kritik',
                responsibleUnit: 'İç Kontrol ve Uyum Müdürlüğü',
                status: 'Taslak',
                dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            }
        });

        await this.auditLogService.createLog({
            user: username,
            action: 'Eşleşme için kontrol eksikliği açıldı',
            details: `Açılan eksiklik: ${code}`,
            targetType: 'SanctionMatch',
            targetId: matchId,
        });

        return deficiency;
    }

    async getHistory(sorgu: PaginationParams & { ara?: string; neden?: string }) {
        const { page, pageSize, skip, take } = parsePaginationParams(sorgu);
        const where: Prisma.SanctionScreeningWhereInput = {
            ...(sorgu.neden ? { tetikleyici: { in: String(sorgu.neden).split(',') } } : {}),
            ...(sorgu.ara?.trim() ? { calistiran: { contains: sorgu.ara.trim() } } : {}),
        };
        const alan = ALLOWED_HISTORY_SORT_FIELDS.includes(sorgu.sortBy ?? '') ? sorgu.sortBy! : 'baslangic';
        const [toplam, satirlar] = await Promise.all([
            this.prisma.sanctionScreening.count({ where }),
            this.prisma.sanctionScreening.findMany({ where, orderBy: [{ [alan]: sorgu.sortDir === 'asc' ? 'asc' : 'desc' }, { id: 'asc' }], skip, take }),
        ]);
        return buildPaginatedResponse(satirlar, toplam, page, pageSize);
    }

    async getReports() {
        const reports = await this.prisma.generatedReport.findMany({
            where: {
                OR: [
                    { type: { contains: 'Yaptırım' } },
                    { type: { contains: 'MASAK' } },
                    { type: { contains: 'Uyum' } },
                    { title: { contains: 'Yaptırım' } },
                    { title: { contains: 'MASAK' } },
                ]
            },
            orderBy: { generatedAt: 'desc' },
            take: 50
        });

        if (reports.length === 0) {
            const screenings = await this.prisma.sanctionScreening.findMany({
                orderBy: { baslangic: 'desc' },
                take: 15
            });
            return screenings.map(s => ({
                id: s.id,
                ad: `${s.tetikleyici} Yaptırım Taraması Raporu`,
                title: `${s.tetikleyici} Yaptırım Taraması Raporu`,
                code: `RAP-SAN-${s.id.slice(-6).toUpperCase()}`,
                tur: 'MASAK UYUM',
                type: 'Yaptırım ve MASAK Uyum Raporu',
                tarih: s.baslangic.toISOString().slice(0, 10),
                period: s.baslangic.toISOString().slice(0, 10),
                olusturan: s.calistiran || 'Uyum Birimi',
                matchesCount: s.eslesmeSayisi,
                screenedCount: s.tarananKayitSayisi,
                status: 'YAYINLANDI',
                generatedAt: s.baslangic.toISOString()
            }));
        }

        return reports.map(r => ({
            ...r,
            ad: r.title,
            tur: r.type || 'MASAK UYUM',
            tarih: r.period || r.generatedAt.toISOString().slice(0, 10),
            olusturan: r.generatedBy || 'Uyum Birimi',
        }));
    }

    async getParameters() {
        const kayitli = new Map((await this.prisma.sanctionParameter.findMany()).map(p => [p.kod, p]));
        for (const p of TARAMA_AYARLARI) {
            if (!kayitli.has(p.kod)) kayitli.set(p.kod, await this.prisma.sanctionParameter.upsert({ where: { kod: p.kod }, create: { ...p, deger: p.varsayilan, guncelleyen: '' }, update: {} }));
        }
        // Ad ve açıklama tek yerden, koddan gelir; veritabanındaki değer korunur.
        return TARAMA_AYARLARI.map(p => ({ ...kayitli.get(p.kod)!, ...p }));
    }

    async updateParameter(id: string, newDeger: string, username: string = 'Sistem Yöneticisi') {
        const param = await this.prisma.sanctionParameter.findFirst({
            where: { OR: [{ id }, { kod: id }] }
        });
        if (!param) throw new NotFoundException('Parametre bulunamadı');

        const numVal = Number(String(newDeger).trim().replace(',', '.'));
        if (isNaN(numVal)) {
            throw new BadRequestException('Parametre için sayı girin.');
        }
        if (param.minVal !== null && numVal < param.minVal) {
            throw new BadRequestException(`En az ${param.minVal} girin.`);
        }
        if (param.maxVal !== null && numVal > param.maxVal) {
            throw new BadRequestException(`En çok ${param.maxVal} girin.`);
        }

        if (param.kod === 'eslesmeKesinEsigi' || param.kod === 'eslesmeSupheliEsigi') {
            const digerKod = param.kod === 'eslesmeKesinEsigi' ? 'eslesmeSupheliEsigi' : 'eslesmeKesinEsigi';
            const diger = Number((await this.prisma.sanctionParameter.findUnique({ where: { kod: digerKod } }))?.deger);
            if (diger && (param.kod === 'eslesmeKesinEsigi' ? numVal < diger : numVal > diger)) throw new BadRequestException('İnceleme eşiği, yüksek benzerlik eşiğinden büyük olamaz.');
        }

        const updated = await this.prisma.sanctionParameter.update({
            where: { id: param.id },
            data: {
                deger: String(numVal),
                guncelleyen: username,
            }
        });

        await this.auditLogService.createLog({
            user: username,
            action: 'Tarama parametresi güncellendi',
            targetType: 'SanctionParameter',
            targetId: param.id,
            details: `${param.ad}: ${param.deger} yerine ${numVal}`
        });

        return updated;
    }

}
