import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

const ALLOWED_MATCH_SORT_FIELDS = ['created_at', 'skor', 'durum', 'eslesmeTuru'];
const ALLOWED_ENTITY_SORT_FIELDS = ['created_at', 'adSoyad', 'tur', 'listeyeGirisTarihi'];
const ALLOWED_HISTORY_SORT_FIELDS = ['baslangic', 'bitis', 'tarananKayitSayisi', 'eslesmeSayisi', 'tetikleyici'];
const ALLOWED_LOG_SORT_FIELDS = ['timestamp', 'category', 'action', 'user'];
const ALLOWED_MATCH_DECISIONS = ['YANLIS_ESLESME', 'DOGRULANDI'] as const;

@Injectable()
export class SanctionService {
    private readonly IV_LENGTH = 16;
    private readonly logger = new Logger(SanctionService.name);
    private cachedDerivedKey: Buffer | null = null;

    constructor(
        private prisma: PrismaService,
        private notificationService: NotificationService
    ) {}

    private getEncryptionKey(): string {
        const key = process.env.ENCRYPTION_KEY;
        if (!key) {
            if (process.env.NODE_ENV === 'production') {
                this.logger.error('KRİTİK GÜVENLİK ENGELİ: ENCRYPTION_KEY ortam değişkeni eksik!');
                throw new Error('KRİTİK GÜVENLİK ENGELİ: Production ortamında ENCRYPTION_KEY ortam değişkeni tanımlı değildir!');
            }
            return 'icsistemler-platformu-secure-key-1234567890';
        }
        return key;
    }

    private getDerivedKey(): Buffer {
        if (!this.cachedDerivedKey) {
            this.cachedDerivedKey = crypto.scryptSync(this.getEncryptionKey(), 'salt', 32);
        }
        return this.cachedDerivedKey;
    }

    private encrypt(text: string | null | undefined): string | null {
        if (!text) return null;
        try {
            const iv = crypto.randomBytes(this.IV_LENGTH);
            const key = this.getDerivedKey();
            const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
            let encrypted = cipher.update(text, 'utf8', 'hex');
            encrypted += cipher.final('hex');
            return iv.toString('hex') + ':' + encrypted;
        } catch (e) {
            this.logger.error('Sanction Şifreleme hatası', e);
            throw new Error('Veri güvenliği ihlali: Şifreleme başarısız.');
        }
    }

    private decrypt(text: string | null | undefined): string | null {
        if (!text) return null;
        if (!text.includes(':')) return text;
        try {
            const textParts = text.split(':');
            const iv = Buffer.from(textParts.shift()!, 'hex');
            const encryptedText = Buffer.from(textParts.join(':'), 'hex');
            const key = this.getDerivedKey();
            const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
            let decrypted = decipher.update(encryptedText);
            decrypted = Buffer.concat([decrypted, decipher.final()]);
            return decrypted.toString('utf8');
        } catch (e) {
            this.logger.error('Sanction Deşifre hatası', e);
            return '*** ŞİFRELİ VERİ (DEŞİFRE EDİLEMEDİ) ***';
        }
    }

    private decryptPlainOrNull(raw: string | null | undefined): string | null {
        if (!raw) return null;
        const val = raw.includes(':') ? this.decrypt(raw) : raw;
        if (!val || val.startsWith('*** ŞİFRELİ VERİ')) return null;
        return val.trim();
    }

    private maskIdentity(raw: string | null | undefined): string {
        const plain = this.decryptPlainOrNull(raw);
        if (!plain) return '-';
        if (plain.length < 4) return '***';
        return `***${plain.slice(-4)}`;
    }

