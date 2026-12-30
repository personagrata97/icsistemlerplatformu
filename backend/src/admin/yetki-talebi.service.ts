import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, YetkiTalebi } from '@prisma/client';
import { HesapService } from '../auth/hesap.service';
import { YETKI_KATALOGU, YetkiKodu, YetkiModulu } from '../auth/permission-catalog';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { TalepListesiDto } from './admin.dto';
import { gorevCakismasi, onayModulleri, YetkiFarki, yetkiFarki, yetkiKumesi, YetkiKumesi } from './yetki-farki';

export type TalepTuru = 'ROL' | 'YETKI' | 'SIFRE' | 'KULLANICI_ADI';
export const TALEP = { BEKLIYOR: 'Onay Bekliyor', ONAYLANDI: 'Onaylandı', REDDEDILDI: 'Reddedildi', GERI_CEKILDI: 'Geri Çekildi' } as const;
/** frontend/lib/erisim-api.ts ile aynı tutulur. */
export const TALEP_ADI: Record<TalepTuru, string> = { ROL: 'Kullanıcının rolleri', YETKI: 'Rolün yetkileri', SIFRE: 'Şifre sıfırlama', KULLANICI_ADI: 'Kullanıcı adı değişikliği' };
export type Hedef = { kullaniciId: string } | { rolId: string };
/** ROL: rol kimlikleri, YETKI: yetki kimliği ve kapsamı, KULLANICI_ADI: yeni ad */
export type YeniDeger = string[] | { permissionId: string; scope: string }[] | string | null;

const BILDIRIM_MODULU: Partial<Record<YetkiModulu, string>> = { AUDIT: 'audit', ETHICS: 'audit', CONTROL: 'control', RISK: 'risk', SANCTION: 'sanction', ADMIN: 'settings' };
const ONAYLAYAN_YETKILER = (Object.keys(BILDIRIM_MODULU) as YetkiModulu[]).map(m => `${m}:ROLE_APPROVE` as YetkiKodu);
const IZIN = { select: { scope: true, permission: { select: { id: true, module: true, action: true } } } } as const;
const modulAdlari = (l: YetkiModulu[]) => l.map(m => YETKI_KATALOGU[m].ad).join(', ');
interface Onay { modul: YetkiModulu; id: string; ad: string; tarih: string }
interface Hazir { hedefAd: string; once: string; ozet: string; fark: YetkiFarki; cakisma: string[]; moduller: YetkiModulu[]; haric: string[] }
type Onaylayan = { id: string; ad: string };

/**
 * Yetki veren her değişiklik buradan geçer. Verilen yetki hangi modülünse o modülün yöneticisi onaylar; modülde onaylayacak kimse yoksa
 * ikinci sistem yöneticisi onaylar. O da yoksa (kurulumdaki ilk kullanıcılar) değişiklik hemen uygulanır ve kayda geçer.
 * Yalnızca yetki kaldıran değişiklik beklemeden uygulanır.
 */
