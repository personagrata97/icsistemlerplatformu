import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

const HIGH_RISK_COUNTRIES = new Set([
    'IR', 'KP', 'MM', 'SY', 'AF', 'YE', 'LY', 'SO', 'SS', 'VE', 'RU', 'BY', 'LB', 'IQ', 'SD',
]);

const ALLOWED_CASE_STATUSES = ['İncelemede', 'MASAK_Bildirildi', 'Kapatildi_Suphesiz'] as const;
const ALLOWED_CASE_SORT_FIELDS = ['created_at', 'updated_at', 'status', 'amount', 'customerName'];

export function addBusinessDays(start: Date, days: number): Date {
    const result = new Date(start.getTime());
    let added = 0;
    const step = days >= 0 ? 1 : -1;
    const target = Math.abs(days);
    while (added < target) {
        result.setDate(result.getDate() + step);
        const day = result.getDay();
        if (day !== 0 && day !== 6) {
            added++;
        }
    }
    return result;
}

export function getRemainingBusinessDays(
    createdAt: Date,
    slaDays: number = 10,
    nowInput: Date = new Date()
): { deadline: string; remainingDays: number; slaStatus: 'GECIKTI' | 'KRITIK' | 'NORMAL' } {
    const deadlineDate = addBusinessDays(createdAt, slaDays);
    const startDay = new Date(nowInput.getFullYear(), nowInput.getMonth(), nowInput.getDate());
    const endDay = new Date(deadlineDate.getFullYear(), deadlineDate.getMonth(), deadlineDate.getDate());

    let diff = 0;
    if (endDay.getTime() >= startDay.getTime()) {
        const cur = new Date(startDay.getTime());
        while (cur.getTime() < endDay.getTime()) {
            cur.setDate(cur.getDate() + 1);
            const d = cur.getDay();
            if (d !== 0 && d !== 6) diff++;
        }
    } else {
        const cur = new Date(endDay.getTime());
        while (cur.getTime() < startDay.getTime()) {
            cur.setDate(cur.getDate() + 1);
            const d = cur.getDay();
            if (d !== 0 && d !== 6) diff--;
        }
    }

    const slaStatus: 'GECIKTI' | 'KRITIK' | 'NORMAL' =
        diff < 0 ? 'GECIKTI' : diff <= 2 ? 'KRITIK' : 'NORMAL';

    return {
        deadline: deadlineDate.toISOString().split('T')[0],
        remainingDays: diff,
        slaStatus,
    };
}

/**
 * MASAK Şüpheli İşlem Bildirimi (ŞİB) Motoru — 5 TFŞ Senaryosu
 * 5549 Sayılı Kanun, MASAK ŞİB Rehberi (10 İş Günü SLA) ve 6361 SK m.39/A uyumlu.
 */
@Injectable()
export class MasakService {
    private readonly logger = new Logger(MasakService.name);

    constructor(private prisma: PrismaService) { }

    private async getHighAmountThreshold(): Promise<number> {
        if (typeof this.prisma.sanctionParameter?.findUnique === 'function') {
            try {
                const param = await this.prisma.sanctionParameter.findUnique({
                    where: { kod: 'yuksekTutarEsigi' },
                });
                const val = Number(param?.deger);
                if (Number.isFinite(val) && val > 0) return val;
            } catch {
                // Varsayılan eşik kullanılır
            }
        }
        return 500_000;
    }

