import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { yetkiliMi } from '../auth/permission.util';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import type { EgitimAtamasiDto } from './ekip.dto';
import { type EkipModulu, EkipService } from './ekip.service';
import { IZIN_YONETICISI } from './izin.dto';
import { egitimTarihleri } from './ozluk.service';
import { tarihYaz } from '../common/tarih';

const IPTAL = 'İptal Edildi';
const KISI = { select: { id: true, displayName: true, title: true } } as const;

/** Ekibin yıl içindeki eğitimleri ve birden çok kişiye birlikte verilen eğitim. Yönetici ekibin tamamını, diğerleri yalnızca kendini görür. */
@Injectable()
export class EgitimService {
    constructor(private readonly prisma: PrismaService, private readonly ekip: EkipService, private readonly bildirimler: NotificationService) { }

    async oku(modul: EkipModulu, yil: number, user: any) {
        const yonetici = yetkiliMi(user, IZIN_YONETICISI[modul]);
        const uyeler = (await this.ekip.liste(modul)).filter(u => u.isActive && (yonetici || u.id === user.id));
        const kayitlar = await this.prisma.userTraining.findMany({
            // Eğitim, bittiği yıla sayılır.
            where: { userId: { in: uyeler.map(u => u.id) }, isDeleted: false, endDate: { gte: new Date(Date.UTC(yil - 1, 0, 1)), lt: new Date(Date.UTC(yil + 1, 0, 1)) } }, orderBy: { startDate: 'desc' },
            select: { id: true, userId: true, batchId: true, name: true, provider: true, startDate: true, endDate: true, hours: true, status: true, user: KISI, batch: { select: { modul: true } } },
        });
        const saat = (id: string, y: number, durum: string) => kayitlar.filter(k => k.userId === id && k.status === durum && k.endDate.getUTCFullYear() === y).reduce((t, k) => t + (k.hours ?? 0), 0);
        const egitimler = new Map<string, any>();
        for (const { userId: _, user: kisi, batch, batchId, ...k } of kayitlar) {
            if (k.endDate.getUTCFullYear() !== yil) continue;
            const id = batchId ?? k.id, mevcut = egitimler.get(id);
            if (mevcut) mevcut.katilimcilar.push(kisi);
            else egitimler.set(id, { ...k, id, toplu: !!batchId, duzenlenebilir: yonetici && batch?.modul === modul && k.status !== IPTAL, katilimcilar: [kisi] });
        }
        return {
            // Yıllık eğitim saati hedefi yalnızca Teftiş parametrelerinde tanımlıdır.
            hedef: modul !== 'AUDIT' ? null : getActiveGovernanceConfig().samplingAndRisk.annualCpeTargetHours,
            kisiler: uyeler.map(u => ({
                id: u.id, displayName: u.displayName, title: u.title, photoUrl: u.photoUrl, sertifikalar: u.sertifikalar,
                tamamlanan: saat(u.id, yil, 'Tamamlandı'), planlanan: saat(u.id, yil, 'Planlandı'), oncekiYil: saat(u.id, yil - 1, 'Tamamlandı'),
            })),
            egitimler: [...egitimler.values()],
        };
    }

    async ata(modul: EkipModulu, { katilimcilar, ...dto }: EgitimAtamasiDto) {
        const bilgi = egitimTarihleri(dto), kisiler = await this.ekipten(modul, katilimcilar);
        const { id } = await this.prisma.trainingBatch.create({ data: { ...bilgi, modul, trainings: { create: kisiler.map(userId => ({ ...bilgi, userId })) } }, select: { id: true } });
        await this.bildir(modul, kisiler, 'Eğitim atandı', dto.name, bilgi);
        return { id };
    }

    async duzenle(modul: EkipModulu, id: string, { katilimcilar, ...dto }: EgitimAtamasiDto, user: any) {
        const eski = (await this.bul(modul, id)).trainings.map(t => t.userId);
        const bilgi = egitimTarihleri(dto), secilen = [...new Set(katilimcilar)], eklenen = secilen.filter(k => !eski.includes(k)), cikan = eski.filter(k => !secilen.includes(k));
        await this.ekipten(modul, eklenen);
        await this.prisma.$transaction([
            this.prisma.trainingBatch.update({ where: { id }, data: bilgi }),
            this.prisma.userTraining.updateMany({ where: { batchId: id, isDeleted: false, userId: { in: cikan } }, data: { isDeleted: true, deletedAt: new Date(), deletedById: user.id, deleteReason: 'Eğitime katılmadı' } }),
            this.prisma.userTraining.updateMany({ where: { batchId: id, isDeleted: false, userId: { notIn: cikan } }, data: bilgi }),
            ...(eklenen.length ? [this.prisma.userTraining.createMany({ data: eklenen.map(userId => ({ ...bilgi, userId, batchId: id })) })] : []),
        ]);
        await this.bildir(modul, eklenen, 'Eğitim atandı', dto.name, bilgi);
        return { id };
    }

    async iptal(modul: EkipModulu, id: string, gerekce?: string) {
        const egitim = await this.bul(modul, id);
        if (!gerekce?.trim()) throw new BadRequestException('İptal gerekçesini yazın.');
        await this.prisma.$transaction([
            this.prisma.trainingBatch.update({ where: { id }, data: { status: IPTAL, cancellationNotes: gerekce.trim() } }),
            this.prisma.userTraining.updateMany({ where: { batchId: id, isDeleted: false }, data: { status: IPTAL } }),
        ]);
        await this.bildir(modul, egitim.trainings.map(t => t.userId), 'Eğitim iptal edildi', egitim.name, egitim);
        return { id };
    }

    private async bul(modul: EkipModulu, id: string) {
        const egitim = await this.prisma.trainingBatch.findFirst({ where: { id, modul }, select: { name: true, status: true, startDate: true, endDate: true, trainings: { where: { isDeleted: false }, select: { userId: true } } } });
        if (!egitim) throw new NotFoundException('Eğitim bulunamadı.');
        if (egitim.status === IPTAL) throw new BadRequestException('İptal edilen eğitim değiştirilemez.');
        return egitim;
    }

    private async ekipten(modul: EkipModulu, kisiler: string[]) {
        const secilen = [...new Set(kisiler)], ekip = (await this.ekip.liste(modul)).filter(u => u.isActive).map(u => u.id);
        if (secilen.some(k => !ekip.includes(k))) throw new BadRequestException('Katılımcıları ekibinizin aktif personelinden seçin.');
        return secilen;
    }

    private async bildir(modul: EkipModulu, kisiler: string[], title: string, ad: string, { startDate, endDate }: { startDate: Date; endDate: Date }) {
        const gun = (t: Date) => tarihYaz(t), m = modul.toLowerCase();
        const tarih = +startDate === +endDate ? gun(startDate) : `${gun(startDate)} - ${gun(endDate)}`;
        await Promise.all(kisiler.map(userId => this.bildirimler.create({ userId, title, description: `${ad}, ${tarih}.`, type: 'info', category: 'Eğitim', link: `/${m}/profile?tab=training`, module: m })));
    }
}
