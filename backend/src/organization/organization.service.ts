import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { OrgUnit, Prisma } from '@prisma/client';
import { sade } from '../audit/bagimsizlik';
import { AuditLogService } from '../common/logs/audit-log.service';
import type { YetkiKodu } from '../auth/permission-catalog';
import { etkinYetkili } from '../auth/permission.util';
import { yanitVerenBirimler } from '../common/birim-yanit';
import { PrismaService } from '../common/prisma.service';
import { acikKayitlariDevret, birimAdiniDegistir, birimKayitlari, BirimKayitlari } from './birim-adlari';
import { BirimDto, BirimPasifDto } from './organizasyon.dto';
import { altBirimler, kodUret, semaSirasi } from './sema';
import { ornekBirimleriKur } from './varsayilan-yapi';

const KOD = /^[A-ZÇĞİÖŞÜ0-9]+(-[A-ZÇĞİÖŞÜ0-9]+)*$/;
const KISI = { select: { id: true, displayName: true, isActive: true, isDeleted: true } } as const;
const kisi = (u: { id: string; displayName: string; isActive: boolean; isDeleted: boolean } | null) => u && { id: u.id, ad: u.displayName, aktif: u.isActive && !u.isDeleted };
const liste = (s: string | null) => (s ? s.split(',') : []);
const adresler = (s: string | null): string[] => (s ? JSON.parse(s) : []);
/** Sistem yöneticisi iş kayıtlarını görmez; ekranda yalnızca sayıları okur. */
const ozet = (k?: BirimKayitlari) => ({
    personel: k?.acik.find(a => a.ad === 'personel')?.sayi ?? 0,
    surenIs: k?.acik.filter(a => a.ad !== 'personel').reduce((t, a) => t + a.sayi, 0) ?? 0,
    toplam: k?.toplam ?? 0,
});
/** Birime kayıt gönderen modüller ve yanıt yetkileri */
const YANIT_YETKILERI = { audit: 'AUDIT:UNIT_RESPOND', control: 'CONTROL:UNIT_RESPOND', risk: 'RISK:UNIT_RESPOND' } as const satisfies Partial<Record<string, YetkiKodu>>;
const SURE = { timeout: 60_000 };

