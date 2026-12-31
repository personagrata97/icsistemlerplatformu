import { bugunYaz } from '../common/tarih';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { HesapService } from '../auth/hesap.service';
import { LdapService } from '../auth/ldap.service';
import { ROL } from '../auth/permission-catalog';
import { yetkiliMi } from '../auth/permission.util';
import { SIFRE } from '../auth/session-policy';
import { aramaKosulu } from '../common/arama';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { acikIsler, devirBildir } from '../ekip/acik-isler';
import { kimlikTekil } from '../ekip/kimlik';
import { HESAP_DURUMLARI, KullaniciAdiDto, KullaniciDto, KullaniciListesiDto, KullaniciRolleriDto, YeniKullaniciDto } from './admin.dto';
import { gorevCakismasi, yetkiKumesi, yetkiSatirlari } from './yetki-farki';
import { YetkiTalebiService } from './yetki-talebi.service';

/** Bu kadar gündür girilmeyen hesap "kullanılmıyor" sayılır. */
const KULLANILMAYAN_GUN = 90;
const HESAP = {
    id: true, username: true, displayName: true, title: true, department: true, registerNumber: true, email: true, phoneNumber: true, jobStartDate: true, photoUrl: true,
    isActive: true, isAdUser: true, lastLoginAt: true, createdAt: true, lockedUntil: true, geciciSifreBitis: true, departureDate: true, separationReason: true,
    roles: { where: { role: { isDeleted: false } }, select: { role: { select: { id: true, name: true } } } },
} satisfies Prisma.UserSelect;
type Hesap = Prisma.UserGetPayload<{ select: typeof HESAP }>;
const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);
/** Kişinin adının geçtiği bütün kayıtlar; rolleri, oturumları ve bildirimleri sayılmaz. */
const BAGLAR = Prisma.dmmf.datamodel.models.find(m => m.name === 'User')!.fields.filter(f => f.isList && f.kind === 'object' && !['roles', 'sessions', 'notifications'].includes(f.name)).map(f => f.name);

/** Kullanıcı hesapları. Yetki veren işlemler YetkiTalebiService üzerinden onaya gider. */
@Injectable()
export class KullaniciService {
    constructor(
        private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService,
        private hesaplar: HesapService, private ldap: LdapService, private talepler: YetkiTalebiService,
    ) { }

    private kosul(durum: string): Prisma.UserWhereInput {
        const simdi = new Date(), sinir = new Date(simdi.getTime() - KULLANILMAYAN_GUN * 86400_000);
        switch (durum) {
            case 'ETKIN': return { isActive: true };
            case 'PASIF': return { isActive: false };
            case 'KILITLI': return { isActive: true, lockedUntil: { gt: simdi } };
            case 'GIRMEDI': return { isActive: true, lastLoginAt: null };
            case 'KULLANILMIYOR': return { isActive: true, lastLoginAt: { lt: sinir } };
            default: return { id: '' };
        }
    }
    private sun = ({ roles, lockedUntil, ...u }: Hesap) => ({ ...u, kilitli: !!lockedUntil && lockedUntil > new Date(), roller: roles.map(r => r.role).sort((a, b) => a.name.localeCompare(b.name, 'tr')) });

