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
const HIGH_RISK_COUNTRIES = new Set(['IR', 'KP', 'MM', 'SY', 'AF', 'YE', 'LY', 'SO', 'SS', 'VE', 'RU', 'BY', 'LB', 'IQ', 'SD']);

@Injectable()
export class SanctionService {
    private readonly IV_LENGTH = 16;
    private readonly GCM_IV_LENGTH = 12;
    private readonly logger = new Logger(SanctionService.name);
    private cachedDerivedKey: Buffer | null = null;
    private cachedGcmKey: Buffer | null = null;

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

    private getDerivedKeyGcm(): Buffer {
        if (!this.cachedGcmKey) {
            const salt = process.env.ENCRYPTION_SALT || 'icsistemler-platformu-kdf-salt-v2';
            this.cachedGcmKey = crypto.scryptSync(this.getEncryptionKey(), salt, 32);
        }
        return this.cachedGcmKey;
    }

    private encrypt(text: string | null | undefined): string | null {
        if (!text) return null;
        try {
            const iv = crypto.randomBytes(this.GCM_IV_LENGTH);
            const key = this.getDerivedKeyGcm();
            const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
            let encrypted = cipher.update(text, 'utf8', 'hex');
            encrypted += cipher.final('hex');
            const authTag = cipher.getAuthTag().toString('hex');
            return `gcm:${iv.toString('hex')}:${authTag}:${encrypted}`;
        } catch (e) {
            this.logger.error('Sanction Şifreleme hatası', e);
            throw new Error('Veri güvenliği ihlali: Şifreleme başarısız.');
        }
    }

