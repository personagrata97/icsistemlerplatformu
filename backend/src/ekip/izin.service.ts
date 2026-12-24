import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { isGunuSayisi } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { EkipService } from './ekip.service';
import { BEKLEYEN_IZIN, GECERLI_IZIN, IZIN, IZIN_MODULLERI, IZIN_YONETICISI, IzinDto, IzinKarariDto, IzinModulu, IzinTalebiDto } from './izin.dto';

const KISI = { select: { id: true, displayName: true, title: true } } as const;
const IZIN_ALANLARI = {
    id: true, type: true, startDate: true, endDate: true, status: true, description: true, managerNote: true, created_at: true, user: KISI, proxyUser: KISI,
} satisfies Prisma.UserLeaveSelect;
const gun = (t: Date) => t.toLocaleDateString('tr-TR', { timeZone: 'UTC' });
const aralik = (i: { startDate: Date; endDate: Date }) => (+i.startDate === +i.endDate ? gun(i.startDate) : `${gun(i.startDate)} - ${gun(i.endDate)}`);
const profil = (modul: IzinModulu) => `/${modul.toLowerCase()}/profile?tab=leaves`;

const gorunum = <T extends { status: string; startDate: Date; endDate: Date }>(i: T) => ({ ...i, status: BEKLEYEN_IZIN.includes(i.status) ? IZIN.BEKLEMEDE : i.status, workdays: isGunuSayisi(i.startDate, i.endDate) });