    async liste(q: KullaniciListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(q), var_: Prisma.UserWhereInput = { isDeleted: false }, durumlar = bol(q.durum), roller = bol(q.rol), birimler = bol(q.birim);
        const where: Prisma.UserWhereInput = {
            AND: [
                var_, durumlar.length ? { OR: durumlar.map(d => this.kosul(d)) } : {}, birimler.length ? { department: { in: birimler } } : {},
                roller.length ? { OR: [{ roles: { some: { roleId: { in: roller } } } }, ...(roller.includes('YOK') ? [{ roles: { none: { role: { isDeleted: false } } } }] : [])] } : {},
                aramaKosulu(q.ara, ['displayName', 'username', 'registerNumber', 'email', 'title']),
            ],
        };
        const yon = q.sortDir === 'desc' ? 'desc' as const : 'asc' as const, alan = ['displayName', 'username', 'department', 'lastLoginAt'].includes(q.sortBy ?? '') ? q.sortBy! : 'displayName';
        const [satirlar, total, sayilar, roller_, birimler_] = await Promise.all([
            this.prisma.user.findMany({ where, select: HESAP, orderBy: [{ [alan]: yon }, { id: 'asc' }], skip, take }),
            this.prisma.user.count({ where }),
            Promise.all(HESAP_DURUMLARI.map(d => this.prisma.user.count({ where: { AND: [var_, this.kosul(d)] } }))),
            this.prisma.role.findMany({ where: { isDeleted: false }, select: { id: true, name: true } }),
            this.prisma.user.groupBy({ by: ['department'], where: { isDeleted: false, department: { not: null } } }),
        ]);
        return {
            items: satirlar.map(this.sun), total, page, pageSize, ozet: Object.fromEntries(HESAP_DURUMLARI.map((d, i) => [d, sayilar[i]])),
            roller: roller_.sort((a, b) => a.name.localeCompare(b.name, 'tr')), birimler: birimler_.map(b => b.department!).filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr')),
        };
    }

    /** Hesap penceresinin seçenekleri: birimler organizasyondan, ünvanlar ünvan listesinden */
    async secenekler() {
        const [birimler, titles, roller] = await Promise.all([
            this.prisma.orgUnit.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
            this.prisma.jobTitle.findMany({ where: { isActive: true }, select: { name: true }, orderBy: { name: 'asc' } }),
            this.prisma.role.findMany({ where: { isDeleted: false }, select: { id: true, name: true, description: true }, orderBy: { name: 'asc' } }),
        ]);
        // Veritabanı Türkçe harfleri sona atar; sıra burada kurulur.
        const sirala = <T extends { name: string }>(l: T[]) => l.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
        return { birimler: sirala(birimler), titles: sirala(titles).map(u => u.name), roller: sirala(roller), sirketHesabi: this.ldap.etkin, geciciSaat: SIFRE.geciciSaat };
    }

    private async bul(id: string): Promise<Hesap> {
        const u = await this.prisma.user.findFirst({ where: { id, isDeleted: false }, select: HESAP });
        if (!u) throw new NotFoundException('Kullanıcı bulunamadı.');
        return u;
    }

    async getir(id: string, user: any) {
        const u = await this.bul(id);
        const [izinler, bekleyen, gecmis, oturum, isler, baglar, birim] = await Promise.all([
            this.prisma.rolePermission.findMany({ where: { role: { isDeleted: false, users: { some: { userId: id } } } }, select: { scope: true, permission: { select: { module: true, action: true } } } }),
            this.talepler.bekleyenler({ hedefKullaniciId: id }),
            // Giriş ve çıkışlar İşlem Kayıtları'ndadır; burada hesaba yapılan değişiklikler görünür.
            this.kayitlar.getHistory({ targetId: id, targetType: { in: ['User', 'Staff', 'Auth', 'UserRole'] }, kind: { not: 'login' } }),
            this.prisma.userSession.count({ where: { userId: id, expiresAt: { gt: new Date() } } }),
            acikIsler(this.prisma, id), this.bagSayisi(id), u.department ? this.prisma.orgUnit.findFirst({ where: { name: u.department }, select: { id: true } }) : null,
        ]);
        const kume = yetkiKumesi(izinler), kendisi = user.id === id;
        return {
            ...this.sun(u), birimId: birim?.id ?? null, yetkiler: yetkiSatirlari(kume), cakisma: gorevCakismasi(kume), bekleyen, gecmis: gecmis.slice(0, 200), acikOturum: oturum,
            // Etik bildirimi olan kişi sistem yöneticisine gösterilmez.
            acikIsler: isler.filter(i => i.modul !== 'ETHICS').map(({ ad, sayi }) => ({ ad, sayi })),
            islemler: {
                rol: !kendisi && u.isActive, sifre: !kendisi && u.isActive && !(this.ldap.etkin && u.isAdUser), sirketeBagla: this.ldap.etkin && !u.isAdUser, kullaniciAdi: true, kilitAc: !!u.lockedUntil && u.lockedUntil > new Date(),
                oturumKapat: !kendisi && oturum > 0, pasif: !kendisi && u.isActive, etkin: !u.isActive, sil: !kendisi && !u.lastLoginAt && !baglar,
            },
        };
    }

