import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EKIP_YETKILERI, yetkiliMi, yetkisiOlan } from '../auth/permission.util';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ekipCumlesi, Kutlama, kutlamalari } from './kutlama';
import type { TebrikDto } from './profile.dto';

const TARIHLER = {
    id: true, birthDay: true, jobStartDate: true,
    promotions: { where: { isDeleted: false, type: 'Terfi' }, orderBy: { promotionDate: 'desc' as const }, take: 3, select: { id: true, title: true, promotionDate: true } },
};

@Injectable()
export class KutlamaService {
    constructor(private readonly prisma: PrismaService, private readonly bildirimler: NotificationService) { }

    private acik = () => getActiveGovernanceConfig().identity.celebrationsEnabled !== false;

    /** Kişinin görmediği kendi kutlamaları ve ekip arkadaşlarının gizlemediği kutlamalar. Yalnızca iç sistemler ekiplerinde vardır. */
    async oku(user: any) {
        const ben = this.acik() && yetkiliMi(user, ...EKIP_YETKILERI) ? await this.prisma.user.findUnique({ where: { id: user.id }, select: { ...TARIHLER, department: true } }) : null;
        if (!ben) return { benim: [], ekip: [] };
        const arkadaslar = ben.department ? await this.prisma.user.findMany({
            where: { ...yetkisiOlan(...EKIP_YETKILERI), department: ben.department, id: { not: ben.id }, isActive: true, celebrationsHidden: false },
            select: { ...TARIHLER, displayName: true, photoUrl: true }, orderBy: { displayName: 'asc' },
        }) : [];
        const benim = kutlamalari(ben), ekip = arkadaslar.flatMap(({ id, displayName, photoUrl, ...t }) => kutlamalari({ id, ...t }).map(k => ({ ...k, cumle: ekipCumlesi(k, displayName), kisi: { id, displayName, photoUrl } })));
        const kayitlar = benim.length + ekip.length ? await this.prisma.kutlamaKaydi.findMany({
            where: { userId: ben.id, anahtar: { in: [...benim, ...ekip].map(k => k.anahtar) } }, select: { anahtar: true },
        }) : [];
        const var_ = new Set(kayitlar.map(k => k.anahtar));
        return { benim: benim.filter(k => !var_.has(k.anahtar)), ekip: ekip.map(k => ({ ...k, tebrikEdildi: var_.has(k.anahtar) })) };
    }

    /** Pencere bir kez gösterilir. */
    async goruldu(user: any, anahtar: string) {
        if ((await this.oku(user)).benim.some(k => k.anahtar === anahtar)) await this.kaydet(user.id, anahtar);
        return { success: true };
    }

    async tebrikEt(user: any, { anahtar, mesaj, modul }: TebrikDto) {
        const kutlama = (await this.oku(user)).ekip.find(k => k.anahtar === anahtar);
        if (!kutlama) throw new NotFoundException('Bu kutlama artık listede değil.');
        if (kutlama.tebrikEdildi) throw new ConflictException('Tebriğiniz daha önce iletildi.');
        await this.kaydet(user.id, anahtar);
        await this.bildirimler.create({ userId: kutlama.kisi.id, title: `${user.displayName} sizi kutladı`, description: mesaj.trim(), type: 'success', category: 'Kutlama', module: modul });
        return { success: true };
    }

    private kaydet = (userId: string, anahtar: string) =>
        this.prisma.kutlamaKaydi.upsert({ where: { userId_anahtar: { userId, anahtar } }, create: { userId, anahtar }, update: {} });
}
