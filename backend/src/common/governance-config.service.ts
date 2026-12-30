import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { GovernanceConfigVersion } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { birlestir, DEFAULT_GOVERNANCE_CONFIG, getActiveGovernanceConfig, GovernanceConfig, setActiveGovernanceConfig } from './governance-config.types';
import { gorseliDenetle, kimligiDenetle, KURUM_KLASORU, type GorselTuru } from './kurum/kurum-kimligi';
import { AuditLogService } from './logs/audit-log.service';
import { NotificationService } from './notification/notification.service';
import { syncOrgFromGovernance } from './org-config';
import { Kapsam, kapsamDegerleri, kapsami, ParametreFarki, parametreFarki } from './parametre-farki';
import { PrismaService } from './prisma.service';
import { dosyayiSakla, saklananDosya } from './yuklenen-dosya';

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const AYIN_SON_GUNU = (ay: number) => new Date(Date.UTC(2024, ay, 0)).getUTCDate();
const YAYIMLAYAN = 'AUDIT:GOVERNANCE_PUBLISH' as const;
const ADLAR: Record<Kapsam, string> = { KURUM: 'Kurum bilgileri', DENETIM: 'Denetim kuralları' };

/**
 * Kurum bilgilerini yalnızca sistem yöneticisi, denetim kurallarını yalnızca Teftiş Kurulu yönetimi değiştirir; ikisinin sürümleri ayrıdır.
 * Denetim kurallarındaki değişikliği hazırlayandan başka bir yetkili onaylar. Yayımlama yetkisi tek kişideyse o kişi doğrudan yürürlüğe alır.
 * Sürüm durumları: DRAFT onay bekler, ACTIVE yürürlüktedir, ARCHIVED eskisidir, REJECTED geri çevrilmiştir.
 */
@Injectable()
export class GovernanceConfigService implements OnModuleInit {
    private readonly logger = new Logger(GovernanceConfigService.name);

    constructor(private readonly prisma: PrismaService, private readonly kayit: AuditLogService, private readonly bildirim: NotificationService) { }

    private etkin = (kapsam: Kapsam) => this.prisma.governanceConfigVersion.findFirst({ where: { status: 'ACTIVE', kapsam }, orderBy: { versionNumber: 'desc' } });
    /** Sürümün yalnızca kendi kapsamındaki değerleri kullanılır; öteki kapsam yürürlükteki hâliyle kalır. */
    private oku = (s: { configJson: string; kapsam: string }, temel = getActiveGovernanceConfig()) =>
        birlestir(temel, kapsamDegerleri(birlestir(DEFAULT_GOVERNANCE_CONFIG, JSON.parse(s.configJson)), s.kapsam as Kapsam));
    private uygula(c: GovernanceConfig) {
        setActiveGovernanceConfig(c);
        syncOrgFromGovernance(getActiveGovernanceConfig().identity);
    }

    async onModuleInit() {
        const denetim = await this.etkin('DENETIM'), kurum = await this.etkin('KURUM');
        let c = denetim ? birlestir(DEFAULT_GOVERNANCE_CONFIG, JSON.parse(denetim.configJson)) : DEFAULT_GOVERNANCE_CONFIG;
        if (kurum) c = this.oku(kurum, c);
        this.uygula(c);
        for (const [kapsam, surum] of [['KURUM', kurum], ['DENETIM', denetim]] as const) {
            if (surum) continue;
            this.logger.log(`${ADLAR[kapsam]} ilk değerleriyle açıldı.`);
            await this.surumAc(getActiveGovernanceConfig(), 'ACTIVE', { kapsam, gerekce: 'İlk kurulum', user: null });
        }
    }

    /** Kurum bilgilerini ve birim adını her modül okur; denetim kurallarını yalnızca Teftiş Kurulu. */
    yururlukte(user: any) {
        const config = getActiveGovernanceConfig();
        if (yetkiliMi(user, 'AUDIT:VIEW', 'AUDIT:GOVERNANCE_EDIT', YAYIMLAYAN)) return { config };
        return { config: { identity: config.identity, workflow: { signatureMethod: config.workflow.signatureMethod } } };
    }

    private yetkiAra(kapsam: Kapsam, user: any) {
        if (kapsam === 'KURUM' && !yetkiliMi(user, 'ADMIN:PARAM_EDIT')) throw new ForbiddenException('Kurum bilgilerini sistem yöneticisi değiştirir.');
        if (kapsam === 'DENETIM' && !yetkiliMi(user, YAYIMLAYAN) && !yetkiliMi(user, 'AUDIT:GOVERNANCE_EDIT')) throw new ForbiddenException('Denetim kurallarını Teftiş Kurulu yönetimi değiştirir.');
    }

