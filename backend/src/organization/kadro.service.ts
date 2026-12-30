import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { JobTitle, Prisma } from '@prisma/client';
import { sade } from '../audit/bagimsizlik';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { KadroDto } from './organizasyon.dto';
import { ornekKadroyuKur } from './varsayilan-yapi';

/** Ünvanlar ve kademeleri. Kişinin ünvanı adıyla tutulur; ad değişince kişilerde de değişir, geçmiş atama kayıtları olduğu gibi kalır. */
@Injectable()
export class KadroService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService) { }

    /** Seçim listesi: modülün ünvanları en alt kademeden yukarı, ardından bütün birimlerde kullanılanlar */
    async secilebilir(modul?: string) {
        const l = await this.prisma.jobTitle.findMany({ where: { isActive: true, ...(modul && { module: { in: [modul, 'genel'] } }) }, select: { id: true, name: true, module: true, cadre: true }, orderBy: { cadre: 'asc' } });
        return l.sort((a, b) => Number(a.module === 'genel') - Number(b.module === 'genel') || a.module.localeCompare(b.module));
    }

    async yonetim() {
        const [kadro, kullanim] = await Promise.all([
            this.prisma.jobTitle.findMany({ select: { id: true, name: true, module: true, cadre: true, isActive: true }, orderBy: [{ module: 'asc' }, { cadre: 'asc' }, { name: 'asc' }] }),
            this.prisma.user.groupBy({ by: ['title'], where: { isDeleted: false, isActive: true, title: { not: '' } }, _count: { _all: true } }),
        ]);
        const sayi = new Map(kullanim.map(k => [k.title!, k._count._all])), adlar = new Set(kadro.map(u => u.name));
        return {
            kadro: kadro.map(u => ({ ...u, kisi: sayi.get(u.name) ?? 0 })),
            tanimsiz: [...sayi].filter(([ad]) => ad && !adlar.has(ad)).map(([ad, kisi]) => ({ ad, kisi })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
        };
    }

    async ekle(dto: KadroDto) {
        const name = await this.ad(this.prisma, dto.name);
        return this.prisma.jobTitle.create({ data: { name, module: dto.module, cadre: await this.sonKademe(this.prisma, dto.module) }, select: { id: true } });
    }

    async guncelle(id: string, dto: KadroDto) {
        return this.prisma.$transaction(async tx => {
            const eski = await this.bul(tx, id), name = await this.ad(tx, dto.name, id);
            await tx.jobTitle.update({ where: { id }, data: { name, module: dto.module, ...(dto.module !== eski.module && { cadre: await this.sonKademe(tx, dto.module) }) } });
            const degisen = name === eski.name ? 0 : (await tx.user.updateMany({ where: { title: eski.name }, data: { title: name } })).count;
            return { id, degisen };
        });
    }

    async durum(id: string, aktif: boolean) {
        await this.bul(this.prisma, id);
        await this.prisma.jobTitle.update({ where: { id }, data: { isActive: aktif } });
        return { id };
    }

    async sil(id: string) {
        const u = await this.bul(this.prisma, id);
        if (await this.prisma.user.count({ where: { title: u.name } })) throw new ConflictException('Bu ünvanda çalışanlar olduğu için silinemez. Pasife alabilirsiniz.');
        await this.prisma.jobTitle.delete({ where: { id } });
        return { id };
    }

    /** Ünvanı modül içinde bir kademe yukarı ya da aşağı taşır. */
    async sirala(id: string, yon: 'yukari' | 'asagi') {
        return this.prisma.$transaction(async tx => {
            const u = await this.bul(tx, id), l = await tx.jobTitle.findMany({ where: { module: u.module }, orderBy: [{ cadre: 'asc' }, { name: 'asc' }] });
            const yer = l.findIndex(x => x.id === id), hedef = yer + (yon === 'yukari' ? 1 : -1);
            if (!l[hedef]) return { id };
            [l[yer], l[hedef]] = [l[hedef], l[yer]];
            for (const [i, x] of l.entries()) if (x.cadre !== i + 1) await tx.jobTitle.update({ where: { id: x.id }, data: { cadre: i + 1 } });
            return { id };
        });
    }

    async bagla(ad: string, kadroId: string) {
        return this.prisma.$transaction(async tx => {
            const u = await this.bul(tx, kadroId);
            if (await tx.jobTitle.count({ where: { name: ad } })) throw new ConflictException(`${ad} listede kayıtlı bir ünvan.`);
            const { count } = await tx.user.updateMany({ where: { title: ad }, data: { title: u.name } });
            if (!count) throw new NotFoundException('Bu ünvanı taşıyan kişi kalmamış.');
            await this.kayitlar.createLog({ action: 'Ünvan eşleştirildi', details: `${ad} ünvanı ${u.name} olarak değiştirildi. ${count} kişi.`, targetType: 'JobTitle', targetId: kadroId });
            return { degisen: count };
        });
    }

    async ornek() {
        if (await this.prisma.jobTitle.count()) throw new ConflictException('Örnek ünvanlar yalnızca liste boşken eklenir.');
        return { eklenen: await this.prisma.$transaction(tx => ornekKadroyuKur(tx)) };
    }

    private async bul(db: Prisma.TransactionClient, id: string): Promise<JobTitle> {
        const u = await db.jobTitle.findUnique({ where: { id } });
        if (!u) throw new NotFoundException('Ünvan bulunamadı.');
        return u;
    }

    private async ad(db: Prisma.TransactionClient, ad: string, id?: string): Promise<string> {
        const temiz = ad.replace(/\s+/g, ' '), l = await db.jobTitle.findMany({ select: { id: true, name: true } });
        if (l.some(x => x.id !== id && sade(x.name) === sade(temiz))) throw new ConflictException(`${temiz} ünvanı listede var.`);
        return temiz;
    }

    private async sonKademe(db: Prisma.TransactionClient, module: string) {
        return ((await db.jobTitle.aggregate({ where: { module }, _max: { cadre: true } }))._max.cadre ?? 0) + 1;
    }
}
