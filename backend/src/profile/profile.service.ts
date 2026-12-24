import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { BeyanOlusturDto } from '../audit/dto/independence.dto';
import { IndependenceService } from '../audit/independence.service';
import type { YetkiKodu } from '../auth/permission-catalog';
import { yalnizBirimMi, yetkiliMi } from '../auth/permission.util';
import { isGunuSayisi } from '../common/is-gunu';
import { PrismaService } from '../common/prisma.service';
import { BEKLEYEN_IZIN, IZIN } from '../ekip/izin.dto';
import { IslerimService, type IsModulu } from './islerim.service';
import type { ProfilimDto } from './profile.dto';

const MODULLER: IsModulu[] = ['audit', 'control', 'risk', 'sanction'];
const BEYAN_ALAN: IsModulu[] = ['audit', 'control'];

/** İşe girişten bugüne geçen tam yıl ve ay; tarih yoksa boş */
export function kidem(jobStartDate?: string | null, bugun = new Date()): string | null {
    const ilk = jobStartDate ? new Date(jobStartDate) : null;
    if (!ilk || Number.isNaN(+ilk) || ilk > bugun) return null;
    const ay = (bugun.getFullYear() - ilk.getFullYear()) * 12 + bugun.getMonth() - ilk.getMonth() - (bugun.getDate() < ilk.getDate() ? 1 : 0);
    return [ay >= 12 && `${Math.floor(ay / 12)} yıl`, (ay % 12 > 0 || ay < 12) && `${ay % 12} ay`].filter(Boolean).join(' ');
}

/** Eski kayıtlarda uzmanlık alanları virgülle ayrılmış metindir. */
const uzmanliklar = (ham: string | null): string[] => {
    try {
        const liste = JSON.parse(ham || '[]');
        if (Array.isArray(liste)) return liste.map(String).filter(Boolean);
    } catch { /* düz metin */ }
    return (ham ?? '').split(',').map(s => s.trim()).filter(Boolean);
};

/** Oturumdaki kişinin kendi bilgileri; başka birinin kaydı bu servisten okunmaz. */
@Injectable()
export class ProfileService {
    constructor(private readonly prisma: PrismaService, private readonly beyanlar: IndependenceService, private readonly islerim: IslerimService) { }

    async bilgilerim(user: any) {
        const kisi = await this.prisma.user.findUnique({
            where: { id: user.id },
            select: {
                id: true, displayName: true, email: true, department: true, title: true, registerNumber: true, phoneNumber: true, jobStartDate: true, photoUrl: true, summary: true, skills: true,
                roles: { where: { role: { isDeleted: false } }, select: { role: { select: { name: true } } } },
            },
        });
        if (!kisi) throw new NotFoundException('Kullanıcı kaydı bulunamadı.');
        const { roles, skills, ...bilgi } = kisi;
        return { ...bilgi, roller: roles.map(r => r.role.name), skills: uzmanliklar(skills), kidem: kidem(kisi.jobStartDate) };
    }

    async calismaAlani(user: any, modul: IsModulu) {
        if (!MODULLER.includes(modul) || yalnizBirimMi(user) || !yetkiliMi(user, `${modul.toUpperCase()}:VIEW` as YetkiKodu)) throw new ForbiddenException('Bu modülü görme yetkiniz yok.');
        const [profil, is, izin, beyanlar] = await Promise.all([
            this.bilgilerim(user), this.islerim.oku(modul, user), this.izinlerim(user.id),
            BEYAN_ALAN.includes(modul) ? this.prisma.independenceDeclaration.findMany({
                where: { userId: user.id }, orderBy: { created_at: 'desc' },
                select: { id: true, year: true, declarationType: true, hasConflict: true, conflictDetails: true, status: true, declaredAt: true, reviewNotes: true, audit: { select: { id: true, title: true, auditCode: true } } },
            }) : [],
        ]);
        // Vekil aynı birimden seçilir.
        const vekiller = await this.prisma.user.findMany({
            where: { isActive: true, isDeleted: false, id: { not: user.id }, department: profil.department }, orderBy: { displayName: 'asc' }, select: { id: true, displayName: true, title: true },
        });
        return { profil, ...is, izin: { ...izin, vekiller }, beyanlar };
    }

    async guncelle(user: any, { skills, ...dto }: ProfilimDto) {
        await this.prisma.user.update({ where: { id: user.id }, data: { ...dto, ...(skills && { skills: JSON.stringify([...new Set(skills.map(s => s.trim()).filter(Boolean))]) }) } });
        return { success: true };
    }

    beyanVer(user: any, dto: BeyanOlusturDto) {
        return this.beyanlar.create(user, { ...dto, auditId: dto.declarationType === 'Görev Bazlı' ? dto.auditId : undefined });
    }

    private async izinlerim(id: string) {
        const kisi = { select: { id: true, displayName: true, title: true } };
        const [kayitlar, vekaletler] = await Promise.all([
            this.prisma.userLeave.findMany({
                where: { userId: id, isDeleted: false }, orderBy: { startDate: 'desc' },
                select: { id: true, type: true, startDate: true, endDate: true, status: true, description: true, managerNote: true, proxyUser: kisi },
            }),
            // Vekile iznin türü yazılmaz.
            this.prisma.userLeave.findMany({ where: { proxyUserId: id, isDeleted: false, status: IZIN.ONAYLI }, orderBy: { startDate: 'desc' }, select: { id: true, startDate: true, endDate: true, user: kisi } }),
        ]);
        // Yıllık iznin bu yıla düşen iş günleri. Kalan hak insan kaynaklarında tutulur, burada hesaplanmaz.
        const yil = new Date().getFullYear(), bas = new Date(Date.UTC(yil, 0, 1)), son = new Date(Date.UTC(yil, 11, 31));
        const gun = (durumlar: string[]) => kayitlar.filter(i => i.type === 'Yıllık İzin' && durumlar.includes(i.status) && i.startDate <= son && i.endDate >= bas)
            .reduce((t, i) => t + isGunuSayisi(i.startDate < bas ? bas : i.startDate, i.endDate > son ? son : i.endDate), 0);
        const gunlu = <T extends { startDate: Date; endDate: Date }>(l: T[]) => l.map(i => ({ ...i, workdays: isGunuSayisi(i.startDate, i.endDate) }));
        return { yil, onayli: gun([IZIN.ONAYLI]), bekleyen: gun(BEKLEYEN_IZIN), kayitlar: gunlu(kayitlar), vekaletler: gunlu(vekaletler) };
    }
}
