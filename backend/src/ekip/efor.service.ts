import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { gorulebilirDenetim } from '../audit/audit-access.util';
import { DENETIM } from '../audit/denetim-durumu';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { gunAnahtari, isGunleri } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ozelligi, secenekler } from '../common/listeler/listeler';
import { ACIK_EFOR, ayAraligi, CALISMA_LISTESI, EFOR, EFOR_YONETICISI, EforDto, EforKarariDto, EforModulu, YeniEforDto } from './efor.dto';
import { EkipService } from './ekip.service';
import { IZIN } from './izin.dto';

const EN_COK_GUN = 31;

const EFOR_ALANLARI = {
    id: true, userId: true, modul: true, date: true, hours: true, activityType: true, description: true, status: true, managerNote: true,
    audit: { select: { id: true, auditCode: true, title: true } },
} satisfies Prisma.AuditTimesheetSelect;
const SIRA = [{ date: 'desc' }, { created_at: 'desc' }] satisfies Prisma.AuditTimesheetOrderByWithRelationInput[];
const GOREVSIZ: string[] = [DENETIM.TASLAK, DENETIM.IPTAL];
const saatli = <T extends { hours: Prisma.Decimal }>(e: T) => ({ ...e, hours: Number(e.hours) });
const topla = (l: { hours: number }[]) => Math.round(l.reduce((t, e) => t + e.hours, 0) * 100) / 100;
const sureYaz = (saat: number) => `${saat.toLocaleString('tr-TR')} saat`;
const gunYaz = (gun: string) => gun.split('-').reverse().join('.');