@Injectable()
export class YetkiTalebiService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService, private hesaplar: HesapService) { }

    // --- Değişikliğin etkisi ---
    private async rolIzinleri(rolIds: string[]): Promise<YetkiKumesi> {
        return yetkiKumesi((await this.prisma.role.findMany({ where: { id: { in: rolIds }, isDeleted: false }, select: { permissions: IZIN } })).flatMap(r => r.permissions));
    }

    /** Verilen rol ya da kullanıcı dışında rolleri yönetebilecek etkin biri var mı? */
    async rolYoneticisiKalir(haric: { rolId?: string; kullaniciId?: string }): Promise<boolean> {
        return (await this.prisma.userRole.count({
            where: {
                user: { isActive: true, isDeleted: false }, ...(haric.kullaniciId && { userId: { not: haric.kullaniciId } }),
                role: { isDeleted: false, ...(haric.rolId && { id: { not: haric.rolId } }), permissions: { some: { permission: { module: 'ADMIN', action: 'ROLE_MANAGE' } } } },
            },
        })) > 0;
    }
    private async yoneticiKalsin(kume: YetkiKumesi, haric: { rolId?: string; kullaniciId?: string }) {
        if (!kume.has('ADMIN:ROLE_MANAGE') && !(await this.rolYoneticisiKalir(haric))) throw new BadRequestException('Bu değişiklikten sonra rolleri yönetebilecek kimse kalmıyor. Bu yetkiyi önce başka birine verin.');
    }

    private async hazirla(tur: TalepTuru, hedef: Hedef, yeni: YeniDeger, isteyenId: string): Promise<Hazir> {
        if ('rolId' in hedef) return this.rolHazirla(hedef.rolId, yeni as { permissionId: string; scope: string }[], isteyenId);
        if (tur !== 'KULLANICI_ADI' && hedef.kullaniciId === isteyenId) throw new ForbiddenException(tur === 'ROL' ? 'Kendi rollerinizi değiştiremezsiniz. Değişikliği başka bir sistem yöneticisi yapabilir.' : 'Kendi şifrenizi hesabınızın menüsünden değiştirin.');
        const u = await this.prisma.user.findFirst({ where: { id: hedef.kullaniciId, isDeleted: false }, include: { roles: { where: { role: { isDeleted: false } }, include: { role: { select: { id: true, name: true } } } } } });
        if (!u) throw new NotFoundException('Kullanıcı bulunamadı.');
        const eskiIds = u.roles.map(r => r.roleId).sort(), simdi = await this.rolIzinleri(eskiIds), ortak = { hedefAd: u.displayName, haric: [u.id] };
        if (tur !== 'ROL') {
            // Hesabı ele geçiren kişi, sahibinin bütün yetkilerini almış olur.
            const fark = yetkiFarki(new Map(), simdi);
            return { ...ortak, once: tur === 'KULLANICI_ADI' ? u.username : '', ozet: tur === 'KULLANICI_ADI' ? `${u.username} yerine ${yeni}` : 'Yeni geçici şifre', fark, cakisma: [], moduller: onayModulleri(fark) };
        }
        const ids = [...new Set(yeni as string[])].sort(), roller = await this.prisma.role.findMany({ where: { id: { in: ids }, isDeleted: false }, select: { id: true, name: true } });
        if (roller.length !== ids.length) throw new BadRequestException('Seçilen rollerden biri kullanımda değil. Sayfayı yenileyip yeniden deneyin.');
        if (JSON.stringify(ids) === JSON.stringify(eskiIds)) throw new BadRequestException('Roller değişmedi.');
        const kume = await this.rolIzinleri(ids);
        await this.yoneticiKalsin(kume, { kullaniciId: u.id });
        const fark = yetkiFarki(simdi, kume);
        const eskiler = u.roles.map(r => r.role);
        const adlar = (l: { id: string; name: string }[], olmayan: { id: string }[]) => l.filter(r => !olmayan.some(o => o.id === r.id)).map(r => r.name).sort((a, b) => a.localeCompare(b, 'tr')).join(', ');
        const verilen = adlar(roller, eskiler), alinan = adlar(eskiler, roller);
        const ozet = [verilen && `Verilen rol: ${verilen}`, alinan && `Kaldırılan rol: ${alinan}`].filter(Boolean).join('. ');
        return { ...ortak, once: JSON.stringify(eskiIds), ozet, fark, cakisma: gorevCakismasi(kume), moduller: onayModulleri(fark) };
    }

    private async rolHazirla(rolId: string, yeni: { permissionId: string; scope: string }[], isteyenId: string): Promise<Hazir> {
        const [rol, tanimlar] = await Promise.all([
            this.prisma.role.findUnique({ where: { id: rolId }, include: { permissions: IZIN, users: { where: { user: { isDeleted: false } }, select: { userId: true } } } }),
            this.prisma.permission.findMany({ where: { id: { in: yeni.map(y => y.permissionId) } } }),
        ]);
        if (!rol || rol.isDeleted) throw new NotFoundException('Rol bulunamadı ya da pasif.');
        if (rol.users.some(u => u.userId === isteyenId)) throw new ForbiddenException('Kendi rolünüzün yetkilerini değiştiremezsiniz. Değişikliği başka bir sistem yöneticisi yapabilir.');
        if (tanimlar.length !== new Set(yeni.map(y => y.permissionId)).size || tanimlar.length !== yeni.length) throw new BadRequestException('Seçilen yetkilerden biri bulunamadı. Sayfayı yenileyip yeniden deneyin.');
        const once = yetkiKumesi(rol.permissions), sonra = yetkiKumesi(yeni.map(y => ({ scope: y.scope, permission: tanimlar.find(t => t.id === y.permissionId)! }))), fark = yetkiFarki(once, sonra);
        if (!fark.verilen.length && !fark.kaldirilan.length) throw new BadRequestException('Yetkiler değişmedi.');
        await this.yoneticiKalsin(sonra, { rolId });
        return {
            hedefAd: rol.name, once: JSON.stringify([...once].sort()), ozet: [fark.verilen.length && `${fark.verilen.length} yetki eklenmesi`, fark.kaldirilan.length && `${fark.kaldirilan.length} yetkinin kaldırılması`].filter(Boolean).join(', '),
            fark, cakisma: gorevCakismasi(sonra),
            // Kimsede olmayan rol, kişiye verilirken onaya gider.
            moduller: rol.users.length ? onayModulleri(fark) : [], haric: rol.users.map(u => u.userId),
        };
    }

    /** Modülün onayını verebilecekler; modülde kimse yoksa öteki sistem yöneticileri */
    private async onaylayanlar(modul: YetkiModulu, haric: string[]): Promise<Onaylayan[]> {
        const bul = async (m: YetkiModulu) => (await this.prisma.user.findMany({ where: { AND: [etkinYetkili(`${m}:ROLE_APPROVE` as YetkiKodu), { id: { notIn: haric } }] }, select: { id: true, displayName: true }, orderBy: { displayName: 'asc' } })).map(u => ({ id: u.id, ad: u.displayName }));
        const l = await bul(modul);
        return l.length || modul === 'ADMIN' ? l : bul('ADMIN');
    }
    private async gereken(h: Pick<Hazir, 'moduller' | 'haric'>, isteyenId: string) {
        const l = await Promise.all(h.moduller.map(async modul => ({ modul, kisiler: await this.onaylayanlar(modul, [...h.haric, isteyenId]) })));
        return l.filter(g => g.kisiler.length);
    }

    /** Kaydetmeden önce gösterilen özet: ne verilecek, ne kaldırılacak, kim onaylayacak */
    async onizle(tur: TalepTuru, hedef: Hedef, yeni: YeniDeger, isteyenId: string) {
        const h = await this.hazirla(tur, hedef, yeni, isteyenId);
        return { ...h.fark, cakisma: h.cakisma, onay: (await this.gereken(h, isteyenId)).map(g => ({ modul: YETKI_KATALOGU[g.modul].ad, kisiler: g.kisiler.map(k => k.ad) })) };
    }

    // --- Talep ---
    async iste(tur: TalepTuru, hedef: Hedef, yeni: YeniDeger, gerekce: string, user: any): Promise<{ onayda: boolean; geciciSifre?: string }> {
        const h = await this.hazirla(tur, hedef, yeni, user.id), kimlik = 'rolId' in hedef ? { hedefRolId: hedef.rolId } : { hedefKullaniciId: hedef.kullaniciId };
        if (await this.prisma.yetkiTalebi.count({ where: { ...kimlik, tur, durum: TALEP.BEKLIYOR } })) throw new ConflictException(`${h.hedefAd} için onay bekleyen bir talep var. Önce o talep sonuçlansın ya da geri çekilsin.`);
        const gereken = await this.gereken(h, user.id);
        if (!gereken.length) {
            const neden = h.moduller.length ? ' Onaylayacak ikinci bir yetkili olmadığı için hemen uygulandı.' : '';
            return { onayda: false, geciciSifre: await this.uygula(tur, hedef, yeni, h, `${h.hedefAd}: ${h.ozet}. Gerekçe: ${gerekce}${neden}`) };
        }
        const t = await this.prisma.yetkiTalebi.create({
            data: { tur, ...kimlik, hedefAd: h.hedefAd, once: h.once, sonra: JSON.stringify(yeni), fark: JSON.stringify({ ...h.fark, cakisma: h.cakisma, ozet: h.ozet }), moduller: h.moduller.join(','), gerekce, isteyenId: user.id }, select: { id: true },
        });
        await this.gunluk(hedef, 'Yetki değişikliği onaya gönderildi', `${TALEP_ADI[tur]}. ${h.hedefAd}: ${h.ozet}. Gerekçe: ${gerekce}`, h.fark);
        const gidecek = new Map<string, string>();
        for (const g of gereken) for (const k of g.kisiler) if (!gidecek.has(k.id)) gidecek.set(k.id, BILDIRIM_MODULU[g.modul]!);
        await Promise.all([...gidecek].map(([userId, module]) => this.bildirimler.create({ userId, module, category: 'Yetki talebi', type: 'warning', title: 'Onayınızı bekleyen yetki talebi', description: `${h.hedefAd}: ${TALEP_ADI[tur].toLocaleLowerCase('tr-TR')}. İsteyen: ${user.displayName}.`, link: `/settings/access-requests/${t.id}` })));
        return { onayda: true };
    }

    private async uygula(tur: TalepTuru, hedef: Hedef, yeni: YeniDeger, h: Hazir, ayrinti: string): Promise<string | undefined> {
        let geciciSifre: string | undefined, islem: string;
        if ('rolId' in hedef) {
            const satirlar = yeni as { permissionId: string; scope: string }[];
            await this.prisma.role.update({ where: { id: hedef.rolId }, data: { permissions: { deleteMany: {}, create: satirlar.map(({ permissionId, scope }) => ({ permissionId, scope })) } } });
            islem = 'Rolün yetkileri değiştirildi';
        } else if (tur === 'ROL') {
            const ids = yeni as string[], eski: string[] = JSON.parse(h.once);
            await this.prisma.user.update({ where: { id: hedef.kullaniciId }, data: { roles: { deleteMany: { roleId: { notIn: ids } }, create: ids.filter(i => !eski.includes(i)).map(roleId => ({ roleId })) } } });
            islem = 'Kullanıcının rolleri değiştirildi';
        } else if (tur === 'KULLANICI_ADI') {
            if (await this.prisma.user.count({ where: { username: yeni as string } })) throw new ConflictException('Bu kullanıcı adı kayıtlı.');
            await this.prisma.user.update({ where: { id: hedef.kullaniciId }, data: { username: yeni as string } });
            await this.hesaplar.oturumlariKapat(hedef.kullaniciId);
            islem = 'Kullanıcı adı değiştirildi';
        } else {
            geciciSifre = await this.hesaplar.geciciSifreVer(hedef.kullaniciId);
            islem = 'Şifre sıfırlandı';
        }
        await this.gunluk(hedef, islem, ayrinti, tur === 'ROL' || tur === 'YETKI' ? h.fark : undefined);
        if ('kullaniciId' in hedef && tur === 'ROL') await this.bildirimler.create({ userId: hedef.kullaniciId, module: 'settings', category: 'Hesabım', title: 'Rolleriniz değişti', description: `${h.ozet}.` });
        return geciciSifre;
    }

    private hedefi = (t: YetkiTalebi): Hedef => (t.hedefRolId ? { rolId: t.hedefRolId } : { kullaniciId: t.hedefKullaniciId! });

    /** Talebin görülen hâli: ekranda sunulacak işlemler sunucuda belirlenir. */
    private async sun(t: YetkiTalebi & { isteyen: { displayName: string }; kararVeren: { displayName: string } | null }, user: any) {
        const { cakisma = [], ozet = '', ...fark } = JSON.parse(t.fark), onaylar: Onay[] = JSON.parse(t.onaylar), bekliyor = t.durum === TALEP.BEKLIYOR;
        const moduller = t.moduller.split(',') as YetkiModulu[], haric = [t.isteyenId, ...(t.hedefKullaniciId ? [t.hedefKullaniciId] : bekliyor && t.hedefRolId ? (await this.prisma.userRole.findMany({ where: { roleId: t.hedefRolId }, select: { userId: true } })).map(u => u.userId) : [])];
        const onay = await Promise.all(moduller.map(async modul => {
            const verilen = onaylar.find(o => o.modul === modul), kisiler = bekliyor && !verilen ? await this.onaylayanlar(modul, haric) : [];
            return { modul: YETKI_KATALOGU[modul].ad, onaylayan: verilen?.ad ?? null, tarih: verilen?.tarih ?? null, kisiler: kisiler.map(k => k.ad), benim: kisiler.some(k => k.id === user.id) };
        }));
        return {
            id: t.id, tur: t.tur as TalepTuru, hedefAd: t.hedefAd, hedefKullaniciId: t.hedefKullaniciId, hedefRolId: t.hedefRolId, durum: t.durum, gerekce: t.gerekce, ozet, fark: fark as YetkiFarki, cakisma, onay,
            isteyen: t.isteyen.displayName, created_at: t.created_at, kararVeren: t.kararVeren?.displayName ?? null, kararNotu: t.kararNotu, kararTarihi: t.kararTarihi,
            onaylanir: onay.some(o => o.benim), geriCekilir: bekliyor && t.isteyenId === user.id,
        };
    }

    /** Sistem yöneticisi bütün talepleri, modül yöneticisi yalnızca kendi modülünün yetkisini ilgilendirenleri görür. */
    private gorunen(user: any): Prisma.YetkiTalebiWhereInput {
        if (yetkiliMi(user, 'ADMIN:USER_MANAGE', 'ADMIN:ROLE_MANAGE', 'ADMIN:ROLE_APPROVE')) return {};
        return { OR: ONAYLAYAN_YETKILER.filter(y => yetkiliMi(user, y)).map(y => ({ moduller: { contains: y.split(':')[0] } })) };
    }
    async liste(q: TalepListesiDto, user: any) {
        const { page, pageSize, skip, take } = parsePaginationParams(q), kisi = { select: { displayName: true } }, bol = (x?: string) => (x ?? '').split(',').filter(Boolean);
        const where: Prisma.YetkiTalebiWhereInput = { AND: [this.gorunen(user), bol(q.durum).length ? { durum: { in: bol(q.durum) } } : {}, bol(q.tur).length ? { tur: { in: bol(q.tur) } } : {}, q.ara ? { OR: [{ hedefAd: { contains: q.ara } }, { gerekce: { contains: q.ara } }, { isteyen: { displayName: { contains: q.ara } } }] } : {}] };
        const [satirlar, total, durumlar] = await Promise.all([
            this.prisma.yetkiTalebi.findMany({ where, orderBy: { created_at: q.sortDir === 'asc' ? 'asc' : 'desc' }, skip, take, include: { isteyen: kisi, kararVeren: kisi } }),
            this.prisma.yetkiTalebi.count({ where }), this.prisma.yetkiTalebi.groupBy({ by: ['durum'], where: this.gorunen(user), _count: { _all: true } }),
        ]);
        return { items: await Promise.all(satirlar.map(t => this.sun(t, user))), total, page, pageSize, ozet: Object.fromEntries(Object.values(TALEP).map(d => [d, durumlar.find(x => x.durum === d)?._count._all ?? 0])) };
    }
    private async bul(id: string, user: any) {
        const kisi = { select: { displayName: true } }, t = await this.prisma.yetkiTalebi.findFirst({ where: { AND: [{ id }, this.gorunen(user)] }, include: { isteyen: kisi, kararVeren: kisi } });
        if (!t) throw new NotFoundException('Talep bulunamadı.');
        return t;
    }
    getir = async (id: string, user: any) => this.sun(await this.bul(id, user), user);
    bekleyenler = async (hedef: Prisma.YetkiTalebiWhereInput) => (await this.prisma.yetkiTalebi.findMany({ where: { ...hedef, durum: TALEP.BEKLIYOR }, select: { id: true, tur: true, created_at: true } })).map(t => ({ ...t, ad: TALEP_ADI[t.tur as TalepTuru] }));

    async sonuclandir(id: string, islem: 'ONAYLA' | 'REDDET' | 'GERI_CEK', not: string | null | undefined, user: any): Promise<{ tamam: boolean; geciciSifre?: string }> {
        const t = await this.bul(id, user);
        if (t.durum !== TALEP.BEKLIYOR) throw new ConflictException(`Talep sonuçlanmış. Durumu: ${t.durum}.`);
        const hedef = this.hedefi(t), ad = TALEP_ADI[t.tur as TalepTuru], simdi = new Date();
        const gecis = async (data: Prisma.YetkiTalebiUncheckedUpdateManyInput) => {
            const { count } = await this.prisma.yetkiTalebi.updateMany({ where: { id, durum: TALEP.BEKLIYOR, onaylar: t.onaylar }, data });
            if (!count) throw new ConflictException('Talep siz bakarken değişti. Sayfayı yenileyin.');
        };
        if (islem === 'GERI_CEK') {
            if (t.isteyenId !== user.id) throw new ForbiddenException('Talebi yalnızca isteyen kişi geri çeker.');
            await gecis({ durum: TALEP.GERI_CEKILDI, kararVerenId: user.id, kararNotu: not || null, kararTarihi: simdi });
            await this.gunluk(hedef, 'Yetki talebi geri çekildi', `${ad}. ${t.hedefAd}.${not ? ` Not: ${not}` : ''}`);
            return { tamam: true };
        }
        const { onay } = await this.sun(t, user), moduller = t.moduller.split(',') as YetkiModulu[], benim = moduller.filter((_, i) => onay[i].benim);
        if (!benim.length) throw new ForbiddenException(t.isteyenId === user.id ? 'Kendi talebinizi onaylayamaz ya da reddedemezsiniz.' : 'Bu talebi sonuçlandırma yetkiniz yok.');
        if (islem === 'REDDET') {
            if ((not?.trim().length ?? 0) < 10) throw new BadRequestException('Ret gerekçesi için en az 10 karakter yazın.');
            await gecis({ durum: TALEP.REDDEDILDI, kararVerenId: user.id, kararNotu: not!.trim(), kararTarihi: simdi });
            await this.gunluk(hedef, 'Yetki talebi reddedildi', `${ad}. ${t.hedefAd}. Gerekçe: ${not!.trim()}`);
            await this.isteyeneBildir(t, 'warning', 'Yetki talebiniz reddedildi', `${t.hedefAd}. Gerekçe: ${not!.trim()}`);
            return { tamam: true };
        }
        // Onaylayan, gördüğü değişikliği onaylar; arada roller ya da yetkiler değiştiyse talep yeniden oluşturulur.
        const yeni = JSON.parse(t.sonra) as YeniDeger, h = await this.hazirla(t.tur as TalepTuru, hedef, yeni, t.isteyenId), gorulen = JSON.parse(t.fark) as YetkiFarki;
        if (h.once !== t.once || JSON.stringify([h.fark.verilen, h.fark.kaldirilan]) !== JSON.stringify([gorulen.verilen, gorulen.kaldirilan])) throw new ConflictException('Talep açıldıktan sonra roller ya da yetkiler değişmiş. Bu talebi reddedin, güncel hâliyle yeniden istensin.');
        const onaylar: Onay[] = [...JSON.parse(t.onaylar), ...benim.map(modul => ({ modul, id: user.id, ad: user.displayName, tarih: simdi.toISOString() }))];
        const kalan = (await this.gereken({ moduller: moduller.filter(m => !onaylar.some(o => o.modul === m)), haric: h.haric }, t.isteyenId)).map(g => g.modul);
        if (kalan.length) {
            await gecis({ onaylar: JSON.stringify(onaylar) });
            await this.gunluk(hedef, 'Yetki talebine onay verildi', `${ad}. ${t.hedefAd}. Onayı beklenen: ${modulAdlari(kalan)}.`);
            return { tamam: false };
        }
        await gecis({ durum: TALEP.ONAYLANDI, onaylar: JSON.stringify(onaylar), kararVerenId: user.id, kararTarihi: simdi });
        try {
            const geciciSifre = await this.uygula(t.tur as TalepTuru, hedef, yeni, h, `${h.hedefAd}: ${h.ozet}. İsteyen: ${t.isteyen.displayName}. Gerekçe: ${t.gerekce}`);
            await this.isteyeneBildir(t, 'success', 'Yetki talebiniz onaylandı', `${t.hedefAd}: ${ad.toLocaleLowerCase('tr-TR')} uygulandı.`);
            return { tamam: true, geciciSifre };
        } catch (e) {
            await this.prisma.yetkiTalebi.update({ where: { id }, data: { durum: TALEP.BEKLIYOR, onaylar: t.onaylar, kararVerenId: null, kararTarihi: null } });
            throw e;
        }
    }

    /** Hedefi kalmayan talepler (pasife alınan kullanıcı ya da rol) kapanır. */
    async kapat(hedef: Prisma.YetkiTalebiWhereInput, not: string, kararVerenId: string | null) {
        await this.prisma.yetkiTalebi.updateMany({ where: { ...hedef, durum: TALEP.BEKLIYOR }, data: { durum: TALEP.GERI_CEKILDI, kararNotu: not, kararVerenId, kararTarihi: new Date() } });
    }

    private isteyeneBildir = (t: YetkiTalebi, type: 'success' | 'warning', title: string, description: string) =>
        this.bildirimler.create({ userId: t.isteyenId, module: 'settings', category: 'Yetki talebi', type, title, description, link: `/settings/access-requests/${t.id}` });

    private gunluk(hedef: Hedef, action: string, details: string, fark?: YetkiFarki) {
        const adlar = (l: YetkiFarki['verilen']) => l.map(y => `${y.modulAdi}: ${y.ad}`);
        return this.kayitlar.createLog({
            action, details, ...('rolId' in hedef ? { targetType: 'Role', targetId: hedef.rolId } : { targetType: 'User', targetId: hedef.kullaniciId }),
            ...(fark && { changeData: { eklenenYetkiler: adlar(fark.verilen), kaldirilanYetkiler: adlar(fark.kaldirilan) } }),
        });
    }
}