    // ============================================================
    // TÜRKÇE VE MEVZUAT UYUMLU İSİM NORMALİZASYONU
    // ============================================================
    public normalizeName(name: string): string {
        if (!name) return '';
        let str = name.toLocaleUpperCase('tr-TR');

        // 1. Önce Türkçe karakter dönüşümü
        const trMap: Record<string, string> = {
            'Ş': 'S', 'Ç': 'C', 'İ': 'I', 'I': 'I', 'Ğ': 'G', 'Ö': 'O', 'Ü': 'U'
        };
        str = str.replace(/[ŞÇİIĞÖÜ]/g, (char) => trMap[char] || char);

        // 2. Noktalı şirket kısaltmalarını ve noktalama işaretlerini temizle
        str = str.replace(/\bA\.\s*S\.?/g, ' ').replace(/\bS\.\s*A\.?/g, ' ');
        str = str.replace(/[^A-Z0-9\s]/g, ' ');

        // 3. Unvan / Şirket Ekleri Temizliği (tamamen ASCII sınırlar)
        const titles = [
            /\bDR\b/g, /\bAV\b/g, /\bPROF\b/g, /\bDOC\b/g, /\bLTD\b/g, /\bSTI\b/g,
            /\bAS\b/g, /\bINC\b/g, /\bLLC\b/g, /\bCORP\b/g
        ];
        titles.forEach(t => { str = str.replace(t, ' '); });

        return str.replace(/\s+/g, ' ').trim();
    }

    // Levenshtein Benzerlik Oranı (%0 - 100)
    public calculateSimilarity(str1: string, str2: string): number {
        const s1 = this.normalizeName(str1);
        const s2 = this.normalizeName(str2);
        if (s1 === s2) return 100;
        if (!s1 || !s2) return 0;

        const track = Array(s2.length + 1).fill(null).map(() => Array(s1.length + 1).fill(null));
        for (let i = 0; i <= s1.length; i += 1) track[0][i] = i;
        for (let j = 0; j <= s2.length; j += 1) track[j][0] = j;

        for (let j = 1; j <= s2.length; j += 1) {
            for (let i = 1; i <= s1.length; i += 1) {
                const indicator = s1[i - 1] === s2[j - 1] ? 0 : 1;
                track[j][i] = Math.min(
                    track[j][i - 1] + 1,
                    track[j - 1][i] + 1,
                    track[j - 1][i - 1] + indicator
                );
            }
        }

        const distance = track[s2.length][s1.length];
        const maxLength = Math.max(s1.length, s2.length);
        return Math.round(((maxLength - distance) / maxLength) * 100);
    }

