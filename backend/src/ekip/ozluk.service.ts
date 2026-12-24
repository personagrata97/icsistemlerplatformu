import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { yetkiliMi } from '../auth/permission.util';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { PrismaService } from '../common/prisma.service';
import { EkipService } from './ekip.service';
import { IZIN_MODULLERI, IZIN_YONETICISI } from './izin.dto';
import { type DeneyimDto, type EgitimDto, GECICI_GOREV, type GorevDto, type OgrenimDto, type SertifikaDto } from './ozluk.dto';

const TABLOLAR = { egitimler: 'userTraining', sertifikalar: 'userCertificate', deneyimler: 'userExperience', ogrenimler: 'userEducation', gorevler: 'userPromotion' } as const;
export type OzlukTuru = keyof typeof TABLOLAR;
export const OZLUK_TURLERI = Object.keys(TABLOLAR) as OzlukTuru[];
type OzlukGirisi = EgitimDto | SertifikaDto | DeneyimDto | OgrenimDto | GorevDto;

const gunSonu = () => new Date(new Date().toISOString().slice(0, 10) + 'T23:59:59.999Z');
const bosuNull = <T extends object>(dto: T) => Object.fromEntries(Object.entries(dto).map(([k, v]) => [k, v === '' || v === undefined ? null : v])) as T;

