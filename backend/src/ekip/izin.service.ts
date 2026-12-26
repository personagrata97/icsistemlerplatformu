import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { gunAnahtari, isGunuEkle, isGunuSayisi } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { EkipService } from './ekip.service';
import { BEKLEYEN_IZIN, GECERLI_IZIN, IZIN, IZIN_MODULLERI, IZIN_YONETICISI, IzinDto, IzinKarariDto, IzinModulu, IzinOnizlemeDto, IzinTalebiDto } from './izin.dto';
import { tarihYaz } from '../common/tarih';

const KISI = { select: { id: true, displayName: true, title: true } } as const;
const IZIN_ALANLARI = {
    id: true, type: true, startDate: true, endDate: true, status: true, description: true, managerNote: true, modul: true, kararVeren: true, kararTarihi: true, created_at: true, user: KISI, proxyUser: KISI,
} satisfies Prisma.UserLeaveSelect;
const aralik = (i: { startDate: Date; endDate: Date }) => (+i.startDate === +i.endDate ? tarihYaz(i.startDate) : `${tarihYaz(i.startDate)} - ${tarihYaz(i.endDate)}`);
const profil = (modul: IzinModulu) => `/${modul.toLowerCase()}/profile?tab=leaves`;

const gorunum = <T extends { status: string; startDate: Date; endDate: Date }>(i: T) => ({ ...i, status: BEKLEYEN_IZIN.includes(i.status) ? IZIN.BEKLEMEDE : i.status, workdays: isGunuSayisi(i.startDate, i.endDate) });

/** Onay bekleyen talep bu kadar iş gününde bir hatırlatılır. */
const HATIRLATMA_GUNU = 2;
const GUN = 86400000;