    // ============================================================
    // MÜŞTERİ / PORTFÖY TARAMA MOTORU (6 ADIMLI ALGORİTMA)
    // ============================================================
    async screenCustomer(musteriId: string, preloadedEntities?: any[], screeningId?: string): Promise<any[]> {
        const musteri = await this.prisma.musteri.findUnique({
            where: { musteri_id: musteriId }
        });
        if (!musteri) throw new NotFoundException('Müşteri bulunamadı');

        const entities = preloadedEntities ?? await this.prisma.sanctionEntity.findMany({
            where: { list: { aktif: true } },
            include: { list: true }
        });

        const existingMatches = await this.prisma.sanctionMatch.findMany({
            where: {
                musteriId: musteri.musteri_id,
                durum: { in: ['ACIK', 'INCELEMEDE'] },
            },
            select: { entityId: true }
        });
        const existingEntityIds = new Set(existingMatches.map((m) => m.entityId));

        const normMusteriAd = this.normalizeName(musteri.ad_soyad);
        const plainTckn = this.decryptPlainOrNull(musteri.tckn);
        const plainPasaport = this.decryptPlainOrNull(musteri.pasaportNo);
        const matches: any[] = [];

        for (const entity of entities) {
            if (existingEntityIds.has(entity.id)) continue;

            let score = 0;
            let eslesmeTuru = 'BULANIK';
            const entityKimlik = this.decryptPlainOrNull(entity.kimlikNo);
            const entityPasaport = this.decryptPlainOrNull(entity.pasaportNo);

            // 1. Kimlik Eşleşmesi (Deşifre edilmiş TCKN veya Pasaport -> Skor 100)
            if (plainTckn && entityKimlik && plainTckn === entityKimlik) {
                score = 100;
                eslesmeTuru = 'KIMLIK';
            } else if (plainPasaport && entityPasaport && plainPasaport === entityPasaport) {
                score = 100;
                eslesmeTuru = 'KIMLIK';
            } else {
                // 2. Tam İsim Eşleşmesi -> Skor 95
                if (normMusteriAd && normMusteriAd === entity.normalizedAd) {
                    score = 95;
                    eslesmeTuru = 'TAM';
                } else {
                    // 3. Bulanık Eşleşme (Levenshtein)
                    const sim = this.calculateSimilarity(normMusteriAd, entity.normalizedAd);
                    if (sim >= 85) {
                        score = sim;
                        eslesmeTuru = 'BULANIK';
                    }
                }
            }

            // 4. Doğum Tarihi Teyidi (Skor Ayarlama)
            if (score >= 85 && musteri.dogumTarihi && entity.dogumTarihi) {
                const d1 = new Date(musteri.dogumTarihi).toDateString();
                const d2 = new Date(entity.dogumTarihi).toDateString();
                if (d1 === d2) score = Math.min(100, score + 10);
                else score = Math.max(0, score - 15);
            }

            // 5. Kayıt Oluşturma (Skor >= 85 ise Eşleşme Kaydedilir)
            if (score >= 85) {
                const match = await this.prisma.sanctionMatch.create({
                    data: {
                        screeningId: screeningId || null,
                        musteriId: musteri.musteri_id,
                        entityId: entity.id,
                        skor: score,
                        eslesmeTuru,
                        durum: score >= 95 ? 'ACIK' : 'INCELEMEDE',
                    }
                });
                existingEntityIds.add(entity.id);
                matches.push(match);

                if (score >= 95) {
                    await this.notificationService.notifyByRole('Uyum Görevlisi', {
                        title: 'Kesin Eşleşme Tespit Edildi',
                        description: `Müşteri taramasında (Skor: ${score}) kesin eşleşme bulundu. İvedilikle inceleme gereklidir.`,
                        type: 'error',
                        module: 'sanction',
                        link: `/sanction/results`
                    });
                    await this.notificationService.notifyByRole('Uyum Yöneticisi', {
                        title: 'Kesin Eşleşme Tespit Edildi',
                        description: `Müşteri taramasında (Skor: ${score}) kesin eşleşme bulundu.`,
                        type: 'error',
                        module: 'sanction',
                        link: `/sanction/results`
                    });
                } else {
                    await this.notificationService.notifyByRole('Uyum Görevlisi', {
                        title: 'Yeni Eşleşme Bulundu',
                        description: `Müşteri taramasında (Skor: ${score}) yeni eşleşme saptandı. İnceleme bekliyor.`,
                        type: 'warning',
                        module: 'sanction',
                        link: `/sanction/results`
                    });
                }
            }
        }

        return matches;
    }

