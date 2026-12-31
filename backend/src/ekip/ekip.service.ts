import { kidem } from './kidem';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { HesapService } from '../auth/hesap.service';
import { LdapService } from '../auth/ldap.service';
import { HAZIR_ROLLER, ROL } from '../auth/permission-catalog';
import { EGITIM, gunSonu, KATILIM_BEKLIYOR, KARAR_BEKLEYEN_EGITIM, TAKVIMDEKI_EGITIM, ucretYaz } from './egitim';
import { gorevDonemi, gorevTarihleri, gorulebilirDenetim } from '../audit/audit-access.util';
import { DENETIM } from '../audit/denetim-durumu';
import { yetkiliMi } from '../auth/permission.util';
import { gunAnahtari, isGunleri } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { buYil, bugunYaz, donemYaz, yilAraligi } from '../common/tarih';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { modulBirimi, ModulKodu } from '../common/modul-birimi';
import { acikIsler, devirBildir } from './acik-isler';
import { kimlikTekil } from './kimlik';
import { EkipDurumuDto, EkipTakvimiDto, EkipUyesiDto, YeniEkipUyesiDto, YETKINLIKLER, YetkinlikDegerlendirmesiDto, YetkinlikModulu } from './ekip.dto';
import { EFOR, EFOR_YONETICISI, EforModulu } from './efor.dto';
import { BEKLEYEN_IZIN, IZIN_MODULLERI, IZIN_YONETICISI } from './izin.dto';

export type EkipModulu = 'AUDIT' | 'CONTROL' | 'RISK' | 'SANCTION';

/** Modül yöneticisinin verebileceği roller (ilki yeni kişinin rolü) ve ekibinde sayılması olağan olan diğer yetki alanları. Yönetici rolünü sistem yöneticisi verir. */
const EKIPLER: Record<EkipModulu, { ad: string; roller: string[]; alanlar: string[] }> = {
    AUDIT: { ad: 'Denetim ekibi', roller: [ROL.MUFETTIS, ROL.GOZETIM], alanlar: ['AUDIT', 'ETHICS', 'DOCUMENT'] },
    CONTROL: { ad: 'İç kontrol ekibi', roller: [ROL.IC_KONTROL_UZMANI], alanlar: ['CONTROL', 'DOCUMENT'] },
    RISK: { ad: 'Risk ekibi', roller: [ROL.RISK_UZMANI], alanlar: ['RISK', 'DOCUMENT'] },
    SANCTION: { ad: 'MASAK uyum ekibi', roller: [ROL.UYUM_UZMANI], alanlar: ['SANCTION', 'DOCUMENT'] },
};
const ONAY_BEKLIYOR = 'Onay Bekliyor';
/** Takvimin bir seferde gösterdiği ay sayısı */
const TAKVIM_AYI = 3;
const TAKVIM_DENETIMLERI: string[] = [DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.MUDURDE, DENETIM.TAMAMLANDI];
export interface TakvimOlayi { kisiId: string; tur: 'IZIN' | 'EGITIM' | 'GOREV'; ad: string; ilk: string; son: string; kayitId: string | null }

/** Birimi adına yanıt verebilmek kişiyi modülün ekibinden yapmaz. */
const BIRIM_YANITI = 'UNIT_RESPOND';

const ROLLER = { select: { role: { select: { code: true, name: true, isDeleted: true, permissions: { select: { permission: { select: { module: true, action: true } } } } } } } } as const;
const UYE = {
    id: true, username: true, displayName: true, title: true, department: true, email: true, phoneNumber: true, registerNumber: true, jobStartDate: true, photoUrl: true, isActive: true, isAdUser: true,
    roles: ROLLER,
} satisfies Prisma.UserSelect;
type Uye = Prisma.UserGetPayload<{ select: typeof UYE }>;

const SERTIFIKALAR = { where: { isDeleted: false }, orderBy: { created_at: 'asc' }, select: { name: true } } as const;
const izinler = (u: Pick<Uye, 'roles'>) => u.roles.filter(r => !r.role.isDeleted).flatMap(r => r.role.permissions.map(p => p.permission));