    /** Değişikliği onaylayabilecek başka biri var mı ya da kişinin yayımlama yetkisi yok mu? Kurum bilgileri onaya gitmez. */
    private async onayGerekir(kapsam: Kapsam, user: any): Promise<boolean> {
        if (kapsam === 'KURUM') return false;
        return !yetkiliMi(user, YAYIMLAYAN) || !!(await this.prisma.user.count({ where: { AND: [etkinYetkili(YAYIMLAYAN), { id: { not: user.id } }] } }));
    }

    /** Değişecek değerler ve kaydın hemen mi yürürlüğe gireceği */
    async onizle(degisiklik: any, user: any): Promise<{ farklar: ParametreFarki[]; dogrudan: boolean }> {
        const { farklar, kapsam } = this.hazirla(degisiklik, user);
        return { farklar, dogrudan: !!kapsam && !(await this.onayGerekir(kapsam, user)) };
    }

    private hazirla(degisiklik: any, user: any) {
        const yeni = birlestir(getActiveGovernanceConfig(), degisiklik), farklar = parametreFarki(getActiveGovernanceConfig(), yeni);
        const kapsamlar = [...new Set(farklar.map(f => kapsami(f.yol)))];
        kapsamlar.forEach(k => this.yetkiAra(k, user));
        if (kapsamlar.length > 1) throw new BadRequestException('Kurum bilgileri ile denetim kurallarını ayrı ayrı kaydedin.');
        this.denetle(yeni);
        return { yeni, farklar, kapsam: kapsamlar[0] as Kapsam | undefined };
    }

    /** Alanların tek başına bakılınca görülmeyen tutarsızlıkları */
    private denetle({ identity, findingPolicy: f, evrenRiski: r }: GovernanceConfig) {
        kimligiDenetle(identity);
        this.riskiDenetle(r);
        const kategoriler = f.solutionCategories.map(k => k.trim());
        if (!kategoriler.length || kategoriler.some(k => !k)) throw new BadRequestException('En az bir çözüm kategorisi yazın ve boş satır bırakmayın.');
        if (new Set(kategoriler.map(k => k.toLocaleLowerCase('tr-TR'))).size !== kategoriler.length) throw new BadRequestException('Aynı çözüm kategorisi iki kez yazılmış.');
        for (const risk of RISKLER) {
            const eksik = f.solutionCategories.find(k => f.maxDaysMatrix[risk]?.[k] === undefined);
            if (eksik) throw new BadRequestException(`${risk} riskli bulgular için "${eksik}" süresini girin.`);
        }
        if (f.escalations.some(k => k.alici === 'BIRIM' && !k.birimId)) throw new BadRequestException('Gecikmenin bildirileceği birimi seçin.');
        if (new Set(f.escalations.map(k => `${k.alici}:${k.birimId ?? ''}`)).size !== f.escalations.length) throw new BadRequestException('Gecikmenin bildirileceği yer iki kez yazılmış.');
        for (const [gun, ay] of [[f.yearEndBlackoutStartDay, f.yearEndBlackoutStartMonth], [f.yearEndBlackoutEndDay, f.yearEndBlackoutEndMonth]]) {
            if (gun > AYIN_SON_GUNU(ay)) throw new BadRequestException('Yıl sonu dönemi için seçtiğiniz ayda bu gün yok. Tarihi düzeltin.');
        }
    }

    private riskiDenetle({ agirliklar, calisanEsikleri: c, kalanRiskOrani: k, seviyeEsikleri: e }: GovernanceConfig['evrenRiski']) {
        if (!Object.values(agirliklar).some(a => a > 0)) throw new BadRequestException('Risk etkenlerinden en az birine ağırlık verin.');
        if (c.orta >= c.yuksek) throw new BadRequestException('Orta sayılan çalışan sayısı, yüksek sayılandan az olmalı.');
        if (k['Güçlü'] > k['Orta'] || k['Orta'] > k['Zayıf']) throw new BadRequestException('Kontrol etkinliği arttıkça kalan risk oranı azalmalı.');
        if (e['Orta'] >= e['Yüksek'] || e['Yüksek'] >= e['Kritik']) throw new BadRequestException('Risk seviyesi sınırları Orta, Yüksek, Kritik sırasıyla artmalı.');
    }

