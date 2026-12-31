import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { buildPaginatedResponse, PaginationParams, parsePaginationParams } from '../pagination.util';
import { kayitAdi } from './change-diff';
import { GizliTur, icerigiGizli, ISLEM_ADLARI, islemAdi, ISLEM_TURLERI, KAYIT_TURLERI, kayitTuruAdi, KayitModulu, moduldekiTurler } from './log-catalog';
import { DegisiklikSatiri, degisiklikSatirlari, kimlikleriTopla } from './log-view';
import { aramaKosulu } from '../arama';

const SIRALANABILIR = new Set(['date', 'action', 'user', 'targetType', 'kind']);
const YETKI_KAYITLARI = ['Role', 'RolePermission', 'UserRole'];

export interface KayitSorgusu extends PaginationParams {
    search?: string;
    kind?: string;
    targetType?: string;
    from?: string;
    to?: string;
    critical?: string;
    /** 'islem' görüntülemeleri dışarıda bırakır, 'goruntuleme' yalnız onları getirir */
    grup?: string;
    /** Aynı istekte yazılan kayıtlar */
    requestId?: string;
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

/** Eski kayıtlarda adresin içinde kalan "%C3%BC" biçimindeki harfler okunur yazılır. */
const adresiCoz = (metin: string) => (/%[0-9A-F]{2}/i.test(metin) ? metin.replace(/(?:%[0-9A-F]{2})+/gi, p => { try { return decodeURIComponent(p); } catch { return p; } }) : metin);

@Injectable()
export class AuditLogService {
    private readonly logger = new Logger(AuditLogService.name);

    constructor(private prisma: PrismaService) { }

    /** Bir modülün işlem kayıtları. Etik ve şüpheli işlem kayıtları yalnızca `gizliler` içinde sayılırsa eklenir. */
    async getLogs(modul: KayitModulu, sorgu: KayitSorgusu = {}, gizliler: GizliTur[] = [], haric: string[] = []) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(sorgu);
        const turler = moduldekiTurler(modul, gizliler);
        // Sözlükte olmayan eski kayıtlar kaybolmasın diye Ayarlar kayıtlarında gösterilir.
        const turKosulu: Prisma.AuditLogWhereInput = modul === 'settings'
            ? { OR: [{ targetType: { in: turler } }, { targetType: { notIn: Object.keys(KAYIT_TURLERI) } }] }
            : { targetType: { in: turler } };
        const goruntuleme = sorgu.grup === 'goruntuleme';
        const ekler: Prisma.AuditLogWhereInput[] = [];
        if (haric.length) ekler.push({ OR: [{ targetId: null }, { targetId: { notIn: haric } }] });
        if (sorgu.grup) ekler.push({ kind: goruntuleme ? 'view' : { not: 'view' } });
        const modulKosulu: Prisma.AuditLogWhereInput = ekler.length ? { AND: [turKosulu, ...ekler] } : turKosulu;
        const kritik: Prisma.AuditLogWhereInput = { OR: [{ kind: 'delete' }, { targetType: { in: YETKI_KAYITLARI }, kind: { not: 'view' } }] };

        const kosullar: Prisma.AuditLogWhereInput[] = [modulKosulu];
        const secilen = (deger?: string) => (deger ? deger.split(',').filter(Boolean) : []);
        if (secilen(sorgu.kind).length) kosullar.push({ kind: { in: secilen(sorgu.kind) } });
        if (secilen(sorgu.targetType).length) kosullar.push({ targetType: { in: secilen(sorgu.targetType) } });
        if (sorgu.requestId) kosullar.push({ requestId: String(sorgu.requestId) });
        if (sorgu.critical === 'true') kosullar.push(kritik);
        for (const gun of [sorgu.from, sorgu.to]) {
            if (gun && (!/^\d{4}-\d{2}-\d{2}$/.test(gun) || isNaN(gunBasi(gun).getTime()))) throw new BadRequestException('Tarihi GG.AA.YYYY biçiminde yazın.');
        }
        if (sorgu.from) kosullar.push({ date: { gte: gunBasi(sorgu.from) } });
        if (sorgu.to) kosullar.push({ date: { lt: new Date(gunBasi(sorgu.to).getTime() + 86400_000) } });
        const q = sorgu.search?.trim();
        if (q) {
            const kucuk = q.toLocaleLowerCase('tr-TR');
            const icerir = (ad: string) => ad.toLocaleLowerCase('tr-TR').includes(kucuk);
            kosullar.push({
                OR: [
                    ...aramaKosulu(q, ['user', 'details', 'action']).OR,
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
            kinds: Object.entries(ISLEM_TURLERI).filter(([k]) => !sorgu.grup || (k === 'view') === goruntuleme).map(([value, label]) => ({ value, label })),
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

    /** Özet değerleri ve ham veriyi dışarıda bırakır; kimlikler yerine adları, alan kodları yerine ekrandaki adları koyar. */
    private async sun(kayitlar: any[]) {
        // Eski kayıtların bir bölümünde ad yerine kullanıcı kimliği yazılıdır.
        const adlar = await this.adlariBul([...kayitlar.filter(k => !k.userId).map(k => k.user), ...kimlikleriTopla(kayitlar)]);
        const kayitAdlari = await this.kayitAdlari(kayitlar);
        return kayitlar.map(({ hash: _h, previousHash: _p, changeData, ...k }) => ({
            ...k,
            details: adresiCoz(k.details),
            user: adlar.get(k.user) || k.user,
            actionLabel: islemAdi(k.action),
            targetLabel: kayitTuruAdi(k.targetType),
            targetName: kayitAdlari.get(k.targetId) || '',
            changes: degisiklikSatirlari(changeData, adlar),
        }));
    }

    /** İşlem yapılan kayıtların kodu ve adı. Etik bildirimlerin ve şüpheli işlemlerin adı hiçbir zaman verilmez. */
    private async kayitAdlari(kayitlar: any[]) {
        const turler = new Map<string, Set<string>>();
        for (const { targetType, targetId } of kayitlar) {
            const model = targetType === 'Staff' ? 'User' : targetType;
            if (targetId && Prisma.ModelName[model as Prisma.ModelName] && !icerigiGizli(model)) turler.set(model, (turler.get(model) ?? new Set()).add(targetId));
        }
        const adlar = new Map<string, string>();
        await Promise.all([...turler].map(async ([tur, kimlikler]) => {
            const satirlar: any[] = await (this.prisma as any)[tur.charAt(0).toLowerCase() + tur.slice(1)]?.findMany?.({ where: { id: { in: [...kimlikler] } } }).catch(() => []) ?? [];
            for (const s of satirlar) adlar.set(s.id, kayitAdi(tur, s));
        }));
        return adlar;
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