/** Adresteki modülü okur ve oturumdaki kişinin o modülün ekibini görebildiğini ya da yönettiğini denetler. */
export function ekipModulu(user: any, ham: string, yonetim = false): EkipModulu {
    const modul = IZIN_MODULLERI.find(m => m.toLowerCase() === ham);
    if (!modul) throw new NotFoundException('Modül bulunamadı.');
    if (!yetkiliMi(user, yonetim ? IZIN_YONETICISI[modul] : `${modul}:VIEW`)) throw new ForbiddenException(yonetim ? 'Ekibi yalnızca modül yöneticisi yönetebilir.' : 'Bu modülün ekibini görme yetkiniz yok.');
    return modul;
}

/** Modülün ekibi: birim yanıtı dışında modülde yetkisi olan kişiler */
export const ekipUyesi = (modul: EkipModulu): Prisma.UserWhereInput => ({ isDeleted: false, roles: { some: { role: { isDeleted: false, permissions: { some: { permission: { module: modul, action: { not: BIRIM_YANITI } } } } } } } });

/**
 * İç sistemler modüllerinin ekipleri. Modül yöneticisi yalnızca kendi ekibindeki kişilerin bilgisini değiştirebilir;
 * başka bir modülde ya da sistem yönetiminde de görevi olan kişinin kaydı Ayarlar ekranından yönetilir.
 */
