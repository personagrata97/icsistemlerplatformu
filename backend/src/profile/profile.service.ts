import { kidem } from '../ekip/kidem';
import { metinListesi } from '../ekip/ozgecmis.service';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { BeyanOlusturDto } from '../audit/dto/independence.dto';
import { IndependenceService } from '../audit/independence.service';
import type { YetkiKodu } from '../auth/permission-catalog';
import { EKIP_YETKILERI, etkinYetkili, yalnizBirimMi, yetkiliMi } from '../auth/permission.util';
import { isGunuSayisi } from '../common/is-gunu';
import { ozellikliler } from '../common/listeler/listeler';
import { PrismaService } from '../common/prisma.service';
import { BEKLEYEN_IZIN, IZIN, IZIN_YONETICISI, IzinModulu } from '../ekip/izin.dto';
import { IslerimService, type IsModulu } from './islerim.service';
import { ayGunGecerli } from './kutlama';
import type { ProfilimDto } from './profile.dto';

const MODULLER: IsModulu[] = ['audit', 'control', 'risk', 'sanction'];

/** Oturumdaki kişinin kendi bilgileri; başka birinin kaydı bu servisten okunmaz. */
@Injectable()
export class ProfileService {
    constructor(private readonly prisma: PrismaService, private readonly beyanlar: IndependenceService, private readonly islerim: IslerimService) { }

    async bilgilerim(user: any) {
        const kisi = await this.prisma.user.findUnique({
            where: { id: user.id },
            select: {
                id: true, displayName: true, email: true, department: true, title: true, registerNumber: true, phoneNumber: true, jobStartDate: true, departureDate: true, experiences: { where: { isDeleted: false }, select: { startDate: true, endDate: true } }, photoUrl: true, summary: true, skills: true, languages: true, birthDay: true, celebrationsHidden: true, epostaBildirimi: true,
                roles: { where: { role: { isDeleted: false } }, select: { role: { select: { name: true } } } },
            },
        });
        if (!kisi) throw new NotFoundException('Kullanıcı kaydı bulunamadı.');
        const { roles, skills, languages, experiences, departureDate, ...bilgi } = kisi;
        return { ...bilgi, roller: roles.map(r => r.role.name), skills: metinListesi(skills), languages: metinListesi(languages), kidem: kidem({ ...kisi, deneyimler: experiences }) };
    }

    async calismaAlani(user: any, modul: IsModulu) {
        if (!MODULLER.includes(modul) || yalnizBirimMi(user) || !yetkiliMi(user, `${modul.toUpperCase()}:VIEW` as YetkiKodu)) throw new ForbiddenException('Bu modülü görme yetkiniz yok.');
        const [profil, is, izin, beyanlar] = await Promise.all([
            this.bilgilerim(user), this.islerim.oku(modul, user), this.izinlerim(user.id, modul),
            modul === 'audit' ? this.prisma.independenceDeclaration.findMany({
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

    async guncelle(user: any, { skills, languages, birthDay: gun, ...dto }: ProfilimDto) {
        // Birim çalışanının doğum günü tutulmaz; kutlamalar iç sistemler ekipleri içindir.
        const birthDay = yetkiliMi(user, ...EKIP_YETKILERI) ? gun : '';
        if (birthDay && !ayGunGecerli(birthDay)) throw new BadRequestException('Doğum gününüzün gün ve ayını seçin.');
        const liste = (l: string[]) => JSON.stringify([...new Set(l.map(s => s.trim()).filter(Boolean))]);
        await this.prisma.user.update({ where: { id: user.id }, data: { ...dto, ...(birthDay !== undefined && { birthDay: birthDay || null }), ...(skills && { skills: liste(skills) }), ...(languages && { languages: liste(languages) }) }, select: { id: true } });
        return { success: true };
    }

    beyanVer(user: any, dto: BeyanOlusturDto) {
        return this.beyanlar.create(user, { ...dto, auditId: dto.declarationType === 'Görev Bazlı' ? dto.auditId : undefined });
    }

    private async izinlerim(id: string, modul: IsModulu) {
        const kisi = { select: { id: true, displayName: true, title: true } };
        const [kayitlar, vekaletler, onaylayanlar] = await Promise.all([
            this.prisma.userLeave.findMany({
                where: { userId: id, isDeleted: false }, orderBy: { startDate: 'desc' },
                select: { id: true, type: true, startDate: true, endDate: true, status: true, description: true, managerNote: true, kararVeren: true, kararTarihi: true, created_at: true, proxyUser: kisi },
            }),
            // Vekile iznin türü yazılmaz.
            this.prisma.userLeave.findMany({ where: { proxyUserId: id, isDeleted: false, status: IZIN.ONAYLI }, orderBy: { startDate: 'desc' }, select: { id: true, startDate: true, endDate: true, user: kisi } }),
            this.prisma.user.findMany({ where: { AND: [etkinYetkili(IZIN_YONETICISI[modul.toUpperCase() as IzinModulu]), { id: { not: id } }] }, orderBy: { displayName: 'asc' }, select: { displayName: true } }),
        ]);
        // Yıllık iznin bu yıla düşen iş günleri. Kalan hak insan kaynaklarında tutulur, burada hesaplanmaz.
        const yil = new Date().getFullYear(), bas = new Date(Date.UTC(yil, 0, 1)), son = new Date(Date.UTC(yil, 11, 31));
        const yillik = ozellikliler('IZIN_TURU', 'YILLIK');
        const gun = (durumlar: string[]) => kayitlar.filter(i => yillik.includes(i.type) && durumlar.includes(i.status) && i.startDate <= son && i.endDate >= bas)
            .reduce((t, i) => t + isGunuSayisi(i.startDate < bas ? bas : i.startDate, i.endDate > son ? son : i.endDate), 0);
        const gunlu = <T extends { startDate: Date; endDate: Date }>(l: T[]) => l.map(i => ({ ...i, workdays: isGunuSayisi(i.startDate, i.endDate) }));
        return { yil, onayli: gun([IZIN.ONAYLI]), bekleyen: gun(BEKLEYEN_IZIN), kayitlar: gunlu(kayitlar), vekaletler: gunlu(vekaletler), onaylayanlar: onaylayanlar.map(k => k.displayName) };
    }
}
