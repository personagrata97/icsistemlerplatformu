import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { LdapService } from '../auth/ldap.service';
import { HAZIR_ROLLER, ROL } from '../auth/permission-catalog';
import { yetkiliMi } from '../auth/permission.util';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { EkipUyesiDto, YeniEkipUyesiDto, YETKINLIKLER, YetkinlikDegerlendirmesiDto, YetkinlikModulu } from './ekip.dto';

export type EkipModulu = 'AUDIT' | 'CONTROL' | 'RISK' | 'SANCTION';

/** Modül yöneticisinin ekibine alabileceği rol ve ekibinde sayılması olağan olan diğer yetki alanları */
const EKIPLER: Record<EkipModulu, { ad: string; rol: string; alanlar: string[] }> = {
    AUDIT: { ad: 'Denetim ekibi', rol: ROL.MUFETTIS, alanlar: ['AUDIT', 'ETHICS', 'DOCUMENT'] },
    CONTROL: { ad: 'İç kontrol ekibi', rol: ROL.IC_KONTROL_UZMANI, alanlar: ['CONTROL', 'DOCUMENT'] },
    RISK: { ad: 'Risk ekibi', rol: ROL.RISK_UZMANI, alanlar: ['RISK', 'DOCUMENT'] },
    SANCTION: { ad: 'MASAK uyum ekibi', rol: ROL.UYUM_UZMANI, alanlar: ['SANCTION', 'DOCUMENT'] },
};
/** Birim portalından yanıt verebilmek kişiyi modülün ekibinden yapmaz. */
const BIRIM_YANITI = 'UNIT_RESPOND';

const ROLLER = { select: { role: { select: { name: true, isDeleted: true, permissions: { select: { permission: { select: { module: true, action: true } } } } } } } } as const;
const UYE = {
    id: true, username: true, displayName: true, title: true, department: true, email: true, phoneNumber: true, registerNumber: true, jobStartDate: true, isActive: true, certifications: true,
    roles: ROLLER,
} satisfies Prisma.UserSelect;
type Uye = Prisma.UserGetPayload<{ select: typeof UYE }>;

const sertifikalar = (ham: string | null): string[] => {
    if (!ham?.trim()) return [];
    try {
        const liste = JSON.parse(ham);
        if (Array.isArray(liste)) return liste.filter(s => typeof s === 'string' && s);
    } catch { /* eski kayıtlar virgülle ayrılmış metindir */ }
    return ham.split(',').map(s => s.trim()).filter(Boolean);
};
const izinler = (u: Pick<Uye, 'roles'>) => u.roles.filter(r => !r.role.isDeleted).flatMap(r => r.role.permissions.map(p => p.permission));

/**
 * İç sistemler modüllerinin ekipleri. Modül yöneticisi yalnızca kendi ekibindeki kişilerin bilgisini değiştirebilir;
 * başka bir modülde ya da sistem yönetiminde de görevi olan kişinin kaydı Ayarlar ekranından yönetilir.
 */
