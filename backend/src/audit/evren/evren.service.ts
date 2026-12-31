import { buYil } from '../../common/tarih';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ekDurumu } from '../../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../../common/akis-ayari/ilerleme';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { NumaraService } from '../../common/numara/numara.service';
import { PrismaService } from '../../common/prisma.service';
import { AKTIF } from '../../control/kontrol';
import { KONTROL_KUTUPHANESI } from '../../control/kontrol-kutuphanesi';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit-access.util';
import { DENETIM } from '../denetim-durumu';
import { BULGU } from '../finding-workflow';
import { ADIM } from '../program/program-akisi';
import { EVREN, EVREN_ISLEMLERI, evrenAkisi, EvrenIslemi } from './evren-akisi';
import { DEGISIMLER, DUZEYLER, ETKINLIKLER, evreniHesapla, haritaSeviyesi, puanla } from './evren-hesabi';
import { BirimlerEkleDto, DegerlendirmeDto, DegerlendirmeOnizlemeDto, EvrenDuzenleDto, EvrenIslemDto, KonuDto, KontrolleriAlDto, SurecDto, SurecKontroluDto, SurecRiskiDto } from './evren.dto';

type Tx = Prisma.TransactionClient;
export const OGELER = ['surec', 'risk', 'kontrol'] as const;
export type Oge = typeof OGELER[number];
const OGE_ADI: Record<Oge, string> = { surec: 'Süreç', risk: 'Risk', kontrol: 'Kontrol' };
const KISALTMA = /^[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]{1,4}$/;
const buyuk = (s: string) => s.toLocaleUpperCase('tr-TR');
const ayniAd = (a: string, b: string) => a.trim().toLocaleLowerCase('tr-TR') === b.trim().toLocaleLowerCase('tr-TR');

/** Son onaylı denetim testi; gizli denetimin testi gösterilmez. */
const SON_TEST = {
    where: { status: ADIM.ONAYLANDI, program: { audit: { isDeleted: false, isConfidential: false } } }, orderBy: { reviewedAt: 'desc' as const }, take: 1,
    select: { testResult: true, testDate: true, reviewedAt: true, program: { select: { audit: { select: { id: true, auditCode: true } } } } },
} satisfies Prisma.Control$testsArgs;
const KONTROL_BILGISI = { tests: SON_TEST, controlItem: { select: { code: true, status: true, sonTestSonucu: true, sonTestTarihi: true } } } satisfies Prisma.ControlInclude;
const SUREC_BILGISI = { risks: { orderBy: { code: 'asc' }, include: { controls: { orderBy: { code: 'asc' }, include: KONTROL_BILGISI } } } } satisfies Prisma.ProcessInclude;
const kontrolSun = <T extends { tests: Array<{ testResult: string | null; testDate: unknown; reviewedAt: Date | null; program: { audit: { id: string; auditCode: string | null } } }> }>({ tests: [t], ...k }: T) => ({
    ...k, sonTest: t ? { sonuc: t.testResult, tarih: t.reviewedAt, denetimId: t.program.audit.id, denetimNo: t.program.audit.auditCode } : null,
});