    private decrypt(text: string | null | undefined): string | null {
        if (!text) return null;
        if (!text.includes(':')) return text;
        try {
            if (text.startsWith('gcm:')) {
                const [, ivHex, tagHex, encryptedHex] = text.split(':');
                if (!ivHex || !tagHex || encryptedHex === undefined) {
                    throw new Error('Geçersiz GCM şifre biçimi');
                }
                const decipher = crypto.createDecipheriv(
                    'aes-256-gcm',
                    this.getDerivedKeyGcm(),
                    Buffer.from(ivHex, 'hex')
                );
                decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
                let decrypted = decipher.update(Buffer.from(encryptedHex, 'hex'));
                decrypted = Buffer.concat([decrypted, decipher.final()]);
                return decrypted.toString('utf8');
            }

            // Eski AES-256-CBC formatıyla geriye dönük uyumluluk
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

        // 3. Ünvan / Şirket Ekleri Temizliği (tamamen ASCII sınırlar)
        const titles = [
            /\bDR\b/g, /\bAV\b/g, /\bPROF\b/g, /\bDOC\b/g, /\bLTD\b/g, /\bSTI\b/g,
            /\bAS\b/g, /\bINC\b/g, /\bLLC\b/g, /\bCORP\b/g
        ];
        titles.forEach(t => { str = str.replace(t, ' '); });

        return str.replace(/\s+/g, ' ').trim();
    }

    // Arapça/Latin/Türkçe Transliterasyon ve Fonetik Normalizasyon
    public normalizePhonetic(name: string): string {
        let s = this.normalizeName(name);
        if (!s) return '';

        const wordAliases: Array<[RegExp, string]> = [
            [/\b(MUHAMMAD|MOHAMMED|MOHAMAD|MOHAMMAD|MUHAMMED|MEHMET|MEHMED)\b/g, 'MUHAMED'],
            [/\b(AHMAD|AHMED|AHMET)\b/g, 'AHMED'],
            [/\b(HASSAN|HASAN)\b/g, 'HASAN'],
            [/\b(HUSSAIN|HUSSEIN|HUSEYIN|HUSAYN)\b/g, 'HUSEYIN'],
            [/\b(YOUSSEF|YUSUF|YOUSEF)\b/g, 'YUSUF'],
            [/\b(ABDALLAH|ABDULLAH)\b/g, 'ABDULAH'],
        ];
        for (const [rx, rep] of wordAliases) {
            s = s.replace(rx, rep);
        }

        s = s
            .replace(/PH/g, 'F')
            .replace(/KH/g, 'H')
            .replace(/GH/g, 'G')
            .replace(/SH/g, 'S')
            .replace(/CH/g, 'C')
            .replace(/ZH/g, 'Z')
            .replace(/Q/g, 'K')
            .replace(/W/g, 'V')
            .replace(/X/g, 'KS')
            .replace(/OU|OO/g, 'U')
            .replace(/EE|IE/g, 'I')
            .replace(/([A-Z])\1+/g, '$1');

        return s.replace(/\s+/g, ' ').trim();
    }

    private calculateLevenshteinNormalized(s1: string, s2: string): number {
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

    // Jaro-Winkler Benzerlik Skoru (%0 - 100)
    public calculateJaroWinkler(raw1: string, raw2: string): number {
        const s1 = this.normalizeName(raw1);
        const s2 = this.normalizeName(raw2);
        return this.calculateJaroWinklerNormalized(s1, s2);
    }

    private calculateJaroWinklerNormalized(s1: string, s2: string): number {
        if (s1 === s2) return 100;
        if (!s1 || !s2) return 0;

        const matchDistance = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
        const s1Matches = new Array<boolean>(s1.length).fill(false);
        const s2Matches = new Array<boolean>(s2.length).fill(false);

        let matches = 0;
        for (let i = 0; i < s1.length; i++) {
            const start = Math.max(0, i - matchDistance);
            const end = Math.min(i + matchDistance + 1, s2.length);
            for (let j = start; j < end; j++) {
                if (s2Matches[j] || s1[i] !== s2[j]) continue;
                s1Matches[i] = true;
                s2Matches[j] = true;
                matches++;
                break;
            }
        }

        if (matches === 0) return 0;

        let transpositions = 0;
        let k = 0;
        for (let i = 0; i < s1.length; i++) {
            if (!s1Matches[i]) continue;
            while (!s2Matches[k]) k++;
            if (s1[i] !== s2[k]) transpositions++;
            k++;
        }

        const jaro = ((matches / s1.length) + (matches / s2.length) + ((matches - transpositions / 2) / matches)) / 3;
        let prefix = 0;
        for (let i = 0; i < Math.min(4, s1.length, s2.length); i++) {
            if (s1[i] === s2[i]) prefix++;
            else break;
        }
        const jw = jaro + prefix * 0.1 * (1 - jaro);
        return Math.round(Math.min(1, jw) * 100);
    }

    // Kelime Sırasından Bağımsız Token-Set Benzerliği (%0 - 100)
    public calculateTokenSetSimilarity(raw1: string, raw2: string): number {
        const s1 = this.normalizeName(raw1);
        const s2 = this.normalizeName(raw2);
        if (!s1 || !s2) return 0;
        if (s1 === s2) return 100;

        const tokens1 = s1.split(' ').filter(Boolean);
        const tokens2 = s2.split(' ').filter(Boolean);
        if (tokens1.length === 0 || tokens2.length === 0) return 0;

        const [shorter, longer] = tokens1.length <= tokens2.length ? [tokens1, tokens2] : [tokens2, tokens1];
        const usedLonger = new Set<number>();
        let totalPairScore = 0;

        for (const t1 of shorter) {
            let bestIdx = -1;
            let bestScore = -1;
            const p1 = this.normalizePhonetic(t1);
            for (let j = 0; j < longer.length; j++) {
                if (usedLonger.has(j)) continue;
                const t2 = longer[j];
                const p2 = this.normalizePhonetic(t2);
                const pairScore = p1 === p2
                    ? (t1 === t2 ? 100 : 96)
                    : Math.max(
                        this.calculateLevenshteinNormalized(t1, t2),
                        this.calculateJaroWinklerNormalized(t1, t2),
                        this.calculateLevenshteinNormalized(p1, p2)
                    );
                if (pairScore > bestScore) {
                    bestScore = pairScore;
                    bestIdx = j;
                }
            }
            if (bestIdx >= 0) {
                usedLonger.add(bestIdx);
                totalPairScore += bestScore;
            }
        }

        const extraTokens = longer.length - shorter.length;
        const effectiveDenom = shorter.length + extraTokens * 0.25;
        return Math.round(Math.min(100, totalPairScore / effectiveDenom));
    }

    private parseAliases(raw?: string | null): string[] {
        if (!raw) return [];
        const trimmed = String(raw).trim();
        if (!trimmed) return [];
        if (trimmed.startsWith('[')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) {
                    return parsed.map((v) => String(v || '').trim()).filter(Boolean);
                }
            } catch {
                // JSON parse başarısızsa ayırıcılarla böl
            }
        }
        return trimmed.split(/[;|,]/).map((v) => v.trim()).filter(Boolean);
    }