@Injectable()
export class EkipService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private ldap: LdapService, private hesaplar: HesapService, private bildirimler: NotificationService) { }

    private uyelik = ekipUyesi;
    private baskaGorevi = (modul: EkipModulu, u: Pick<Uye, 'roles'>) => izinler(u).some(i => !EKIPLER[modul].alanlar.includes(i.module) && i.action !== BIRIM_YANITI);

    /** Pasife alma gerekçesini yalnızca modül yöneticisi görür. */
    async liste(modul: EkipModulu, ayrintili = false) {
        const uyeler = await this.prisma.user.findMany({
            where: this.uyelik(modul), orderBy: { displayName: 'asc' },
            select: { ...UYE, certificates: SERTIFIKALAR, departureDate: ayrintili, separationReason: ayrintili, ...(ayrintili && { experiences: { where: { isDeleted: false }, select: { startDate: true, endDate: true } } }) },
        });
        return uyeler.map(({ roles, certificates, experiences, ...u }) => {
            const etkin = roles.filter(r => !r.role.isDeleted).map(r => r.role);
            return {
                ...u, ...(ayrintili && { kidem: kidem({ ...u, deneyimler: experiences }) }), sertifikalar: certificates.map(s => s.name), roller: etkin.map(r => r.name), rol: etkin.find(r => EKIPLER[modul].roller.includes(r.code))?.code ?? null, duzenlenebilir: !this.baskaGorevi(modul, { roles }),
            };
        });
    }

    /** Yönetici panellerindeki ekip: çalışan üyeler ve yıl içinde tamamladıkları eğitim saati */
    async yilOzeti(modul: EkipModulu, yil: number) {
        const uyeler = await this.prisma.user.findMany({ where: { AND: [this.uyelik(modul), { isActive: true }] }, orderBy: { displayName: 'asc' }, select: { id: true, displayName: true, title: true, photoUrl: true } });
        const saatler = await this.prisma.userTraining.groupBy({ by: ['userId'], where: { isDeleted: false, status: EGITIM.TAMAM, endDate: yilAraligi(yil), userId: { in: uyeler.map(u => u.id) } }, _sum: { hours: true } });
        return uyeler.map(u => ({ ...u, egitimSaati: saatler.find(s => s.userId === u.id)?._sum.hours ?? 0 }));
    }

    /** Yöneticinin karar vereceği izin talepleri ve onaylayacağı eforlar. Kendi talepleri listeye girmez, efor kişi başına tek satırdır. */
    async onayBekleyenler(modul: EkipModulu, user: any): Promise<{ id: string; tur: 'İzin Talebi' | 'Efor' | 'Eğitim'; kod: null; baslik: string; aciklama: string; durum: string; yol: string; t: Date }[]> {
        const kimin = { isDeleted: false, isActive: true, id: { not: user.id }, AND: [this.uyelik(modul)] }, kisi = { select: { id: true, displayName: true } }, yol = `/${modul.toLowerCase()}`;
        const yonetir = yetkiliMi(user, IZIN_YONETICISI[modul]);
        const [izinler, eforlar, egitimler, topluEgitimler] = await Promise.all([
            yonetir ? this.prisma.userLeave.findMany({ where: { isDeleted: false, status: { in: BEKLEYEN_IZIN }, OR: [{ modul }, { modul: null }], user: kimin }, select: { id: true, type: true, startDate: true, endDate: true, created_at: true, user: kisi } }) : [],
            modul in EFOR_YONETICISI && yetkiliMi(user, EFOR_YONETICISI[modul as EforModulu]) ? this.prisma.auditTimesheet.findMany({ where: { modul, status: EFOR.ONAYDA, user: kimin }, orderBy: { date: 'asc' }, select: { date: true, hours: true, updated_at: true, user: kisi } }) : [],
            yonetir ? this.prisma.userTraining.findMany({ where: { isDeleted: false, status: { in: KARAR_BEKLEYEN_EGITIM }, user: kimin }, select: { id: true, name: true, startDate: true, endDate: true, status: true, tahminiUcret: true, ucret: true, updated_at: true, user: kisi } }) : [],
            yonetir ? this.prisma.trainingBatch.findMany({ where: { modul, status: EGITIM.PLANLANDI, endDate: { lte: gunSonu() } }, select: { id: true, name: true, startDate: true, endDate: true } }) : [],
        ]);
        const kisiler = [...new Set(eforlar.map(e => e.user.id))].map(id => eforlar.filter(e => e.user.id === id));
        return [
            ...izinler.map(i => ({ id: i.id, tur: 'İzin Talebi' as const, kod: null, baslik: i.user.displayName, aciklama: `${i.type}, ${donemYaz(i.startDate, i.endDate)}`, durum: ONAY_BEKLIYOR, yol: `${yol}/profile?tab=leaves&izin=${i.id}`, t: i.created_at })),
            ...kisiler.map(l => ({ id: l[0].user.id, tur: 'Efor' as const, kod: null, baslik: l[0].user.displayName, aciklama: `${l.length} kayıt, ${l.reduce((t, e) => t + Number(e.hours), 0).toLocaleString('tr-TR')} saat`, durum: ONAY_BEKLIYOR, yol: `${yol}/staff/timesheet?ay=${l[0].date.slice(0, 7)}`, t: l[0].updated_at })),
            ...egitimler.map(e => ({ id: e.id, tur: 'Eğitim' as const, kod: null, baslik: e.user.displayName, aciklama: `${e.name}, ${donemYaz(e.startDate, e.endDate)}${ucretYaz(e)}`, durum: e.status, yol: `${yol}/staff/training?egitim=${e.id}&yil=${e.endDate.getUTCFullYear()}`, t: e.updated_at })),
            ...topluEgitimler.map(e => ({ id: e.id, tur: 'Eğitim' as const, kod: null, baslik: e.name, aciklama: `${donemYaz(e.startDate, e.endDate)}, katılanları kaydedin`, durum: KATILIM_BEKLIYOR, yol: `${yol}/staff/training?egitim=${e.id}&yil=${e.endDate.getUTCFullYear()}`, t: e.endDate })),
        ];
    }

    /** Görevlendirme listelerinde seçilecek kişiler; iletişim ve özlük bilgisi içermez. */
    async kisiler(modul: EkipModulu) {
        const uyeler = await this.prisma.user.findMany({ where: this.uyelik(modul), orderBy: { displayName: 'asc' }, select: { id: true, displayName: true, title: true, department: true, photoUrl: true, isActive: true, roles: { where: { role: { isDeleted: false } }, select: { role: { select: { code: true, name: true } } } } } });
        return uyeler.map(({ roles, ...u }) => ({ ...u, roller: roles.map(r => r.role.name), rolKodlari: roles.map(r => r.role.code) }));
    }

    /** Modül yöneticisinin verebildiği roller */
    async roller(modul: EkipModulu) {
        const roller = await this.prisma.role.findMany({ where: { code: { in: EKIPLER[modul].roller }, isDeleted: false }, select: { code: true, name: true } });
        return roller.sort((a, b) => EKIPLER[modul].roller.indexOf(a.code) - EKIPLER[modul].roller.indexOf(b.code));
    }
    private async rolBul(modul: EkipModulu, kod: string) {
        const rol = EKIPLER[modul].roller.includes(kod) ? await this.prisma.role.findFirst({ where: { code: kod, isDeleted: false }, select: { id: true, name: true } }) : null;
        if (!rol) throw new BadRequestException(`${HAZIR_ROLLER.find(r => r.kod === kod)?.ad ?? 'Bu'} rolünü siz veremezsiniz. Sistem yöneticisine başvurun.`);
        return rol;
    }

    /**
     * Aktif üyelerin dönemdeki izinleri, eğitimleri ve görevleri. İznin türü gösterilmez; sağlık raporu gibi özel bilgiyi yönetici izin ekranından görür.
     * Görevli gün: izinde ya da eğitimde olunmayan, en az bir görevi bulunan iş günü.
     */
    async takvim(modul: YetkinlikModulu, { yil, ay }: EkipTakvimiDto, user: any) {
        const [ilk, son] = [new Date(Date.UTC(yil, ay - 1, 1)), new Date(Date.UTC(yil, ay + TAKVIM_AYI - 1, 0))];
        const ekip = await this.prisma.user.findMany({ where: { ...this.uyelik(modul), isActive: true }, orderBy: { displayName: 'asc' }, select: { id: true, displayName: true, username: true, title: true } });
        const kimlikler = ekip.map(k => k.id);
        const donemde = { startDate: { lte: son }, endDate: { gte: ilk } };
        const [izinler, egitimler, gorevler] = await Promise.all([
            this.prisma.userLeave.findMany({ where: { userId: { in: kimlikler }, isDeleted: false, status: 'Onaylandı', ...donemde }, select: { userId: true, startDate: true, endDate: true } }),
            this.prisma.userTraining.findMany({ where: { userId: { in: kimlikler }, isDeleted: false, status: { in: TAKVIMDEKI_EGITIM }, ...donemde }, select: { userId: true, name: true, startDate: true, endDate: true } }),
            modul === 'AUDIT' ? this.denetimGorevleri(kimlikler, ilk, son, user) : this.testGorevleri(kimlikler, ilk, son),
        ]);
        const olaylar: TakvimOlayi[] = [
            ...izinler.map(i => ({ kisiId: i.userId, tur: 'IZIN' as const, ad: 'İzinli', ilk: gunAnahtari(i.startDate), son: gunAnahtari(i.endDate), kayitId: null })),
            ...egitimler.map(e => ({ kisiId: e.userId, tur: 'EGITIM' as const, ad: e.name, ilk: gunAnahtari(e.startDate), son: gunAnahtari(e.endDate), kayitId: null })),
            ...gorevler,
        ].sort((a, b) => a.ilk.localeCompare(b.ilk));
        const gunler = isGunleri(ilk, son);
        return {
            ilk: gunAnahtari(ilk), son: gunAnahtari(son),
            ekip: ekip.map(({ username, ...k }) => {
                const kendi = olaylar.filter(o => o.kisiId === k.id).map(({ kisiId, ...o }) => o);
                const kapsar = (tur: TakvimOlayi['tur'], gun: string) => kendi.some(o => o.tur === tur && o.ilk <= gun && gun <= o.son);
                const izinli = gunler.filter(g => kapsar('IZIN', g));
                const egitimde = gunler.filter(g => !kapsar('IZIN', g) && kapsar('EGITIM', g));
                const gorevli = gunler.filter(g => !kapsar('IZIN', g) && !kapsar('EGITIM', g) && kapsar('GOREV', g));
                return {
                    ...k, displayName: k.displayName || username, olaylar: kendi,
                    izinGunu: izinli.length, egitimGunu: egitimde.length, gorevGunu: gorevli.length, calisilabilirGun: gunler.length - izinli.length - egitimde.length,
                };
            }),
        };
    }

    /** Kişinin iki tarih arasındaki görev ve eğitimleri; izin kararından önce gösterilir. */
    async donemdekiIsleri(modul: EkipModulu, kisiId: string, ilk: Date, son: Date, user: any, haric?: string): Promise<Omit<TakvimOlayi, 'kisiId'>[]> {
        const [egitimler, gorevler]: [{ name: string; startDate: Date; endDate: Date }[], TakvimOlayi[]] = await Promise.all([
            this.prisma.userTraining.findMany({ where: { userId: kisiId, isDeleted: false, status: { in: TAKVIMDEKI_EGITIM }, ...(haric && { id: { not: haric }, OR: [{ batchId: null }, { batchId: { not: haric } }] }), startDate: { lte: son }, endDate: { gte: ilk } }, select: { name: true, startDate: true, endDate: true } }),
            modul === 'AUDIT' ? this.denetimGorevleri([kisiId], ilk, son, user) : modul === 'CONTROL' ? this.testGorevleri([kisiId], ilk, son) : Promise.resolve<TakvimOlayi[]>([]),
        ]);
        return [
            ...gorevler.map(({ kisiId: _, ...g }) => g),
            ...egitimler.map(e => ({ tur: 'EGITIM' as const, ad: e.name, ilk: gunAnahtari(e.startDate), son: gunAnahtari(e.endDate), kayitId: null })),
        ].sort((a, b) => a.ilk.localeCompare(b.ilk));
    }

    /** Görmeye yetkili olunmayan denetimin adı yazılmaz, günü dolu görünür. */
    private async denetimGorevleri(kimlikler: string[], ilk: Date, son: Date, user: any): Promise<TakvimOlayi[]> {
        const nerede: Prisma.AuditWhereInput = { isDeleted: false, status: { in: TAKVIM_DENETIMLERI }, ...gorevDonemi(ilk, son) };
        const [gorevler, gorulen] = await Promise.all([
            this.prisma.auditTeamMember.findMany({
                where: { userId: { in: kimlikler }, aktif: true, rol: { not: 'GOZETIM' }, audit: nerede },
                select: { userId: true, audit: { select: { id: true, auditCode: true, title: true, plannedStartDate: true, plannedEndDate: true, actualStartDate: true, actualEndDate: true } } },
            }),
            this.prisma.audit.findMany({ where: { AND: [nerede, gorulebilirDenetim(user)] }, select: { id: true } }),
        ]);
        const acik = new Set(gorulen.map(a => a.id));
        return gorevler.map(({ userId, audit: a }) => ({
            kisiId: userId, tur: 'GOREV', ad: acik.has(a.id) ? [a.auditCode, a.title].filter(Boolean).join(' · ') : 'Denetim görevi',
            ...gorevTarihleri(a), kayitId: acik.has(a.id) ? a.id : null,
        }));
    }

    private async testGorevleri(kimlikler: string[], ilk: Date, son: Date): Promise<TakvimOlayi[]> {
        const testler = await this.prisma.controlTest.findMany({
            where: { testerId: { in: kimlikler }, testDate: { gte: ilk, lt: new Date(son.getTime() + 86400000) } },
            select: { testerId: true, testDate: true, control: { select: { code: true, title: true } } },
        });
        return testler.map(t => ({ kisiId: t.testerId, tur: 'GOREV', ad: `Kontrol testi: ${[t.control.code, t.control.title].filter(Boolean).join(' ')}`, ilk: gunAnahtari(t.testDate), son: gunAnahtari(t.testDate), kayitId: null }));
    }

    ekipteMi = async (id: string, ...moduller: EkipModulu[]) => moduller.length > 0 && (await this.prisma.user.count({ where: { id, OR: moduller.map(m => this.uyelik(m)) } })) > 0;

    /** Ekipte olmayan kişi "bulunamadı" sayılır; yönetici, kimliğini bildiği başka kullanıcılara ulaşamaz. */
    async uyeBul(modul: EkipModulu, id: string): Promise<Uye> {
        const u = await this.prisma.user.findFirst({ where: { id, ...this.uyelik(modul) }, select: UYE });
        if (!u) throw new NotFoundException('Personel ekibinizde bulunamadı.');
        if (this.baskaGorevi(modul, u)) throw new ForbiddenException('Bu kişinin başka modülde de görevi olduğu için bilgilerini sistem yöneticisi değiştirir.');
        return u;
    }

    private alanlar(dto: EkipUyesiDto) {
        return {
            displayName: dto.displayName, title: dto.title || null, registerNumber: dto.registerNumber || null, email: dto.email || null, phoneNumber: dto.phoneNumber || null,
            jobStartDate: dto.jobStartDate?.slice(0, 10) || null,
        };
    }

    /** Yeni kişi yöneticinin birimine ve modülün uzman rolüne eklenir; daha geniş yetkiyi sistem yöneticisi verir. */
    async ekle(modul: EkipModulu, dto: YeniEkipUyesiDto, yoneticiId: string) {
        const username = dto.username.toLowerCase();
        const { ad, roller } = EKIPLER[modul];
        const [mevcut, yonetici, role] = await Promise.all([
            this.prisma.user.findUnique({ where: { username }, select: { id: true } }),
            this.prisma.user.findUniqueOrThrow({ where: { id: yoneticiId }, select: { department: true } }),
            this.rolBul(modul, dto.rol || roller[0]),
        ]);
        if (mevcut) throw new ConflictException('Bu kullanıcı adı kayıtlı. Kişiyi ekibinize almak için sistem yöneticisinden rol tanımlamasını isteyin.');
        if (this.ldap.etkin) await this.ldap.hesapAcikOlmali(username);
        await kimlikTekil(this.prisma, dto);
        // Şirket hesabı kullanılmıyorsa kişi geçici şifreyle girer ve kendi şifresini belirler.
        const gecici = this.ldap.etkin ? null : await this.hesaplar.yeniGeciciSifre();
        const u = await this.prisma.user.create({
            data: { ...this.alanlar(dto), username, department: (await modulBirimi(this.prisma, modul.toLowerCase() as ModulKodu)) ?? yonetici.department, isAdUser: true, ...gecici?.alanlar, roles: { create: { roleId: role.id } } }, select: { id: true },
        });
        await this.kayitlar.createLog({ action: 'Personel eklendi', details: `${ad}: ${dto.displayName} (${username}), ${role.name} rolüyle eklendi.`, targetType: 'Staff', targetId: u.id, moduller: modul.toLowerCase() });
        return { ...u, geciciSifre: gecici?.sifre ?? null };
    }

    async guncelle(modul: EkipModulu, id: string, dto: EkipUyesiDto, yoneticiId: string) {
        const u = await this.uyeBul(modul, id);
        await kimlikTekil(this.prisma, dto, id);
        // Rol verilemiyorsa bilgiler de yazılmaz.
        if (dto.rol) await this.rolDegistir(modul, u, dto.rol, yoneticiId);
        await this.prisma.user.update({ where: { id }, data: this.alanlar(dto), select: { id: true } });
        await this.kayitlar.createLog({ action: 'Personel bilgisi değiştirildi', details: `${EKIPLER[modul].ad}: ${dto.displayName}.`, targetType: 'Staff', targetId: id, moduller: modul.toLowerCase() });
        return { id };
    }

    /** Yalnızca modülün ekip rolleri birbiriyle değişir; kişinin yönetici ya da birim rolü olduğu gibi kalır. */
    private async rolDegistir(modul: EkipModulu, u: Uye, kod: string, yoneticiId: string) {
        const mevcut = u.roles.filter(r => EKIPLER[modul].roller.includes(r.role.code));
        if (mevcut.length === 1 && mevcut[0].role.code === kod) return;
        if (u.id === yoneticiId) throw new ForbiddenException('Kendi rolünüzü değiştiremezsiniz.');
        if (!mevcut.length) throw new BadRequestException('Bu kişinin rolünü sistem yöneticisi değiştirebilir.');
        const rol = await this.rolBul(modul, kod);
        await this.prisma.$transaction([
            this.prisma.userRole.deleteMany({ where: { userId: u.id, role: { code: { in: EKIPLER[modul].roller } } } }),
            this.prisma.userRole.create({ data: { userId: u.id, roleId: rol.id } }),
        ]);
        await this.kayitlar.createLog({ action: 'Personelin rolü değiştirildi', details: `${u.displayName}: ${mevcut.map(r => r.role.name).join(', ')} yerine ${rol.name}.`, targetType: 'Staff', targetId: u.id, moduller: modul.toLowerCase() });
    }

    async durumDegistir(modul: EkipModulu, id: string, { aktif, gerekce }: EkipDurumuDto, yoneticiId: string) {
        if (id === yoneticiId) throw new ForbiddenException('Kendi hesabınızı pasife alamazsınız.');
        const u = await this.uyeBul(modul, id);
        if (u.isActive === aktif) return { id };
        if (aktif && this.ldap.etkin && u.isAdUser) await this.ldap.hesapAcikOlmali(u.username);
        if (!aktif && !gerekce?.trim()) throw new BadRequestException('Pasife alma gerekçesini yazın.');
        await this.prisma.user.update({ where: { id }, data: { isActive: aktif, departureDate: aktif ? null : bugunYaz(), separationReason: aktif ? null : gerekce!.trim() }, select: { id: true } });
        await this.kayitlar.createLog({ action: aktif ? 'Personel yeniden etkinleştirildi' : 'Personel pasife alındı', details: `${EKIPLER[modul].ad}: ${u.displayName}.`, targetType: 'Staff', targetId: id, moduller: modul.toLowerCase() });
        if (!aktif) {
            await this.hesaplar.oturumlariKapat(id);
            await devirBildir(this.bildirimler, { id, ad: u.displayName }, await acikIsler(this.prisma, id));
        }
        return { id };
    }

    /** Puanlar kişiseldir: ekibi yöneten herkesinkini, diğerleri yalnızca kendisininkini görür. */
    async yetkinlikler(modul: YetkinlikModulu, user: any) {
        const yonetici = yetkiliMi(user, `${modul}:STAFF_MANAGE`);
        const [uyeler, kayitlar] = await Promise.all([
            this.prisma.user.findMany({
                where: { ...this.uyelik(modul), isActive: true, ...(!yonetici && { id: user.id }) }, orderBy: { displayName: 'asc' },
                select: {
                    id: true, displayName: true, title: true, photoUrl: true, registerNumber: true, certificates: SERTIFIKALAR,
                    trainings: { where: { isDeleted: false, status: 'Tamamlandı', endDate: { gte: new Date(buYil() - 1, 0, 1) } }, orderBy: { endDate: 'desc' }, select: { name: true, hours: true, endDate: true } },
                },
            }),
            this.prisma.yetkinlikPuani.findMany({ where: { modul, ...(!yonetici && { userId: user.id }) }, orderBy: { tarih: 'asc' }, select: { userId: true, alan: true, puan: true, tarih: true } }),
        ]);
        const son = new Map<string, { puanlar: Record<string, number>; tarih: Date }>();
        for (const k of kayitlar) son.set(k.userId, { puanlar: { ...son.get(k.userId)?.puanlar, [k.alan]: k.puan }, tarih: k.tarih });
        return {
            alanlar: YETKINLIKLER[modul],
            ekip: uyeler.map(({ trainings, certificates, ...u }) => ({ ...u, sertifikalar: certificates.map(s => s.name), egitimler: trainings, puanlar: son.get(u.id)?.puanlar ?? {}, sonDegerlendirme: son.get(u.id)?.tarih ?? null })),
        };
    }

    async yetkinlikGecmisi(modul: YetkinlikModulu, id: string, user: any) {
        if (id !== user.id && !yetkiliMi(user, `${modul}:STAFF_MANAGE`)) throw new ForbiddenException('Yalnızca kendi değerlendirme geçmişinizi görebilirsiniz.');
        const kayitlar = await this.prisma.yetkinlikPuani.findMany({
            where: { modul, userId: id }, orderBy: [{ tarih: 'asc' }, { id: 'asc' }], select: { id: true, alan: true, puan: true, gerekce: true, tarih: true, degerlendiren: { select: { displayName: true } } },
        });
        const onceki: Record<string, number> = {};
        return kayitlar.map(({ degerlendiren, ...k }) => {
            const satir = { ...k, onceki: onceki[k.alan] ?? null, degerlendiren: degerlendiren?.displayName ?? null };
            onceki[k.alan] = k.puan;
            return satir;
        }).reverse();
    }

    async yetkinlikDegerlendir(modul: YetkinlikModulu, id: string, dto: YetkinlikDegerlendirmesiDto, user: any) {
        if (id === user.id) throw new ForbiddenException('Kendi yetkinliğinizi değerlendiremezsiniz.');
        if (!(await this.ekipteMi(id, modul))) throw new NotFoundException('Personel ekibinizde bulunamadı.');
        const tanimli = new Set(YETKINLIKLER[modul].map(y => y.alan));
        if (dto.puanlar.some(p => !tanimli.has(p.alan)) || new Set(dto.puanlar.map(p => p.alan)).size !== dto.puanlar.length) throw new BadRequestException('Yetkinlik alanlarını kontrol edin.');
        const gecerli = Object.fromEntries((await this.prisma.yetkinlikPuani.findMany({ where: { modul, userId: id }, orderBy: { tarih: 'asc' }, select: { alan: true, puan: true } })).map(k => [k.alan, k.puan]));
        const degisen = dto.puanlar.filter(p => gecerli[p.alan] !== p.puan);
        if (!degisen.length) throw new BadRequestException('Değişen bir puan yok.');
        await this.prisma.yetkinlikPuani.createMany({ data: degisen.map(p => ({ userId: id, modul, alan: p.alan, puan: p.puan, gerekce: dto.gerekce, degerlendirenId: user.id })) });
        return { id };
    }
}
