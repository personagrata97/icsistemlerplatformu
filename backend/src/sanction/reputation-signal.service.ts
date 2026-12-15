import { Injectable, Logger, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

const ALLOWED_SIGNAL_SORT_FIELDS = ['created_at', 'riskPuani', 'onemDuzeyi', 'durum', 'kuralKodu'];
const ALLOWED_EDD_SORT_FIELDS = ['created_at', 'updated_at', 'karar', 'ustOnayDurumu'];
const ALLOWED_EDD_DECISIONS = ['ISLEME_DEVAM', 'SARTLI_DEVAM', 'ISLEMI_REDDET_SIB'];

@Injectable()
export class ReputationSignalService {
    private readonly logger = new Logger(ReputationSignalService.name);

    constructor(private prisma: PrismaService, private notificationService: NotificationService) { }

    private maskIdentity(raw?: string | null): string {
        if (!raw) return '-';
        if (raw.includes(':')) return '***';
        const clean = String(raw).trim();
        if (clean.length < 4) return '***';
        return `***${clean.slice(-4)}`;
    }

    // 8-Adımlı İç Sinyal Kural Motoru
    async evaluateSignalsForCustomer(musteriId: string): Promise<any[]> {
        this.logger.log(`İtibar riski ve iç sinyal değerlendirmesi yürütülüyor: ${musteriId}`);

        const signals: any[] = [];
        const musteri = await this.prisma.musteri.findUnique({
            where: { musteri_id: musteriId },
            include: { sozlesmeler: { include: { odeme_hareketleri: true } } }
        });

        if (!musteri) return [];

        const isTuzel = musteri.musteriTuru === 'TUZEL' || /A\.?Ş\.?|LTD|ŞTİ|INC|CORP/i.test(musteri.ad_soyad);

        for (const sozlesme of musteri.sozlesmeler) {
            // KURAL 1: Ödeme Yönlendirme (Tüzel kişi sözleşmesinde ödeme gerçek kişi hesabına isteniyor)
            for (const odeme of sozlesme.odeme_hareketleri) {
                if (isTuzel && odeme.alacakliTuru === 'GERCEK_KISI') {
                    signals.push(await this.createSignal({
                        musteriId,
                        sozlesmeId: sozlesme.sozlesme_id,
                        kuralKodu: 'KURAL_1',
                        kuralAd: 'Tüzel Kişi Hesabından Gerçek Kişiye Ödeme Yönlendirme',
                        riskPuani: 90,
                        onemDuzeyi: 'YUKSEK',
                        tetiklenmeSebebi: `Tüzel müşteri (${musteri.ad_soyad}) sözleşme fesih/ödeme bedelini gerçek kişi hesabına (${odeme.alacakliAdSoyad || 'Bilinmeyen'}) yönlendirmiştir.`
                    }));
                }

                // KURAL 2: Üçüncü Tarafa Ödeme (Alacaklı sözleşme sahibinden farklı kişi/kurum)
                if (odeme.alacakliTuru === 'UCUNCU_TARAF') {
                    signals.push(await this.createSignal({
                        musteriId,
                        sozlesmeId: sozlesme.sozlesme_id,
                        kuralKodu: 'KURAL_2',
                        kuralAd: 'Üçüncü Tarafa Ödeme Talebi',
                        riskPuani: 85,
                        onemDuzeyi: 'YUKSEK',
                        tetiklenmeSebebi: `Alacaklı adı (${odeme.alacakliAdSoyad}), sözleşme sahibi müşteriden farklı bir 3. taraf olarak girilmiştir.`
                    }));
                }
            }

            // KURAL 3: Erken Fesih + Yüksek Tutar (İlk 90 gün içinde 500.000 TL üzeri fesih)
            if (sozlesme.fesihTalepTarihi && sozlesme.baslangic_tarihi) {
                const diffDays = (sozlesme.fesihTalepTarihi.getTime() - sozlesme.baslangic_tarihi.getTime()) / (1000 * 3600 * 24);
                if (diffDays < 90 && Number(sozlesme.toplam_tutar) > 500000) {
                    signals.push(await this.createSignal({
                        musteriId,
                        sozlesmeId: sozlesme.sozlesme_id,
                        kuralKodu: 'KURAL_3',
                        kuralAd: 'Erken Fesih ve Yüksek Tutar Örüntüsü',
                        riskPuani: 75,
                        onemDuzeyi: 'ORTA',
                        tetiklenmeSebebi: `Sözleşme tesisinden 90 gün geçmeden 500.000 TL üzeri yüksek tutarlı fesih talebi iletilmiştir.`
                    }));
                }
            }

            // KURAL 4: Hızlı Devir Örüntüsü
            if (sozlesme.devirVarMi && sozlesme.devirTarihi) {
                const devirDays = (sozlesme.devirTarihi.getTime() - sozlesme.baslangic_tarihi.getTime()) / (1000 * 3600 * 24);
                if (devirDays < 60) {
                    signals.push(await this.createSignal({
                        musteriId,
                        sozlesmeId: sozlesme.sozlesme_id,
                        kuralKodu: 'KURAL_4',
                        kuralAd: 'Hızlı Sözleşme Devir Örüntüsü',
                        riskPuani: 80,
                        onemDuzeyi: 'YUKSEK',
                        tetiklenmeSebebi: `Sözleşme tesis tarihinden itibaren 60 gün içerisinde başka bir kişiye devredilmiştir.`
                    }));
                }
            }

            // KURAL 5: İlişkili Taraf Göstergesi (Türkçe büyük/küçük harf duyarsız)
            if (sozlesme.devralanAdSoyad && musteri.ad_soyad) {
                const devredenSoyad = (musteri.ad_soyad.trim().split(/\s+/).pop() || '').toLocaleUpperCase('tr-TR');
                const devralanSoyad = (sozlesme.devralanAdSoyad.trim().split(/\s+/).pop() || '').toLocaleUpperCase('tr-TR');
                if (devredenSoyad && devredenSoyad === devralanSoyad) {
                    signals.push(await this.createSignal({
                        musteriId,
                        sozlesmeId: sozlesme.sozlesme_id,
                        kuralKodu: 'KURAL_5',
                        kuralAd: 'İlişkili Taraf Devir Göstergesi (Soyadı Eşleşmesi)',
                        riskPuani: 85,
                        onemDuzeyi: 'YUKSEK',
                        tetiklenmeSebebi: `Devreden müşteri ile devralan kişi arasında aynı soyadı (${devralanSoyad}) tespiti.`
                    }));
                }
            }
        }

        return signals;
    }

    private async createSignal(data: {
        musteriId: string;
        sozlesmeId?: string;
        kuralKodu: string;
        kuralAd: string;
        riskPuani: number;
        onemDuzeyi: string;
        tetiklenmeSebebi: string;
    }) {
        return this.prisma.reputationSignal.create({
            data: {
                ...data,
                durum: 'ACIK'
            }
        });
    }

    async getSignals(musteriId?: string, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where = musteriId ? { musteriId } : {};
        const sortBy = query?.sortBy && ALLOWED_SIGNAL_SORT_FIELDS.includes(query.sortBy) ? query.sortBy : 'created_at';
        const sortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.reputationSignal.count({ where });
        const items = await this.prisma.reputationSignal.findMany({
            where,
            orderBy: { [sortBy]: sortDir },
            skip,
            take,
        });

        const musteriIds = Array.from(new Set(items.map((i) => i.musteriId).filter(Boolean)));
        const musteriler = musteriIds.length > 0 && typeof this.prisma.musteri?.findMany === 'function'
            ? await this.prisma.musteri.findMany({
                where: { musteri_id: { in: musteriIds } },
                select: { musteri_id: true, ad_soyad: true, tckn: true, vergiNo: true, musteriTuru: true }
            })
            : [];
        const musteriMap = new Map(musteriler.map((m) => [m.musteri_id, m]));

        const enriched = items.map((s) => {
            const m = musteriMap.get(s.musteriId);
            return {
                ...s,
                musteriAd: m?.ad_soyad || `Müşteri (${s.musteriId})`,
                tcknVkn: this.maskIdentity(m?.vergiNo || m?.tckn),
                sebeb: s.tetiklenmeSebebi,
                islemTuru: s.sozlesmeId ? `Sözleşme İşlemi (${s.sozlesmeId})` : 'Müşteri İtibar Sinyali',
            };
        });

        return buildPaginatedResponse(enriched, total, page, pageSize);
    }

    // Genişletilmiş Durum Tespiti (EDD) Kaydı Oluşturma
    async createEDDRecord(data: {
        musteriId: string;
        signalId?: string;
        iddiaTuru: string;
        iddiaAsamasi: string;
        kaynakAd: string;
        kaynakTarih?: string;
        guvenilirlikSkoru: string;
        ticaretSicilKontrol?: boolean;
        resmiGazeteKontrol?: boolean;
        tmsfKontrol?: boolean;
        acikKaynakKontrol?: boolean;
        kurumIciKontrol?: boolean;
        kanitDosyaUrl?: string;
        kaynakBaglantisi?: string;
        karar: string;
        kararGerekcesi: string;
        user: string;
    }) {
        if (!data.musteriId || !data.kararGerekcesi?.trim()) {
            throw new BadRequestException('Müşteri bilgisi ve karar gerekçesi zorunludur.');
        }
        if (!ALLOWED_EDD_DECISIONS.includes(data.karar)) {
            throw new BadRequestException(`Geçersiz EDD kararı: ${data.karar}`);
        }

        const ustOnayGerekli = data.karar === 'ISLEMI_REDDET_SIB' || data.karar === 'SARTLI_DEVAM';
        const edd = await this.prisma.enhancedDueDiligence.create({
            data: {
                musteriId: data.musteriId,
                signalId: data.signalId,
                iddiaTuru: data.iddiaTuru || 'DIGER',
                iddiaAsamasi: data.iddiaAsamasi || 'INCELEME',
                kaynakAd: data.kaynakAd || 'Kurum İçi İnceleme',
                kaynakTarih: data.kaynakTarih ? new Date(data.kaynakTarih) : null,
                guvenilirlikSkoru: data.guvenilirlikSkoru || 'ORTA',
                ticaretSicilKontrol: !!data.ticaretSicilKontrol,
                resmiGazeteKontrol: !!data.resmiGazeteKontrol,
                tmsfKontrol: !!data.tmsfKontrol,
                acikKaynakKontrol: !!data.acikKaynakKontrol,
                kurumIciKontrol: !!data.kurumIciKontrol,
                kanitDosyaUrl: data.kanitDosyaUrl,
                kaynakBaglantisi: data.kaynakBaglantisi,
                karar: data.karar,
                kararGerekcesi: data.kararGerekcesi.trim(),
                ustOnayGerekli,
                ustOnayDurumu: ustOnayGerekli ? 'BEKLIYOR' : 'ONAY_GEREKMIYOR',
                inceleyenUser: data.user,
            }
        });

        if (typeof this.prisma.auditLog?.create === 'function') {
            await this.prisma.auditLog.create({
                data: {
                    user: data.user,
                    action: 'EDD_KARAR_OLUSTURULDU',
                    targetType: 'EnhancedDueDiligence',
                    targetId: edd.id,
                    details: JSON.stringify({
                        musteriId: data.musteriId,
                        signalId: data.signalId,
                        karar: data.karar,
                        ustOnayGerekli,
                    }),
                }
            }).catch(() => undefined);
        }

        if (ustOnayGerekli) {
            await Promise.allSettled([
                this.notificationService.notifyByRole('Uyum Yöneticisi', {
                    title: 'EDD Kararı Üst Onay Bekliyor',
                    description: `Müşteri ${data.musteriId} için Genişletilmiş Durum Tespiti (EDD) kararı (${data.karar}) üst onay bekliyor.`,
                    type: 'warning',
                    module: 'sanction',
                    link: `/sanction/edd?id=${edd.id}`
                }),
                this.notificationService.notifyByRole('Yaptırım Tarama Yöneticisi', {
                    title: 'EDD Kararı Üst Onay Bekliyor',
                    description: `Müşteri ${data.musteriId} için Genişletilmiş Durum Tespiti (EDD) kararı üst onay bekliyor.`,
                    type: 'warning',
                    module: 'sanction',
                    link: `/sanction/edd?id=${edd.id}`
                }),
            ]);
        }

        if (data.signalId) {
            await this.prisma.reputationSignal.update({
                where: { id: data.signalId },
                data: { durum: ustOnayGerekli ? 'UST_ONAY_BEKLIYOR' : 'EDD_TAMAMLANDI' }
            });
        }

        return edd;
    }

    // 4-Göz İlkesi ile EDD Üst Onay / Red Akışı
    async approveEDDRecord(
        id: string,
        decision: 'ONAYLANDI' | 'REDDEDILDI',
        approver: string,
        note?: string,
    ) {
        if (decision !== 'ONAYLANDI' && decision !== 'REDDEDILDI') {
            throw new BadRequestException('Onay kararı yalnızca ONAYLANDI veya REDDEDILDI olabilir.');
        }

        const existing = await this.prisma.enhancedDueDiligence.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('EDD kaydı bulunamadı.');
        if (existing.ustOnayDurumu !== 'BEKLIYOR') {
            throw new BadRequestException('Bu EDD kaydı üst onay bekleme aşamasında değil veya zaten sonuçlandırılmış.');
        }
        if (existing.inceleyenUser && existing.inceleyenUser.trim().toLocaleLowerCase('tr-TR') === approver.trim().toLocaleLowerCase('tr-TR')) {
            throw new ForbiddenException('4-Göz İlkesi gereği incelemeyi yapan kişi kendi EDD kararını onaylayamaz veya reddedemez.');
        }

        const updated = await this.prisma.enhancedDueDiligence.update({
            where: { id },
            data: {
                ustOnayDurumu: decision,
                onaylayanUser: approver,
                kararGerekcesi: note?.trim()
                    ? `${existing.kararGerekcesi}\n[Üst Onay Notu — ${approver}]: ${note.trim()}`
                    : existing.kararGerekcesi,
            }
        });

        if (existing.signalId) {
            await this.prisma.reputationSignal.update({
                where: { id: existing.signalId },
                data: { durum: decision === 'ONAYLANDI' ? 'EDD_ONAYLANDI' : 'ACIK' }
            }).catch(() => undefined);
        }

        if (typeof this.prisma.auditLog?.create === 'function') {
            await this.prisma.auditLog.create({
                data: {
                    user: approver,
                    action: `EDD_UST_ONAY_${decision}`,
                    targetType: 'EnhancedDueDiligence',
                    targetId: id,
                    details: JSON.stringify({
                        musteriId: existing.musteriId,
                        inceleyenUser: existing.inceleyenUser,
                        onaylayanUser: approver,
                        decision,
                        note: note || '',
                    }),
                }
            }).catch(() => undefined);
        }

        return updated;
    }

    async getEDDRecords(query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const sortBy = query?.sortBy && ALLOWED_EDD_SORT_FIELDS.includes(query.sortBy) ? query.sortBy : 'created_at';
        const sortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.enhancedDueDiligence.count();
        const items = await this.prisma.enhancedDueDiligence.findMany({
            orderBy: { [sortBy]: sortDir },
            skip,
            take,
        });

        const musteriIds = Array.from(new Set(items.map((i) => i.musteriId).filter(Boolean)));
        const musteriler = musteriIds.length > 0 && typeof this.prisma.musteri?.findMany === 'function'
            ? await this.prisma.musteri.findMany({
                where: { musteri_id: { in: musteriIds } },
                select: { musteri_id: true, ad_soyad: true, tckn: true, vergiNo: true }
            })
            : [];
        const musteriMap = new Map(musteriler.map((m) => [m.musteri_id, m]));

        const enriched = items.map((e) => {
            const m = musteriMap.get(e.musteriId);
            return {
                ...e,
                musteriAd: m?.ad_soyad || `Müşteri (${e.musteriId})`,
                tcknVkn: this.maskIdentity(m?.vergiNo || m?.tckn),
            };
        });

        return buildPaginatedResponse(enriched, total, page, pageSize);
    }
}