/** Eğitimin tarih kuralları; kişisel kayıtta da toplu atamada da geçerlidir. */
export function egitimTarihleri(dto: EgitimDto) {
    const [startDate, endDate] = [new Date(dto.startDate), new Date(dto.endDate)];
    if (endDate < startDate) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
    if (dto.status === 'Tamamlandı' && endDate > gunSonu()) throw new BadRequestException('Bitmemiş eğitim tamamlandı olarak kaydedilemez.');
    return { name: dto.name, provider: dto.provider || null, hours: dto.hours, status: dto.status, startDate, endDate };
}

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
            this.prisma.userPromotion.findMany({ ...kosul, orderBy: { promotionDate: 'desc' }, select: { id: true, type: true, title: true, previousTitle: true, department: true, previousDepartment: true, promotionDate: true, endDate: true, notes: true } }),
        ]);
        const saat = (durum: string) => egitimler.filter(e => e.status === durum && e.endDate.getUTCFullYear() === yil).reduce((t, e) => t + (e.hours ?? 0), 0);
        return {
            egitimler: egitimler.map(({ batchId, ...e }) => ({ ...e, kurumAtadi: !!batchId })), sertifikalar, deneyimler, ogrenimler, gorevler,
            egitimOzeti: { yil, tamamlanan: saat('Tamamlandı'), planlanan: saat('Planlandı'), hedef: getActiveGovernanceConfig().samplingAndRisk.annualCpeTargetHours },
        };
    }

    async ekle(kisi: string, tur: OzlukTuru, dto: OzlukGirisi, user: any) {
        const { id: userId } = await this.kimin(kisi, user, tur);
        const veri = this.hazirla(tur, dto);
        if (tur === 'gorevler') veri.previousTitle = (await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { title: true } })).title;
        const kayit = await this.tablo(tur).create({ data: { ...veri, userId }, select: { id: true } });
        if (tur === 'gorevler') await this.unvanYaz(userId, kayit.id);
        return { id: kayit.id };
    }

    async duzenle(kisi: string, tur: OzlukTuru, id: string, dto: OzlukGirisi, user: any) {
        const sahip = await this.bul(kisi, tur, id, user);
        await this.tablo(tur).update({ where: { id }, data: this.hazirla(tur, dto) });
        if (tur === 'gorevler') await this.unvanYaz(sahip.id, id);
        return { success: true };
    }

    async sil(kisi: string, tur: OzlukTuru, id: string, gerekce: string | undefined, user: any) {
        const { id: userId, kendisi, kayit } = await this.bul(kisi, tur, id, user);
        if (!kendisi && !gerekce?.trim()) throw new BadRequestException('Silme gerekçesini yazın.');
        // Son görev değişikliği silinince ünvan öncekine döner.
        if (tur === 'gorevler' && kayit.previousTitle && await this.sonDegisiklikMi(userId, id)) await this.prisma.user.updateMany({ where: { id: userId, title: kayit.title }, data: { title: kayit.previousTitle } });
        await this.tablo(tur).update({ where: { id }, data: { isDeleted: true, deletedAt: new Date(), deletedById: user.id, deleteReason: gerekce?.trim() || null } });
        return { success: true };
    }

    private tablo(tur: OzlukTuru): any { return this.prisma[TABLOLAR[tur]]; }

    /** Geçici görevlendirme ünvanı değiştirmez; eski tarihli kayıt da bugünkü ünvanı ezmez. */
    private sonDegisiklikMi = async (userId: string, id: string) =>
        (await this.prisma.userPromotion.findFirst({ where: { userId, isDeleted: false, type: { not: GECICI_GOREV } }, orderBy: [{ promotionDate: 'desc' }, { created_at: 'desc' }], select: { id: true } }))?.id === id;
    private async unvanYaz(userId: string, id: string) {
        if (!(await this.sonDegisiklikMi(userId, id))) return;
        const { title } = await this.prisma.userPromotion.findUniqueOrThrow({ where: { id }, select: { title: true } });
        await this.prisma.user.update({ where: { id: userId }, data: { title }, select: { id: true } });
    }

    /** Görev değişikliğini kişi kendisi yazamaz; diğer kayıtlarını kendisi tutar. */
    async kimin(kisi: string, user: any, tur?: OzlukTuru): Promise<{ id: string; kendisi: boolean }> {
        if (kisi === 'ben' || kisi === user.id) {
            if (tur === 'gorevler') throw new ForbiddenException('Kendi görev değişikliğinizi siz kaydedemezsiniz.');
            return { id: user.id, kendisi: true };
        }
        const moduller = IZIN_MODULLERI.filter(m => yetkiliMi(user, IZIN_YONETICISI[m]));
        if (!(await this.ekip.ekipteMi(kisi, ...moduller))) throw new ForbiddenException('Yalnızca kendi kayıtlarınızı ve ekibinizdekilerin kayıtlarını görebilirsiniz.');
        return { id: kisi, kendisi: false };
    }

    private async bul(kisi: string, tur: OzlukTuru, id: string, user: any) {
        const sahip = await this.kimin(kisi, user, tur), kayit = await this.tablo(tur).findFirst({ where: { id, userId: sahip.id, isDeleted: false } });
        if (!kayit) throw new NotFoundException('Kayıt bulunamadı.');
        if (kayit.batchId) throw new BadRequestException('Toplu atanan eğitim, Eğitimler ekranından değiştirilir.');
        return { ...sahip, kayit };
    }

    /** Alanlar arası kurallar ve veritabanı biçimi */
    private hazirla(tur: OzlukTuru, dto: OzlukGirisi) {
        if (tur === 'egitimler') return egitimTarihleri(dto as EgitimDto) as any;
        const veri: any = bosuNull({ ...dto });
        if (tur === 'deneyimler') {
            veri.isCurrent = !!veri.isCurrent;
            if (veri.isCurrent) veri.endDate = null;
            else if (!veri.endDate) throw new BadRequestException('Bitiş tarihini girin ya da görevin sürdüğünü işaretleyin.');
        }
        if (tur !== 'sertifikalar') for (const alan of ['startDate', 'endDate', 'promotionDate']) if (veri[alan]) veri[alan] = new Date(veri[alan]);
        const ilk = veri.startDate ?? veri.promotionDate;
        if (ilk && veri.endDate && veri.endDate < ilk) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
        if (tur === 'gorevler') {
            if (veri.type === GECICI_GOREV ? !veri.endDate : veri.endDate) throw new BadRequestException('Bitiş tarihi yalnızca geçici görevlendirmede girilir.');
            // Hangi birimde çalıştığı yazılmayan görev, bağımsızlık kontrolünde görünmez.
            if (veri.type !== 'Terfi' && !veri.department) throw new BadRequestException('Görevin birimini seçin.');
            if (veri.type === GECICI_GOREV) veri.previousDepartment = null;
            if (veri.type !== GECICI_GOREV && ilk > gunSonu()) throw new BadRequestException('Terfi ve atamayı yürürlüğe girdiği gün kaydedin.');
        }
        if (tur === 'deneyimler' && veri.startDate > gunSonu()) throw new BadRequestException('Başlangıç tarihi bugünden sonra olamaz.');
        if (tur === 'sertifikalar' && veri.date) {
            if (new Date(veri.date) > gunSonu()) throw new BadRequestException('Sertifika tarihi bugünden sonra olamaz.');
            veri.date = String(veri.date).slice(0, 10);
        }
        return veri;
    }
}