    async scanForSuspiciousTransactions(options?: { persist?: boolean; actor?: string }) {
        const bugun = new Date();
        const otuzGunOnce = new Date(bugun.getTime());
        otuzGunOnce.setDate(bugun.getDate() - 30);

        const threshold = await this.getHighAmountThreshold();
        const findings: Array<{
            hareket_id: string;
            tarih: Date;
            tutar: number;
            tip: string;
            musteri: string;
            musteriId: string | null;
            senaryo_kodu: string;
            senaryo_ad: string;
            sebep: string;
            aciklama: string;
            risk_skoru: 'YUKSEK' | 'ORTA';
        }> = [];

        // 1–3. Ödeme Hareketleri (Son 30 gün)
        const hareketler = await this.prisma.odemeHareketi.findMany({
            where: {
                tarih: {
                    gte: otuzGunOnce,
                    lte: bugun,
                },
            },
            orderBy: { tarih: 'desc' },
            take: 2000,
            include: {
                sozlesme: {
                    include: {
                        musteri: {
                            select: {
                                musteri_id: true,
                                ad_soyad: true,
                                musteriTuru: true,
                                uyruk: true,
                            }
                        }
                    }
                }
            }
        });

        const lowPaymentsByCustomer = new Map<string, Array<{ m: any; tutar: number; tarih: Date; musteriAd: string }>>();

        for (const h of hareketler) {
            const tutar = Number(h.tutar) || 0;
            const musteriObj = h.sozlesme?.musteri;
            const musteriId = musteriObj?.musteri_id || h.sozlesme?.musteri_id || null;
            const musteriAd = musteriObj?.ad_soyad || 'Bilinmeyen Müşteri';
            const hareketTarihi = h.tarih ? new Date(h.tarih) : bugun;

            // Senaryo 1: Tek Seferde Yüksek Tutarlı İşlem (>= eşik)
            if (tutar >= threshold) {
                const sebep = `Tek seferde ${tutar.toLocaleString('tr-TR')} TL tutarında yüksek montanlı ${h.tip || 'ödeme'} tespiti (Eşik: ${threshold.toLocaleString('tr-TR')} TL).`;
                findings.push({
                    hareket_id: h.hareket_id,
                    tarih: hareketTarihi,
                    tutar,
                    tip: h.tip || 'ODEME',
                    musteri: musteriAd,
                    musteriId,
                    senaryo_kodu: 'YUKSEK_TUTAR',
                    senaryo_ad: 'Tek Seferde Yüksek Tutarlı İşlem',
                    sebep,
                    aciklama: sebep,
                    risk_skoru: 'YUKSEK',
                });
            } else if (tutar > 0 && musteriId) {
                const arr = lowPaymentsByCustomer.get(musteriId) || [];
                arr.push({ m: h, tutar, tarih: hareketTarihi, musteriAd });
                lowPaymentsByCustomer.set(musteriId, arr);
            }

            // Senaryo 3: Üçüncü Şahıs / Doğrulanmamış IBAN / Tüzel -> Gerçek Ödeme Yönlendirme
            const hasUnverifiedIban = Boolean(h.alacakliIban) && h.ibanSahipligiDogrulandi === false;
            const isThirdParty = h.alacakliTuru === 'UCUNCU_TARAF';
            const isCorpToPerson = musteriObj?.musteriTuru === 'TUZEL' && h.alacakliTuru === 'GERCEK_KISI';
            if (isThirdParty || hasUnverifiedIban || isCorpToPerson) {
                const nedenParcalari: string[] = [];
                if (isThirdParty) nedenParcalari.push('3. şahsa ödeme yönlendirme');
                if (hasUnverifiedIban) nedenParcalari.push('IBAN sahipliği doğrulanmamış hesap');
                if (isCorpToPerson) nedenParcalari.push('tüzel sözleşmeden gerçek kişiye ödeme');
                const sebep = `Alacaklı (${h.alacakliAdSoyad || 'Belirtilmemiş'}) için ${nedenParcalari.join(' ve ')} saptandı.`;
                findings.push({
                    hareket_id: `IBAN-${h.hareket_id}`,
                    tarih: hareketTarihi,
                    tutar,
                    tip: h.tip || 'ODEME_YONLENDIRME',
                    musteri: musteriAd,
                    musteriId,
                    senaryo_kodu: 'UCUNCU_SAHIS_IBAN',
                    senaryo_ad: '3. Şahıs / Doğrulanmamış IBAN Yönlendirmesi',
                    sebep,
                    aciklama: sebep,
                    risk_skoru: 'YUKSEK',
                });
            }
        }

        // Senaryo 2: Yapılandırılmış Parçalama (Smurfing — 7 gün içinde >= 3 küçük işlem toplamı >= eşik)
        for (const [musteriId, rows] of lowPaymentsByCustomer.entries()) {
            if (rows.length < 3) continue;
            const sorted = [...rows].sort((a, b) => a.tarih.getTime() - b.tarih.getTime());
            for (let i = 0; i < sorted.length; i++) {
                const windowStart = sorted[i].tarih.getTime();
                const windowEnd = windowStart + 7 * 24 * 60 * 60 * 1000;
                const windowRows = sorted.filter((r) => r.tarih.getTime() >= windowStart && r.tarih.getTime() <= windowEnd);
                const windowSum = windowRows.reduce((sum, r) => sum + r.tutar, 0);
                if (windowRows.length >= 3 && windowSum >= threshold) {
                    const lastRow = windowRows[windowRows.length - 1];
                    const sebep = `7 günlük pencerede eşik altı ${windowRows.length} parçalı ödeme ile toplam ${windowSum.toLocaleString('tr-TR')} TL birikim (Smurfing örüntüsü).`;
                    findings.push({
                        hareket_id: `SMURF-${musteriId}-${lastRow.tarih.toISOString().slice(0, 10)}`,
                        tarih: lastRow.tarih,
                        tutar: windowSum,
                        tip: 'PARCALI_TAHSILAT',
                        musteri: lastRow.musteriAd,
                        musteriId,
                        senaryo_kodu: 'SMURFING_PARCALAMA',
                        senaryo_ad: 'Parçalı Ödeme (Smurfing) Örüntüsü',
                        sebep,
                        aciklama: sebep,
                        risk_skoru: 'YUKSEK',
                    });
                    break;
                }
            }
        }

        // Senaryo 4: Kısa Döngü Devir veya Yüksek Tutarlı Erken Cayma / Fesih
        if (typeof this.prisma.sozlesme?.findMany === 'function') {
            const contracts = await this.prisma.sozlesme.findMany({
                where: {
                    OR: [
                        { devirVarMi: true },
                        { fesihTalepTarihi: { not: null } },
                    ],
                },
                include: {
                    musteri: { select: { musteri_id: true, ad_soyad: true } }
                },
                take: 500,
            });
            for (const c of contracts) {
                const startMs = c.baslangic_tarihi ? new Date(c.baslangic_tarihi).getTime() : 0;
                const toplamTutar = Number(c.toplam_tutar) || 0;
                const musteriAd = c.musteri?.ad_soyad || 'Bilinmeyen Müşteri';

                if (c.devirVarMi && c.devirTarihi && startMs > 0) {
                    const days = (new Date(c.devirTarihi).getTime() - startMs) / (1000 * 3600 * 24);
                    if (days >= 0 && days <= 60) {
                        const sebep = `Sözleşme (${c.sozlesme_id}) başlangıçtan itibaren ${Math.round(days)} gün içinde başka şahsa (${c.devralanAdSoyad || 'Belirsiz'}) devredilmiştir.`;
                        findings.push({
                            hareket_id: `DEVIR-${c.sozlesme_id}`,
                            tarih: new Date(c.devirTarihi),
                            tutar: toplamTutar,
                            tip: 'HIZLI_DEVIR',
                            musteri: musteriAd,
                            musteriId: c.musteri_id,
                            senaryo_kodu: 'ERKEN_CAYMA_DEVIR',
                            senaryo_ad: 'Kısa Döngü Sözleşme Devri / Erken Cayma',
                            sebep,
                            aciklama: sebep,
                            risk_skoru: 'YUKSEK',
                        });
                    }
                } else if (c.fesihTalepTarihi && startMs > 0 && toplamTutar >= threshold) {
                    const days = (new Date(c.fesihTalepTarihi).getTime() - startMs) / (1000 * 3600 * 24);
                    if (days >= 0 && days <= 90) {
                        const sebep = `Yüksek tutarlı (${toplamTutar.toLocaleString('tr-TR')} TL) sözleşme ${Math.round(days)}. günde erken fesih/cayma talebine konu edilmiştir (6361 SK m.39/A).`;
                        findings.push({
                            hareket_id: `FESIH-${c.sozlesme_id}`,
                            tarih: new Date(c.fesihTalepTarihi),
                            tutar: toplamTutar,
                            tip: 'ERKEN_FESIH_IADE',
                            musteri: musteriAd,
                            musteriId: c.musteri_id,
                            senaryo_kodu: 'ERKEN_CAYMA_DEVIR',
                            senaryo_ad: 'Kısa Döngü Sözleşme Devri / Erken Cayma',
                            sebep,
                            aciklama: sebep,
                            risk_skoru: 'YUKSEK',
                        });
                    }
                }
            }
        }

        // Senaryo 5: Yüksek Riskli Uyruk (FATF) veya Çoklu Aktif Yüksek Hacim (PEP / Yapılandırılmış Portföy)
        if (typeof this.prisma.musteri?.findMany === 'function') {
            const musteriler = await this.prisma.musteri.findMany({
                include: {
                    sozlesmeler: {
                        where: { durum: 'AKTIF' },
                        select: { toplam_tutar: true },
                    },
                },
                take: 500,
            });
            for (const m of musteriler) {
                const uyruk = (m.uyruk || 'TR').trim().toUpperCase();
                const toplamAktif = (m.sozlesmeler || []).reduce((acc, s) => acc + Number(s.toplam_tutar || 0), 0);
                const isHighRiskCountry = HIGH_RISK_COUNTRIES.has(uyruk);
                const isMultiHighVolume = (m.sozlesmeler?.length || 0) >= 3 && toplamAktif >= threshold * 3;
                if (isHighRiskCountry || isMultiHighVolume) {
                    const sebep = isHighRiskCountry
                        ? `FATF yüksek riskli ülke/uyruk (${uyruk}) bağlantılı müşteri işlem profili.`
                        : `Müşteri üzerinde ${m.sozlesmeler.length} aktif sözleşme ile toplam ${toplamAktif.toLocaleString('tr-TR')} TL yoğunlaşmış portföy tespit edildi.`;
                    findings.push({
                        hareket_id: `RISK-${m.musteri_id}`,
                        tarih: bugun,
                        tutar: toplamAktif,
                        tip: isHighRiskCountry ? 'YUKSEK_RISK_UYRUK' : 'COKLU_YUKSEK_HACIM',
                        musteri: m.ad_soyad,
                        musteriId: m.musteri_id,
                        senaryo_kodu: 'YUKSEK_RISK_UYRUK_PEP',
                        senaryo_ad: 'Yüksek Riskli Ülke / Çoklu Portföy Yoğunluğu',
                        sebep,
                        aciklama: sebep,
                        risk_skoru: isHighRiskCountry ? 'YUKSEK' : 'ORTA',
                    });
                }
            }
        }

        // Kalıcı vaka kaydı (Deduplicated)
        let yeniVakaSayisi = 0;
        if (options?.persist && typeof this.prisma.suspiciousTransaction?.create === 'function') {
            const existingCases = typeof this.prisma.suspiciousTransaction.findMany === 'function'
                ? await this.prisma.suspiciousTransaction.findMany({
                    where: {
                        created_at: { gte: otuzGunOnce },
                    },
                    select: { customerId: true, customerName: true, transactionType: true },
                })
                : [];
            const existingKeys = new Set(
                existingCases.map((c) => `${c.customerId || c.customerName}::${c.transactionType}`)
            );

            const year = bugun.getFullYear();
            for (const f of findings) {
                const dedupKey = `${f.musteriId || f.musteri}::${f.senaryo_kodu}`;
                if (existingKeys.has(dedupKey)) continue;

                const trackingCode = `SIB-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
                await this.prisma.suspiciousTransaction.create({
                    data: {
                        type: f.risk_skoru === 'YUKSEK' ? 'Kritik ŞİB Adayı' : 'Orta ŞİB Adayı',
                        customerName: f.musteri,
                        customerId: f.musteriId,
                        transactionType: f.senaryo_kodu,
                        amount: f.tutar,
                        description: `[${f.senaryo_ad}] ${f.sebep}`,
                        status: 'İncelemede',
                        user: options.actor || 'MASAK Otomasyon Motoru',
                        trackingCode,
                    },
                });
                existingKeys.add(dedupKey);
                yeniVakaSayisi++;
            }
        }

        const senaryoOzeti: Record<string, number> = {};
        for (const f of findings) {
            senaryoOzeti[f.senaryo_kodu] = (senaryoOzeti[f.senaryo_kodu] || 0) + 1;
            this.logger.warn(`MASAK ŞİB ADAYI [${f.senaryo_kodu}]: ${f.musteri} (${f.tutar.toLocaleString('tr-TR')} TL)`);
        }

        return {
            tarama_tarihi: bugun,
            tespit_edilen_supheli_islem_sayisi: findings.length,
            yeni_vaka_sayisi: yeniVakaSayisi,
            senaryo_ozeti: senaryoOzeti,
            islemler: findings,
            masak_bildirim_suresi_uyarisi: 'Şüpheli işlemler öğrenildiği tarihten itibaren 10 iş günü içinde MASAK\'a bildirilmelidir.'
        };
    }

    async getCases(filters?: { status?: string; search?: string }, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = {};
        if (filters?.status && filters.status !== 'ALL') {
            where.status = filters.status;
        }
        if (filters?.search) {
            where.OR = [
                { customerName: { contains: filters.search } },
                { trackingCode: { contains: filters.search } },
                { transactionType: { contains: filters.search } },
                { description: { contains: filters.search } },
            ];
        }

        const sortBy = query?.sortBy && ALLOWED_CASE_SORT_FIELDS.includes(query.sortBy) ? query.sortBy : 'created_at';
        const sortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const [total, rows] = await Promise.all([
            this.prisma.suspiciousTransaction.count({ where }),
            this.prisma.suspiciousTransaction.findMany({
                where,
                orderBy: { [sortBy]: sortDir },
                skip,
                take,
            }),
        ]);

        const enriched = rows.map((row) => {
            const sla = getRemainingBusinessDays(row.created_at, 10);
            return {
                ...row,
                amount: row.amount !== null && row.amount !== undefined ? Number(row.amount) : 0,
                slaDeadline: sla.deadline,
                remainingBusinessDays: sla.remainingDays,
                slaStatus: row.status === 'İncelemede' ? sla.slaStatus : 'TAMAMLANDI',
            };
        });

        return buildPaginatedResponse(enriched, total, page, pageSize);
    }

    async updateCaseStatus(
        id: string,
        status: 'İncelemede' | 'MASAK_Bildirildi' | 'Kapatildi_Suphesiz',
        reason: string,
        actor: string = 'Uyum Görevlisi'
    ) {
        if (!ALLOWED_CASE_STATUSES.includes(status)) {
            throw new BadRequestException(`Geçersiz MASAK vaka durumu: ${status}`);
        }
        if (!reason?.trim()) {
            throw new BadRequestException('MASAK ŞİB karar gerekçesi zorunludur.');
        }

        const existing = await this.prisma.suspiciousTransaction.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('MASAK ŞİB vaka kaydı bulunamadı.');

        const cleanReason = reason.trim();
        const updatedDescription = `${existing.description}\n[Karar (${status}) — ${actor}]: ${cleanReason}`;

        const updated = await this.prisma.suspiciousTransaction.update({
            where: { id },
            data: {
                status,
                description: updatedDescription,
                user: actor,
            },
        });

        if (typeof this.prisma.auditLog?.create === 'function') {
            await this.prisma.auditLog.create({
                data: {
                    user: actor,
                    action: 'MASAK_SIB_DURUM_GUNCELLENDI',
                    targetType: 'SuspiciousTransaction',
                    targetId: id,
                    details: JSON.stringify({
                        trackingCode: existing.trackingCode,
                        previousStatus: existing.status,
                        newStatus: status,
                        reason: cleanReason,
                    }),
                }
            }).catch(() => undefined);
        }

        return updated;
    }
}