/** Kurumun organizasyon yapısı. Kayıtlar birimi adıyla tuttuğu için ad değişikliği ve devir bütün kayıtlarda birlikte yapılır. */
@Injectable()
export class OrganizationService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService) { }

    /** Seçim listelerinin okuduğu birimler, ağaç sırasıyla */
    async birimler() {
        const satirlar = await this.prisma.orgUnit.findMany({ select: { id: true, code: true, name: true, type: true, parentId: true, isActive: true, moduller: true, sortOrder: true } });
        return semaSirasi(satirlar).map(({ sortOrder: _, ...b }) => ({ ...b, moduller: liste(b.moduller) }));
    }

    /** Ayarlar ekranı: birimler, sorumluları, iletişim adresleri ve kayıt sayıları; bir de şemada karşılığı olmayan birim adları */
    async yonetim() {
        const yetkiler = Object.entries(YANIT_YETKILERI);
        const [satirlar, kayitlar, ...yanitlar] = await Promise.all([
            this.prisma.orgUnit.findMany({ include: { sorumlu: KISI, vekil: KISI } }), birimKayitlari(this.prisma), ...yetkiler.map(([, y]) => yanitVerenBirimler(this.prisma, y)),
        ]);
        const yanitlayan = yanitlar.map(l => new Map(l.map(b => [b.birim, b.kisiler])));
        const adlar = new Set(satirlar.map(b => b.name));
        return {
            birimler: semaSirasi(satirlar).map(b => ({
                id: b.id, code: b.code, name: b.name, type: b.type, parentId: b.parentId, isActive: b.isActive, derinlik: b.derinlik, moduller: liste(b.moduller),
                sorumlu: kisi(b.sorumlu), vekil: kisi(b.vekil), eposta: b.eposta, bilgiEpostalari: adresler(b.bilgiEpostalari),
                yanitlayanlar: [...new Set(yanitlayan.flatMap(m => m.get(b.name)?.map(k => k.ad) ?? []))], yanitsiz: b.isActive ? yetkiler.filter((_, i) => !yanitlayan[i].get(b.name)?.length).map(([modul]) => modul) : [],
                kayit: ozet(kayitlar.get(b.name)),
            })),
            tanimsiz: [...kayitlar].filter(([ad]) => !adlar.has(ad)).map(([ad, k]) => ({ ad, ...ozet(k) })).sort((a, b) => b.toplam - a.toplam || a.ad.localeCompare(b.ad, 'tr')),
        };
    }

    /** Birim sorumlusu ve vekil seçimi için çalışanlar */
    async kisiler() {
        const [l, bekleyen, ...yetkililer] = await Promise.all([
            this.prisma.user.findMany({ where: { isActive: true, isDeleted: false }, select: { id: true, displayName: true, title: true, department: true }, orderBy: { displayName: 'asc' } }),
            this.prisma.yetkiTalebi.findMany({ where: { tur: 'ROL', durum: 'Onay Bekliyor' }, select: { hedefKullaniciId: true } }),
            ...Object.values(YANIT_YETKILERI).map(y => this.prisma.user.findMany({ where: etkinYetkili(y), select: { id: true } })),
        ]);
        const bekler = new Set(bekleyen.map(t => t.hedefKullaniciId)), kumeler = yetkililer.map(y => new Set(y.map(k => k.id)));
        return l.map(k => ({ id: k.id, ad: k.displayName, unvan: k.title, birim: k.department, yanitlar: kumeler.every(y => y.has(k.id)), rolBekliyor: bekler.has(k.id) }));
    }

    async ekle(dto: BirimDto) {
        return this.prisma.$transaction(async tx => {
            const { veri } = await this.denetle(tx, null, dto);
            return tx.orgUnit.create({ data: { ...veri, sortOrder: await this.sonSira(tx, veri.parentId) }, select: { id: true } });
        }, SURE);
    }

    async guncelle(id: string, dto: BirimDto) {
        return this.prisma.$transaction(async tx => {
            const { veri, eski } = await this.denetle(tx, id, dto);
            const tasindi = veri.parentId !== eski!.parentId;
            await tx.orgUnit.update({ where: { id }, data: { ...veri, ...(tasindi && { sortOrder: await this.sonSira(tx, veri.parentId) }) } });
            if (veri.name === eski!.name) return { id, degisenKayit: 0 };
            const degisenKayit = await birimAdiniDegistir(tx, eski!.name, veri.name);
            await tx.auditableUnit.updateMany({ where: { orgUnitId: id, name: eski!.name }, data: { name: veri.name } });
            await this.kayitlar.createLog({ action: 'Birim adı değiştirildi', details: `${eski!.name} yerine ${veri.name}. ${degisenKayit} kayıtta değişti.`, targetType: 'OrgUnit', targetId: id });
            return { id, degisenKayit };
        }, SURE);
    }

    /** Pasife alınan birimin personeli, süren işleri ve yürüttüğü modüller devralan birime geçer; sonuçlanmış kayıtlar eski adıyla kalır. */
    async pasifeAl(id: string, { gerekce, devirId }: BirimPasifDto) {
        return this.prisma.$transaction(async tx => {
            const hepsi = await tx.orgUnit.findMany(), b = this.bul(hepsi, id);
            if (!b.isActive) throw new ConflictException('Bu birim pasif.');
            const alt = hepsi.filter(x => x.parentId === id && x.isActive);
            if (alt.length) throw new ConflictException(`Önce bu birime bağlı birimleri başka birime bağlayın ya da pasife alın: ${alt.map(x => x.name).join(', ')}.`);
            const k = ozet((await birimKayitlari(tx)).get(b.name));
            const devir = devirId ? this.bul(hepsi, devirId) : null;
            if (devir && (devir.id === id || !devir.isActive)) throw new BadRequestException('Devralacak birim aktif ve başka bir birim olmalı.');
            if (!devir && (k.personel || k.surenIs || b.moduller)) throw new BadRequestException('Bu birimde personel, süren iş ya da yürütülen modül var. Devralacak birimi seçin.');
            if (devir) {
                await this.personeliTasi(tx, b.name, devir.name);
                await acikKayitlariDevret(tx, b.name, devir.name);
                if (b.moduller) await tx.orgUnit.update({ where: { id: devir.id }, data: { moduller: [...new Set([...liste(devir.moduller), ...liste(b.moduller)])].join(',') } });
            }
            await tx.orgUnit.update({ where: { id }, data: { isActive: false, moduller: '' } });
            await tx.auditableUnit.updateMany({ where: { orgUnitId: id, status: 'Aktif' }, data: { status: 'Pasif', durumGerekcesi: `Birim organizasyonda pasife alındı. ${gerekce}` } });
            await this.kayitlar.createLog({
                action: 'Birim pasife alındı', targetType: 'OrgUnit', targetId: id,
                details: `${b.name}. ${devir ? `Devralan: ${devir.name} (${k.personel} kişi, ${k.surenIs} süren iş). ` : ''}Gerekçe: ${gerekce}`,
            });
            return { id };
        }, SURE);
    }

    async etkinlestir(id: string) {
        const hepsi = await this.prisma.orgUnit.findMany(), b = this.bul(hepsi, id), ust = hepsi.find(x => x.id === b.parentId);
        if (b.isActive) throw new ConflictException('Bu birim zaten aktif.');
        if (ust && !ust.isActive) throw new ConflictException(`Önce bağlı olduğu birimi etkinleştirin: ${ust.name}.`);
        await this.prisma.orgUnit.update({ where: { id }, data: { isActive: true } });
        return { id };
    }

    /** Yalnızca hiç kullanılmamış birim silinir; kullanılmış birim pasife alınır. */
    async sil(id: string) {
        return this.prisma.$transaction(async tx => {
            const b = this.bul(await tx.orgUnit.findMany(), id);
            const [alt, evren] = await Promise.all([tx.orgUnit.count({ where: { parentId: id } }), tx.auditableUnit.count({ where: { orgUnitId: id } })]);
            if (alt) throw new ConflictException('Bu birime bağlı birimler var. Önce onları başka bir birime bağlayın.');
            if (evren || ozet((await birimKayitlari(tx)).get(b.name)).toplam) throw new ConflictException('Bu birimin kayıtları olduğu için silinemez. Pasife alabilirsiniz.');
            await tx.orgUnit.delete({ where: { id } });
            return { id };
        }, SURE);
    }

    /** Birimin, aynı yere bağlı birimler arasındaki yerini bir basamak değiştirir. */
    async sirala(id: string, yon: 'yukari' | 'asagi') {
        return this.prisma.$transaction(async tx => {
            const hepsi = await tx.orgUnit.findMany(), b = this.bul(hepsi, id);
            const kardesler = semaSirasi(hepsi.filter(x => x.parentId === b.parentId).map(x => ({ ...x, parentId: null })));
            const yer = kardesler.findIndex(x => x.id === id), hedef = yer + (yon === 'yukari' ? -1 : 1);
            if (!kardesler[hedef]) return { id };
            [kardesler[yer], kardesler[hedef]] = [kardesler[hedef], kardesler[yer]];
            for (const [i, x] of kardesler.entries()) if (x.sortOrder !== i + 1) await tx.orgUnit.update({ where: { id: x.id }, data: { sortOrder: i + 1 } });
            return { id };
        }, SURE);
    }

    /** Kayıtlarda geçen ama şemada olmayan bir adı şemadaki birime bağlar. */
    async bagla(ad: string, birimId: string) {
        return this.prisma.$transaction(async tx => {
            const hepsi = await tx.orgUnit.findMany(), b = this.bul(hepsi, birimId);
            if (hepsi.some(x => x.name === ad)) throw new ConflictException(`${ad} şemada kayıtlı bir birim.`);
            const degisenKayit = await birimAdiniDegistir(tx, ad, b.name);
            if (!degisenKayit) throw new NotFoundException('Bu adla kayıt kalmamış.');
            await this.kayitlar.createLog({ action: 'Birim adı eşleştirildi', details: `${ad} adı ${b.name} birimine bağlandı. ${degisenKayit} kayıtta değişti.`, targetType: 'OrgUnit', targetId: birimId });
            return { degisenKayit };
        }, SURE);
    }

    async ornek() {
        return this.prisma.$transaction(async tx => {
            if (await tx.orgUnit.count()) throw new ConflictException('Örnek yapı yalnızca hiç birim yokken eklenir.');
            return { eklenen: await ornekBirimleriKur(tx) };
        }, SURE);
    }

    private bul(hepsi: OrgUnit[], id: string): OrgUnit {
        const b = hepsi.find(x => x.id === id);
        if (!b) throw new NotFoundException('Birim bulunamadı.');
        return b;
    }

    private async sonSira(tx: Prisma.TransactionClient, parentId: string | null) {
        return ((await tx.orgUnit.aggregate({ where: { parentId }, _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 1;
    }

    /** Birim değişikliği özlük geçmişine yazılır; bağımsızlık kuralı kişinin önceki birimini buradan bilir. */
    private async personeliTasi(tx: Prisma.TransactionClient, eski: string, yeni: string) {
        const kisiler = await tx.user.findMany({ where: { department: eski, isActive: true, isDeleted: false }, select: { id: true, title: true } });
        if (kisiler.length) await tx.userPromotion.createMany({
            data: kisiler.map(k => ({ userId: k.id, title: k.title ?? '', previousTitle: k.title, department: yeni, previousDepartment: eski, type: 'Atama', promotionDate: new Date(), notes: `${eski} pasife alındı.` })),
        });
    }

    private async denetle(tx: Prisma.TransactionClient, id: string | null, dto: BirimDto) {
        const hepsi = await tx.orgUnit.findMany(), eski = id ? this.bul(hepsi, id) : null, oteki = hepsi.filter(x => x.id !== id);
        const name = dto.name.replace(/\s+/g, ' '), parentId = dto.parentId || null, ust = parentId ? this.bul(hepsi, parentId) : null;
        if (oteki.some(x => sade(x.name) === sade(name))) throw new ConflictException(`${name} adında bir birim var.`);
        if (id && parentId && altBirimler(id, hepsi).has(parentId)) throw new BadRequestException('Birim kendisine ya da altındaki bir birime bağlanamaz.');
        if (ust && !ust.isActive && ust.id !== eski?.parentId) throw new BadRequestException(`${ust.name} pasif. Aktif bir birim seçin.`);
        const code = (dto.code || '').toLocaleUpperCase('tr-TR') || eski?.code || kodUret(name, dto.type, hepsi.map(x => x.code));
        if (code.length < 2 || !KOD.test(code)) throw new BadRequestException('Birim kodu 2-20 karakter olur. Harf, rakam ve kısa çizgi kullanın.');
        const ayni = oteki.find(x => x.code === code);
        if (ayni) throw new ConflictException(`${code} kodu ${ayni.name} biriminde kullanılıyor.`);
        const moduller = [...new Set(dto.moduller ?? [])];
        if (moduller.length && eski && !eski.isActive) throw new BadRequestException('Pasif birim modül yürütemez.');
        for (const m of moduller) {
            const yuruten = oteki.find(x => x.isActive && liste(x.moduller).includes(m));
            if (yuruten) throw new ConflictException(`Seçtiğiniz modülü ${yuruten.name} yürütüyor. Önce o birimden kaldırın.`);
        }
        const sorumluId = dto.sorumluId || null, vekilId = dto.vekilId || null;
        if (vekilId && !sorumluId) throw new BadRequestException('Vekil seçmek için önce birim sorumlusunu seçin.');
        if (vekilId && vekilId === sorumluId) throw new BadRequestException('Birim sorumlusu ile vekil aynı kişi olamaz.');
        const yeniKisiler = [sorumluId, vekilId].filter((k): k is string => !!k && k !== eski?.sorumluId && k !== eski?.vekilId);
        if (yeniKisiler.length !== await tx.user.count({ where: { id: { in: yeniKisiler }, isActive: true, isDeleted: false } })) throw new BadRequestException('Seçilen kişi artık çalışmıyor.');
        const bilgi = [...new Set((dto.bilgiEpostalari ?? []).map(e => e.trim()).filter(Boolean))];
        return { eski, veri: { name, code, type: dto.type, parentId, moduller: moduller.join(','), sorumluId, vekilId, eposta: dto.eposta || null, bilgiEpostalari: bilgi.length ? JSON.stringify(bilgi) : null } };
    }
}
