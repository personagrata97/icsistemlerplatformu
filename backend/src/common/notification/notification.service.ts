import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { YetkiKodu, yetkiAdi } from '../../auth/permission-catalog';
import { birimModulu, etkinYetkili } from '../../auth/permission.util';
import { aramaKosulu } from '../arama';
import { parsePaginationParams } from '../pagination.util';
import { PrismaService } from '../prisma.service';
import { bildir, NotificationPayload } from './bildir';
import { BildirimListesiDto } from './bildirim.dto';

export type { NotificationPayload };

/** Henüz okunmamış ve kişiden iş bekleyen, iade edilen ya da süresi geçen kayıtlar */
const DIKKAT: Prisma.NotificationWhereInput = { isRead: false, type: { in: ['warning', 'error'] } };
const DURUMLAR: Record<string, Prisma.NotificationWhereInput> = { OKUNMADI: { isRead: false }, OKUNDU: { isRead: true }, DIKKAT };
const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);

/** Kişinin hesabına ve rollerine ilişkin bildirimler (settings) hangi modülde olursa olsun görünür. */
const BIRIMDEN: Prisma.NotificationWhereInput = { link: { startsWith: '/portal' } };
/** İç sistemler çalışanı kendi birimine iletilen kayıtları "Birimimiz" bölümünün bulunduğu modülde görür; bildirimi de o modülde çıkar. */
const modulunki = (user: any, module?: string): Prisma.NotificationWhereInput => {
    if (!module) return {};
    const kendi: Prisma.NotificationWhereInput = { module: { in: [module, 'settings'] } };
    return module === birimModulu(user) ? { OR: [kendi, BIRIMDEN] } : { AND: [kendi, { OR: [{ link: null }, { NOT: BIRIMDEN }] }] };
};

@Injectable()
export class NotificationService {
    private readonly logger = new Logger(NotificationService.name);

    constructor(private prisma: PrismaService) { }

    create({ userId, ...b }: NotificationPayload & { userId: string }) { return bildir(this.prisma, [userId], b); }

    /** Verilen yetkiyi taşıyan etkin kullanıcılara bildirim gönderir. Haber verilmeyecek kişiler `haric` ile çıkarılır. */
    async notifyByPermission(yetki: YetkiKodu, data: NotificationPayload, haric: string[] = []) {
        const kisiler = await this.prisma.user.findMany({ where: etkinYetkili(yetki), select: { id: true } });
        const alicilar = kisiler.map(k => k.id).filter(id => !haric.includes(id));
        if (!alicilar.length) {
            this.logger.warn(`"${yetkiAdi(yetki)}" yetkisi hiçbir etkin kullanıcıda yok, bildirim gönderilmedi: ${data.title}`);
            return this.yetkilisiYok(yetki, kisiler.length > 0);
        }
        await bildir(this.prisma, alicilar, data);
    }

    /** Bir işi yapacak kimse kalmadıysa sistem yöneticisi öğrenir. İşin kendisi yazılmaz, okunmamış aynı uyarı yinelenmez. */
    private async yetkilisiYok(yetki: YetkiKodu, baskasiGerekli: boolean) {
        const title = 'Yetkili kullanıcı yok', description = baskasiGerekli
            ? `"${yetkiAdi(yetki)}" yetkisi olan kişilerin yapamayacağı bir iş bekliyor. Yetkiyi içeren rolü başka bir kullanıcıya da verin.`
            : `"${yetkiAdi(yetki)}" yetkisi hiçbir etkin kullanıcıda yok, bu yetkiyi bekleyen işler ilerlemiyor. Yetkiyi içeren rolü bir kullanıcıya verin.`;
        const [yoneticiler, okunmamis] = await Promise.all([
            this.prisma.user.findMany({ where: etkinYetkili('ADMIN:USER_MANAGE'), select: { id: true } }),
            this.prisma.notification.findMany({ where: { title, description, isRead: false }, select: { userId: true } }),
        ]);
        await bildir(this.prisma, yoneticiler.map(k => k.id).filter(id => !okunmamis.some(b => b.userId === id)), { title, description, type: 'warning', module: 'settings', link: '/settings/users' });
    }

    async listele(user: any, f: BildirimListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams({ page: f.page, pageSize: f.pageSize ?? 20 });
        const kendi: Prisma.NotificationWhereInput = { userId: user.id, ...modulunki(user, f.module) };
        const [durumlar, konular] = [bol(f.durum).filter(d => Object.keys(DURUMLAR).includes(d)), bol(f.konu)];
        const where: Prisma.NotificationWhereInput = {
            AND: [kendi, durumlar.length ? { OR: durumlar.map(d => DURUMLAR[d]) } : {}, konular.length ? { category: { in: konular } } : {}, aramaKosulu(f.ara, ['title', 'description'])],
        };
        const say = (w: Prisma.NotificationWhereInput) => this.prisma.notification.count({ where: { AND: [kendi, w] } });
        const [items, total, toplam, okunmamis, dikkat, gruplar] = await Promise.all([
            this.prisma.notification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take, select: { id: true, title: true, description: true, type: true, category: true, link: true, isRead: true, createdAt: true } }),
            this.prisma.notification.count({ where }), say({}), say(DURUMLAR.OKUNMADI), say(DIKKAT),
            this.prisma.notification.groupBy({ by: ['category'], where: kendi }),
        ]);
        return { items, total, page, pageSize, ozet: { toplam, okunmamis, dikkat }, konular: gruplar.map(g => g.category).sort((a, b) => a.localeCompare(b, 'tr')) };
    }

    okunmamis(user: any, module?: string) {
        return this.prisma.notification.count({ where: { userId: user.id, isRead: false, ...modulunki(user, module) } });
    }

    async oku(id: string, userId: string) {
        const { count } = await this.prisma.notification.updateMany({ where: { id, userId, isRead: false }, data: { isRead: true } });
        return { okunan: count };
    }

    async hepsiniOku(user: any, module?: string) {
        const { count } = await this.prisma.notification.updateMany({ where: { userId: user.id, isRead: false, ...modulunki(user, module) }, data: { isRead: true } });
        return { okunan: count };
    }
}
