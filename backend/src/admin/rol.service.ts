import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { HAZIR_ROLLER, KAPSAMLI_YETKILER, YetkiKodu, YETKILER } from '../auth/permission-catalog';
import { AuditLogService } from '../common/logs/audit-log.service';
import { rolunAkislari } from '../common/akis-ayari/ek-durum';
import { PrismaService } from '../common/prisma.service';
import { RolDto, RolYetkileriDto, YeniRolDto } from './admin.dto';
import { gorevCakismasi, yetkiKumesi } from './yetki-farki';
import { YetkiTalebiService } from './yetki-talebi.service';

const kodla = (ad: string) => ad.toLocaleUpperCase('tr-TR').replace(/[ÇĞİÖŞÜÂ]/g, h => ({ Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U', Â: 'A' })[h]!).replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);

/** Roller. Hazır rollerin adı değişmez ve pasife alınmaz; yetkileri kuruma göre ayarlanabilir, varsayılana döndürülebilir. */
@Injectable()
export class RolService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private talepler: YetkiTalebiService) { }

    async liste() {
        const roller = await this.prisma.role.findMany({ include: { _count: { select: { permissions: true, users: { where: { user: { isDeleted: false, isActive: true } } } } } }, orderBy: { name: 'asc' } });
        return roller.map(r => ({ id: r.id, name: r.name, description: r.description, hazir: r.isSystem, aktif: !r.isDeleted, yetkiSayisi: r._count.permissions, kisiSayisi: r._count.users })).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    }

    /** Yetki listesi, katalogdaki modül ve işlem sırasıyla */
    private async yetkiler() {
        const kayitlar = new Map((await this.prisma.permission.findMany()).map(k => [`${k.module}:${k.action}`, k.id]));
        return YETKILER.filter(y => kayitlar.has(y.kod)).map(y => ({ id: kayitlar.get(y.kod)!, modul: y.modul, modulAdi: y.modulAdi, ad: y.ad, kapsamli: KAPSAMLI_YETKILER.includes(y.kod), kod: y.kod }));
    }

    async getir(id: string, user: any) {
        const r = await this.prisma.role.findUnique({
            where: { id }, include: { permissions: { include: { permission: true } }, users: { where: { user: { isDeleted: false } }, select: { user: { select: { id: true, displayName: true, title: true, department: true, photoUrl: true, isActive: true } } } } },
        });
        if (!r) throw new NotFoundException('Rol bulunamadı.');
        const [katalog, bekleyen, gecmis] = await Promise.all([this.yetkiler(), this.talepler.bekleyenler({ hedefRolId: id }), this.kayitlar.getHistory({ targetType: { in: ['Role', 'RolePermission'] }, targetId: id })]);
        const hazir = HAZIR_ROLLER.find(h => h.kod === r.code), kisiler = r.users.map(u => u.user).sort((a, b) => a.displayName.localeCompare(b.displayName, 'tr')), kendisi = kisiler.some(k => k.id === user.id);
        return {
            id: r.id, name: r.name, description: r.description, hazir: r.isSystem, aktif: !r.isDeleted, pasifNedeni: r.deleteReason, katalog: katalog.map(({ kod, ...y }) => y),
            yetkiler: r.permissions.map(p => ({ permissionId: p.permissionId, scope: KAPSAMLI_YETKILER.includes(`${p.permission.module}:${p.permission.action}` as YetkiKodu) ? p.scope : 'ALL' })),
            varsayilan: hazir ? katalog.filter(y => hazir.yetkiler.includes(y.kod)).map(y => ({ permissionId: y.id, scope: y.kapsamli ? hazir.kapsam : 'ALL' })) : null,
            cakisma: gorevCakismasi(yetkiKumesi(r.permissions)), kisiler, bekleyen, gecmis: gecmis.slice(0, 200), kendisi,
            islemler: { duzenle: !r.isDeleted && !kendisi && !bekleyen.length, ad: !r.isSystem && !r.isDeleted, pasif: !r.isSystem && !r.isDeleted && !kisiler.length, etkin: r.isDeleted, sil: !r.isSystem && !kisiler.length },
        };
    }

    private async adBos(name: string, haric?: string) {
        const ayni = (await this.prisma.role.findMany({ select: { id: true, name: true, isDeleted: true } })).find(r => r.id !== haric && r.name.toLocaleLowerCase('tr-TR') === name.toLocaleLowerCase('tr-TR'));
        if (ayni) throw new ConflictException(`${ayni.name} adında ${ayni.isDeleted ? 'pasif ' : ''}bir rol var.`);
    }

    async ekle({ name, description, kaynakId }: YeniRolDto) {
        await this.adBos(name);
        const kaynak = kaynakId ? await this.prisma.role.findUnique({ where: { id: kaynakId }, include: { permissions: true } }) : null;
        if (kaynakId && !kaynak) throw new BadRequestException('Örnek alınan rol bulunamadı.');
        let code = kodla(name) || 'ROL';
        for (let i = 2; await this.prisma.role.count({ where: { code } }); i++) code = `${kodla(name)}_${i}`;
        const rol = await this.prisma.role.create({
            data: { code, name, description: description || '', permissions: { create: kaynak?.permissions.map(({ permissionId, scope }) => ({ permissionId, scope })) ?? [] } }, select: { id: true },
        });
        await this.gunluk('Rol eklendi', `${name}${kaynak ? `, ${kaynak.name} rolünün yetkileriyle` : ''}.`, rol.id);
        return rol;
    }

    private async kurumRolu(id: string) {
        const r = await this.prisma.role.findUnique({ where: { id }, include: { _count: { select: { users: { where: { user: { isDeleted: false } } } } } } });
        if (!r) throw new NotFoundException('Rol bulunamadı.');
        if (r.isSystem) throw new BadRequestException('Hazır rolün adı değişmez, rol pasife alınmaz ve silinmez. Yetkilerini değiştirebilirsiniz.');
        return r;
    }

    private async akistaKullanilmiyor(kod: string) {
        const akislar = await rolunAkislari(this.prisma, kod);
        if (akislar.length) throw new ConflictException(`Bu rol iş akışında onay veriyor: ${akislar.join(', ')}. Önce Ayarlar > İş Akışları ekranından onayı başka bir role verin.`);
    }

    async guncelle(id: string, { name, description }: RolDto) {
        await this.kurumRolu(id);
        await this.adBos(name, id);
        await this.prisma.role.update({ where: { id }, data: { name, description: description || '' } });
        await this.gunluk('Rol bilgisi değiştirildi', `${name}.`, id);
        return { id };
    }

    yetkileriDegistir = (id: string, { yetkiler, gerekce }: RolYetkileriDto, user: any) => this.talepler.iste('YETKI', { rolId: id }, yetkiler ?? [], gerekce, user);

    async durumDegistir(id: string, aktif: boolean, gerekce: string, user: any) {
        const r = await this.kurumRolu(id);
        if (r.isDeleted === !aktif) return { id };
        if (!aktif && r._count.users) throw new ConflictException(`Bu rol ${r._count.users} kişide var. Önce kişilerin rolünü değiştirin.`);
        if (!aktif) await this.akistaKullanilmiyor(r.code);
        // Rol pasifken kimseye yetki vermez; yeniden etkinleşince eskiden kalan atamalar kendiliğinden geri gelmez.
        await this.prisma.role.update({ where: { id }, data: aktif ? { isDeleted: false, deletedAt: null, deletedBy: null, deleteReason: null, users: { deleteMany: {} } } : { isDeleted: true, deletedAt: new Date(), deletedBy: user.displayName, deleteReason: gerekce } });
        if (!aktif) await this.talepler.kapat({ hedefRolId: id }, 'Rol pasife alındı.', user.id);
        await this.gunluk(aktif ? 'Rol etkinleştirildi' : 'Rol pasife alındı', `${r.name}. Gerekçe: ${gerekce}`, id);
        return { id };
    }

    async sil(id: string, gerekce: string, user: any) {
        const r = await this.kurumRolu(id);
        if (r._count.users) throw new ConflictException(`Bu rol ${r._count.users} kişide var. Önce kişilerin rolünü değiştirin.`);
        await this.akistaKullanilmiyor(r.code);
        await this.talepler.kapat({ hedefRolId: id }, 'Rol silindi.', user.id);
        await this.prisma.role.delete({ where: { id } });
        await this.gunluk('Rol silindi', `${r.name}. Gerekçe: ${gerekce}`, id);
        return { id };
    }

    private gunluk = (action: string, details: string, targetId: string) => this.kayitlar.createLog({ action, details, targetType: 'Role', targetId });
}