    private async bagSayisi(id: string): Promise<number> {
        // Veritabanı tek sorguda sınırlı sayıda tablo birleştirir; bağlar parça parça sayılır.
        const parcalar = Array.from({ length: Math.ceil(BAGLAR.length / 20) }, (_, i) => BAGLAR.slice(i * 20, i * 20 + 20));
        const sayilar = await Promise.all(parcalar.map(p => this.prisma.user.findUniqueOrThrow({ where: { id }, select: { _count: { select: Object.fromEntries(p.map(b => [b, true])) as Prisma.UserCountOutputTypeSelect } } })));
        return sayilar.flatMap(s => Object.values(s._count as Record<string, number>)).reduce((a, b) => a + b, 0);
    }

    private async alanlar({ birimId, ...d }: KullaniciDto, haric?: string) {
        const birim = birimId ? await this.prisma.orgUnit.findFirst({ where: { id: birimId, isActive: true }, select: { name: true } }) : null;
        if (birimId && !birim) throw new BadRequestException('Seçilen birim kullanımda değil.');
        await kimlikTekil(this.prisma, d, haric);
        return { displayName: d.displayName, title: d.title || null, registerNumber: d.registerNumber || null, email: d.email || null, phoneNumber: d.phoneNumber || null, jobStartDate: d.jobStartDate?.slice(0, 10) || null, department: birim?.name ?? null };
    }

    async ekle(dto: YeniKullaniciDto, user: any) {
        const { username: ad, yerel = !this.ldap.etkin, roller = [], gerekce, ...bilgi } = dto, username = ad.toLowerCase();
        if (!yerel && !this.ldap.etkin) throw new BadRequestException('Şirket hesabıyla giriş kapalı. Yerel hesap seçin.');
        if (yerel && this.ldap.etkin && (gerekce?.length ?? 0) < 10) throw new BadRequestException('Yerel hesap yalnızca acil durum içindir. Gerekçesini en az 10 karakterle yazın.');
        if (roller.length && !yetkiliMi(user, 'ADMIN:USER_MANAGE')) throw new ForbiddenException('Rol verme yetkiniz yok.');
        if (await this.prisma.user.count({ where: { username } })) throw new ConflictException('Bu kullanıcı adı kayıtlı.');
        if (!yerel) await this.ldap.hesapAcikOlmali(username);
        const data = await this.alanlar(bilgi);
        const gecici = yerel ? await this.hesaplar.yeniGeciciSifre() : null;
        const { id } = await this.prisma.user.create({ data: { ...data, username, isAdUser: true, ...gecici?.alanlar }, select: { id: true } });
        await this.gunluk('Kullanıcı eklendi', `${dto.displayName} (${username}), ${yerel ? 'yerel hesap' : 'şirket hesabı'}.${gerekce ? ` Gerekçe: ${gerekce}` : ''}`, id);
        const rol = roller.length ? await this.talepler.iste('ROL', { kullaniciId: id }, roller, gerekce || 'Yeni kullanıcı', user) : { onayda: false };
        return { id, geciciSifre: gecici?.sifre, onayda: rol.onayda };
    }