@Injectable()
export class EkipService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private ldap: LdapService) { }

    private uyelik(modul: EkipModulu): Prisma.UserWhereInput {
        return { isDeleted: false, roles: { some: { role: { isDeleted: false, permissions: { some: { permission: { module: modul, action: { not: BIRIM_YANITI } } } } } } } };
    }
    private baskaGorevi = (modul: EkipModulu, u: Pick<Uye, 'roles'>) => izinler(u).some(i => !EKIPLER[modul].alanlar.includes(i.module) && i.action !== BIRIM_YANITI);

    async liste(modul: EkipModulu) {
        const uyeler = await this.prisma.user.findMany({
            where: this.uyelik(modul), orderBy: { displayName: 'asc' },
            select: { ...UYE, trainings: { where: { isDeleted: false, status: 'Tamamlandı' }, select: { hours: true } } },
        });
        return uyeler.map(({ roles, trainings, certifications, ...u }) => ({
            ...u, certifications: sertifikalar(certifications), egitimSaati: trainings.reduce((t, e) => t + (e.hours ?? 0), 0),
            roller: roles.filter(r => !r.role.isDeleted).map(r => r.role.name), duzenlenebilir: !this.baskaGorevi(modul, { roles }),
        }));
    }

    ekipteMi = async (id: string, ...moduller: EkipModulu[]) => moduller.length > 0 && (await this.prisma.user.count({ where: { id, OR: moduller.map(m => this.uyelik(m)) } })) > 0;

    /** Ekipte olmayan kişi "bulunamadı" sayılır; yönetici, kimliğini bildiği başka kullanıcılara ulaşamaz. */
    async uyeBul(modul: EkipModulu, id: string): Promise<Uye> {
        const u = await this.prisma.user.findFirst({ where: { id, ...this.uyelik(modul) }, select: UYE });
        if (!u) throw new NotFoundException('Personel ekibinizde bulunamadı.');
        if (this.baskaGorevi(modul, u)) throw new ForbiddenException('Bu kişinin başka modülde de görevi var; bilgilerini sistem yöneticisi değiştirebilir.');
        return u;
    }

    private alanlar(dto: EkipUyesiDto) {
        return {
            displayName: dto.displayName, title: dto.title || null, registerNumber: dto.registerNumber || null, email: dto.email || null, phoneNumber: dto.phoneNumber || null,
            jobStartDate: dto.jobStartDate?.slice(0, 10) || null, certifications: JSON.stringify([...new Set((dto.certifications ?? []).map(s => s.trim()).filter(Boolean))]),
        };
    }

    /** Yeni kişi yöneticinin birimine ve modülün uzman rolüne eklenir; daha geniş yetkiyi sistem yöneticisi verir. */
    async ekle(modul: EkipModulu, dto: YeniEkipUyesiDto, yoneticiId: string) {
        const username = dto.username.toLowerCase();
        const { ad, rol } = EKIPLER[modul];
        const [mevcut, yonetici, role] = await Promise.all([
            this.prisma.user.findUnique({ where: { username }, select: { id: true } }),
            this.prisma.user.findUniqueOrThrow({ where: { id: yoneticiId }, select: { department: true } }),
            this.prisma.role.findFirst({ where: { code: rol, isDeleted: false }, select: { id: true, name: true } }),
        ]);
        if (mevcut) throw new ConflictException('Bu kullanıcı adı kayıtlı. Kişiyi ekibinize almak için sistem yöneticisinden rol tanımlamasını isteyin.');
        if (!role) throw new BadRequestException(`${HAZIR_ROLLER.find(r => r.kod === rol)?.ad ?? 'Uzman'} rolü bulunamadı; sistem yöneticisine başvurun.`);
        const u = await this.prisma.user.create({
            data: { ...this.alanlar(dto), username, department: yonetici.department, isAdUser: this.ldap.etkin, roles: { create: { roleId: role.id } } }, select: { id: true },
        });
        await this.kayitlar.createLog({ action: 'Personel eklendi', details: `${ad}: ${dto.displayName} (${username}), ${role.name} rolüyle eklendi.`, targetType: 'Staff', targetId: u.id });
        return u;
    }

    async guncelle(modul: EkipModulu, id: string, dto: EkipUyesiDto) {
        await this.uyeBul(modul, id);
        await this.prisma.user.update({ where: { id }, data: this.alanlar(dto), select: { id: true } });
        await this.kayitlar.createLog({ action: 'Personel bilgisi değiştirildi', details: `${EKIPLER[modul].ad}: ${dto.displayName}.`, targetType: 'Staff', targetId: id });
        return { id };
    }

    async durumDegistir(modul: EkipModulu, id: string, aktif: boolean, yoneticiId: string) {
        if (id === yoneticiId) throw new ForbiddenException('Kendi hesabınızı pasife alamazsınız.');
        const u = await this.uyeBul(modul, id);
        if (u.isActive === aktif) return { id };
        await this.prisma.user.update({ where: { id }, data: { isActive: aktif, departureDate: aktif ? null : new Date().toISOString().slice(0, 10) }, select: { id: true } });
        await this.kayitlar.createLog({ action: aktif ? 'Personel yeniden etkinleştirildi' : 'Personel pasife alındı', details: `${EKIPLER[modul].ad}: ${u.displayName}.`, targetType: 'Staff', targetId: id });
        return { id };
    }

    /** Puanlar kişiseldir: ekibi yöneten herkesinkini, diğerleri yalnızca kendisininkini görür. */
    async yetkinlikler(modul: YetkinlikModulu, user: any) {
        const yonetici = yetkiliMi(user, `${modul}:STAFF_MANAGE`);
        const [uyeler, kayitlar] = await Promise.all([
            this.prisma.user.findMany({
                where: { ...this.uyelik(modul), isActive: true, ...(!yonetici && { id: user.id }) }, orderBy: { displayName: 'asc' },
                select: {
                    id: true, displayName: true, title: true, registerNumber: true, certifications: true,
                    trainings: { where: { isDeleted: false, status: 'Tamamlandı', endDate: { gte: new Date(new Date().getFullYear() - 1, 0, 1) } }, orderBy: { endDate: 'desc' }, select: { name: true, hours: true, endDate: true } },
                },
            }),
            this.prisma.yetkinlikPuani.findMany({ where: { modul, ...(!yonetici && { userId: user.id }) }, orderBy: { tarih: 'asc' }, select: { userId: true, alan: true, puan: true, tarih: true } }),
        ]);
        const son = new Map<string, { puanlar: Record<string, number>; tarih: Date }>();
        for (const k of kayitlar) son.set(k.userId, { puanlar: { ...son.get(k.userId)?.puanlar, [k.alan]: k.puan }, tarih: k.tarih });
        return {
            alanlar: YETKINLIKLER[modul],
            ekip: uyeler.map(({ trainings, certifications, ...u }) => ({ ...u, certifications: sertifikalar(certifications), egitimler: trainings, puanlar: son.get(u.id)?.puanlar ?? {}, sonDegerlendirme: son.get(u.id)?.tarih ?? null })),
        };
    }

    async yetkinlikGecmisi(modul: YetkinlikModulu, id: string, user: any) {
        if (id !== user.id && !yetkiliMi(user, `${modul}:STAFF_MANAGE`)) throw new ForbiddenException('Yalnızca kendi değerlendirme geçmişinizi görebilirsiniz.');
        const kayitlar = await this.prisma.yetkinlikPuani.findMany({
            where: { modul, userId: id }, orderBy: [{ tarih: 'asc' }, { id: 'asc' }], select: { id: true, alan: true, puan: true, gerekce: true, tarih: true, degerlendiren: { select: { displayName: true } } },
        });
        const onceki: Record<string, number> = {};
        return kayitlar.map(({ degerlendiren, ...k }) => {
            const satir = { ...k, onceki: onceki[k.alan] ?? null, degerlendiren: degerlendiren?.displayName ?? null };
            onceki[k.alan] = k.puan;
            return satir;
        }).reverse();
    }

    async yetkinlikDegerlendir(modul: YetkinlikModulu, id: string, dto: YetkinlikDegerlendirmesiDto, user: any) {
        if (id === user.id) throw new ForbiddenException('Kendi yetkinliğinizi değerlendiremezsiniz.');
        if (!(await this.ekipteMi(id, modul))) throw new NotFoundException('Personel ekibinizde bulunamadı.');
        const tanimli = new Set(YETKINLIKLER[modul].map(y => y.alan));
        if (dto.puanlar.some(p => !tanimli.has(p.alan)) || new Set(dto.puanlar.map(p => p.alan)).size !== dto.puanlar.length) throw new BadRequestException('Yetkinlik alanlarını kontrol edin.');
        const gecerli = Object.fromEntries((await this.prisma.yetkinlikPuani.findMany({ where: { modul, userId: id }, orderBy: { tarih: 'asc' }, select: { alan: true, puan: true } })).map(k => [k.alan, k.puan]));
        const degisen = dto.puanlar.filter(p => gecerli[p.alan] !== p.puan);
        if (!degisen.length) throw new BadRequestException('Değişen bir puan yok.');
        await this.prisma.yetkinlikPuani.createMany({ data: degisen.map(p => ({ userId: id, modul, alan: p.alan, puan: p.puan, gerekce: dto.gerekce, degerlendirenId: user.id })) });
        return { id };
    }
}
