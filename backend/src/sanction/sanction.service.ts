import { Prisma } from '@prisma/client';
import { AuditLogService } from '../common/logs/audit-log.service';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { maskele } from './yaptirim-tarama.service';
import { aramaKosulu } from '../common/arama';
import { TARAMA_AYARLARI, ulkeKodlari, ayarlariOku } from './tarama-ayarlari';

const ALLOWED_MATCH_SORT_FIELDS = ['created_at', 'skor', 'durum', 'eslesmeTuru'];
const ALLOWED_HISTORY_SORT_FIELDS = ['baslangic', 'bitis', 'tarananKayitSayisi', 'eslesmeSayisi', 'tetikleyici'];
const ALLOWED_MATCH_DECISIONS = ['YANLIS_ESLESME', 'DOGRULANDI'] as const;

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
        const [openSignals, ayar] = await Promise.all([
            typeof this.prisma.reputationSignal?.findMany === 'function' && musteriIds.length > 0
                ? this.prisma.reputationSignal.findMany({
                    where: { musteriId: { in: musteriIds }, durum: { in: ['ACIK', 'UST_ONAY_BEKLIYOR'] } },
                    select: { musteriId: true, kuralKodu: true },
                })
                : Promise.resolve([]),
            ayarlariOku(this.prisma),
        ]);

        const riskliUlkeler = ulkeKodlari(ayar.metin('riskliUlkeler'));
        const signalsByCustomer = new Map<string, Array<{ kuralKodu: string }>>();
        for (const s of openSignals) {
            const arr = signalsByCustomer.get(s.musteriId) || [];
            arr.push({ kuralKodu: s.kuralKodu });
            signalsByCustomer.set(s.musteriId, arr);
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

            const custSignals = signalsByCustomer.get(m.musteri_id) || [];
            if (custSignals.length > 0) {
                const sigPoints = Math.min(30, custSignals.length * 15);
                score += sigPoints;
                factors.push(`Açık İtibar/Uyum Sinyali (${custSignals.length} adet, +${sigPoints})`);
            }

            const uyruk = (m.uyruk || 'TR').trim().toUpperCase();
            if (riskliUlkeler.has(uyruk)) {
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
                    title: 'Yüksek riskli müşteri incelemesi açıldı',
                    description: `${m.ad_soyad}: müşteri risk puanı ${score}/100.`,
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
        const where: Prisma.SanctionMatchWhereInput = {
            ...(sorgu.durum ? { durum: { in: String(sorgu.durum).split(',') } } : {}),
            ...(sorgu.liste ? { entity: { list: { kod: { in: String(sorgu.liste).split(',') } } } } : {}),
            ...aramaKosulu(sorgu.ara, ['musteri.ad_soyad', 'eslesenAd']),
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

    async getHistory(sorgu: PaginationParams & { ara?: string; neden?: string }) {
        const { page, pageSize, skip, take } = parsePaginationParams(sorgu);
        const where: Prisma.SanctionScreeningWhereInput = {
            ...(sorgu.neden ? { tetikleyici: { in: String(sorgu.neden).split(',') } } : {}),
            ...aramaKosulu(sorgu.ara, ['calistiran']),
        };
        const alan = ALLOWED_HISTORY_SORT_FIELDS.includes(sorgu.sortBy ?? '') ? sorgu.sortBy! : 'baslangic';
        const [toplam, satirlar] = await Promise.all([
            this.prisma.sanctionScreening.count({ where }),
            this.prisma.sanctionScreening.findMany({ where, orderBy: [{ [alan]: sorgu.sortDir === 'asc' ? 'asc' : 'desc' }, { id: 'asc' }], skip, take }),
        ]);
        return buildPaginatedResponse(satirlar, toplam, page, pageSize);
    }

    async getParameters() {
        const kayitli = new Map((await this.prisma.sanctionParameter.findMany()).map(p => [p.kod, p]));
        for (const { grup: _, ...p } of TARAMA_AYARLARI) {
            if (!kayitli.has(p.kod)) kayitli.set(p.kod, await this.prisma.sanctionParameter.upsert({ where: { kod: p.kod }, create: { ...p, deger: p.varsayilan, guncelleyen: '' }, update: {} }));
        }
        // Ad, sınır ve açıklama koddan gelir; veritabanındaki değer korunur.
        return TARAMA_AYARLARI.map(p => ({ ...kayitli.get(p.kod)!, ...p }));
    }

    async updateParameter(id: string, newDeger: string, username: string = 'Sistem Yöneticisi') {
        const param = await this.prisma.sanctionParameter.findFirst({ where: { OR: [{ id }, { kod: id }] } });
        const tanim = TARAMA_AYARLARI.find(a => a.kod === param?.kod);
        if (!param || !tanim) throw new NotFoundException('Ayar bulunamadı.');
        const metin = String(newDeger ?? '').trim();
        const numVal = tanim.birim === 'METIN' ? NaN : Number(metin.replace(',', '.'));
        if (tanim.birim !== 'METIN') {
            if (!metin || !Number.isFinite(numVal)) throw new BadRequestException(`${tanim.ad} için sayı girin.`);
            if (tanim.birim !== 'TL' && !Number.isInteger(numVal)) throw new BadRequestException(`${tanim.ad} için tam sayı girin.`);
            if (tanim.minVal !== null && numVal < tanim.minVal) throw new BadRequestException(`En az ${tanim.minVal.toLocaleString('tr-TR')} girin.`);
            if (tanim.maxVal !== null && numVal > tanim.maxVal) throw new BadRequestException(`En çok ${tanim.maxVal.toLocaleString('tr-TR')} girin.`);
        } else if (tanim.kod === 'riskliUlkeler') {
            const yanlis = [...ulkeKodlari(metin)].filter(k => !/^[A-Z]{2}$/.test(k));
            if (yanlis.length) throw new BadRequestException(`Ülke kodu iki harften oluşur: ${yanlis.join(', ')}`);
        }

        if (param.kod === 'eslesmeKesinEsigi' || param.kod === 'eslesmeSupheliEsigi') {
            const digerKod = param.kod === 'eslesmeKesinEsigi' ? 'eslesmeSupheliEsigi' : 'eslesmeKesinEsigi';
            const diger = Number((await this.prisma.sanctionParameter.findUnique({ where: { kod: digerKod } }))?.deger);
            if (diger && (param.kod === 'eslesmeKesinEsigi' ? numVal < diger : numVal > diger)) throw new BadRequestException('İnceleme eşiği, yüksek benzerlik eşiğinden büyük olamaz.');
        }

        const deger = tanim.birim === 'METIN' ? metin : String(numVal);
        const updated = await this.prisma.sanctionParameter.update({
            where: { id: param.id },
            data: {
                deger,
                guncelleyen: username,
            }
        });

        await this.auditLogService.createLog({
            user: username,
            action: 'Tarama parametresi güncellendi',
            targetType: 'SanctionParameter',
            targetId: param.id,
            details: `${tanim.ad}: ${param.deger || 'boş'} yerine ${deger || 'boş'}`
        });

        return updated;
    }

}
