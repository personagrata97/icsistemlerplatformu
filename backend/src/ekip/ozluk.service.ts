import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { YetkiKodu } from '../auth/permission-catalog';
import { yetkiliMi } from '../auth/permission.util';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { PrismaService } from '../common/prisma.service';
import { type EkipModulu, EkipService } from './ekip.service';
import type { DeneyimDto, EgitimDto, OgrenimDto, SertifikaDto } from './ozluk.dto';

/** Ekibinin özlük kaydını tutan yöneticinin yetkisi */
const YONETIM: [EkipModulu, YetkiKodu][] = [['AUDIT', 'AUDIT:STAFF_MANAGE'], ['CONTROL', 'CONTROL:STAFF_MANAGE'], ['RISK', 'RISK:STAFF_MANAGE'], ['SANCTION', 'SANCTION:MATCH_APPROVE']];

const TABLOLAR = { egitimler: 'userTraining', sertifikalar: 'userCertificate', deneyimler: 'userExperience', ogrenimler: 'userEducation' } as const;
export type OzlukTuru = keyof typeof TABLOLAR;
export const OZLUK_TURLERI = Object.keys(TABLOLAR) as OzlukTuru[];
type OzlukGirisi = EgitimDto | SertifikaDto | DeneyimDto | OgrenimDto;

const gunSonu = () => new Date(new Date().toISOString().slice(0, 10) + 'T23:59:59.999Z');
const bosuNull = <T extends object>(dto: T) => Object.fromEntries(Object.entries(dto).map(([k, v]) => [k, v === '' || v === undefined ? null : v])) as T;

/**
 * Eğitim, sertifika, iş deneyimi ve öğrenim kayıtları. Kişi kendi kaydını, yönetici ekibindekinin kaydını tutar;
 * ikisi de aynı uçları kullanır (kisi = "ben" ya da personelin kimliği). İşlem kaydı veritabanı katmanında tutulur.
 */
@Injectable()
export class OzlukService {
    constructor(private readonly prisma: PrismaService, private readonly ekip: EkipService) { }

    async oku(kisi: string, user: any) {
        const { id } = await this.kimin(kisi, user), kosul = { where: { userId: id, isDeleted: false } }, yil = new Date().getUTCFullYear();
        const [egitimler, sertifikalar, deneyimler, ogrenimler, gorevler] = await Promise.all([
            this.prisma.userTraining.findMany({ ...kosul, orderBy: { startDate: 'desc' }, select: { id: true, name: true, provider: true, startDate: true, endDate: true, hours: true, status: true, batchId: true } }),
            this.prisma.userCertificate.findMany({ ...kosul, orderBy: { created_at: 'desc' }, select: { id: true, name: true, provider: true, date: true } }),
            this.prisma.userExperience.findMany({ ...kosul, orderBy: { startDate: 'desc' }, select: { id: true, companyName: true, position: true, department: true, startDate: true, endDate: true, isCurrent: true, description: true } }),
            this.prisma.userEducation.findMany({ ...kosul, orderBy: { graduationYear: 'desc' }, select: { id: true, schoolName: true, faculty: true, department: true, degree: true, graduationYear: true } }),
            this.prisma.userPromotion.findMany({ ...kosul, orderBy: { promotionDate: 'desc' }, select: { id: true, type: true, title: true, previousTitle: true, department: true, promotionDate: true, endDate: true, notes: true } }),
        ]);
        const saat = (durum: string) => egitimler.filter(e => e.status === durum && e.endDate.getUTCFullYear() === yil).reduce((t, e) => t + (e.hours ?? 0), 0);
        return {
            egitimler: egitimler.map(({ batchId, ...e }) => ({ ...e, kurumAtadi: !!batchId })), sertifikalar, deneyimler, ogrenimler, gorevler,
            egitimOzeti: { yil, tamamlanan: saat('Tamamlandı'), planlanan: saat('Planlandı'), hedef: getActiveGovernanceConfig().samplingAndRisk.annualCpeTargetHours },
        };
    }

    async ekle(kisi: string, tur: OzlukTuru, dto: OzlukGirisi, user: any) {
        const { id: userId } = await this.kimin(kisi, user);
        const kayit = await this.tablo(tur).create({ data: { ...this.hazirla(tur, dto), userId }, select: { id: true } });
        return { id: kayit.id };
    }

    async duzenle(kisi: string, tur: OzlukTuru, id: string, dto: OzlukGirisi, user: any) {
        await this.bul(kisi, tur, id, user);
        await this.tablo(tur).update({ where: { id }, data: this.hazirla(tur, dto) });
        return { success: true };
    }

    async sil(kisi: string, tur: OzlukTuru, id: string, gerekce: string | undefined, user: any) {
        const { kendisi } = await this.bul(kisi, tur, id, user);
        if (!kendisi && !gerekce?.trim()) throw new BadRequestException('Silme gerekçesini yazın.');
        await this.tablo(tur).update({ where: { id }, data: { isDeleted: true, deletedAt: new Date(), deletedById: user.id, deleteReason: gerekce?.trim() || null } });
        return { success: true };
    }

    private tablo(tur: OzlukTuru): any { return this.prisma[TABLOLAR[tur]]; }

    private async kimin(kisi: string, user: any): Promise<{ id: string; kendisi: boolean }> {
        if (kisi === 'ben' || kisi === user.id) return { id: user.id, kendisi: true };
        const moduller = YONETIM.filter(([, yetki]) => yetkiliMi(user, yetki)).map(([m]) => m);
        if (!(await this.ekip.ekipteMi(kisi, ...moduller))) throw new ForbiddenException('Yalnızca kendi kayıtlarınızı ve ekibinizdekilerin kayıtlarını görebilirsiniz.');
        return { id: kisi, kendisi: false };
    }

    private async bul(kisi: string, tur: OzlukTuru, id: string, user: any) {
        const sahip = await this.kimin(kisi, user), kayit = await this.tablo(tur).findFirst({ where: { id, userId: sahip.id, isDeleted: false } });
        if (!kayit) throw new NotFoundException('Kayıt bulunamadı.');
        if (kayit.batchId) throw new BadRequestException('Toplu atanan eğitim, Eğitimler ekranından değiştirilir.');
        return sahip;
    }

    /** Alanlar arası kurallar ve veritabanı biçimi */
    private hazirla(tur: OzlukTuru, dto: OzlukGirisi) {
        const veri: any = bosuNull({ ...dto });
        if (tur === 'deneyimler') {
            veri.isCurrent = !!veri.isCurrent;
            if (veri.isCurrent) veri.endDate = null;
            else if (!veri.endDate) throw new BadRequestException('Bitiş tarihini girin ya da görevin sürdüğünü işaretleyin.');
        }
        if (tur !== 'sertifikalar') for (const alan of ['startDate', 'endDate']) if (veri[alan]) veri[alan] = new Date(veri[alan]);
        if (veri.startDate && veri.endDate && veri.endDate < veri.startDate) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
        if (tur === 'egitimler' && veri.status === 'Tamamlandı' && veri.endDate > gunSonu()) throw new BadRequestException('Bitmemiş eğitim tamamlandı olarak kaydedilemez.');
        if (tur === 'deneyimler' && veri.startDate > gunSonu()) throw new BadRequestException('Başlangıç tarihi bugünden sonra olamaz.');
        if (tur === 'sertifikalar' && veri.date) {
            if (new Date(veri.date) > gunSonu()) throw new BadRequestException('Sertifika tarihi bugünden sonra olamaz.');
            veri.date = String(veri.date).slice(0, 10);
        }
        return veri;
    }
}
