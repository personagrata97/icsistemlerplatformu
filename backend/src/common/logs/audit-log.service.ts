import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { buildPaginatedResponse, PaginationParams, parsePaginationParams } from '../pagination.util';
import { ISLEM_ADLARI, islemAdi, ISLEM_TURLERI, KAYIT_TURLERI, kayitTuruAdi, KayitModulu, moduldekiTurler } from './log-catalog';
import { DegisiklikSatiri, degisiklikSatirlari, kimlikleriTopla } from './log-view';
import { eskiKayitOzeti, kayitOzeti, ZINCIR_BASI } from './log-chain';

const SIRALANABILIR = new Set(['date', 'action', 'user', 'targetType', 'kind']);
const DOGRULAMA_PAKETI = 1000;
const YETKI_KAYITLARI = ['Role', 'RolePermission', 'UserRole'];

export interface KayitSorgusu extends PaginationParams {
    search?: string;
    kind?: string;
    targetType?: string;
    from?: string;
    to?: string;
    critical?: string;
}

export interface YeniKayit {
    user?: string;
    action: string;
    details?: string;
    targetType?: string;
    targetId?: string | null;
    auditId?: string | null;
    changeData?: any;
}

/** Kurum saatine göre verilen günün başlangıcı. */
const gunBasi = (gun: string) => new Date(`${gun}T00:00:00+03:00`);
const bugun = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

/** SQLite büyük/küçük harf ayrımını Türkçe harflerde yapamadığı için aranan metin birkaç biçimiyle aranır. */
const aramaBicimleri = (q: string) => {
    const kucuk = q.toLocaleLowerCase('tr-TR');
    return [...new Set([q, kucuk, q.toLocaleUpperCase('tr-TR'), kucuk.charAt(0).toLocaleUpperCase('tr-TR') + kucuk.slice(1)])];
};

@Injectable()
export class AuditLogService {
    private readonly logger = new Logger(AuditLogService.name);

    constructor(private prisma: PrismaService) { }

    /** Bir modülün işlem kayıtları. Etik kayıtları yalnızca `etikDahil` ise teftiş kayıtlarına eklenir. */
    async getLogs(modul: KayitModulu, sorgu: KayitSorgusu = {}, etikDahil = false) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(sorgu);
        const turler = moduldekiTurler(modul, etikDahil);
        // Sözlükte olmayan eski kayıtlar kaybolmasın diye Ayarlar kayıtlarında gösterilir.
        const modulKosulu: Prisma.AuditLogWhereInput = modul === 'settings'
            ? { OR: [{ targetType: { in: turler } }, { targetType: { notIn: Object.keys(KAYIT_TURLERI) } }] }
            : { targetType: { in: turler } };
        const kritik: Prisma.AuditLogWhereInput = { OR: [{ kind: 'delete' }, { targetType: { in: YETKI_KAYITLARI }, kind: { not: 'view' } }] };

        const kosullar: Prisma.AuditLogWhereInput[] = [modulKosulu];
        const secilen = (deger?: string) => (deger ? deger.split(',').filter(Boolean) : []);
        if (secilen(sorgu.kind).length) kosullar.push({ kind: { in: secilen(sorgu.kind) } });
        if (secilen(sorgu.targetType).length) kosullar.push({ targetType: { in: secilen(sorgu.targetType) } });
        if (sorgu.critical === 'true') kosullar.push(kritik);
        for (const gun of [sorgu.from, sorgu.to]) {
            if (gun && (!/^\d{4}-\d{2}-\d{2}$/.test(gun) || isNaN(gunBasi(gun).getTime()))) throw new BadRequestException('Tarih GG.AA.YYYY biçiminde olmalıdır.');
        }
        if (sorgu.from) kosullar.push({ date: { gte: gunBasi(sorgu.from) } });
        if (sorgu.to) kosullar.push({ date: { lt: new Date(gunBasi(sorgu.to).getTime() + 86400_000) } });
        const q = sorgu.search?.trim();
        if (q) {
            const kucuk = q.toLocaleLowerCase('tr-TR');
            const icerir = (ad: string) => ad.toLocaleLowerCase('tr-TR').includes(kucuk);
            kosullar.push({
                OR: [
                    ...aramaBicimleri(q).flatMap(b => [{ user: { contains: b } }, { details: { contains: b } }, { action: { contains: b } }]),
                    { action: { in: Object.keys(ISLEM_ADLARI).filter(k => icerir(ISLEM_ADLARI[k])) } },
                    { targetType: { in: turler.filter(t => icerir(KAYIT_TURLERI[t].ad)) } },
                    { ipAddress: q },
                ],
            });
        }
        const where: Prisma.AuditLogWhereInput = { AND: kosullar };