    // ============================================================
    // ANLIK / PEP CANLI SORGU TARAMASI
    // ============================================================
    async runInstantScan(query: string, mode: string = 'ANLIK', calistiran: string = 'Sistem'): Promise<any> {
        const cleanQuery = (query || '').trim();
        if (!cleanQuery) {
            throw new BadRequestException('Anlık tarama için müşteri adı veya TCKN/VKN giriniz.');
        }

        const start = new Date();
        const normQuery = this.normalizeName(cleanQuery);
        const entities = await this.prisma.sanctionEntity.findMany({
            where: { list: { aktif: true } },
            include: { list: true },
        });

        const hits: any[] = [];
        for (const entity of entities) {
            let score = 0;
            let eslesmeTuru = 'BULANIK';
            const entityKimlik = this.decryptPlainOrNull(entity.kimlikNo);
            const entityPasaport = this.decryptPlainOrNull(entity.pasaportNo);

            if (entityKimlik && entityKimlik === cleanQuery) {
                score = 100;
                eslesmeTuru = 'KIMLIK';
            } else if (entityPasaport && entityPasaport.toUpperCase() === cleanQuery.toUpperCase()) {
                score = 100;
                eslesmeTuru = 'KIMLIK';
            } else if (normQuery && normQuery === entity.normalizedAd) {
                score = 98;
                eslesmeTuru = 'TAM';
            } else if (normQuery) {
                const sim = this.calculateSimilarity(normQuery, entity.normalizedAd);
                const partial = entity.normalizedAd.includes(normQuery) || normQuery.includes(entity.normalizedAd);
                if (sim >= 75) {
                    score = sim;
                    eslesmeTuru = 'BULANIK';
                } else if (partial && normQuery.length >= 4) {
                    score = 85;
                    eslesmeTuru = 'BULANIK';
                }
            }

            if (score >= 75) {
                hits.push({
                    id: entity.id,
                    musteriId: '-',
                    musteriAd: entity.adSoyad,
                    tckn: this.maskIdentity(entity.kimlikNo || entity.pasaportNo),
                    liste: entity.list?.ad || 'Yaptırım Listesi',
                    listeKod: entity.list?.kod || '-',
                    skor: score,
                    eslesmeTuru,
                    durum: score >= 95 ? 'ACIK' : 'INCELEMEDE',
                    kararNo: entity.kararNo || '-',
                });
            }
        }

        hits.sort((a, b) => b.skor - a.skor);

        const screening = await this.prisma.sanctionScreening.create({
            data: {
                tetikleyici: mode === 'PEP' ? 'PEP_KONTROL' : 'MANUEL',
                calistiran,
                tarananKayitSayisi: entities.length,
                eslesmeSayisi: hits.length,
                bitis: new Date(),
            }
        });

        await this.createLog({
            user: calistiran,
            category: 'ANLIK_TARAMA',
            action: mode || 'ANLIK',
            details: `Anlık yaptırım taraması tamamlandı (Mod: ${mode}). Taranan liste kaydı: ${entities.length}, Eşleşme: ${hits.length}`
        });

        return {
            screeningId: screening.id,
            tarananKayitSayisi: entities.length,
            eslesmeSayisi: hits.length,
            sure: `${((Date.now() - start.getTime()) / 1000).toFixed(2)} saniye`,
            matches: hits,
        };
    }

    // ============================================================
    // PORTFÖY TOPLU TARAMA (N+1 GİDERİLMİŞ)
    // ============================================================
    async screenAllPortfolios(calistiran: string = 'Sistem', tetikleyici: string = 'PERIYODIK'): Promise<any> {
        const start = new Date();
        const [musteriler, activeEntities] = await Promise.all([
            this.prisma.musteri.findMany({ select: { musteri_id: true } }),
            this.prisma.sanctionEntity.findMany({
                where: { list: { aktif: true } },
                include: { list: true },
            }),
        ]);

        const screening = await this.prisma.sanctionScreening.create({
            data: {
                tetikleyici,
                calistiran,
                tarananKayitSayisi: musteriler.length,
            }
        });

        const allMatches: any[] = [];
        for (const m of musteriler) {
            const matches = await this.screenCustomer(m.musteri_id, activeEntities, screening.id);
            allMatches.push(...matches);
        }

        await this.prisma.sanctionScreening.update({
            where: { id: screening.id },
            data: {
                bitis: new Date(),
                eslesmeSayisi: allMatches.length,
            }
        });

        return {
            screeningId: screening.id,
            tarananKayitSayisi: musteriler.length,
            eslesmeSayisi: allMatches.length,
            matches: allMatches,
            sure: `${((Date.now() - start.getTime()) / 1000).toFixed(2)} saniye`
        };
    }

    async getDashboardStats() {
        const [totalCustomers, criticalMatches, inReviewMatches, activeLists] = await Promise.all([
            this.prisma.musteri.count(),
            this.prisma.sanctionMatch.count({ where: { durum: 'ACIK' } }),
            this.prisma.sanctionMatch.count({ where: { durum: 'INCELEMEDE' } }),
            this.prisma.sanctionList.count({ where: { aktif: true } }),
        ]);

        return {
            totalCustomers,
            criticalMatches,
            inReviewMatches,
            activeLists,
        };
    }