/** Teftiş ve İç Kontrol ekiplerinin çalışma süreleri: kişi yazar, modülün yöneticisi onaylar. Kimse kendi eforunu onaylayamaz. */
@Injectable()
export class EforService {
    constructor(private prisma: PrismaService, private ekip: EkipService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    /** Kişinin son on iki aydaki kayıtları ve efor yazabileceği denetimler */
    async benim(user: any, modul: EforModulu) {
        const bugun = gunAnahtari(new Date());
        const [liste, denetimler] = await Promise.all([
            this.prisma.auditTimesheet.findMany({ where: { userId: user.id, modul, date: { gt: `${Number(bugun.slice(0, 4)) - 1}${bugun.slice(4)}` } }, orderBy: SIRA, select: EFOR_ALANLARI }),
            modul === 'AUDIT' ? this.prisma.audit.findMany({ where: this.gorevi(user), orderBy: { created_at: 'desc' }, select: { id: true, auditCode: true, title: true } }) : [],
        ]);
        const efor = liste.map(saatli);
        const [buYil, buAy] = [4, 7].map(n => efor.filter(e => e.date.slice(0, n) === bugun.slice(0, n)));
        return {
            kayitlar: efor, denetimler,
            ozet: { yil: topla(buYil), ay: topla(buAy), onayda: topla(efor.filter(e => e.status === EFOR.ONAYDA)), gonderilecek: topla(efor.filter(e => ACIK_EFOR.includes(e.status))) },
        };
    }

    /** Tarih aralığı verilmişse hafta sonu, tatil ve onaylı izin günleri atlanır. */
    async ekle(user: any, { endDate, ...dto }: YeniEforDto) {
        const [ilk, son] = [dto.date, endDate || dto.date].map(t => t.slice(0, 10));
        if (son < ilk) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
        const gunler = ilk === son ? [ilk] : await this.calisilanGunler(user.id, ilk, son);
        if (!gunler.length) throw new BadRequestException('Seçilen tarihler arasında çalışılan iş günü yok.');
        const kayitlar: Awaited<ReturnType<EforService['denetle']>>[] = [];
        for (const date of gunler) kayitlar.push(await this.denetle(user, { ...dto, date }));
        await this.prisma.$transaction(kayitlar.map(k => this.prisma.auditTimesheet.create({ data: { ...k, userId: user.id, status: EFOR.TASLAK } })));
        return { adet: kayitlar.length };
    }

    private async calisilanGunler(userId: string, ilk: string, son: string) {
        const [bas, bit] = [new Date(ilk), new Date(son)];
        if ((bit.getTime() - bas.getTime()) / 86400000 >= EN_COK_GUN) throw new BadRequestException(`Bir seferde en çok ${EN_COK_GUN} günlük efor yazılabilir.`);
        const izinler = await this.prisma.userLeave.findMany({ where: { userId, status: IZIN.ONAYLI, startDate: { lte: new Date(bit.getTime() + 86399999) }, endDate: { gte: bas } }, select: { startDate: true, endDate: true } });
        return isGunleri(bas, bit).filter(g => !izinler.some(i => gunAnahtari(i.startDate) <= g && gunAnahtari(i.endDate) >= g));
    }

    async duzenle(user: any, id: string, dto: EforDto) {
        const eski = await this.acikKayit(user, id);
        if (eski.modul !== dto.modul) throw new BadRequestException('Kaydın modülü değiştirilemez.');
        return saatli(await this.prisma.auditTimesheet.update({ where: { id }, data: await this.denetle(user, dto, id), select: EFOR_ALANLARI }));
    }

    async sil(user: any, id: string) {
        await this.acikKayit(user, id);
        await this.prisma.auditTimesheet.delete({ where: { id } });
        return { id };
    }

    /** Onaylayacak başka yönetici yoksa kayıt bekletilmez; işlem kayıtlarında görünür. */
    async onayaGonder(user: any, idler: string[]) {
        const secilen = await this.prisma.auditTimesheet.findMany({ where: { id: { in: idler }, userId: user.id }, select: EFOR_ALANLARI });
        if (secilen.length !== new Set(idler).size) throw new NotFoundException('Efor kaydı bulunamadı.');
        if (secilen.some(e => !ACIK_EFOR.includes(e.status))) throw new BadRequestException('Seçilen kayıtlardan biri daha önce onaya gönderildi.');
        for (const modul of new Set(secilen.map(e => e.modul as EforModulu))) {
            const grup = secilen.filter(e => e.modul === modul).map(saatli);
            const yoneticiler = await this.prisma.user.findMany({ where: { AND: [etkinYetkili(EFOR_YONETICISI[modul]), { id: { not: user.id } }] }, select: { id: true } });
            const dogrudan = !yoneticiler.length && yetkiliMi(user, EFOR_YONETICISI[modul]);
            await this.durumYaz(grup, dogrudan ? { status: EFOR.ONAYLI, approvedById: user.id, approvedAt: new Date() } : { status: EFOR.ONAYDA });
            const ozet = `${this.donemi(grup)}, ${sureYaz(topla(grup))}`;
            await this.kaydet(dogrudan ? 'Efor kaydedildi' : 'Efor onaya gönderildi', `${ozet}.${dogrudan ? ' Onaylayacak başka yönetici yok.' : ''}`, grup, user.id);
            const link = `/${modul.toLowerCase()}/staff/timesheet?ay=${grup[0].date.slice(0, 7)}`;
            await Promise.all(yoneticiler.map(y => this.bildir(y.id, 'Efor onayı', `${user.displayName}: ${ozet}.`, modul, link)));
        }
        return { adet: secilen.length };
    }

    /** Denetimin eforu. Ekibi yöneten ve gözetim sorumlusu herkesinkini, ekip üyesi kendisininkini görür. */
    async denetimin(user: any, auditId: string) {
        const denetim = await this.prisma.audit.findFirst({ where: { AND: [{ id: auditId, isDeleted: false }, gorulebilirDenetim(user)] }, select: { supervisorId: true, status: true } });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        const herkes = denetim.supervisorId === user.id || yetkiliMi(user, 'AUDIT:STAFF_MANAGE');
        const [liste, gorevli] = await Promise.all([
            this.prisma.auditTimesheet.findMany({ where: { auditId, ...(!herkes && { userId: user.id }) }, orderBy: SIRA, select: { ...EFOR_ALANLARI, user: { select: { displayName: true, title: true, photoUrl: true } } } }),
            this.prisma.audit.count({ where: { AND: [{ id: auditId }, this.gorevi(user)] } }),
        ]);
        return { kayitlar: liste.map(saatli), herkes, yazabilir: gorevli > 0 };
    }

    /** Ekibin seçilen aydaki eforu; taslaklar kişinin kendisinde kalır. */
    async ekibin(user: any, modul: EforModulu, ay = gunAnahtari(new Date()).slice(0, 7)) {
        this.yonetici(user, modul);
        const ekip = (await this.ekip.liste(modul)).filter(k => k.isActive);
        const [gorunen, liste, bekleyen] = await Promise.all([
            modul === 'AUDIT' ? this.prisma.audit.findMany({ where: gorulebilirDenetim(user), select: { id: true } }) : [],
            this.prisma.auditTimesheet.findMany({ where: { userId: { in: ekip.map(k => k.id) }, modul, date: ayAraligi(ay), status: { in: [EFOR.ONAYDA, EFOR.ONAYLI] } }, orderBy: SIRA, select: EFOR_ALANLARI }),
            this.prisma.auditTimesheet.findMany({ where: { userId: { in: ekip.filter(k => k.id !== user.id).map(k => k.id) }, modul, status: EFOR.ONAYDA }, select: { date: true } }),
        ]);
        const acik = new Set(gorunen.map(d => d.id));
        // Çıkar çatışması bildirdiği denetimin adı yöneticiye de gösterilmez
        const denetimi = (e: typeof liste[number]) => ({ ...e, audit: e.audit && acik.has(e.audit.id) ? e.audit : null });
        return {
            ay, bekleyenAylar: [...new Set(bekleyen.map(e => e.date.slice(0, 7)))].sort(),
            ekip: ekip.map(k => {
                const kayitlar = liste.filter(e => e.userId === k.id).map(e => saatli(denetimi(e)));
                const gorevDisi = topla(kayitlar.filter(e => ozelligi(CALISMA_LISTESI[modul], e.activityType) === 'GOREV_DISI'));
                const toplam = topla(kayitlar);
                return { id: k.id, displayName: k.displayName, title: k.title, photoUrl: k.photoUrl, kendisi: k.id === user.id, toplam, gorevDisi, gorev: Math.round((toplam - gorevDisi) * 100) / 100, bekleyen: kayitlar.filter(e => e.status === EFOR.ONAYDA).length, kayitlar };
            }),
        };
    }

    /** Onaylanmış kayıt da düzeltilmesi için geri gönderilebilir. */
    async kararVer(user: any, { kayitlar: idler, modul, karar, gerekce }: EforKarariDto) {
        this.yonetici(user, modul);
        if (karar === EFOR.REVIZYON && !gerekce) throw new BadRequestException('Gerekçe zorunludur.');
        const secilen = (await this.prisma.auditTimesheet.findMany({ where: { id: { in: idler }, modul }, select: EFOR_ALANLARI })).map(saatli);
        const kisiler = [...new Set(secilen.map(e => e.userId))];
        if (kisiler.includes(user.id)) throw new ForbiddenException('Kendi eforunuz hakkında karar veremezsiniz.');
        const ekipte = await Promise.all(kisiler.map(k => this.ekip.ekipteMi(k, modul)));
        if (secilen.length !== new Set(idler).size || ekipte.includes(false)) throw new NotFoundException('Efor kaydı bulunamadı.');
        const uygun: string[] = karar === EFOR.ONAYLI ? [EFOR.ONAYDA] : [EFOR.ONAYDA, EFOR.ONAYLI];
        if (secilen.some(e => !uygun.includes(e.status))) throw new BadRequestException('Seçilen kayıtlardan biri onay beklemiyor.');
        await this.durumYaz(secilen, { status: karar, managerNote: gerekce ?? null, approvedById: karar === EFOR.ONAYLI ? user.id : null, approvedAt: karar === EFOR.ONAYLI ? new Date() : null });
        for (const kisi of kisiler) {
            const grup = secilen.filter(e => e.userId === kisi);
            const ozet = `${this.donemi(grup)}, ${sureYaz(topla(grup))}`;
            await this.kaydet(karar === EFOR.ONAYLI ? 'Efor onaylandı' : 'Efor geri gönderildi', `${ozet}.${gerekce ? ` ${gerekce}` : ''}`, grup, kisi);
            await this.bildir(kisi, karar === EFOR.ONAYLI ? 'Eforunuz onaylandı' : 'Eforunuz geri gönderildi', `${ozet}.${gerekce ? ` Not: ${gerekce}` : ''}`, modul, `/${modul.toLowerCase()}/profile?tab=timesheet`, karar === EFOR.ONAYLI ? 'success' : 'warning');
        }
        return { adet: secilen.length };
    }

    /** Kişinin görevli olduğu ve görebildiği denetimler */
    private gorevi = (user: any): Prisma.AuditWhereInput => ({
        AND: [{ isDeleted: false, status: { notIn: GOREVSIZ } }, gorulebilirDenetim(user), { OR: [{ supervisorId: user.id }, { teamMembers: { some: { userId: user.id, aktif: true } } }] }],
    });

    private yonetici(user: any, modul: EforModulu) {
        if (!yetkiliMi(user, EFOR_YONETICISI[modul])) throw new ForbiddenException('Ekibin eforunu yalnızca modül yöneticisi görebilir.');
    }

    private async acikKayit(user: any, id: string) {
        const kayit = await this.prisma.auditTimesheet.findFirst({ where: { id, userId: user.id }, select: { status: true, modul: true } });
        if (!kayit) throw new NotFoundException('Efor kaydı bulunamadı.');
        if (!ACIK_EFOR.includes(kayit.status)) throw new BadRequestException(kayit.status === EFOR.ONAYLI ? 'Onaylanan efor değiştirilemez.' : 'Onay bekleyen efor değiştirilemez.');
        return kayit;
    }

    private async denetle(user: any, { modul, hours, activityType, auditId, description, ...dto }: EforDto, haricId?: string) {
        if (!(await this.ekip.ekipteMi(user.id, modul))) throw new ForbiddenException('Bu modülün ekibinde değilsiniz.');
        const date = dto.date.slice(0, 10);
        if (date > gunAnahtari(new Date())) throw new BadRequestException('İleri tarihli efor yazılamaz.');
        const tur = secenekler(CALISMA_LISTESI[modul]).find(s => s.ad === activityType);
        if (!tur) throw new BadRequestException('Çalışma türü bu modülde kullanılmıyor.');
        if (auditId) {
            if (modul !== 'AUDIT' || tur.ozellik === 'GOREV_DISI') throw new BadRequestException('Bu çalışma türü bir denetime bağlanmaz.');
            if (!(await this.prisma.audit.count({ where: { AND: [{ id: auditId }, this.gorevi(user)] } }))) throw new BadRequestException('Yalnızca görevli olduğunuz denetime efor yazabilirsiniz.');
        }
        const ayniGun = await this.prisma.auditTimesheet.findMany({ where: { userId: user.id, date, ...(haricId && { id: { not: haricId } }) }, select: { hours: true } });
        const toplam = topla(ayniGun.map(saatli));
        if (toplam + hours > 24) throw new BadRequestException(`${gunYaz(date)} için ${sureYaz(toplam)} kayıtlı. Bir güne 24 saatten fazla yazılamaz.`);
        return { modul, date, hours, activityType, auditId: auditId || null, description: description || null };
    }

    /** Aynı anda verilen iki karardan yalnızca ilki geçerlidir. */
    private async durumYaz(secilen: { id: string; status: string }[], data: Prisma.AuditTimesheetUncheckedUpdateManyInput) {
        await this.prisma.$transaction(async tx => {
            for (const status of new Set(secilen.map(e => e.status))) {
                const idler = secilen.filter(e => e.status === status).map(e => e.id);
                const { count } = await tx.auditTimesheet.updateMany({ where: { id: { in: idler }, status }, data });
                if (count !== idler.length) throw new ConflictException('Kayıt bu sırada değişti. Sayfayı yenileyin.');
            }
        });
    }

    private donemi(grup: { date: string }[]) {
        const gunler = grup.map(e => e.date).sort();
        return gunler[0] === gunler.at(-1) ? gunYaz(gunler[0]) : `${gunYaz(gunler[0])} - ${gunYaz(gunler.at(-1)!)}`;
    }

    private kaydet = async (action: string, details: string, grup: { id: string }[], kisiId: string) => {
        const kisi = await this.prisma.user.findUnique({ where: { id: kisiId }, select: { displayName: true } });
        await this.kayitlar.createLog({ action, details: `${kisi?.displayName ?? ''}, ${details}`, targetType: 'AuditTimesheet', targetId: grup[0].id });
    };

    private bildir = (userId: string, title: string, description: string, modul: EforModulu, link: string, type: 'info' | 'success' | 'warning' = 'info') =>
        this.bildirimler.create({ userId, title, description, type, category: 'Efor', link, module: modul.toLowerCase() });
}