    async kaydet({ config, gerekce, sourceDocumentId }: { config: any; gerekce: string; sourceDocumentId?: string }, user: any) {
        const { yeni, farklar, kapsam } = this.hazirla(config, user);
        if (!kapsam) throw new BadRequestException('Değiştirilmiş bir değer yok.');
        const dogrudan = !(await this.onayGerekir(kapsam, user));
        const surum = await this.surumAc(yeni, dogrudan ? 'ACTIVE' : 'DRAFT', { kapsam, gerekce, sourceDocumentId, user });
        await this.logla(surum, `${ADLAR[kapsam]} ${dogrudan ? 'değiştirildi' : 'değişikliği onaya gönderildi'}`, `${farklar.map(f => `${f.ad}: ${f.eski} yerine ${f.yeni}`).join(', ')}. Gerekçe: ${gerekce}`);
        if (dogrudan) this.uygula(yeni);
        else await this.onaycilaraBildir(surum, user);
        return { versionNumber: surum.versionNumber, dogrudan };
    }

    private async onaycilaraBildir(s: GovernanceConfigVersion, user: any) {
        const kisiler = await this.prisma.user.findMany({ where: { AND: [etkinYetkili(YAYIMLAYAN), { id: { not: user.id } }] }, select: { id: true } });
        await Promise.allSettled(kisiler.map(k => this.haberVer(k.id, 'Kural değişikliği onayınızı bekliyor', `${user.displayName || user.username}: ${s.changeSummary}`)));
    }
    private haberVer = (userId: string, title: string, description: string) =>
        this.bildirim.create({ userId, title, description, type: 'info', category: 'Ayarlar', module: 'audit', link: '/settings/governance?tab=surumler' });

    private async surumAc(config: GovernanceConfig, durum: 'ACTIVE' | 'DRAFT', { kapsam, gerekce, sourceDocumentId, user }: { kapsam: Kapsam; gerekce: string; sourceDocumentId?: string; user: any }) {
        const ad = user ? user.displayName || user.username : 'Sistem', configJson = JSON.stringify(config), yururluk = durum === 'ACTIVE';
        return this.prisma.$transaction(async tx => {
            const no = ((await tx.governanceConfigVersion.aggregate({ where: { kapsam }, _max: { versionNumber: true } }))._max.versionNumber ?? 0) + 1;
            if (yururluk) await tx.governanceConfigVersion.updateMany({ where: { status: 'ACTIVE', kapsam }, data: { status: 'ARCHIVED' } });
            return tx.governanceConfigVersion.create({
                data: {
                    kapsam, versionNumber: no, title: `Sürüm ${no}`, status: durum, configJson, configHash: crypto.createHash('sha256').update(configJson).digest('hex'),
                    changeSummary: gerekce, sourceDocumentId: sourceDocumentId || null, createdById: user?.id ?? null, createdByName: ad,
                    ...(yururluk && { publishedById: user?.id ?? null, publishedByName: ad, publishedAt: new Date() }),
                },
            });
        });
    }

    async surumler(kapsam: Kapsam, user: any) {
        this.yetkiAra(kapsam, user);
        return this.prisma.governanceConfigVersion.findMany({
            where: { kapsam }, orderBy: { versionNumber: 'desc' }, take: 200,
            select: { id: true, versionNumber: true, status: true, changeSummary: true, decisionNote: true, createdByName: true, createdAt: true, publishedByName: true, publishedAt: true },
        });
    }

    private async bul(id: string, user: any) {
        const s = await this.prisma.governanceConfigVersion.findUnique({ where: { id } });
        if (!s) throw new NotFoundException('Sürüm bulunamadı.');
        this.yetkiAra(s.kapsam as Kapsam, user);
        return s;
    }

    /** Sürümün neyi değiştirdiği: yürürlüğe girmiş sürüm kendinden öncekiyle, taslak yürürlükteki değerlerle karşılaştırılır. */
    async surum(id: string, user: any) {
        const s = await this.bul(id, user);
        const onceki = s.publishedAt ? await this.prisma.governanceConfigVersion.findFirst({ where: { kapsam: s.kapsam, publishedAt: { lt: s.publishedAt } }, orderBy: { publishedAt: 'desc' } }) : null;
        const temel = s.publishedAt ? onceki && this.oku(onceki) : getActiveGovernanceConfig();
        return {
            degisiklikler: temel ? parametreFarki(temel, this.oku(s)) : [],
            /** Bu sürüme dönülürse değişecek değerler */
            donuste: s.status === 'ARCHIVED' ? parametreFarki(getActiveGovernanceConfig(), this.oku(s)) : [],
            onaylayabilir: s.status === 'DRAFT' && yetkiliMi(user, YAYIMLAYAN) && (s.createdById !== user.id || !(await this.onayGerekir('DENETIM', user))),
            geriCekebilir: s.status === 'DRAFT' && s.createdById === user.id,
        };
    }