    public computeCompositeNameMatch(
        customerName: string,
        entity: { adSoyad?: string; normalizedAd?: string; takmaAdlar?: string | null }
    ): { score: number; eslesmeTuru: 'TAM' | 'TAKMA_AD' | 'FONETIK' | 'BULANIK' } {
        const custNorm = this.normalizeName(customerName);
        if (!custNorm) return { score: 0, eslesmeTuru: 'BULANIK' };

        const targetPrimary = entity.normalizedAd || this.normalizeName(entity.adSoyad || '');
        if (!targetPrimary) return { score: 0, eslesmeTuru: 'BULANIK' };

        if (custNorm === targetPrimary) {
            return { score: 95, eslesmeTuru: 'TAM' };
        }

        const custPhon = this.normalizePhonetic(custNorm);
        const targetPhon = this.normalizePhonetic(targetPrimary);

        if (custPhon && targetPhon && custPhon === targetPhon) {
            return { score: 93, eslesmeTuru: 'FONETIK' };
        }

        const rawPrimaryScore = Math.max(
            this.calculateLevenshteinNormalized(custNorm, targetPrimary),
            this.calculateJaroWinklerNormalized(custNorm, targetPrimary),
            this.calculateTokenSetSimilarity(custNorm, targetPrimary),
        );
        const phonPrimaryScore = Math.max(
            this.calculateLevenshteinNormalized(custPhon, targetPhon),
            this.calculateJaroWinklerNormalized(custPhon, targetPhon),
            this.calculateTokenSetSimilarity(custPhon, targetPhon),
        );

        let bestScore = Math.max(rawPrimaryScore, phonPrimaryScore);
        let bestType: 'TAM' | 'TAKMA_AD' | 'FONETIK' | 'BULANIK' =
            phonPrimaryScore > rawPrimaryScore ? 'FONETIK' : 'BULANIK';

        for (const alias of this.parseAliases(entity.takmaAdlar)) {
            const aliasNorm = this.normalizeName(alias);
            if (!aliasNorm) continue;
            if (custNorm === aliasNorm) {
                return { score: 93, eslesmeTuru: 'TAKMA_AD' };
            }
            const aliasPhon = this.normalizePhonetic(aliasNorm);
            const aliasScore = Math.max(
                this.calculateLevenshteinNormalized(custNorm, aliasNorm),
                this.calculateJaroWinklerNormalized(custNorm, aliasNorm),
                this.calculateTokenSetSimilarity(custNorm, aliasNorm),
                aliasPhon === custPhon ? 92 : this.calculateTokenSetSimilarity(custPhon, aliasPhon)
            );
            if (aliasScore > bestScore) {
                bestScore = aliasScore;
                bestType = 'TAKMA_AD';
            }
        }

        return { score: bestScore, eslesmeTuru: bestType };
    }

    // Birleşik Benzerlik Oranı (Levenshtein + Jaro-Winkler + Kelime Sırası Bağımsız Token-Set)
    public calculateSimilarity(str1: string, str2: string): number {
        const s1 = this.normalizeName(str1);
        const s2 = this.normalizeName(str2);
        if (s1 === s2) return 100;
        if (!s1 || !s2) return 0;

        return Math.max(
            this.calculateLevenshteinNormalized(s1, s2),
            this.calculateJaroWinklerNormalized(s1, s2),
            this.calculateTokenSetSimilarity(s1, s2),
        );
    }

    private async getThresholds(): Promise<{ kesinEsigi: number; supheliEsigi: number }> {
        let kesinEsigi = 95;
        let supheliEsigi = 85;
        if (typeof this.prisma.sanctionParameter?.findMany === 'function') {
            try {
                const params = await this.prisma.sanctionParameter.findMany({
                    where: { kod: { in: ['eslesmeKesinEsigi', 'eslesmeSupheliEsigi'] } },
                });
                for (const p of params) {
                    const num = Number(p.deger);
                    if (!Number.isFinite(num)) continue;
                    if (p.kod === 'eslesmeKesinEsigi') kesinEsigi = num;
                    if (p.kod === 'eslesmeSupheliEsigi') supheliEsigi = num;
                }
            } catch {
                // Varsayılan eşikler kullanılır
            }
        }
        return { kesinEsigi, supheliEsigi };
    }