    async getMatches(params?: { search?: string; status?: string; list?: string }, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = {};
        if (params?.status && params.status !== 'ALL') {
            where.durum = params.status;
        }
        if (params?.search) {
            where.musteri = {
                ad_soyad: { contains: params.search }
            };
        }
        if (params?.list && params.list !== 'ALL') {
            where.entity = {
                list: {
                    OR: [
                        { kod: { contains: params.list } },
                        { ad: { contains: params.list } },
                    ]
                }
            };
        }

        const sortBy = query?.sortBy && ALLOWED_MATCH_SORT_FIELDS.includes(query.sortBy) ? query.sortBy : 'created_at';
        const sortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.sanctionMatch.count({ where });
        const matches = await this.prisma.sanctionMatch.findMany({
            where,
            include: {
                musteri: true,
                entity: { include: { list: true } }
            },
            orderBy: { [sortBy]: sortDir },
            skip,
            take,
        });

        const formatted = matches.map(m => ({
            id: m.id,
            musteriId: m.musteriId,
            musteriAd: m.musteri?.ad_soyad || 'Bilinmeyen Müşteri',
            tckn: this.maskIdentity(m.musteri?.tckn),
            liste: m.entity?.list?.ad || 'MASAK Yaptırım Listesi',
            listeKod: m.entity?.list?.kod || '-',
            skor: m.skor,
            eslesmeTuru: m.eslesmeTuru,
            durum: m.durum,
            karar: m.karar,
            karariVeren: m.karariVeren,
            gerekce: m.gerekce,
            tarih: m.created_at.toISOString().split('T')[0],
        }));

        return buildPaginatedResponse(formatted, total, page, pageSize);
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
            throw new BadRequestException('Bu eşleşme zaten karara bağlanarak mühürlenmiştir; sonradan değiştirilemez.');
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

        await this.createLog({
            user: username,
            category: 'YAPTIRIM_KARAR',
            action: decision,
            details: `Eşleşme No ${id} için karar verildi: ${decision}. Gerekçe: ${reason.trim()}`
        });

        if (typeof this.prisma.auditLog?.create === 'function') {
            await this.prisma.auditLog.create({
                data: {
                    user: username,
                    action: `SANCTION_MATCH_${decision}`,
                    targetType: 'SanctionMatch',
                    targetId: id,
                    details: JSON.stringify({ matchId: id, decision, reason: reason.trim() }),
                }
            }).catch(() => undefined);
        }

        return match;
    }

