import { PrismaClient } from '@prisma/client';
import { ESKI_YETKI_KARSILIGI, HAZIR_ROLLER, YETKILER, YetkiKodu } from './permission-catalog';

export interface EsitlemeSonucu { eklenenYetki: number; kaldirilanYetki: string[]; eklenenRol: string[]; tasinanRol: string[]; tasinanKullanici: number }

/**
 * Veritabanındaki yetki ve rolleri katalogla eşitler. Tekrar çalıştırılabilir; değişiklik yoksa yazma yapmaz.
 * - Katalogdaki yeni yetki eklenir ve onu içeren hazır rollere verilir; yöneticinin rollerde yaptığı diğer değişiklikler korunur.
 * - Eski rol kodlarının kullanıcıları yeni role taşınır, eski rol kaldırılır.
 * - Katalogdan çıkmış yetki, özel rollerde karşılığıyla değiştirilip silinir.
 */
export async function yetkileriEsitle(prisma: PrismaClient): Promise<EsitlemeSonucu> {
    return prisma.$transaction(async tx => {
        const sonuc: EsitlemeSonucu = { eklenenYetki: 0, kaldirilanYetki: [], eklenenRol: [], tasinanRol: [], tasinanKullanici: 0 };

        const kayitli = new Map((await tx.permission.findMany()).map(p => [`${p.module}:${p.action}`, p]));
        const yeniler = new Set<YetkiKodu>();
        for (const y of YETKILER) {
            const var_ = kayitli.get(y.kod);
            if (!var_) {
                kayitli.set(y.kod, await tx.permission.create({ data: { module: y.modul, action: y.islem, description: y.ad } }));
                yeniler.add(y.kod);
            } else if (var_.description !== y.ad) {
                await tx.permission.update({ where: { id: var_.id }, data: { description: y.ad } });
            }
        }
        sonuc.eklenenYetki = yeniler.size;
        const yetkiId = (kod: YetkiKodu) => kayitli.get(kod)!.id;

        const roller = await tx.role.findMany({ include: { users: true, permissions: true } });
        const kaldirilacak = new Set<string>();
        for (const tanim of HAZIR_ROLLER) {
            let rol = roller.find(r => r.code === tanim.kod);
            const mevcut = new Set(rol?.permissions.map(p => p.permissionId));
            const verilecek = rol ? tanim.yetkiler.filter(k => yeniler.has(k)) : tanim.yetkiler;
            if (!rol) {
                const yeni = await tx.role.create({ data: { code: tanim.kod, name: tanim.ad, description: tanim.aciklama, isSystem: true } });
                rol = { ...yeni, users: [], permissions: [] };
                sonuc.eklenenRol.push(tanim.kod);
            } else if (rol.name !== tanim.ad || rol.description !== tanim.aciklama) {
                // Hazır rolün adı ve açıklaması ekrandan değişmez; katalogdaki hâli geçerlidir.
                await tx.role.update({ where: { id: rol.id }, data: { name: tanim.ad, description: tanim.aciklama } });
            }
            const eksik = verilecek.map(yetkiId).filter(id => !mevcut.has(id));
            if (eksik.length) {
                await tx.rolePermission.createMany({ data: eksik.map(permissionId => ({ roleId: rol!.id, permissionId, scope: tanim.kapsam })) });
            }

            const sahipler = new Set(rol.users.map(u => u.userId));
            for (const eski of roller.filter(r => tanim.eskiKodlar.includes(r.code))) {
                kaldirilacak.add(eski.id);
                if (eski.isDeleted) continue;
                for (const { userId } of eski.users) {
                    if (sahipler.has(userId)) continue;
                    sahipler.add(userId);
                    await tx.userRole.create({ data: { userId, roleId: rol.id } });
                    sonuc.tasinanKullanici++;
                }
            }
        }
        if (kaldirilacak.size) {
            sonuc.tasinanRol = roller.filter(r => kaldirilacak.has(r.id)).map(r => r.code);
            await tx.role.deleteMany({ where: { id: { in: [...kaldirilacak] } } });
        }

        const katalog = new Set<string>(YETKILER.map(y => y.kod));
        for (const [kod, yetki] of kayitli) {
            if (katalog.has(kod)) continue;
            const kullanan = await tx.rolePermission.findMany({ where: { permissionId: yetki.id } });
            for (const { roleId, scope } of kullanan) {
                const sahip = new Set((await tx.rolePermission.findMany({ where: { roleId }, select: { permissionId: true } })).map(p => p.permissionId));
                const karsilik = (ESKI_YETKI_KARSILIGI[kod] ?? []).map(yetkiId).filter(id => !sahip.has(id));
                if (karsilik.length) await tx.rolePermission.createMany({ data: karsilik.map(permissionId => ({ roleId, permissionId, scope })) });
            }
            await tx.permission.delete({ where: { id: yetki.id } });
            sonuc.kaldirilanYetki.push(kod);
        }
        return sonuc;
    }, { timeout: 60000 });
}