    // ============================================================
    // MÜŞTERİ / PORTFÖY TARAMA MOTORU (GELİŞMİŞ EŞLEŞTİRME + BEYAZ LİSTE)
    // ============================================================
    async screenCustomer(musteriId: string, preloadedEntities?: any[], screeningId?: string): Promise<any[]> {
        const musteri = await this.prisma.musteri.findUnique({
            where: { musteri_id: musteriId }
        });
        if (!musteri) throw new NotFoundException('Müşteri bulunamadı');

        const [{ kesinEsigi, supheliEsigi }, entities, existingMatches] = await Promise.all([
            this.getThresholds(),
            preloadedEntities
                ? Promise.resolve(preloadedEntities)
                : this.prisma.sanctionEntity.findMany({
                    where: { list: { aktif: true } },
                    include: { list: true }
                }),
            this.prisma.sanctionMatch.findMany({
                where: {
                    musteriId: musteri.musteri_id,
                    durum: { in: ['ACIK', 'INCELEMEDE', 'YANLIS_ESLESME'] },
                },
                select: { entityId: true, durum: true, kararTarihi: true }
            }),
        ]);

        const activeEntityIds = new Set(
            existingMatches
                .filter((m) => m.durum === 'ACIK' || m.durum === 'INCELEMEDE')
                .map((m) => m.entityId)
        );
        const whitelistByEntity = new Map<string, Date | null>();
        for (const m of existingMatches) {
            if (m.durum === 'YANLIS_ESLESME') {
                whitelistByEntity.set(m.entityId, m.kararTarihi ?? null);
            }
        }

        const plainTckn = this.decryptPlainOrNull(musteri.tckn);
        const plainPasaport = this.decryptPlainOrNull(musteri.pasaportNo);
        const matches: any[] = [];

        for (const entity of entities) {
            if (activeEntityIds.has(entity.id)) continue;

            // Beyaz Liste (Yanlış Eşleşme Muafiyeti): liste kaydı karardan sonra güncellenmemişse atla
            if (whitelistByEntity.has(entity.id)) {
                const decidedAt = whitelistByEntity.get(entity.id);
                const entityUpdatedAt = entity.updated_at || entity.created_at;
                if (!decidedAt || !entityUpdatedAt || decidedAt >= new Date(entityUpdatedAt)) {
                    continue;
                }
            }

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
                // 2. Birleşik İsim / Takma Ad / Fonetik / Jaro-Winkler / Token-Set Eşleşmesi
                const composite = this.computeCompositeNameMatch(musteri.ad_soyad, entity);
                if (composite.score >= supheliEsigi) {
                    score = composite.score;
                    eslesmeTuru = composite.eslesmeTuru;
                }
            }

            // 3. Doğum Tarihi Teyidi (Skor Ayarlama)
            if (score >= supheliEsigi && musteri.dogumTarihi && entity.dogumTarihi) {
                const d1 = new Date(musteri.dogumTarihi).toDateString();
                const d2 = new Date(entity.dogumTarihi).toDateString();
                if (d1 === d2) score = Math.min(100, score + 10);
                else score = Math.max(0, score - 15);
            }

            // 4. Kayıt Oluşturma (Skor >= şüpheli eşiği ise Eşleşme Kaydedilir)
            if (score >= supheliEsigi) {
                const match = await this.prisma.sanctionMatch.create({
                    data: {
                        screeningId: screeningId || null,
                        musteriId: musteri.musteri_id,
                        entityId: entity.id,
                        skor: score,
                        eslesmeTuru,
                        durum: score >= kesinEsigi ? 'ACIK' : 'INCELEMEDE',
                    }
                });
                activeEntityIds.add(entity.id);
                matches.push(match);

                if (score >= kesinEsigi) {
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
                const composite = this.computeCompositeNameMatch(cleanQuery, entity);
                const partial = entity.normalizedAd.includes(normQuery) || normQuery.includes(entity.normalizedAd);
                if (composite.score >= 75) {
                    score = composite.score;
                    eslesmeTuru = composite.eslesmeTuru;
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

    // ============================================================
    // VERİ YÜKLEME SONRASI TOPLU MÜŞTERİ TARAMA KANCASI
    // ============================================================
    async screenCustomersBatch(
        musteriIds: string[],
        calistiran: string = 'Otomatik Veri Yükleme',
        tetikleyici: string = 'VERI_YUKLEME_OTOMATIK'
    ): Promise<any> {
        const uniqueIds = Array.from(new Set((musteriIds || []).filter(Boolean)));
        if (uniqueIds.length === 0) {
            return { screeningId: null, tarananKayitSayisi: 0, eslesmeSayisi: 0, matches: [] };
        }

        const start = new Date();
        const activeEntities = await this.prisma.sanctionEntity.findMany({
            where: { list: { aktif: true } },
            include: { list: true },
        });

        const screening = await this.prisma.sanctionScreening.create({
            data: {
                tetikleyici,
                calistiran,
                tarananKayitSayisi: uniqueIds.length,
            }
        });

        const allMatches: any[] = [];
        for (const id of uniqueIds) {
            try {
                const matches = await this.screenCustomer(id, activeEntities, screening.id);
                allMatches.push(...matches);
            } catch (err) {
                this.logger.warn(`Toplu taramada müşteri atlandı (${id}): ${(err as Error).message}`);
            }
        }

        await this.prisma.sanctionScreening.update({
            where: { id: screening.id },
            data: {
                bitis: new Date(),
                eslesmeSayisi: allMatches.length,
            }
        });

        await this.createLog({
            user: calistiran,
            category: 'OTOMATIK_TARAMA',
            action: tetikleyici,
            details: `Veri yükleme sonrası ${uniqueIds.length} müşteri yaptırım listelerinde tarandı; ${allMatches.length} eşleşme üretildi.`,
        });

        return {
            screeningId: screening.id,
            tarananKayitSayisi: uniqueIds.length,
            eslesmeSayisi: allMatches.length,
            matches: allMatches,
            sure: `${((Date.now() - start.getTime()) / 1000).toFixed(2)} saniye`,
        };
    }

    // ============================================================
    // BEYAZ LİSTE (YANLIŞ EŞLEŞME MUAFİYETİ) & YENİDEN AÇMA
    // ============================================================
    async getWhitelist(query?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(query);
        const where = { durum: 'YANLIS_ESLESME' };
        const [total, rows] = await Promise.all([
            this.prisma.sanctionMatch.count({ where }),
            this.prisma.sanctionMatch.findMany({
                where,
                include: {
                    musteri: true,
                    entity: { include: { list: true } },
                },
                orderBy: { kararTarihi: 'desc' },
                skip,
                take,
            }),
        ]);

        const formatted = rows.map((m) => ({
            id: m.id,
            musteriId: m.musteriId,
            musteriAd: m.musteri?.ad_soyad || 'Bilinmeyen Müşteri',
            tckn: this.maskIdentity(m.musteri?.tckn),
            entityAd: m.entity?.adSoyad || '-',
            liste: m.entity?.list?.ad || 'Yaptırım Listesi',
            skor: m.skor,
            eslesmeTuru: m.eslesmeTuru,
            karariVeren: m.karariVeren || '-',
            kararTarihi: m.kararTarihi ? m.kararTarihi.toISOString().split('T')[0] : '-',
            gerekce: m.gerekce || '-',
        }));

        return buildPaginatedResponse(formatted, total, page, pageSize);
    }

    async reopenWhitelistEntry(matchId: string, reason: string, username: string = 'Sistem') {
        if (!reason?.trim()) {
            throw new BadRequestException('Beyaz liste muafiyetini kaldırmak için gerekçe yazılması zorunludur.');
        }

        const existing = await this.prisma.sanctionMatch.findUnique({ where: { id: matchId } });
        if (!existing) throw new NotFoundException('Beyaz liste kaydı bulunamadı.');
        if (existing.durum !== 'YANLIS_ESLESME') {
            throw new BadRequestException('Yalnızca Yanlış Eşleşme (Beyaz Liste) statüsündeki kayıtlar yeniden incelemeye alınabilir.');
        }

        const cleanReason = reason.trim();
        const updatedGerekce = existing.gerekce
            ? `${existing.gerekce}\n[Muafiyet Kaldırıldı — ${username}]: ${cleanReason}`
            : `[Muafiyet Kaldırıldı — ${username}]: ${cleanReason}`;

        const updated = await this.prisma.sanctionMatch.update({
            where: { id: matchId },
            data: {
                durum: 'INCELEMEDE',
                karar: null,
                karariVeren: username,
                kararTarihi: new Date(),
                gerekce: updatedGerekce,
            },
        });

        await this.createLog({
            user: username,
            category: 'BEYAZ_LISTE_IPTAL',
            action: 'REOPEN',
            details: `Beyaz liste muafiyeti kaldırıldı (${matchId}). Gerekçe: ${cleanReason}`,
        });

        if (typeof this.prisma.auditLog?.create === 'function') {
            await this.prisma.auditLog.create({
                data: {
                    user: username,
                    action: 'SANCTION_WHITELIST_REVOKED',
                    targetType: 'SanctionMatch',
                    targetId: matchId,
                    details: JSON.stringify({ matchId, reason: cleanReason }),
                }
            }).catch(() => undefined);
        }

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

                await this.notificationService.notifyByRole('Uyum Görevlisi', {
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
                tckn: this.maskIdentity(m.vergiNo || m.tckn),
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