        const [kayitlar, total, toplam, bugunku, kritikSayisi] = await Promise.all([
            this.prisma.auditLog.findMany({
                where, skip, take,
                orderBy: sortBy && sortBy !== 'date' && SIRALANABILIR.has(sortBy) ? [{ [sortBy]: sortDir }, { sequence: 'desc' }] : { sequence: sortDir },
            }),
            this.prisma.auditLog.count({ where }),
            this.prisma.auditLog.count({ where: modulKosulu }),
            this.prisma.auditLog.count({ where: { AND: [modulKosulu, { date: { gte: gunBasi(bugun()) } }] } }),
            this.prisma.auditLog.count({ where: { AND: [modulKosulu, kritik] } }),
        ]);

        return {
            ...buildPaginatedResponse(await this.sun(kayitlar), total, page, pageSize),
            summary: { total: toplam, today: bugunku, critical: kritikSayisi },
            kinds: Object.entries(ISLEM_TURLERI).map(([value, label]) => ({ value, label })),
            targetTypes: turler
                .map(value => ({ value, label: KAYIT_TURLERI[value].ad }))
                .sort((a, b) => a.label.localeCompare(b.label, 'tr')),
        };
    }

    /**
     * Bir kaydın geçmişi. Aynı istekte hem adlandırılmış işlem hem de veri değişikliği yazıldıysa
     * tek satırda gösterilir: işlemin adı kalır, değişen alanlar ona eklenir.
     */
    async getHistory(where: Prisma.AuditLogWhereInput, goruntulemelerDahil = false) {
        const kayitlar = await this.sun(await this.prisma.auditLog.findMany({
            where: goruntulemelerDahil ? where : { AND: [where, { kind: { not: 'view' } }] }, orderBy: { sequence: 'desc' },
        }));
        const anahtar = (k: any) => `${k.targetType}|${k.targetId}|${k.user}`;
        const hamMi = (k: any) => ['YENİ KAYIT', 'GÜNCELLEME', 'TOPLU GÜNCELLEME', 'SİLME'].includes(k.action);
        const birlesen = new Set<string>();
        kayitlar.forEach((adli, i) => {
            if (hamMi(adli)) return;
            // Veri değişikliği, adlandırılmış işlemden hemen önce yazılır; arada aynı kişinin başka işlemi varsa ona aittir.
            const ham = kayitlar.slice(i + 1).find(k => anahtar(k) === anahtar(adli));
            if (!ham || !hamMi(ham) || new Date(adli.date).getTime() - new Date(ham.date).getTime() >= 2000) return;
            birlesen.add(ham.id);
            if (!adli.changes.some((s: DegisiklikSatiri) => s.once !== undefined)) adli.changes = ham.changes.length ? ham.changes : adli.changes;
        });
        return kayitlar.filter(k => !birlesen.has(k.id));
    }

    /** Birden çok kaydın geçmişi tek sorguyla okunur. */
    async getHistoryOf(targetType: string, ids: string[]) {
        const gecmis = new Map<string, any[]>();
        if (!ids.length) return gecmis;
        for (const k of await this.getHistory({ targetType, targetId: { in: ids } })) {
            gecmis.set(k.targetId, [...(gecmis.get(k.targetId) || []), k]);
        }
        return gecmis;
    }

    getAuditHistory(auditId: string) {
        return this.getHistory({ OR: [{ auditId }, { targetType: 'Audit', targetId: auditId }] });
    }

    /** Kullanıcı ve IP adresi burada verilmez; kaydı yazan katman doğrulanmış oturumdan alır. */
    async createLog(kayit: YeniKayit) {
        try {
            return await this.prisma.auditLog.create({
                data: {
                    user: kayit.user || '',
                    action: kayit.action,
                    details: kayit.details || '',
                    targetType: kayit.targetType || 'System',
                    targetId: kayit.targetId,
                    auditId: kayit.auditId ?? await this.denetimiBul(kayit.targetType, kayit.targetId),
                    changeData: kayit.changeData,
                },
            });
        } catch (error) {
            this.logger.error('İşlem kaydı yazılamadı:', error);
            return null;
        }
    }

    private async denetimiBul(targetType?: string, targetId?: string | null): Promise<string | null> {
        if (!targetId) return null;
        const secim = { where: { id: String(targetId) }, select: { auditId: true } };
        switch (targetType) {
            case 'Audit': return String(targetId);
            case 'Finding': return (await this.prisma.finding.findUnique(secim))?.auditId ?? null;
            case 'AuditTimesheet': return (await this.prisma.auditTimesheet.findUnique(secim))?.auditId ?? null;
            case 'AuditWorkpaper': return (await this.prisma.auditWorkpaper.findUnique(secim))?.auditId ?? null;
            default: return null;
        }
    }

    /**
     * Zinciri baştan sona doğrular: sıra numarası atlamamalı, her kayıt öncekinin özetini taşımalı, içerik özetle uyuşmalı.
     * İmzalı düzenden önceki kayıtlar yalnızca zincirin başında kabul edilir.
     */
    async verifyLogIntegrity() {
        let onceki = ZINCIR_BASI;
        let sira = 0;
        let imzaliBasladi = false;
        let totalChecked = 0;
        let brokenCount = 0;
        let ilkKopuk: { sequence: number; date: Date } | null = null;

        for (;;) {
            const paket = await this.prisma.auditLog.findMany({ where: { sequence: { gt: sira } }, orderBy: { sequence: 'asc' }, take: DOGRULAMA_PAKETI });
            for (const k of paket) {
                const imzali = kayitOzeti(k.previousHash || ZINCIR_BASI, k) === k.hash;
                const eski = !imzaliBasladi && !imzali && eskiKayitOzeti(k.previousHash || ZINCIR_BASI, k) === k.hash;
                if (imzali) imzaliBasladi = true;
                if ((!imzali && !eski) || k.previousHash !== onceki || k.sequence !== sira + 1) {
                    brokenCount++;
                    ilkKopuk ??= { sequence: k.sequence, date: k.date };
                }
                onceki = k.hash || ZINCIR_BASI;
                sira = k.sequence;
                totalChecked++;
            }
            if (paket.length < DOGRULAMA_PAKETI) break;
        }
        if (ilkKopuk) this.logger.error(`İşlem kayıtlarının zinciri ${ilkKopuk.sequence}. kayıtta bozuk (${brokenCount} kopukluk).`);
        return { valid: brokenCount === 0, brokenAt: ilkKopuk, brokenCount, totalChecked };
    }

    /** Özet değerleri ve ham veriyi dışarıda bırakır; kimlikler yerine adları, alan kodları yerine ekrandaki adları koyar. */
    private async sun(kayitlar: any[]) {
        // Eski kayıtların bir bölümünde ad yerine kullanıcı kimliği yazılıdır.
        const adlar = await this.adlariBul([...kayitlar.filter(k => !k.userId).map(k => k.user), ...kimlikleriTopla(kayitlar)]);
        return kayitlar.map(({ hash: _h, previousHash: _p, changeData, ...k }) => ({
            ...k,
            user: adlar.get(k.user) || k.user,
            actionLabel: islemAdi(k.action),
            targetLabel: kayitTuruAdi(k.targetType),
            changes: degisiklikSatirlari(changeData, adlar),
        }));
    }

    private async adlariBul(kimlikler: string[]) {
        const id = { in: [...new Set(kimlikler)] };
        if (!id.in.length) return new Map<string, string>();
        const [kisiler, birimler, denetlenenler, roller] = await Promise.all([
            this.prisma.user.findMany({ where: { id }, select: { id: true, displayName: true, username: true } }),
            this.prisma.orgUnit.findMany({ where: { id }, select: { id: true, name: true } }),
            this.prisma.auditableUnit.findMany({ where: { id }, select: { id: true, name: true } }),
            this.prisma.role.findMany({ where: { id }, select: { id: true, name: true } }),
        ]);
        return new Map<string, string>([
            ...kisiler.map(u => [u.id, u.displayName || u.username] as [string, string]),
            ...[...birimler, ...denetlenenler, ...roller].map(b => [b.id, b.name] as [string, string]),
        ]);
    }
}