    async guncelle(id: string, dto: KullaniciDto) {
        await this.bul(id);
        const data = await this.alanlar(dto, id);
        await this.prisma.user.update({ where: { id }, data });
        await this.gunluk('Kullanıcı bilgisi değiştirildi', `${data.displayName}.`, id);
        return { id };
    }

    rolleriDegistir = (id: string, { roller, gerekce }: KullaniciRolleriDto, user: any) => this.talepler.iste('ROL', { kullaniciId: id }, roller ?? [], gerekce, user);

    /** Kişinin rollerine Birim Kullanıcısı rolünü ekler; başka rollerine dokunmaz. */
    async yanitYetkisiVer(id: string, gerekce: string, user: any) {
        const [rol, eski] = await Promise.all([
            this.prisma.role.findFirst({ where: { code: ROL.BIRIM, isDeleted: false }, select: { id: true } }),
            this.prisma.userRole.findMany({ where: { userId: id, role: { isDeleted: false } }, select: { roleId: true } }),
        ]);
        if (!rol) throw new BadRequestException('Birim Kullanıcısı rolü pasif. Önce Roller ekranından etkinleştirin.');
        return this.talepler.iste('ROL', { kullaniciId: id }, [...eski.map(r => r.roleId), rol.id], gerekce, user);
    }

    async kullaniciAdiDegistir(id: string, { username, gerekce }: KullaniciAdiDto, user: any) {
        const ad = username.toLowerCase();
        const u = await this.bul(id);
        if (u.username === ad) throw new BadRequestException('Kullanıcı adı değişmedi.');
        if (await this.prisma.user.count({ where: { username: ad } })) throw new ConflictException('Bu kullanıcı adı kayıtlı.');
        if (u.isAdUser) await this.ldap.hesapAcikOlmali(ad);
        return this.talepler.iste('KULLANICI_ADI', { kullaniciId: id }, ad, gerekce, user);
    }

    async sifreSifirla(id: string, gerekce: string, user: any) {
        const u = await this.bul(id);
        if (!u.isActive) throw new BadRequestException('Pasif hesabın şifresi sıfırlanmaz. Önce hesabı etkinleştirin.');
        if (this.ldap.etkin && u.isAdUser) throw new BadRequestException('Şirket hesabının şifresi burada değil, şirketin dizininde sıfırlanır.');
        return this.talepler.iste('SIFRE', { kullaniciId: id }, null, gerekce, user);
    }

    /** Yerel hesap bundan sonra şirket hesabıyla açılır; platformdaki şifresi silinir. */
    async sirketeBagla(id: string) {
        const u = await this.bul(id);
        if (!this.ldap.etkin) throw new BadRequestException('Şirket hesabıyla giriş açık değil.');
        if (u.isAdUser) return { id };
        await this.ldap.hesapAcikOlmali(u.username);
        await this.prisma.user.update({ where: { id }, data: { isAdUser: true, passwordHash: null, geciciSifreBitis: null, failedLoginAttempts: 0, lockedUntil: null } });
        await this.hesaplar.oturumlariKapat(id);
        await this.gunluk('Şirket hesabına bağlandı', `${u.displayName} (${u.username}) bundan sonra şirket hesabıyla giriş yapar.`, id);
        return { id };
    }