/** Bütün modüllerin izin kayıtları: kişi talep eder, modülünün yöneticisi karara bağlar. Kimse kendi iznini onaylayamaz. */
@Injectable()
export class IzinService {
    constructor(private prisma: PrismaService, private ekip: EkipService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    private yonettigi = (user: any) => IZIN_MODULLERI.filter(m => yetkiliMi(user, IZIN_YONETICISI[m]));

    async talepEt(user: any, { modul, ...dto }: IzinTalebiDto) {
        if (!(await this.ekip.ekipteMi(user.id, modul))) throw new ForbiddenException('Bu modülün ekibinde değilsiniz.');
        const veri = await this.denetle(user.id, dto);
        // Talebi karara bağlayacak başka yönetici yoksa kayıt bekletilmez; işlem kayıtlarında görünür.
        const yoneticiler = await this.prisma.user.findMany({ where: { AND: [etkinYetkili(IZIN_YONETICISI[modul]), { id: { not: user.id } }] }, select: { id: true } });
        const dogrudan = !yoneticiler.length && yetkiliMi(user, IZIN_YONETICISI[modul]);
        const izin = await this.prisma.userLeave.create({ data: { ...veri, userId: user.id, status: dogrudan ? IZIN.ONAYLI : IZIN.BEKLEMEDE }, select: IZIN_ALANLARI });
        await this.kaydet(dogrudan ? 'İzin kaydedildi' : 'İzin talep edildi', izin, dogrudan ? 'Karara bağlayacak başka yönetici yok.' : undefined);
        await Promise.all(yoneticiler.map(y => this.bildir(y.id, 'İzin talebi', `${izin.user.displayName}: ${izin.type}, ${aralik(izin)}.`, modul)));
        if (dogrudan) await this.vekileBildir(izin, modul);
        return izin;
    }

    /** Karara bağlanmamış talebi sahibi geri çeker. */
    async geriCek(user: any, id: string) {
        const izin = await this.prisma.userLeave.findFirst({ where: { id, userId: user.id, isDeleted: false }, select: IZIN_ALANLARI });
        if (!izin) throw new NotFoundException('İzin kaydı bulunamadı.');
        if (!BEKLEYEN_IZIN.includes(izin.status)) throw new BadRequestException('Karara bağlanan izni yöneticiniz iptal edebilir.');
        await this.durumYaz(izin, IZIN.IPTAL);
        await this.kaydet('İzin talebi geri çekildi', izin);
        return { id };
    }

    /** Modül ekibinin bekleyen talepleri ve bitmemiş onaylı izinleri */
    async ekibinIzinleri(user: any, modul: IzinModulu) {
        if (!this.yonettigi(user).includes(modul)) throw new ForbiddenException('Ekibin izinlerini yalnızca modül yöneticisi görebilir.');
        const ekip = (await this.ekip.liste(modul)).filter(k => k.isActive && k.id !== user.id).map(k => k.id);
        const izinler = await this.prisma.userLeave.findMany({
            where: { userId: { in: ekip }, isDeleted: false, OR: [{ status: { in: BEKLEYEN_IZIN } }, { status: IZIN.ONAYLI, endDate: { gte: this.bugun() } }] },
            orderBy: { startDate: 'asc' }, select: IZIN_ALANLARI,
        });
        return izinler.map(gorunum)
            .sort((a, b) => Number(b.status === IZIN.BEKLEMEDE) - Number(a.status === IZIN.BEKLEMEDE));
    }

    /** Ekipteki kişinin bütün izinleri */
    async kisininIzinleri(user: any, kisiId: string) {
        await this.yonetilen(user, kisiId);
        const izinler = await this.prisma.userLeave.findMany({ where: { userId: kisiId, isDeleted: false }, orderBy: { startDate: 'desc' }, select: IZIN_ALANLARI });
        return izinler.map(gorunum);
    }

    /** Yöneticinin personel adına girdiği izin onaylı sayılır. */
    async yoneticiEkle(user: any, userId: string, dto: IzinDto) {
        const modul = await this.yonetilen(user, userId);
        const izin = await this.prisma.userLeave.create({ data: { ...await this.denetle(userId, dto), userId, status: IZIN.ONAYLI }, select: IZIN_ALANLARI });
        await this.kaydet('İzin kaydedildi', izin);
        await Promise.all([this.bildir(userId, 'İzniniz kaydedildi', `${izin.type}, ${aralik(izin)}.`, modul, 'success'), this.vekileBildir(izin, modul)]);
        return izin;
    }

    async yoneticiDuzenle(user: any, id: string, dto: IzinDto) {
        const eski = await this.bul(id);
        const modul = await this.yonetilen(user, eski.user.id);
        if (!GECERLI_IZIN.includes(eski.status)) throw new BadRequestException('Reddedilen ya da iptal edilen izin değiştirilemez.');
        const izin = await this.prisma.userLeave.update({ where: { id }, data: await this.denetle(eski.user.id, dto, id), select: IZIN_ALANLARI });
        await this.kaydet('İzin değiştirildi', izin);
        if (aralik(eski) !== aralik(izin) || eski.type !== izin.type) await this.bildir(eski.user.id, 'İzin kaydınız değişti', `${izin.type}, ${aralik(izin)}.`, modul);
        if (izin.status === IZIN.ONAYLI && izin.proxyUser?.id !== eski.proxyUser?.id) await this.vekileBildir(izin, modul);
        return izin;
    }

    async kararVer(user: any, id: string, { karar, gerekce }: IzinKarariDto) {
        const izin = await this.bul(id);
        const modul = await this.yonetilen(user, izin.user.id);
        const bekliyor = BEKLEYEN_IZIN.includes(izin.status);
        if (karar === IZIN.IPTAL ? izin.status !== IZIN.ONAYLI : !bekliyor) throw new BadRequestException(karar === IZIN.IPTAL ? 'Yalnızca onaylı izin iptal edilir.' : 'Bu talep daha önce karara bağlandı.');
        if (karar !== IZIN.ONAYLI && !gerekce) throw new BadRequestException('Gerekçe zorunludur.');
        await this.durumYaz(izin, karar, gerekce);
        await this.kaydet(karar === IZIN.ONAYLI ? 'İzin onaylandı' : karar === IZIN.RET ? 'İzin talebi reddedildi' : 'İzin iptal edildi', izin);
        const baslik = karar === IZIN.ONAYLI ? 'İzniniz onaylandı' : karar === IZIN.RET ? 'İzin talebiniz reddedildi' : 'İzniniz iptal edildi';
        await this.bildir(izin.user.id, baslik, `${izin.type}, ${aralik(izin)}.${gerekce ? ` Not: ${gerekce}` : ''}`, modul, karar === IZIN.ONAYLI ? 'success' : 'warning');
        if (karar === IZIN.ONAYLI) await this.vekileBildir(izin, modul);
        return { id };
    }

    private bugun = () => new Date(`${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date())}T00:00:00Z`);

    private async bul(id: string) {
        const izin = await this.prisma.userLeave.findFirst({ where: { id, isDeleted: false }, select: IZIN_ALANLARI });
        if (!izin) throw new NotFoundException('İzin kaydı bulunamadı.');
        return izin;
    }

    /** Kişinin, yöneticinin ekibinde olduğu modül. Başka ekibin kaydı "bulunamadı" sayılır. */
    private async yonetilen(user: any, kisiId: string): Promise<IzinModulu> {
        if (user.id === kisiId) throw new ForbiddenException('Kendi izniniz hakkında karar veremezsiniz.');
        for (const m of this.yonettigi(user)) if (await this.ekip.ekipteMi(kisiId, m)) return m;
        throw new NotFoundException('İzin kaydı bulunamadı.');
    }

    private async denetle(userId: string, dto: IzinDto, haricId?: string) {
        const [startDate, endDate] = [dto.startDate, dto.endDate].map(t => new Date(`${t.slice(0, 10)}T00:00:00Z`));
        if (endDate < startDate) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
        if (dto.proxyUserId === userId) throw new BadRequestException('Kişi kendisine vekil olamaz.');
        const donemde = { isDeleted: false, status: { in: GECERLI_IZIN }, startDate: { lte: endDate }, endDate: { gte: startDate } };
        const [cakisan, vekil, vekilinIzni] = await Promise.all([
            this.prisma.userLeave.findFirst({ where: { userId, ...donemde, ...(haricId && { id: { not: haricId } }) }, select: { type: true, startDate: true, endDate: true } }),
            dto.proxyUserId ? this.prisma.user.findFirst({ where: { id: dto.proxyUserId, isActive: true, isDeleted: false }, select: { displayName: true } }) : null,
            dto.proxyUserId ? this.prisma.userLeave.findFirst({ where: { userId: dto.proxyUserId, ...donemde }, select: { startDate: true, endDate: true } }) : null,
        ]);
        if (cakisan) throw new ConflictException(`Bu tarihlerde kayıtlı izin var: ${cakisan.type}, ${aralik(cakisan)}.`);
        if (dto.proxyUserId && !vekil) throw new BadRequestException('Vekil bulunamadı.');
        if (vekilinIzni) throw new ConflictException(`${vekil!.displayName} ${aralik(vekilinIzni)} tarihlerinde izinli, vekil olamaz.`);
        return { type: dto.type, startDate, endDate, proxyUserId: dto.proxyUserId || null, description: dto.description || null };
    }

    /** Aynı anda verilen iki karardan yalnızca ilki geçerlidir. */
    private async durumYaz(izin: { id: string; status: string }, status: string, managerNote?: string) {
        const { count } = await this.prisma.userLeave.updateMany({ where: { id: izin.id, status: izin.status }, data: { status, ...(managerNote && { managerNote }) } });
        if (!count) throw new ConflictException('Kayıt bu sırada değişti; sayfayı yenileyin.');
    }

    /** İzin türü yazılmaz; kayıtları gören herkesin sağlık bilgisini görmesi gerekmez. */
    private kaydet = (action: string, izin: { id: string; startDate: Date; endDate: Date; user: { displayName: string } }, ek?: string) =>
        this.kayitlar.createLog({ action, details: `${izin.user.displayName}, ${aralik(izin)}.${ek ? ` ${ek}` : ''}`, targetType: 'UserLeave', targetId: izin.id });

    /** Vekile iznin türü yazılmaz; sağlık raporu gibi özel bilgi yöneticide kalır. */
    private vekileBildir = async (izin: { startDate: Date; endDate: Date; user: { displayName: string }; proxyUser: { id: string } | null }, modul: IzinModulu) => {
        if (izin.proxyUser) await this.bildir(izin.proxyUser.id, 'Vekâlet', `${izin.user.displayName} izinliyken (${aralik(izin)}) yerine siz bakacaksınız.`, modul);
    };

    private bildir = (userId: string, title: string, description: string, modul: IzinModulu, type: 'info' | 'success' | 'warning' = 'info') =>
        this.bildirimler.create({ userId, title, description, type, category: 'İzin', link: profil(modul), module: modul.toLowerCase() });
}