/** Bütün modüllerin izin kayıtları: kişi talep eder, modülünün yöneticisi karar verir. Kimse kendi iznini onaylayamaz. */
@Injectable()
export class IzinService {
    constructor(private prisma: PrismaService, private ekip: EkipService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    private yonettigi = (user: any) => IZIN_MODULLERI.filter(m => yetkiliMi(user, IZIN_YONETICISI[m]));

    async talepEt(user: any, { modul, ...dto }: IzinTalebiDto) {
        if (!(await this.ekip.ekipteMi(user.id, modul))) throw new ForbiddenException('Bu modülün ekibinde değilsiniz.');
        const veri = await this.denetle(user.id, dto);
        // Karar verecek başka yönetici yoksa kayıt bekletilmez. Bu durum işlem kayıtlarında görünür.
        const yoneticiler = await this.yoneticileri(modul, user.id);
        const dogrudan = !yoneticiler.length && yetkiliMi(user, IZIN_YONETICISI[modul]);
        const izin = await this.prisma.userLeave.create({ data: { ...veri, modul, userId: user.id, status: dogrudan ? IZIN.ONAYLI : IZIN.BEKLEMEDE }, select: IZIN_ALANLARI });
        await this.kaydet(dogrudan ? 'İzin kaydedildi' : 'İzin talep edildi', izin, dogrudan ? 'Karar verecek başka yönetici yok.' : undefined);
        await Promise.all(yoneticiler.map(y => this.bildir(y.id, 'İzin talebi', `${izin.user.displayName}: ${izin.type}, ${aralik(izin)}.`, modul)));
        if (dogrudan) await this.vekileBildir(izin, modul);
        return izin;
    }

    /** Karar verecek yöneticiler; talebi açan kişi talebinin kimde beklediğini görür. */
    yoneticileri = (modul: IzinModulu, haric: string) => this.prisma.user.findMany({
        where: { AND: [etkinYetkili(IZIN_YONETICISI[modul]), { id: { not: haric } }] }, orderBy: { displayName: 'asc' }, select: { id: true, displayName: true },
    });

    /** Talep gönderilmeden önce kişiye izninin kaç iş günü tuttuğu ve o tarihlerdeki işleri gösterilir. */
    async onizle(user: any, { modul, startDate, endDate }: IzinOnizlemeDto) {
        if (!(await this.ekip.ekipteMi(user.id, modul))) throw new ForbiddenException('Bu modülün ekibinde değilsiniz.');
        const [ilk, son] = this.donem(startDate, endDate);
        return { isGunu: isGunuSayisi(ilk, son), onaylayanlar: (await this.yoneticileri(modul, user.id)).map(y => y.displayName), isler: await this.ekip.donemdekiIsleri(modul, user.id, ilk, son, user) };
    }

    /** Yöneticinin karardan önce gördükleri: kişinin o tarihlerdeki işleri ve ekipte izinli olan öteki kişiler */
    async etkisi(user: any, id: string) {
        const izin = await this.bul(id), modul = await this.yonetilen(user, izin.user.id);
        const ekip = (await this.ekip.liste(modul)).filter(k => k.isActive), digerleri = ekip.filter(k => k.id !== izin.user.id).map(k => k.id);
        const [isler, izinliler] = await Promise.all([
            this.ekip.donemdekiIsleri(modul, izin.user.id, izin.startDate, izin.endDate, user),
            this.prisma.userLeave.findMany({
                where: { userId: { in: digerleri }, isDeleted: false, status: { in: GECERLI_IZIN }, startDate: { lte: izin.endDate }, endDate: { gte: izin.startDate } },
                orderBy: { startDate: 'asc' }, select: { startDate: true, endDate: true, status: true, user: { select: { displayName: true } } },
            }),
        ]);
        return { ekip: ekip.length, onaylayanlar: (await this.yoneticileri(modul, izin.user.id)).map(y => y.displayName), isler, izinliler: izinliler.map(i => ({ ad: i.user.displayName, ilk: gunAnahtari(i.startDate), son: gunAnahtari(i.endDate), bekliyor: BEKLEYEN_IZIN.includes(i.status) })) };
    }

    /** Karar verilmemiş talebi sahibi geri çeker. Onaylanan izinden, izin başlamadan vazgeçebilir. */
    async geriCek(user: any, id: string) {
        const izin = await this.prisma.userLeave.findFirst({ where: { id, userId: user.id, isDeleted: false }, select: IZIN_ALANLARI });
        if (!izin) throw new NotFoundException('İzin kaydı bulunamadı.');
        const bekliyor = BEKLEYEN_IZIN.includes(izin.status);
        if (!bekliyor && izin.status !== IZIN.ONAYLI) throw new BadRequestException('Bu talep için daha önce karar verilmiş.');
        if (!bekliyor && izin.startDate <= this.bugun()) throw new BadRequestException('Başlamış izni yalnızca yöneticiniz iptal edebilir.');
        await this.durumYaz(izin, IZIN.IPTAL, { kararVeren: izin.user.displayName, kararTarihi: new Date() });
        await this.kaydet(bekliyor ? 'İzin talebi geri çekildi' : 'İzinden vazgeçildi', izin);
        const modul = await this.modulu(izin);
        if (modul) {
            await Promise.all((await this.yoneticileri(modul, user.id)).map(y => this.bildir(y.id, bekliyor ? 'İzin talebi geri çekildi' : 'İzinden vazgeçildi', `${izin.user.displayName}, ${aralik(izin)}.`, modul)));
            if (!bekliyor) await this.vekaletBitti(izin, modul);
        }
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
        const izin = await this.prisma.userLeave.create({ data: { ...await this.denetle(userId, dto), userId, modul, status: IZIN.ONAYLI, kararVeren: user.displayName, kararTarihi: new Date() }, select: IZIN_ALANLARI });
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
        if (izin.status === IZIN.ONAYLI) {
            const vekilDegisti = izin.proxyUser?.id !== eski.proxyUser?.id;
            if (vekilDegisti) await this.vekaletBitti(eski, modul);
            if (vekilDegisti || aralik(eski) !== aralik(izin)) await this.vekileBildir(izin, modul);
        }
        return izin;
    }

    async kararVer(user: any, id: string, { karar, gerekce }: IzinKarariDto) {
        const izin = await this.bul(id);
        const modul = await this.yonetilen(user, izin.user.id);
        const bekliyor = BEKLEYEN_IZIN.includes(izin.status);
        if (karar === IZIN.IPTAL ? izin.status !== IZIN.ONAYLI : !bekliyor) throw new BadRequestException(karar === IZIN.IPTAL ? 'Yalnızca onaylı izin iptal edilir.' : 'Bu talep için daha önce karar verilmiş.');
        if (karar !== IZIN.ONAYLI && !gerekce) throw new BadRequestException('Gerekçe zorunludur.');
        // Talep beklerken vekil izne çıkmış olabilir.
        if (karar === IZIN.ONAYLI && izin.proxyUser) await this.vekilUygunMu(izin.proxyUser.id, izin.startDate, izin.endDate);
        await this.durumYaz(izin, karar, { managerNote: gerekce ?? null, kararVeren: user.displayName, kararTarihi: new Date() });
        await this.kaydet(karar === IZIN.ONAYLI ? 'İzin onaylandı' : karar === IZIN.RET ? 'İzin talebi reddedildi' : 'İzin iptal edildi', izin);
        const baslik = karar === IZIN.ONAYLI ? 'İzniniz onaylandı' : karar === IZIN.RET ? 'İzin talebiniz reddedildi' : 'İzniniz iptal edildi';
        await this.bildir(izin.user.id, baslik, `${izin.type}, ${aralik(izin)}.${gerekce ? ` Not: ${gerekce}` : ''}`, modul, karar === IZIN.ONAYLI ? 'success' : 'warning');
        if (karar === IZIN.ONAYLI) await this.vekileBildir(izin, modul);
        if (karar === IZIN.IPTAL) await this.vekaletBitti(izin, modul);
        return { id };
    }

    /** Karar bekleyen talebi, bekledikçe ve izin başlamadan bir iş günü önce yöneticisine hatırlatır. */
    @ZamanlanmisGorev('50 8 * * 1-5', 'Bekleyen izin talepleri')
    async hatirlat(simdi = new Date()) {
        if (!isGunuSayisi(simdi, simdi)) return;
        const yarin = isGunuEkle(simdi, 1), bugun = gunAnahtari(simdi);
        const talepler = await this.prisma.userLeave.findMany({ where: { isDeleted: false, status: { in: BEKLEYEN_IZIN }, user: { isActive: true } }, select: IZIN_ALANLARI });
        for (const t of talepler) {
            const gecen = isGunuSayisi(t.created_at, simdi) - 1, basliyor = gunAnahtari(t.startDate) > bugun && gunAnahtari(t.startDate) <= yarin;
            if (gecen < 1 || (gecen % HATIRLATMA_GUNU && !basliyor)) continue;
            const modul = await this.modulu(t);
            if (!modul) continue;
            await Promise.all((await this.yoneticileri(modul, t.user.id)).map(y => this.bildir(y.id, basliyor ? 'Yarın başlayacak izin onay bekliyor' : 'İzin talebi onayınızı bekliyor', `${t.user.displayName}: ${t.type}, ${aralik(t)}.`, modul, 'warning')));
        }
    }

    /** Eski kayıtta modül yazmaz, kişinin ekibinden bulunur. */
    private async modulu(izin: { modul: string | null; user: { id: string } }): Promise<IzinModulu | null> {
        if (izin.modul) return izin.modul as IzinModulu;
        for (const m of IZIN_MODULLERI) if (await this.ekip.ekipteMi(izin.user.id, m)) return m;
        return null;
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
        const [startDate, endDate] = this.donem(dto.startDate, dto.endDate);
        if (dto.proxyUserId === userId) throw new BadRequestException('Kişi kendisine vekil olamaz.');
        const donemde = { isDeleted: false, status: { in: GECERLI_IZIN }, startDate: { lte: endDate }, endDate: { gte: startDate } };
        const [cakisan] = await Promise.all([
            this.prisma.userLeave.findFirst({ where: { userId, ...donemde, ...(haricId && { id: { not: haricId } }) }, select: { type: true, startDate: true, endDate: true } }),
            dto.proxyUserId && this.vekilUygunMu(dto.proxyUserId, startDate, endDate),
        ]);
        if (cakisan) throw new ConflictException(`Bu tarihlerde kayıtlı izin var: ${cakisan.type}, ${aralik(cakisan)}.`);
        return { type: dto.type, startDate, endDate, proxyUserId: dto.proxyUserId || null, description: dto.description || null };
    }

    private donem(bas: string, bit: string): [Date, Date] {
        const [ilk, son] = [bas, bit].map(t => new Date(`${t.slice(0, 10)}T00:00:00Z`)), bugun = Date.now();
        if (son < ilk) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
        if (ilk.getTime() < bugun - 366 * GUN || son.getTime() > bugun + 731 * GUN) throw new BadRequestException('İzin en çok bir yıl geriye, iki yıl ileriye girilir. Tarihleri kontrol edin.');
        if (!isGunuSayisi(ilk, son)) throw new BadRequestException('Seçtiğiniz tarihler arasında iş günü yok.');
        return [ilk, son];
    }

    private async vekilUygunMu(id: string, ilk: Date, son: Date): Promise<void> {
        const [vekil, izni] = await Promise.all([
            this.prisma.user.findFirst({ where: { id, isActive: true, isDeleted: false }, select: { displayName: true } }),
            this.prisma.userLeave.findFirst({ where: { userId: id, isDeleted: false, status: { in: GECERLI_IZIN }, startDate: { lte: son }, endDate: { gte: ilk } }, select: { startDate: true, endDate: true } }),
        ]);
        if (!vekil) throw new BadRequestException('Vekil artık sistemde çalışan olarak görünmüyor. Başka bir vekil seçin.');
        if (izni) throw new ConflictException(`${vekil.displayName} ${aralik(izni)} tarihlerinde izinli, vekil olamaz.`);
    }

    /** Aynı anda verilen iki karardan yalnızca ilki geçerlidir. */
    private async durumYaz(izin: { id: string; status: string }, status: string, karar: Prisma.UserLeaveUpdateManyMutationInput = {}) {
        const { count } = await this.prisma.userLeave.updateMany({ where: { id: izin.id, status: izin.status }, data: { status, ...karar } });
        if (!count) throw new ConflictException('Kayıt bu sırada değişti. Sayfayı yenileyin.');
    }

    /** İzin türü yazılmaz; kayıtları gören herkesin sağlık bilgisini görmesi gerekmez. */
    private kaydet = (action: string, izin: { id: string; startDate: Date; endDate: Date; user: { displayName: string } }, ek?: string) =>
        this.kayitlar.createLog({ action, details: `${izin.user.displayName}, ${aralik(izin)}.${ek ? ` ${ek}` : ''}`, targetType: 'UserLeave', targetId: izin.id });

    /** Vekile iznin türü yazılmaz; sağlık raporu gibi özel bilgi yöneticide kalır. */
    private vekileBildir = async (izin: { startDate: Date; endDate: Date; user: { displayName: string }; proxyUser: { id: string } | null }, modul: IzinModulu) => {
        if (izin.proxyUser) await this.bildir(izin.proxyUser.id, 'Vekâlet', `${izin.user.displayName} izinliyken (${aralik(izin)}) yerine siz bakacaksınız.`, modul);
    };

    private vekaletBitti = async (izin: { startDate: Date; endDate: Date; user: { displayName: string }; proxyUser: { id: string } | null }, modul: IzinModulu) => {
        if (izin.proxyUser) await this.bildir(izin.proxyUser.id, 'Vekâlet sona erdi', `${izin.user.displayName} için ${aralik(izin)} tarihlerindeki vekâletiniz kalktı.`, modul);
    };

    private bildir = (userId: string, title: string, description: string, modul: IzinModulu, type: 'info' | 'success' | 'warning' = 'info') =>
        this.bildirimler.create({ userId, title, description, type, category: 'İzin', link: profil(modul), module: modul.toLowerCase() });
}