@Injectable()
export class EvrenService implements OnModuleInit {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private numaralar: NumaraService) { }

    onModuleInit() {
        akisBagla('EVREN', {
            targetType: 'AuditableUnit',
            oku: async id => { const b = await this.bul(id); return { baglam: await this.baglam(b), ad: b.name, link: `/audit/universe/${id}` }; },
            bekleyenler: durumlar => this.prisma.auditableUnit.findMany({ where: { status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...b }) => ({ ...b, durum }))),
        });
    }

    // ------------------------------------------------------------ Birimler ve konular

    async listele() {
        const k = getActiveGovernanceConfig().evrenRiski;
        return {
            birimler: (await evreniHesapla(this.prisma)).map(({ hesap, sinyaller: _, ...b }) => ({ ...b, puan: hesap?.puan ?? null, dogalDuzey: hesap?.dogalDuzey ?? null })),
            harita: Object.fromEntries(DUZEYLER.map(d => [d, Object.fromEntries(ETKINLIKLER.map(e => [e, haritaSeviyesi(d, e, k)]))])),
        };
    }

    /** Denetim ve plan pencerelerindeki birim seçimi */
    async secim() {
        return (await evreniHesapla(this.prisma, { status: EVREN.AKTIF })).map(({ id, name, type, seviye }) => ({ id, name, type, seviye }));
    }

    private async bul(id: string) {
        const b = await this.prisma.auditableUnit.findUnique({ where: { id }, include: { orgUnit: { select: { isActive: true } }, _count: { select: { audits: true, planItems: true } } } });
        if (!b) throw new NotFoundException('Birim denetim evreninde bulunamadı.');
        return b;
    }

    private async baglam(b: Awaited<ReturnType<EvrenService['bul']>>) {
        return {
            durum: b.status, ek: await ekDurumu(this.prisma, 'EVREN', b), bagliKayit: b._count.audits + b._count.planItems, birimPasif: b.orgUnit?.isActive === false,
            acikDenetim: await this.prisma.audit.count({ where: { auditableUnitId: b.id, isDeleted: false, status: { notIn: [DENETIM.TAMAMLANDI, DENETIM.IPTAL, DENETIM.SILINDI] } } }),
        };
    }

    async getir(id: string, user: any) {
        const b = await this.bul(id);
        const [[hesap], surecler, denetimler, bulgular, planlar, baglam] = await Promise.all([
            evreniHesapla(this.prisma, { id }),
            this.prisma.process.findMany({ where: { unitId: id }, include: SUREC_BILGISI, orderBy: { created_at: 'asc' } }),
            this.prisma.audit.findMany({
                where: { AND: [{ auditableUnitId: id, isDeleted: false }, gorulebilirDenetim(user)] },
                select: { id: true, auditCode: true, title: true, type: true, status: true, opinion: true, plannedStartDate: true, actualEndDate: true }, orderBy: { created_at: 'desc' },
            }),
            this.prisma.finding.findMany({
                where: { AND: [{ isDeleted: false, status: { notIn: [BULGU.SILINDI] }, OR: [{ audit: { auditableUnitId: id } }, ...(b.orgUnitId ? [{ department: b.name }] : [])] }, gorulebilirBulgu(user)] },
                select: { id: true, code: true, title: true, risk: true, status: true, dueDate: true, audit: { select: { auditCode: true } } }, orderBy: { created_at: 'desc' },
            }),
            this.prisma.auditPlanItem.findMany({
                where: { auditableUnitId: id, auditId: null, year: { gte: buYil() } }, select: { id: true, title: true, year: true, startDate: true, endDate: true, plan: { select: { id: true, title: true, status: true } } }, orderBy: { year: 'asc' },
            }),
            this.baglam(b),
        ]);
        const ogeler = surecler.flatMap(s => [s.id, ...s.risks.flatMap(r => [r.id, ...r.controls.map(k => k.id)])]);
        return {
            ...hesap, surecler: surecler.map(s => ({ ...s, risks: s.risks.map(r => ({ ...r, controls: r.controls.map(kontrolSun) })) })), denetimler, bulgular, planlar,
            history: await this.kayitlar.getHistory({ OR: [{ targetType: 'AuditableUnit', targetId: id }, { targetType: { in: ['Process', 'Risk', 'Control'] }, targetId: { in: ogeler } }] }),
            islemler: evrenAkisi.sunulan(baglam, user, null),
        };
    }

    /** Organizasyonda olup evrende olmayan birimler */
    async eklenebilir() {
        return this.prisma.orgUnit.findMany({ where: { isActive: true, auditableUnits: { none: {} } }, select: { id: true, code: true, name: true, type: true }, orderBy: { name: 'asc' } });
    }

    /** Bulgu numaralarının başına gelecek kısaltma: önce organizasyondaki kod, olmazsa addan türetilen ilk boş kısaltma */
    private async kisaltmaOner(tx: Tx, kullanilan: string[], ad: string, kod?: string | null) {
        const dolu = new Set([...kullanilan, ...(await tx.auditableUnit.findMany({ select: { code: true } })).map(b => b.code)]);
        const harfler = buyuk(ad).replace(/[^A-ZÇĞİÖŞÜ]/g, ''), basHarfler = buyuk(ad).split(/\s+/).map(k => k[0]).join('').replace(/[^A-ZÇĞİÖŞÜ]/g, '');
        const adaylar = [buyuk(kod ?? ''), harfler.slice(0, 3), basHarfler.slice(0, 5), harfler.slice(0, 4), harfler.slice(0, 5), ...Array.from({ length: 98 }, (_, i) => `${harfler.slice(0, 3) || 'BRM'}${i + 2}`)];
        const bos = adaylar.find(a => KISALTMA.test(a) && !dolu.has(a));
        if (!bos) throw new ConflictException(`${ad} için boş bir bulgu kısaltması bulunamadı.`);
        return bos;
    }

    async birimleriEkle({ birimler }: BirimlerEkleDto) {
        const kullanilan = await this.numaralar.kisaltmalar();
        return this.prisma.$transaction(async tx => {
            const secilen = await tx.orgUnit.findMany({ where: { id: { in: birimler }, isActive: true }, include: { auditableUnits: { select: { id: true } } } });
            if (secilen.length !== new Set(birimler).size) throw new BadRequestException('Seçilen birimlerden biri organizasyonda yok ya da pasif.');
            const var_ = secilen.find(b => b.auditableUnits.length);
            if (var_) throw new ConflictException(`${var_.name} denetim evreninde zaten var.`);
            for (const b of secilen) await tx.auditableUnit.create({ data: { name: b.name, orgUnitId: b.id, code: await this.kisaltmaOner(tx, kullanilan, b.name, b.code) } });
            await this.kayitlar.createLog({ action: 'Denetim evrenine birim eklendi', details: secilen.map(b => b.name).join(', '), targetType: 'AuditableUnit' });
            return { eklenen: secilen.length };
        });
    }

    private async adBos(tx: Tx, ad: string, haricId?: string) {
        const ayni = (await tx.auditableUnit.findMany({ where: haricId ? { id: { not: haricId } } : {}, select: { name: true } })).some(b => ayniAd(b.name, ad))
            || (await tx.orgUnit.findMany({ select: { name: true } })).some(b => ayniAd(b.name, ad));
        if (ayni) throw new ConflictException(`"${ad.trim()}" adında bir birim ya da denetim konusu var.`);
    }

    async konuEkle(dto: KonuDto) {
        const kullanilan = await this.numaralar.kisaltmalar();
        return this.prisma.$transaction(async tx => {
            await this.adBos(tx, dto.name);
            const b = await tx.auditableUnit.create({ data: { name: dto.name, description: dto.description || null, code: await this.kisaltmaOner(tx, kullanilan, dto.name) } });
            await this.kayitlar.createLog({ action: 'Denetim evrenine denetim konusu eklendi', details: b.name, targetType: 'AuditableUnit', targetId: b.id });
            return { id: b.id };
        });
    }

    async guncelle(id: string, dto: EvrenDuzenleDto, user: any) {
        const b = await this.bul(id);
        evrenAkisi.denetle('DUZENLE', await this.baglam(b), user, null, undefined, 'Birim');
        const code = await this.numaralar.kisaltmaDenetle(dto.code, 'BULGU');
        const ayni = await this.prisma.auditableUnit.findFirst({ where: { code, id: { not: id } }, select: { name: true } });
        if (ayni) throw new ConflictException(`"${code}" kısaltmasını ${ayni.name} kullanıyor.`);
        const oncekiDenetim = dto.oncekiDenetim ? new Date(dto.oncekiDenetim) : null;
        if (oncekiDenetim && oncekiDenetim > new Date()) throw new BadRequestException('Son denetim tarihi bugünden sonra olamaz.');
        await this.prisma.$transaction(async tx => {
            let name = b.name, orgUnitId = b.orgUnitId;
            // Birime bağlı kaydın adı organizasyondan gelir. Bağlı olmayan kayıt birime bağlanınca onun adını alır.
            if (!orgUnitId && dto.orgUnitId) {
                const birim = await tx.orgUnit.findFirst({ where: { id: dto.orgUnitId, isActive: true, auditableUnits: { none: {} } } });
                if (!birim) throw new BadRequestException('Seçilen birim pasif ya da denetim evreninde zaten var.');
                ({ id: orgUnitId, name } = birim);
            } else if (!orgUnitId && dto.name && dto.name !== name) {
                await this.adBos(tx, dto.name, id);
                name = dto.name;
            }
            await tx.auditableUnit.update({
                where: { id },
                data: {
                    name, orgUnitId, code, description: dto.description || null, denetimAraligi: dto.denetimAraligi ?? null, tahminiGun: dto.tahminiGun ?? null, oncekiDenetim,
                    zorunluDenetim: dto.zorunluDenetim, zorunluDayanak: dto.zorunluDenetim ? dto.zorunluDayanak || null : null,
                },
            });
            await this.kayitlar.createLog({ action: EVREN_ISLEMLERI.DUZENLE.kayit, details: name, targetType: 'AuditableUnit', targetId: id });
        });
        return this.getir(id, user);
    }

    // ------------------------------------------------------------ Risk değerlendirmesi

    /** Pencerede seçim yapıldıkça gösterilen puan; kaydedilmez */
    async onizle(id: string, dto: DegerlendirmeOnizlemeDto) {
        const [b] = await evreniHesapla(this.prisma, { id });
        if (!b) throw new NotFoundException('Birim denetim evreninde bulunamadı.');
        return { hesap: puanla(this.etkenler(dto), b.sinyaller, getActiveGovernanceConfig().evrenRiski) };
    }

    private etkenler = (d: DegerlendirmeOnizlemeDto) => ({
        maliEtki: d.maliEtki ?? null, suistimal: d.suistimal ?? null, islemHacmi: d.islemHacmi ?? null, karmasiklik: d.karmasiklik ?? null, kritiklik: d.kritiklik ?? null,
        calisanSayisi: d.calisanSayisi ?? null, degisim: DEGISIMLER.filter(x => d.degisim?.includes(x)).join(', ') || null, kontrolEtkinligi: d.kontrolEtkinligi ?? null,
    });

    async degerlendir(id: string, dto: DegerlendirmeDto, user: any) {
        const b = await this.bul(id);
        evrenAkisi.denetle('DEGERLENDIR', await this.baglam(b), user, null, undefined, 'Birim');
        const elleGerekce = dto.elleSeviye ? dto.elleGerekce?.trim() ?? '' : null;
        if (elleGerekce !== null && elleGerekce.length < 10) throw new BadRequestException('Seviyeyi neden değiştirdiğinizi en az 10 karakterle yazın.');
        await this.prisma.auditableUnit.update({
            where: { id }, data: { ...this.etkenler(dto), degerlendirmeNotu: dto.degerlendirmeNotu?.trim() || null, elleSeviye: dto.elleSeviye || null, elleGerekce, degerlendirildi: new Date(), degerlendirenId: user.id },
        });
        const [{ hesap, seviye }] = await evreniHesapla(this.prisma, { id });
        await this.kayitlar.createLog({
            action: EVREN_ISLEMLERI.DEGERLENDIR.kayit, targetType: 'AuditableUnit', targetId: id,
            details: `${b.name}. Risk puanı ${hesap!.puan}, risk seviyesi ${seviye}.${dto.elleSeviye ? ` Seviye elle seçildi. Gerekçe: ${elleGerekce}` : ''}`,
        });
        return this.getir(id, user);
    }

    async islem(id: string, { islem, not }: EvrenIslemDto, user: any) {
        const b = await this.bul(id), ad = islem as EvrenIslemi;
        const metin = evrenAkisi.denetle(ad, await this.baglam(b), user, null, not, 'Birim');
        if (ad === 'SIL') await this.prisma.auditableUnit.delete({ where: { id } });
        else if (ad === 'PASIFE_AL' || ad === 'ETKINLESTIR') {
            const { count } = await this.prisma.auditableUnit.updateMany({ where: { id, status: b.status }, data: { status: ad === 'PASIFE_AL' ? EVREN.PASIF : EVREN.AKTIF, durumGerekcesi: metin } });
            if (!count) throw new ConflictException('Kayıt bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        } else throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        await this.kayitlar.createLog({ action: EVREN_ISLEMLERI[ad].kayit, details: [`${b.name}.`, metin && `Gerekçe: ${metin}`].filter(Boolean).join(' '), targetType: 'AuditableUnit', targetId: id });
        await akisIlerledi('EVREN', id);
        return { success: true };
    }

    // ------------------------------------------------------------ Süreçler, riskler ve kontroller

    /** Bütün birimlerin ya da tek birimin kontrolleri, son test sonuçlarıyla */
    async kontroller(birimId?: string) {
        const satirlar = await this.prisma.control.findMany({
            where: { aktif: true, risk: { aktif: true, process: { aktif: true, unit: birimId ? { id: birimId } : { status: EVREN.AKTIF } } } },
            include: { ...KONTROL_BILGISI, risk: { select: { code: true, name: true, olasilik: true, etki: true, process: { select: { name: true, unit: { select: { id: true, name: true } } } } } } },
            orderBy: [{ code: 'asc' }, { id: 'asc' }],
        });
        return satirlar.map(({ risk: { process: { unit, name: surec }, ...risk }, ...k }) => ({ ...kontrolSun(k), risk, surec, birim: unit }));
    }

    /** Bulgu ve denetim pencerelerindeki süreç, risk ve kontrol seçimi */
    surecler(birimId: string) {
        return this.prisma.process.findMany({
            where: { unitId: birimId, aktif: true }, orderBy: { created_at: 'asc' },
            select: { id: true, name: true, risks: { where: { aktif: true }, orderBy: { code: 'asc' }, select: { id: true, code: true, name: true, olasilik: true, etki: true, controls: { where: { aktif: true }, orderBy: { code: 'asc' }, select: { id: true, code: true, name: true } } } } },
        });
    }

    /** Süreç, risk ya da kontrolün ait olduğu birim; pasif birimde değişiklik yapılmaz */
    private async birimi(tx: Tx, oge: Oge | 'birim', id: string) {
        const secim = { id: true, name: true, status: true, orgUnitId: true } as const;
        const unit = oge === 'birim' ? await tx.auditableUnit.findUnique({ where: { id }, select: secim })
            : oge === 'surec' ? (await tx.process.findUnique({ where: { id }, select: { unit: { select: secim } } }))?.unit
                : oge === 'risk' ? (await tx.risk.findUnique({ where: { id }, select: { process: { select: { unit: { select: secim } } } } }))?.process.unit
                    : (await tx.control.findUnique({ where: { id }, select: { risk: { select: { process: { select: { unit: { select: secim } } } } } } }))?.risk.process.unit;
        if (!unit) throw new NotFoundException(oge === 'birim' ? 'Birim denetim evreninde bulunamadı.' : `${OGE_ADI[oge]} bulunamadı.`);
        if (unit.status !== EVREN.AKTIF) throw new ConflictException(`${unit.name} denetim evreninde pasif. Önce etkinleştirin.`);
        return unit;
    }

    /** Birim içindeki sıradaki kod: R-04, K-11 */
    private async siradakiKod(tx: Tx, onek: 'R' | 'K', unitId: string) {
        const kodlar = onek === 'R' ? await tx.risk.findMany({ where: { process: { unitId } }, select: { code: true } }) : await tx.control.findMany({ where: { risk: { process: { unitId } } }, select: { code: true } });
        const enBuyuk = Math.max(0, ...kodlar.map(k => Number(k.code.match(/(\d+)$/)?.[1] ?? 0)));
        return `${onek}-${String(enBuyuk + 1).padStart(2, '0')}`;
    }

    private yaz(tur: 'Process' | 'Risk' | 'Control', id: string, action: string, details: string) {
        return this.kayitlar.createLog({ action, details, targetType: tur, targetId: id });
    }

    async surecKaydet(id: string | null, birimId: string | null, dto: SurecDto) {
        return this.prisma.$transaction(async tx => {
            const birim = await this.birimi(tx, id ? 'surec' : 'birim', (id ?? birimId)!);
            if ((await tx.process.findMany({ where: { unitId: birim.id, ...(id && { id: { not: id } }) }, select: { name: true } })).some(s => ayniAd(s.name, dto.name))) throw new ConflictException('Bu birimde aynı adda bir süreç var.');
            const veri = { name: dto.name, description: dto.description || null, owner: dto.owner || null };
            const s = id ? await tx.process.update({ where: { id }, data: veri }) : await tx.process.create({ data: { ...veri, unitId: birim.id } });
            await this.yaz('Process', s.id, id ? 'Süreç güncellendi' : 'Süreç eklendi', `${birim.name}: ${s.name}`);
            return { id: s.id };
        });
    }

    async riskKaydet(id: string | null, surecId: string | null, dto: SurecRiskiDto) {
        return this.prisma.$transaction(async tx => {
            const birim = await this.birimi(tx, id ? 'risk' : 'surec', (id ?? surecId)!);
            const veri = { name: dto.name, description: dto.description || null, olasilik: dto.olasilik ?? null, etki: dto.etki ?? null };
            const r = id ? await tx.risk.update({ where: { id }, data: veri }) : await tx.risk.create({ data: { ...veri, processId: surecId!, code: await this.siradakiKod(tx, 'R', birim.id) } });
            await this.yaz('Risk', r.id, id ? 'Süreç riski güncellendi' : 'Süreç riski eklendi', `${birim.name}: ${r.code} ${r.name}`);
            return { id: r.id };
        });
    }

    async kontrolKaydet(id: string | null, riskId: string | null, dto: SurecKontroluDto) {
        return this.prisma.$transaction(async tx => {
            const birim = await this.birimi(tx, id ? 'kontrol' : 'risk', (id ?? riskId)!);
            let veri = { controlItemId: null as string | null, name: dto.name, description: dto.description || null, owner: dto.owner || null, type: dto.type || null, frequency: dto.frequency || null, method: dto.method || null };
            if (dto.controlItemId) {
                const k = await tx.controlItem.findFirst({ where: { id: dto.controlItemId, department: birim.name }, include: { owner: { select: { displayName: true } } } });
                if (!k) throw new BadRequestException('Seçilen kontrol İç Kontrol envanterinde bu birime ait değil.');
                veri = { controlItemId: k.id, name: k.title, description: k.description, owner: k.owner?.displayName ?? null, type: k.type, frequency: k.frequency, method: k.method };
                const ayni = await tx.control.findFirst({ where: { controlItemId: k.id, risk: { process: { unitId: birim.id } }, ...(id && { id: { not: id } }) }, select: { code: true } });
                if (ayni) throw new ConflictException(`Bu kontrol ${ayni.code} koduyla zaten kayıtlı.`);
            }
            const c = id ? await tx.control.update({ where: { id }, data: veri }) : await tx.control.create({ data: { ...veri, riskId: riskId!, code: await this.siradakiKod(tx, 'K', birim.id) } });
            await this.yaz('Control', c.id, id ? 'Süreç kontrolü güncellendi' : 'Süreç kontrolü eklendi', `${birim.name}: ${c.code} ${c.name}`);
            return { id: c.id };
        });
    }

    /** Denetimde ya da bulguda kullanılmış kayıt silinmez, listeden kalkar; eski kayıtlarda görünmeye devam eder. */
    async ogeKaldir(oge: Oge, id: string) {
        return this.prisma.$transaction(async tx => {
            const birim = await this.birimi(tx, oge, id);
            const kontroller = oge === 'kontrol' ? [id] : (await tx.control.findMany({ where: oge === 'risk' ? { riskId: id } : { risk: { processId: id } }, select: { id: true } })).map(k => k.id);
            const riskler = oge === 'kontrol' ? [] : oge === 'risk' ? [id] : (await tx.risk.findMany({ where: { processId: id }, select: { id: true } })).map(r => r.id);
            const [test, bulgu, denetim] = await Promise.all([
                tx.auditTest.count({ where: { controlId: { in: kontroller } } }),
                tx.finding.count({ where: { OR: [{ controlId: { in: kontroller } }, { riskId: { in: riskler } }, ...(oge === 'surec' ? [{ processId: id }] : [])] } }),
                oge === 'surec' ? tx.audit.count({ where: { processId: id } }) : 0,
            ]);
            const kullanildi = !!(test || bulgu || denetim), secim = { where: { id } };
            const ad = oge === 'surec' ? await (kullanildi ? tx.process.update({ ...secim, data: { aktif: false } }) : tx.process.delete(secim)).then(s => s.name)
                : oge === 'risk' ? await (kullanildi ? tx.risk.update({ ...secim, data: { aktif: false } }) : tx.risk.delete(secim)).then(r => `${r.code} ${r.name}`)
                    : await (kullanildi ? tx.control.update({ ...secim, data: { aktif: false } }) : tx.control.delete(secim)).then(k => `${k.code} ${k.name}`);
            const [tur, tanim] = oge === 'surec' ? ['Process', 'Süreç'] as const : oge === 'risk' ? ['Risk', 'Süreç riski'] as const : ['Control', 'Süreç kontrolü'] as const;
            await this.yaz(tur, id, `${tanim} ${kullanildi ? 'çıkarıldı' : 'silindi'}`, `${birim.name}: ${ad}`);
            return { silindi: !kullanildi };
        });
    }

    async ogeGeriAl(oge: Oge, id: string) {
        return this.prisma.$transaction(async tx => {
            const birim = await this.birimi(tx, oge, id), secim = { where: { id }, data: { aktif: true } };
            if (oge === 'surec') { const s = await tx.process.update(secim); await this.yaz('Process', id, 'Süreç geri yüklendi', `${birim.name}: ${s.name}`); }
            else if (oge === 'risk') { const r = await tx.risk.update(secim); await this.yaz('Risk', id, 'Süreç riski geri yüklendi', `${birim.name}: ${r.code} ${r.name}`); }
            else { const k = await tx.control.update(secim); await this.yaz('Control', id, 'Süreç kontrolü geri yüklendi', `${birim.name}: ${k.code} ${k.name}`); }
            return { id };
        });
    }

    // ------------------------------------------------------------ Hazır kayıtlardan alma

    /** Birimin İç Kontrol envanterindeki kontrolleri ile hazır kontroller; alınmış olanlar işaretlidir. */
    async alinabilir(id: string) {
        const b = await this.bul(id);
        const [envanter, mevcut] = await Promise.all([
            b.orgUnitId ? this.prisma.controlItem.findMany({ where: { department: b.name, status: AKTIF }, orderBy: { code: 'asc' } }) : [],
            this.prisma.control.findMany({ where: { risk: { process: { unitId: id } } }, select: { controlItemId: true, name: true } }),
        ]);
        const adlar = new Set(mevcut.map(k => k.name.trim().toLocaleLowerCase('tr-TR'))), bagli = new Set(mevcut.map(k => k.controlItemId));
        const satir = (anahtar: string, kod: string, k: { title: string; description?: string | null; processName?: string | null; riskTitle?: string | null; type: string; frequency: string }, ekli: boolean) =>
            ({ anahtar, kod, kontrol: k.title, aciklama: k.description ?? null, surec: k.processName ?? null, risk: k.riskTitle ?? null, tur: k.type, siklik: k.frequency, ekli });
        return {
            envanter: envanter.map(k => satir(k.id, k.code, k, bagli.has(k.id))),
            hazir: KONTROL_KUTUPHANESI.map(k => satir(k.kod, k.kod, k, adlar.has(k.title.trim().toLocaleLowerCase('tr-TR')))),
        };
    }

    async kontrolleriAl(id: string, { kaynak, secilenler }: KontrolleriAlDto) {
        return this.prisma.$transaction(async tx => {
            const birim = await this.birimi(tx, 'birim', id);
            const envanter = birim.orgUnitId ? await tx.controlItem.findMany({ where: { department: birim.name, status: AKTIF }, include: { owner: { select: { displayName: true } } } }) : [];
            const alinacak = [...new Set(secilenler)].map(anahtar => {
                const hazir = kaynak === 'HAZIR' ? KONTROL_KUTUPHANESI.find(k => k.kod === anahtar) : undefined;
                // Hazır kontrol birimin envanterinde de varsa oradaki kayda bağlanır.
                const kayit = kaynak === 'ENVANTER' ? envanter.find(k => k.id === anahtar) : envanter.find(k => k.kutuphaneKodu === anahtar);
                const k = kayit ?? hazir;
                if (!k) throw new BadRequestException('Seçilen kontrollerden biri bulunamadı.');
                return { k, controlItemId: kayit?.id ?? null, owner: kayit?.owner?.displayName ?? null };
            });
            const surecler = await tx.process.findMany({ where: { unitId: id }, include: { risks: { include: { controls: { select: { name: true, controlItemId: true } } } } } });
            let eklenen = 0;
            for (const { k, controlItemId, owner } of alinacak) {
                if (surecler.some(s => s.risks.some(r => r.controls.some(c => (controlItemId ? c.controlItemId === controlItemId : ayniAd(c.name, k.title)))))) continue;
                const surecAdi = k.processName?.trim() || 'Diğer İşlemler', riskAdi = k.riskTitle?.trim() || `${k.title} yapılmaması`;
                let surec = surecler.find(s => ayniAd(s.name, surecAdi));
                if (!surec) surecler.push(surec = { ...await tx.process.create({ data: { unitId: id, name: surecAdi } }), risks: [] });
                else if (!surec.aktif) await tx.process.update({ where: { id: surec.id }, data: { aktif: true } });
                let risk = surec.risks.find(r => ayniAd(r.name, riskAdi));
                if (!risk) surec.risks.push(risk = { ...await tx.risk.create({ data: { processId: surec.id, name: riskAdi, olasilik: k.likelihood ?? null, etki: k.impact ?? null, code: await this.siradakiKod(tx, 'R', id) } }), controls: [] });
                else if (!risk.aktif) await tx.risk.update({ where: { id: risk.id }, data: { aktif: true } });
                risk.controls.push(await tx.control.create({
                    data: { riskId: risk.id, controlItemId, owner, name: k.title, description: k.description, type: k.type, frequency: k.frequency, method: k.method, code: await this.siradakiKod(tx, 'K', id) }, select: { name: true, controlItemId: true },
                }));
                eklenen++;
            }
            if (!eklenen) throw new ConflictException('Seçilen kontroller bu birimde zaten var.');
            const islem = kaynak === 'HAZIR' ? 'Hazır kontrol eklendi' : 'İç Kontrol envanterinden kontrol alındı';
            await this.kayitlar.createLog({ action: islem, details: `${birim.name}: ${eklenen} kontrol.`, targetType: 'AuditableUnit', targetId: id });
            return { eklenen };
        }, { timeout: 30_000 });
    }
}