    async kilitAc(id: string) {
        const u = await this.bul(id);
        await this.prisma.user.update({ where: { id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
        await this.gunluk('Hesap kilidi açıldı', `${u.displayName} (${u.username}).`, id);
        return { id };
    }

    async oturumKapat(id: string, user: any) {
        if (id === user.id) throw new ForbiddenException('Kendi oturumunuzu çıkış yaparak kapatın.');
        const u = await this.bul(id), sayi = await this.hesaplar.oturumlariKapat(id);
        await this.gunluk('Açık oturumlar kapatıldı', `${u.displayName}: ${sayi} oturum.`, id);
        return { sayi };
    }

    async durumDegistir(id: string, aktif: boolean, gerekce: string, user: { id: string | null }) {
        if (id === user.id) throw new ForbiddenException('Kendi hesabınızı pasife alamazsınız.');
        const u = await this.bul(id);
        if (u.isActive === aktif) return { id };
        if (aktif && u.isAdUser) await this.ldap.hesapAcikOlmali(u.username);
        if (!aktif && !(await this.talepler.rolYoneticisiKalir({ kullaniciId: id }))) throw new BadRequestException('Bu kişi pasife alınırsa rolleri yönetebilecek kimse kalmıyor. Bu yetkiyi önce başka birine verin.');
        await this.prisma.user.update({ where: { id }, data: { isActive: aktif, departureDate: aktif ? null : bugunYaz(), separationReason: aktif ? null : gerekce } });
        await this.gunluk(aktif ? 'Kullanıcı etkinleştirildi' : 'Kullanıcı pasife alındı', `${u.displayName} (${u.username}). Gerekçe: ${gerekce}`, id);
        if (!aktif) {
            await this.hesaplar.oturumlariKapat(id);
            await this.talepler.kapat({ hedefKullaniciId: id }, 'Kullanıcı pasife alındı.', user.id);
            await devirBildir(this.bildirimler, { id, ad: u.displayName }, await acikIsler(this.prisma, id));
        }
        return { id };
    }

    /** Şirket dizininde kapatılan hesap platformda da pasife alınır, açık oturumları kapanır. */
    @ZamanlanmisGorev('5 * * * *', 'Kapatılan şirket hesapları')
    async kapananlariPasifeAl() {
        if (!this.ldap.izlenir) return;
        const kapali = await this.ldap.kapaliHesaplar();
        if (!kapali.size) return;
        const kisiler = (await this.prisma.user.findMany({ where: { isAdUser: true, isActive: true, isDeleted: false }, select: { id: true, username: true, displayName: true } })).filter(k => kapali.has(k.username.toLowerCase()));
        const alinanlar: string[] = [];
        for (const k of kisiler) {
            // Rolleri yönetecek son kişi pasife alınmaz. Dizin girişine izin vermediği için oturumunu kapatmak yeter.
            const sonYonetici = await this.durumDegistir(k.id, false, 'Şirket hesabı kapatıldı.', { id: null }).then(() => false, e => { if (e instanceof BadRequestException) return true; throw e; });
            if (sonYonetici) await this.hesaplar.oturumlariKapat(k.id); else alinanlar.push(k.displayName);
        }
        if (alinanlar.length) await this.bildirimler.notifyByPermission('ADMIN:USER_MANAGE', {
            title: 'Şirket hesabı kapatılan kişiler pasife alındı', description: `${alinanlar.join(', ')}. Üzerlerindeki açık işleri devredin.`, type: 'warning', category: 'Kullanıcı', module: 'settings', link: '/settings/users',
        });
    }

    /** Yanlış açılmış hesap silinir. Bir kez giriş yapılmış ya da adı bir kayda geçmiş hesap silinmez, pasife alınır. */
    async sil(id: string, gerekce: string, user: any) {
        if (id === user.id) throw new ForbiddenException('Kendi hesabınızı silemezsiniz.');
        const u = await this.bul(id);
        if (u.lastLoginAt || await this.bagSayisi(id)) throw new ConflictException('Bu hesapla daha önce giriş yapılmış, silinemez. Pasife alabilirsiniz.');
        await this.talepler.kapat({ hedefKullaniciId: id }, 'Hesap silindi.', user.id);
        await this.prisma.user.delete({ where: { id } });
        await this.gunluk('Kullanıcı silindi', `${u.displayName} (${u.username}). Gerekçe: ${gerekce}`, id);
        return { id };
    }

    private gunluk = (action: string, details: string, targetId: string) => this.kayitlar.createLog({ action, details, targetType: 'User', targetId });
}