    async onayla(id: string, user: any) {
        const s = await this.bul(id, user);
        if (s.status !== 'DRAFT') throw new ConflictException('Bu değişiklik daha önce sonuçlandırılmış.');
        if (s.createdById === user.id && await this.onayGerekir('DENETIM', user)) throw new ForbiddenException('Hazırladığınız değişikliği başka bir yetkili onaylar.');
        const etkin = await this.etkin('DENETIM');
        if (etkin?.publishedAt && etkin.publishedAt > s.createdAt) throw new ConflictException(`Bu değişiklik hazırlandıktan sonra ${etkin.versionNumber}. sürüm yürürlüğe girdi. Değişikliği geri çevirin, güncel değerler üzerinden yeniden hazırlansın.`);
        const yeni = this.oku(s);
        this.denetle(yeni);
        await this.prisma.$transaction(async tx => {
            const { count } = await tx.governanceConfigVersion.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'ACTIVE', publishedById: user.id, publishedByName: user.displayName || user.username, publishedAt: new Date() } });
            if (!count) throw new ConflictException('Bu değişiklik daha önce sonuçlandırılmış.');
            await tx.governanceConfigVersion.updateMany({ where: { kapsam: 'DENETIM', status: 'ACTIVE', id: { not: id } }, data: { status: 'ARCHIVED' } });
        });
        this.uygula(yeni);
        await this.logla(s, 'Denetim kuralları değişikliği onaylandı', `${s.versionNumber}. sürüm yürürlüğe girdi. Hazırlayan: ${s.createdByName}.`);
        if (s.createdById && s.createdById !== user.id) await this.haberVer(s.createdById, 'Kural değişikliğiniz onaylandı', `${s.versionNumber}. sürüm yürürlüğe girdi.`);
        return { success: true };
    }

    /** Onaylayan geri çevirir ya da hazırlayan geri çeker. */
    async geriCevir(id: string, gerekce: string, user: any) {
        const s = await this.bul(id, user), kendisi = s.createdById === user.id;
        if (!kendisi && !yetkiliMi(user, YAYIMLAYAN)) throw new ForbiddenException('Bu değişikliği yalnızca hazırlayan ya da onaylayan kapatabilir.');
        const { count } = await this.prisma.governanceConfigVersion.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'REJECTED', decisionNote: gerekce } });
        if (!count) throw new ConflictException('Bu değişiklik daha önce sonuçlandırılmış.');
        await this.logla(s, `Denetim kuralları değişikliği ${kendisi ? 'geri çekildi' : 'geri çevrildi'}`, `${s.versionNumber}. sürüm. Gerekçe: ${gerekce}`);
        if (!kendisi && s.createdById) await this.haberVer(s.createdById, 'Kural değişikliğiniz geri çevrildi', gerekce);
        return { success: true };
    }

    /** Eski sürüm yeni sürüm olarak kaydedilir; geçmiş değişmez. */
    async geriDon(id: string, gerekce: string, user: any) {
        const s = await this.bul(id, user);
        if (s.status !== 'ARCHIVED') throw new ConflictException('Yalnızca eskiden yürürlükte olan bir sürüme dönülebilir.');
        return this.kaydet({ config: this.oku(s), gerekce: `${s.versionNumber}. sürüme dönüldü: ${gerekce}` }, user);
    }

    /** Dosya sunucuya alınır ve adı döner; hiçbir sürümde kullanılmayan eski dosyalar bu sırada silinir. */
    async gorselYukle(tur: GorselTuru, file: Express.Multer.File | undefined): Promise<{ dosya: string }> {
        if (!file?.buffer?.length) throw new BadRequestException('Görsel dosyasını seçin.');
        gorseliDenetle(tur, file.buffer);
        const { dosya } = dosyayiSakla(file, KURUM_KLASORU, ['.png', '.jpg', '.jpeg']);
        const dizin = path.dirname(saklananDosya(KURUM_KLASORU, dosya)!);
        for (const ad of await fs.promises.readdir(dizin)) {
            const yol = path.join(dizin, ad);
            if (Date.now() - (await fs.promises.stat(yol)).mtimeMs > 86_400_000 && !(await this.prisma.governanceConfigVersion.count({ where: { configJson: { contains: ad } } }))) await fs.promises.unlink(yol);
        }
        return { dosya };
    }

    private logla = (s: { id: string }, action: string, details: string) => this.kayit.createLog({ action, details, targetType: 'GovernanceConfigVersion', targetId: s.id });
}