    // IIA 2024 3-Savunma Hattı İzolasyonu:
    // 2. Hat Uyum Birimi, 3. Hat Teftiş Kurulu (Audit/Finding) tablolarına doğrudan yazmaz.
    // Kendi 2. hat ControlDeficiency kaydını açar ve Teftiş Kuruluna salt-okunur Combined Assurance bildirimi gönderir.
    async createFindingFromMatch(matchId: string, username: string = 'Sistem') {
        const match = await this.prisma.sanctionMatch.findUnique({
            where: { id: matchId },
            include: { musteri: true, entity: { include: { list: true } } }
        });

        if (!match) throw new NotFoundException('Eşleşme bulunamadı.');
        if (match.durum !== 'DOGRULANDI') {
            throw new BadRequestException('Yalnızca doğrulanan eşleşmeler için uyum eksikliği/bildirimi oluşturulabilir.');
        }

        const musteriAd = match.musteri?.ad_soyad || 'Bilinmeyen Müşteri';
        const maskedTckn = this.maskIdentity(match.musteri?.tckn);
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
                title: `Yaptırım Listesi Eşleşmesi: ${musteriAd}`,
                description: `Müşteri (${musteriAd} — Kimlik: ${maskedTckn}) ile yaptırım listesindeki kayıt doğrulanmıştır.\nListe: ${listeAd}\nSkor: %${match.skor}\nGerekçe: ${match.gerekce || '-'}\n\nMalvarlığı dondurma ve yasal süresi içinde MASAK bildirimi (ŞİB / Dondurma) başlatılmalıdır.`,
                severity: 'Kritik',
                responsibleUnit: 'İç Kontrol ve Uyum Müdürlüğü',
                status: 'Taslak',
                dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            }
        });

        await this.createLog({
            user: username,
            category: 'YAPTIRIM_KARAR',
            action: 'Uyum Kaydı Oluşturuldu',
            details: `Doğrulanan eşleşme (${matchId}) için 2. hat uyum eksikliği açıldı: ${code}`
        });

        if (typeof this.prisma.auditLog?.create === 'function') {
            await this.prisma.auditLog.create({
                data: {
                    user: username,
                    action: 'SANCTION_DEFICIENCY_CREATED',
                    targetType: 'ControlDeficiency',
                    targetId: deficiency.id,
                    details: JSON.stringify({ matchId, code, department: 'İç Kontrol ve Uyum Müdürlüğü' }),
                }
            }).catch(() => undefined);
        }

        // 3. Hat Teftiş Kuruluna Salt-Okunur Combined Assurance Bildirimi
        await this.notificationService.notifyByRole('Teftiş Kurulu Müdürü', {
            title: 'Doğrulanan Yaptırım Eşleşmesi Bildirimi',
            description: `Uyum Birimi tarafından doğrulanan yaptırım eşleşmesi (${code} — ${listeAd}) kayıt altına alındı.`,
            type: 'error',
            module: 'audit',
            link: '/audit/universe',
        }).catch(() => undefined);

        return deficiency;
    }

    private formatListRow(l: any) {
        return {
            id: l.id,
            kod: l.kod,
            ad: l.ad,
            kaynak: l.kaynakUrl || 'Resmî Entegrasyon',
            kayitSayisi: l._count?.entities ?? l.kayitSayisi ?? 0,
            sonGuncelleme: l.sonGuncelleme ? l.sonGuncelleme.toISOString().replace('T', ' ').slice(0, 16) : '-',
            durum: l.aktif ? 'AKTIF' : 'PASIF',
        };
    }

    async getLists() {
        let lists = await this.prisma.sanctionList.findMany({
            include: { _count: { select: { entities: true } } }
        });

        if (lists.length === 0) {
            await this.seedInitialLists();
            lists = await this.prisma.sanctionList.findMany({
                include: { _count: { select: { entities: true } } }
            });
        }

        return lists.map((l) => this.formatListRow(l));
    }

    private async seedInitialLists() {
        const defaults = [
            { kod: 'MASAK_6415_7262', ad: 'MASAK & Resmî Gazete Malvarlığı Dondurma Listesi', kaynakUrl: 'Resmî Gazete / MASAK API', kayitSayisi: 0 },
            { kod: 'OFAC_SDN', ad: 'ABD Hazine Bakanlığı OFAC SDN Listesi', kaynakUrl: 'US Treasury XML', kayitSayisi: 0 },
            { kod: 'UN_SECURITY_COUNCIL', ad: 'Birleşmiş Milletler Güvenlik Konseyi Konsolide Listesi', kaynakUrl: 'UN Security Council XML', kayitSayisi: 0 },
            { kod: 'EU_CONSOLIDATED', ad: 'Avrupa Birliği Konsolide Yaptırım Listesi', kaynakUrl: 'EU Financial Sanctions XML', kayitSayisi: 0 },
            { kod: 'INTERNAL_BLACK_LIST', ad: 'Kurum İçi Özel Kara Liste', kaynakUrl: 'İç Kontrol ve Uyum Müdürlüğü / Uyum Birimi', kayitSayisi: 0 },
        ];

        for (const item of defaults) {
            await this.prisma.sanctionList.upsert({
                where: { kod: item.kod },
                create: { ...item, sonGuncelleme: new Date() },
                update: {},
            });
        }
    }

    async createCustomEntity(data: { adSoyad: string; tckn?: string; gerekce?: string }, username: string = 'Sistem') {
        if (!data?.adSoyad?.trim()) {
            throw new BadRequestException('Kişi veya kurum adı zorunludur.');
        }

        let list = await this.prisma.sanctionList.findUnique({ where: { kod: 'INTERNAL_BLACK_LIST' } });
        if (!list) {
            await this.seedInitialLists();
            list = await this.prisma.sanctionList.findUnique({ where: { kod: 'INTERNAL_BLACK_LIST' } });
        }

        const entity = await this.prisma.sanctionEntity.create({
            data: {
                listId: list!.id,
                adSoyad: data.adSoyad.trim(),
                normalizedAd: this.normalizeName(data.adSoyad),
                kimlikNo: data.tckn?.trim() || null,
                tur: data.tckn && data.tckn.trim().length === 11 ? 'GERCEK' : 'TUZEL',
                aciklama: data.gerekce?.trim() || 'İç Kontrol ve Uyum Müdürlüğü / Uyum Birimi Kararı',
            }
        });

        await this.createLog({
            user: username,
            category: 'KARA_LISTE_EKLE',
            action: 'CREATE',
            details: `Dahili kara listeye yeni kayıt eklendi: ${data.adSoyad.trim()} (${this.maskIdentity(data.tckn)})`
        });

        return entity;
    }

    async getListEntities(kod: string, search?: string, query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const canonicalKod = kod === 'MASAK_5549_6415_7262' ? 'MASAK_6415_7262' : kod;
        const list = await this.prisma.sanctionList.findUnique({ where: { kod: canonicalKod } });
        if (!list) return buildPaginatedResponse([], 0, page, pageSize);

        const where: any = { listId: list.id };
        if (search) {
            where.OR = [
                { adSoyad: { contains: search } },
                { kararNo: { contains: search } },
                { kimlikNo: { contains: search } },
            ];
        }

        const sortBy = query?.sortBy && ALLOWED_ENTITY_SORT_FIELDS.includes(query.sortBy) ? query.sortBy : 'created_at';
        const sortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.sanctionEntity.count({ where });
        const items = await this.prisma.sanctionEntity.findMany({
            where,
            orderBy: { [sortBy]: sortDir },
            skip,
            take,
        });

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getHistory(query?: PaginationParams, filters?: { search?: string; trigger?: string }) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where: any = {};
        if (filters?.trigger && filters.trigger !== 'ALL') {
            where.tetikleyici = { contains: filters.trigger };
        }
        if (filters?.search) {
            where.OR = [
                { tetikleyici: { contains: filters.search } },
                { calistiran: { contains: filters.search } },
            ];
        }

        const sortBy = query?.sortBy && ALLOWED_HISTORY_SORT_FIELDS.includes(query.sortBy) ? query.sortBy : 'baslangic';
        const sortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.sanctionScreening.count({ where });
        const screenings = await this.prisma.sanctionScreening.findMany({
            where,
            orderBy: { [sortBy]: sortDir },
            skip,
            take,
        });

        const formatted = screenings.map(s => ({
            id: s.id,
            tetikleyici: s.tetikleyici,
            taranan: s.tarananKayitSayisi,
            eslesme: s.eslesmeSayisi,
            baslangic: s.baslangic.toISOString().replace('T', ' ').slice(0, 16),
            sure: s.bitis ? `${((s.bitis.getTime() - s.baslangic.getTime()) / 1000).toFixed(2)}s` : 'Çalışıyor',
            calistiran: s.calistiran,
        }));

        return buildPaginatedResponse(formatted, total, page, pageSize);
    }

    async getLogs(query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const sortBy = query?.sortBy && ALLOWED_LOG_SORT_FIELDS.includes(query.sortBy) ? query.sortBy : 'timestamp';
        const sortDir = query?.sortDir === 'asc' ? 'asc' : 'desc';

        const total = await this.prisma.sanctionLog.count();
        const logs = await this.prisma.sanctionLog.findMany({
            orderBy: { [sortBy]: sortDir },
            skip,
            take,
        });

        const formatted = logs.map((log: any) => ({
            ...log,
            details: this.decrypt(log.details)
        }));

        return buildPaginatedResponse(formatted, total, page, pageSize);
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
        const existing = await this.prisma.sanctionParameter.findMany({
            orderBy: { created_at: 'asc' }
        });

        if (existing.length === 0) {
            const defaults = [
                { kod: 'eslesmeKesinEsigi', ad: 'Kesin Eşleşme Skoru', deger: '95', birim: 'PUAN', minVal: 50, maxVal: 100, varsayilan: '95', aciklama: 'Yaptırım listelerinde otomatik dondurma sürecini tetikleyen skor', guncelleyen: 'Sistem Yöneticisi' },
                { kod: 'eslesmeSupheliEsigi', ad: 'Şüpheli Eşleşme Alt Eşiği', deger: '85', birim: 'PUAN', minVal: 50, maxVal: 100, varsayilan: '85', aciklama: 'İnceleme kuyruğuna düşen minimum bulanık eşleşme skoru', guncelleyen: 'Sistem Yöneticisi' },
                { kod: 'yuksekTutarEsigi', ad: 'Yüksek Tutar Fesih Eşiği', deger: '500000', birim: 'TL', minVal: 10000, maxVal: 100000000, varsayilan: '500000', aciklama: 'Erken fesih ve yüksek tutarlı işlemlerde uyarı tetikleme eşiği', guncelleyen: 'Sistem Yöneticisi' },
                { kod: 'listeEskimeUyariGun', ad: 'Liste Güncellik Uyarı Süresi', deger: '7', birim: 'GUN', minVal: 1, maxVal: 30, varsayilan: '7', aciklama: 'Yaptırım listesi güncellenmediğinde uyarı üretilecek maksimum gün', guncelleyen: 'Sistem Yöneticisi' },
            ];

            for (const item of defaults) {
                await this.prisma.sanctionParameter.upsert({
                    where: { kod: item.kod },
                    create: item,
                    update: {}
                });
            }
            return this.prisma.sanctionParameter.findMany({ orderBy: { created_at: 'asc' } });
        }

        return existing;
    }

    async updateParameter(id: string, newDeger: string, username: string = 'Sistem Yöneticisi') {
        const param = await this.prisma.sanctionParameter.findFirst({
            where: { OR: [{ id }, { kod: id }] }
        });
        if (!param) throw new NotFoundException('Parametre bulunamadı');

        const numVal = parseFloat(newDeger);
        if (isNaN(numVal)) {
            throw new BadRequestException('Parametre değeri geçerli bir sayı olmalıdır.');
        }
        if (param.minVal !== null && numVal < param.minVal) {
            throw new BadRequestException(`Parametre değeri minimum sınır olan ${param.minVal} değerinden küçük olamaz.`);
        }
        if (param.maxVal !== null && numVal > param.maxVal) {
            throw new BadRequestException(`Parametre değeri maksimum sınır olan ${param.maxVal} değerinden büyük olamaz.`);
        }

        const updated = await this.prisma.sanctionParameter.update({
            where: { id: param.id },
            data: {
                deger: String(newDeger).trim(),
                guncelleyen: username,
            }
        });

        await this.createLog({
            user: username,
            category: 'PARAMETRE_GUNCELLE',
            action: 'UPDATE',
            details: `Yaptırım parametresi güncellendi (${param.ad} / ${param.kod}): ${param.deger} -> ${newDeger}`
        });

        return updated;
    }

    async createLog(data: any) {
        return this.prisma.sanctionLog.create({
            data: {
                user: data.user || 'Sistem',
                category: data.category || 'GENEL',
                action: data.action || 'EVENT',
                details: this.encrypt(data.details),
            }
        });
    }
}
