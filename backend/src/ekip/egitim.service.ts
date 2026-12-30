import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { gunAnahtari, isGunuSayisi } from '../common/is-gunu';
import { KanitService } from '../common/kanit/kanit.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { donemYaz } from '../common/tarih';
import { EGITIM, EGITIM_KANITI, egitimBilgisi, egitimBitti, gorunenDurum, KARAR_BEKLEYEN_EGITIM, KENDI_SILEBILIR, SERTIFIKA_KANITI, tutar, ucretBilgisi, ucretiOnayli, ucretYaz } from './egitim';
import { kisininUcreti, ucretToplami, yilinEgitimleri } from './egitim-ucreti';
import type { EgitimAtamasiDto, EgitimIptaliDto, EgitimKarariDto, KatilimDto } from './ekip.dto';
import { type EkipModulu, EkipService } from './ekip.service';
import { GECERLI_IZIN, IZIN_MODULLERI, IZIN_YONETICISI } from './izin.dto';
import type { EgitimDto } from './ozluk.dto';
import { OzlukService } from './ozluk.service';

const KISI = { select: { id: true, displayName: true, title: true } } as const;
const KISISEL = {
    id: true, userId: true, batchId: true, name: true, provider: true, startDate: true, endDate: true, hours: true, status: true, description: true, created_at: true,
    onaylayan: true, onayTarihi: true, katilimTarihi: true, kararVeren: true, kararTarihi: true, kararNotu: true, tahminiUcret: true, ucret: true, user: KISI,
} as const satisfies Prisma.UserTrainingSelect;
type AsamaBilgisi = { status: string; description: string | null; onaylayan?: string | null; onayTarihi?: Date | null; katilimTarihi: Date | null; kararVeren: string | null; kararTarihi: Date | null; kararNotu: string | null };
/** İletilerde adı geçen eğitim */
type IletidekiEgitim = Parameters<typeof ucretYaz>[0] & { id: string; name: string; startDate: Date; endDate: Date };
const HATIRLATMA_GUNU = 2;
const gunu = (t: Date) => donemYaz(t, t);

/**
 * Ekibin eğitimleri. Kişi gideceği eğitimi talep eder, gittikten sonra katılım belgesini yükler. İkisine de modülünün yöneticisi
 * karar verir. Yöneticinin ekibe verdiği eğitimde katılımı yönetici kaydeder. Yıllık saate yalnızca tamamlanan eğitim sayılır.
 */
@Injectable()
export class EgitimService implements OnModuleInit {
    constructor(private readonly prisma: PrismaService, private readonly ekip: EkipService, private readonly ozluk: OzlukService, private readonly kanitlar: KanitService, private readonly kayitlar: AuditLogService, private readonly bildirimler: NotificationService) { }

    onModuleInit() {
        const tanimla = (tur: string, sahibi: (id: string) => Promise<{ userId: string } | null>) => this.kanitlar.kaynakTanimla(tur, {
            klasor: 'ozluk', kararYetkisi: 'AUDIT:STAFF_MANAGE', kayit: async () => null, kararEngeli: async () => 'Belge ayrıca onaylanmaz.',
            gorur: async (id, user) => { const k = await sahibi(id); return !!k && this.ozluk.kimin(k.userId, user).then(() => true, () => false); },
        });
        tanimla(EGITIM_KANITI, id => this.prisma.userTraining.findUnique({ where: { id }, select: { userId: true } }));
        tanimla(SERTIFIKA_KANITI, id => this.prisma.userCertificate.findUnique({ where: { id }, select: { userId: true } }));
    }

    // ------------------------------------------------------------ Ekip

    async oku(modul: EkipModulu, yil: number, user: any) {
        const yonetici = yetkiliMi(user, IZIN_YONETICISI[modul]);
        const uyeler = (await this.ekip.liste(modul)).filter(u => u.isActive && (yonetici || u.id === user.id));
        const kayitlar = await this.prisma.userTraining.findMany({
            // Eğitim, bittiği yıla sayılır.
            where: { userId: { in: uyeler.map(u => u.id) }, isDeleted: false, endDate: { gte: new Date(Date.UTC(yil - 1, 0, 1)), lt: new Date(Date.UTC(yil + 1, 0, 1)) } }, orderBy: { startDate: 'desc' },
            select: { id: true, userId: true, batchId: true, name: true, provider: true, startDate: true, endDate: true, hours: true, status: true, tahminiUcret: true, ucret: true, user: KISI, batch: { select: { modul: true, status: true, tahminiUcret: true, ucret: true } } },
        });
        const saat = (id: string, y: number, durum: string) => kayitlar.filter(k => k.userId === id && k.status === durum && k.endDate.getUTCFullYear() === y).reduce((t, k) => t + (k.hours ?? 0), 0);
        const [buYil, gecenYil] = yonetici ? await Promise.all([yil, yil - 1].map(y => yilinEgitimleri(this.prisma, modul, y))) : [null, null];
        const egitimler = new Map<string, any>();
        for (const { userId, user: kisi, batch, batchId, ...k } of kayitlar) {
            if (k.endDate.getUTCFullYear() !== yil) continue;
            const id = batchId ?? k.id, mevcut = egitimler.get(id), katilimci = { ...kisi, durum: gorunenDurum(k), egitimId: k.id };
            if (mevcut) { mevcut.katilimcilar.push(katilimci); continue; }
            const status = gorunenDurum({ ...k, status: batch?.status ?? k.status }), bizim = yonetici && batch?.modul === modul && status !== EGITIM.IPTAL;
            // Ekip eğitiminin toplam ücretini yalnızca yönetici görür.
            const ucretli = batchId ? (yonetici ? batch : null) : k;
            egitimler.set(id, { ...k, tahminiUcret: tutar(ucretli?.tahminiUcret ?? null), ucret: tutar(ucretli?.ucret ?? null), id, status, toplu: !!batchId, duzenlenebilir: bizim, katilimGirilebilir: bizim && egitimBitti(k), kararBekliyor: yonetici && !batchId && userId !== user.id && KARAR_BEKLEYEN_EGITIM.includes(k.status), katilimcilar: [katilimci] });
        }
        return {
            // Yıllık eğitim saati hedefi yalnızca Teftiş parametrelerinde tanımlıdır.
            hedef: modul !== 'AUDIT' ? null : getActiveGovernanceConfig().samplingAndRisk.annualCpeTargetHours,
            kisiler: uyeler.map(u => ({
                id: u.id, displayName: u.displayName, title: u.title, photoUrl: u.photoUrl, sertifikalar: u.sertifikalar,
                tamamlanan: saat(u.id, yil, EGITIM.TAMAM), planlanan: saat(u.id, yil, EGITIM.PLANLANDI), oncekiYil: saat(u.id, yil - 1, EGITIM.TAMAM), ucret: buYil && kisininUcreti(buYil, u.id),
            })),
            egitimler: [...egitimler.values()],
            ucretler: buYil && { harcanan: ucretToplami(buYil, 'harcanan'), planlanan: ucretToplami(buYil, 'planlanan'), oncekiYil: ucretToplami(gecenYil!, 'harcanan') },
        };
    }

    /** Eğitim atanmadan önce katılımcıların o günlerdeki izinleri ve işleri gösterilir. */
    async cakismalar(modul: EkipModulu, kisiler: string[], startDate: string, endDate: string, user: any, haric?: string) {
        const [ilk, son] = [new Date(startDate), new Date(endDate)], secilen = await this.ekipten(modul, kisiler);
        if (son < ilk) return [];
        const adlar = new Map((await this.prisma.user.findMany({ where: { id: { in: secilen } }, select: { id: true, displayName: true } })).map(k => [k.id, k.displayName]));
        return (await Promise.all(secilen.map(async id => (await this.donemi(modul, id, ilk, son, user, haric)).map(i => ({ ...i, kisi: adlar.get(id)! }))))).flat();
    }

    private async donemi(modul: EkipModulu, id: string, ilk: Date, son: Date, user: any, haric?: string) {
        const [izinler, isler] = await Promise.all([
            this.prisma.userLeave.findMany({ where: { userId: id, isDeleted: false, status: { in: GECERLI_IZIN }, startDate: { lte: son }, endDate: { gte: ilk } }, select: { startDate: true, endDate: true } }),
            this.ekip.donemdekiIsleri(modul, id, ilk, son, user, haric),
        ]);
        return [...izinler.map(i => ({ tur: 'IZIN' as const, ad: 'İzinli', ilk: gunAnahtari(i.startDate), son: gunAnahtari(i.endDate) })), ...isler.map(({ kayitId: _, ...i }) => i)];
    }

    /** Bitmiş eğitim girilirse katılımcılar katılmış sayılır. */
    async ata(modul: EkipModulu, { katilimcilar, ...dto }: EgitimAtamasiDto, user: any) {
        const bilgi = egitimBilgisi(dto), kisiler = await this.ekipten(modul, katilimcilar), bitti = egitimBitti(bilgi);
        await this.mukerrerMi(kisiler, bilgi);
        const durumlar = await this.katilimDurumlari(modul, kisiler, kisiler, user);
        const { id } = await this.prisma.trainingBatch.create({
            data: { ...bilgi, ...ucretBilgisi(dto.ucret, bitti), modul, status: bitti ? EGITIM.TAMAM : EGITIM.PLANLANDI, trainings: { create: kisiler.map(userId => ({ ...bilgi, userId, ...(bitti ? durumlar(userId) : { status: EGITIM.PLANLANDI }) })) } }, select: { id: true },
        });
        await this.duyur(kisiler.filter(k => k !== user.id), modul, bitti ? 'Eğitiminiz kaydedildi' : 'Eğitim atandı', `${bilgi.name}, ${donemYaz(bilgi.startDate, bilgi.endDate)}.`);
        return { id };
    }

    async duzenle(modul: EkipModulu, id: string, { katilimcilar, ...dto }: EgitimAtamasiDto, user: any) {
        const egitim = await this.bul(modul, id), eski = egitim.trainings.map(t => t.userId);
        const bilgi = egitimBilgisi(dto), secilen = [...new Set(katilimcilar)], eklenen = secilen.filter(k => !eski.includes(k)), cikan = eski.filter(k => !secilen.includes(k)), kalan = secilen.filter(k => eski.includes(k));
        await this.ekipten(modul, eklenen);
        await this.mukerrerMi(secilen, bilgi, id);
        // İleri alınan eğitim yeniden planlanmış olur, katılım bittiğinde bir daha kaydedilir.
        const yeniden = egitim.status === EGITIM.TAMAM && !egitimBitti(bilgi), status = yeniden ? EGITIM.PLANLANDI : egitim.status, durumlar = await this.katilimDurumlari(modul, eklenen, eklenen, user);
        const tarihDegisti = +egitim.startDate !== +bilgi.startDate || +egitim.endDate !== +bilgi.endDate;
        await this.prisma.$transaction([
            this.prisma.trainingBatch.update({ where: { id }, data: { ...bilgi, ...ucretBilgisi(dto.ucret, egitimBitti(bilgi)), status } }),
            this.prisma.userTraining.updateMany({ where: { batchId: id, isDeleted: false, userId: { in: cikan } }, data: { isDeleted: true, deletedAt: new Date(), deletedById: user.id, deleteReason: 'Katılımcı listesinden çıkarıldı' } }),
            this.prisma.userTraining.updateMany({ where: { batchId: id, isDeleted: false, userId: { in: kalan } }, data: { ...bilgi, ...(yeniden && { status, kararVeren: null, kararTarihi: null, kararNotu: null }) } }),
            ...eklenen.map(userId => this.prisma.userTraining.create({ data: { ...bilgi, userId, batchId: id, ...(status === EGITIM.TAMAM ? durumlar(userId) : { status }) } })),
        ]);
        const donem = donemYaz(bilgi.startDate, bilgi.endDate), baska = (l: string[]) => l.filter(k => k !== user.id);
        await this.duyur(baska(eklenen), modul, 'Eğitim atandı', `${bilgi.name}, ${donem}.`);
        await this.duyur(baska(cikan), modul, 'Eğitim listesinden çıkarıldınız', `${egitim.name}, ${donemYaz(egitim.startDate, egitim.endDate)}.`);
        if (tarihDegisti) await this.duyur(baska(kalan), modul, 'Eğitimin tarihi değişti', `${bilgi.name}. Yeni tarih: ${donem}.`);
        return { id };
    }

    async iptal(modul: EkipModulu, id: string, { gerekce, ucret }: EgitimIptaliDto, user: any) {
        const egitim = await this.bul(modul, id);
        if (!gerekce?.trim()) throw new BadRequestException('İptal gerekçesini yazın.');
        if (ucret == null && tutar(egitim.ucret ?? egitim.tahminiUcret)) throw new BadRequestException('İade alınmayan ücreti yazın.');
        await this.prisma.$transaction([
            this.prisma.trainingBatch.update({ where: { id }, data: { status: EGITIM.IPTAL, cancellationNotes: gerekce.trim(), ucret: ucret ?? 0 } }),
            this.prisma.userTraining.updateMany({ where: { batchId: id, isDeleted: false }, data: { status: EGITIM.IPTAL, kararVeren: user.displayName, kararTarihi: new Date(), kararNotu: gerekce.trim() } }),
        ]);
        await this.duyur(egitim.trainings.map(t => t.userId).filter(k => k !== user.id), modul, 'Eğitim iptal edildi', `${egitim.name}, ${donemYaz(egitim.startDate, egitim.endDate)}. Gerekçe: ${gerekce.trim()}`);
        return { id };
    }

    /** Biten eğitime kimlerin katıldığı. Yanlış girilen katılım aynı pencereden düzeltilir. */
    async katilimYaz(modul: EkipModulu, id: string, katilanlar: string[], ucret: number, user: any) {
        const egitim = await this.bul(modul, id), kisiler = egitim.trainings.map(t => t.userId);
        if (!egitimBitti(egitim)) throw new BadRequestException(`Katılım, eğitimin son günü olan ${gunu(egitim.endDate)} tarihinden itibaren kaydedilir.`);
        if (katilanlar.some(k => !kisiler.includes(k))) throw new BadRequestException('Katılanları bu eğitimin katılımcılarından seçin.');
        const durumlar = await this.katilimDurumlari(modul, kisiler, katilanlar, user);
        const degisen = egitim.trainings.filter(t => { const yeni = durumlar(t.userId).status; return t.status !== yeni && !(t.status === EGITIM.TAMAM && yeni === EGITIM.KATILIM); });
        await this.prisma.$transaction([
            this.prisma.trainingBatch.update({ where: { id }, data: { status: EGITIM.TAMAM, ucret } }),
            ...degisen.map(t => this.prisma.userTraining.update({ where: { id: t.id }, data: durumlar(t.userId) })),
        ]);
        const donem = `${egitim.name}, ${donemYaz(egitim.startDate, egitim.endDate)}.`, olan = (s: string) => degisen.filter(t => durumlar(t.userId).status === s && t.userId !== user.id).map(t => t.userId);
        await this.duyur(olan(EGITIM.KATILMADI), modul, 'Eğitime katılmadığınız kaydedildi', donem, 'warning');
        const kendisi = degisen.find(t => t.userId === user.id && durumlar(user.id).status === EGITIM.KATILIM);
        if (kendisi) await this.onayaDuyur(user.id, user.displayName, { ...egitim, tahminiUcret: null, ucret: null, id: kendisi.id, status: EGITIM.KATILIM });
        return { id };
    }

    /** Yönetici kendi katılımını onaylayamaz, başka yönetici varsa ona gider. */
    private async katilimDurumlari(modul: EkipModulu, kisiler: string[], katilanlar: string[], user: any) {
        const baskasiVar = kisiler.includes(user.id) && (await this.yoneticiler(user.id, [modul])).length > 0, simdi = new Date();
        return (id: string) => {
            if (!katilanlar.includes(id)) return { status: EGITIM.KATILMADI as string, kararVeren: user.displayName as string | null, kararTarihi: simdi as Date | null };
            return id === user.id && baskasiVar ? { status: EGITIM.KATILIM as string, katilimTarihi: simdi, kararVeren: null, kararTarihi: null } : { status: EGITIM.TAMAM as string, kararVeren: user.displayName as string | null, kararTarihi: simdi as Date | null };
        };
    }

    private async bul(modul: EkipModulu, id: string) {
        const egitim = await this.prisma.trainingBatch.findFirst({ where: { id, modul }, select: { name: true, status: true, startDate: true, endDate: true, tahminiUcret: true, ucret: true, trainings: { where: { isDeleted: false }, select: { id: true, userId: true, status: true } } } });
        if (!egitim) throw new NotFoundException('Eğitim bulunamadı.');
        if (egitim.status === EGITIM.IPTAL) throw new BadRequestException('İptal edilen eğitim değiştirilemez.');
        return egitim;
    }

    private async ekipten(modul: EkipModulu, kisiler: string[]) {
        const secilen = [...new Set(kisiler)], ekip = (await this.ekip.liste(modul)).filter(u => u.isActive).map(u => u.id);
        if (secilen.some(k => !ekip.includes(k))) throw new BadRequestException('Katılımcıları ekibinizin aktif personelinden seçin.');
        return secilen;
    }

    // ------------------------------------------------------------ Kişisel kayıt

    /** Kişi gideceği eğitimi talep eder ya da gittiği eğitimi belgesiyle bildirir. Yönetici ekibindeki kişi için doğrudan kaydeder. */
    async ekle(kisi: string, dto: EgitimDto, dosya: Express.Multer.File | undefined, user: any) {
        const { id: userId, kendisi } = await this.ozluk.kimin(kisi, user), bilgi = egitimBilgisi(dto);
        await this.mukerrerMi([userId], bilgi);
        const yoneticileri = await this.yoneticiler(userId), gecis = this.ilkDurum(bilgi, dto, dosya, kendisi, yoneticileri.length > 0, user);
        const kayit = await this.prisma.userTraining.create({ data: { ...bilgi, ...ucretBilgisi(dto.ucret, egitimBitti(bilgi)), ...gecis, userId }, select: KISISEL });
        if (dosya) {
            try { await this.kanitlar.ekle(EGITIM_KANITI, kayit.id, dosya, {}, user); } catch (e) { await this.prisma.userTraining.delete({ where: { id: kayit.id } }); throw e; }
        }
        await this.sonrasi(kayit, kendisi, yoneticileri, user, kendisi ? 'Eğitim talep edildi' : 'Eğitim kaydedildi');
        return { id: kayit.id, status: kayit.status };
    }

    /** Kişi onaydaki, planlanan ya da reddedilen kaydını düzeltir ve yeniden onaya gönderir. */
    async kisiselDuzenle(kisi: string, id: string, dto: EgitimDto, dosya: Express.Multer.File | undefined, user: any) {
        const { id: userId, kendisi } = await this.ozluk.kimin(kisi, user), eski = await this.kisisel(id, userId), bilgi = egitimBilgisi(dto);
        if (eski.batchId) throw new BadRequestException('Ekibe atanan eğitimi yöneticiniz Mesleki Eğitim ekranından değiştirir.');
        if (kendisi && !KENDI_SILEBILIR.includes(eski.status)) throw new BadRequestException('Bu kaydı yalnızca yöneticiniz değiştirebilir.');
        await this.mukerrerMi([userId], bilgi, id);
        const yoneticileri = await this.yoneticiler(userId), belgesiVar = !!dosya || !!(await this.belgeler(EGITIM_KANITI, id)).length;
        // Yönetici yalnızca bilgileri düzeltir, aşama değişmez. İleri alınan eğitim yeniden planlanmış olur.
        const gecis = kendisi ? this.ilkDurum(bilgi, dto, belgesiVar, true, yoneticileri.length > 0, user) : eski.status === EGITIM.TAMAM && !egitimBitti(bilgi) ? { status: EGITIM.PLANLANDI, kararVeren: null, kararTarihi: null, kararNotu: null } : { status: eski.status };
        if (dosya) await this.belgeyiYaz(EGITIM_KANITI, id, dosya, user);
        await this.durumYaz(eski, { ...bilgi, ...ucretBilgisi(dto.ucret, egitimBitti(bilgi) || eski.status === EGITIM.IPTAL), ...gecis });
        const kayit = await this.kisisel(id, userId);
        if (kendisi) await this.sonrasi(kayit, true, yoneticileri, user, 'Eğitim kaydı değiştirildi');
        return { id, status: kayit.status };
    }

    /** Planlanan eğitim bitince kişi katıldığını belgesiyle bildirir ya da katılmadığını kaydeder. Ücreti onaylanan eğitimden bitmeden de nedenini ve ödenen ücreti yazarak vazgeçer. */
    async katilimBildir(id: string, { katildi, aciklama, ucret }: KatilimDto, dosya: Express.Multer.File | undefined, user: any) {
        const kayit = await this.kisisel(id, user.id);
        if (kayit.batchId) throw new BadRequestException('Ekibe atanan eğitimde katılımı yöneticiniz kaydeder.');
        if (kayit.status !== EGITIM.PLANLANDI && kayit.status !== EGITIM.KATILMADI) throw new BadRequestException('Bu eğitim için katılım bildirilemez.');
        const vazgecti = !katildi && !egitimBitti(kayit) && ucretiOnayli(kayit);
        if (!vazgecti && !egitimBitti(kayit)) throw new BadRequestException(`Katılımınızı eğitimin son günü olan ${gunu(kayit.endDate)} tarihinden itibaren bildirin.`);
        const yoneticileri = await this.yoneticiler(user.id);
        if (katildi) {
            const gecis = this.ilkDurum(kayit, { aciklama }, dosya, true, yoneticileri.length > 0, user);
            if (dosya) await this.belgeyiYaz(EGITIM_KANITI, id, dosya, user);
            await this.durumYaz(kayit, { ...gecis, ucret });
        } else {
            if (kayit.status === EGITIM.KATILMADI) throw new BadRequestException('Katılmadığınız zaten kayıtlı.');
            if (!aciklama?.trim()) throw new BadRequestException(vazgecti ? 'Neden vazgeçtiğinizi yazın.' : 'Neden katılmadığınızı yazın.');
            await this.durumYaz(kayit, vazgecti ? { status: EGITIM.IPTAL, kararVeren: user.displayName, kararTarihi: new Date(), kararNotu: aciklama.trim(), ucret } : { status: EGITIM.KATILMADI, katilimTarihi: new Date(), description: aciklama.trim(), ucret });
        }
        const yeni = await this.kisisel(id, user.id);
        await this.sonrasi(yeni, true, yoneticileri, user, katildi ? 'Eğitim katılımı bildirildi' : vazgecti ? 'Eğitimden vazgeçildi' : 'Eğitime katılmadığı bildirildi');
        return { id, status: yeni.status };
    }

    async karar(kisi: string, id: string, { karar, gerekce }: EgitimKarariDto, user: any) {
        const { id: userId, kendisi } = await this.ozluk.kimin(kisi, user), kayit = await this.kisisel(id, userId), not = gerekce?.trim() || null, simdi = new Date();
        if (kendisi) throw new ForbiddenException('Kendi eğitiminiz için karar veremezsiniz.');
        const onay = karar === 'ONAYLA';
        if (onay ? !KARAR_BEKLEYEN_EGITIM.includes(kayit.status) : ![...KARAR_BEKLEYEN_EGITIM, EGITIM.TAMAM as string].includes(kayit.status)) throw new ConflictException('Bu kayıt için daha önce karar verilmiş.');
        if (!onay && (not?.length ?? 0) < 10) throw new BadRequestException('Gerekçeyi en az 10 karakterle yazın.');
        const talep = kayit.status === EGITIM.ONAYDA;
        await this.durumYaz(kayit, onay && talep ? { status: EGITIM.PLANLANDI, onaylayan: user.displayName, onayTarihi: simdi, kararNotu: not } : { status: onay ? EGITIM.TAMAM : EGITIM.RET, kararVeren: user.displayName, kararTarihi: simdi, kararNotu: not });
        await this.kaydet(kayit, onay ? (talep ? 'Eğitim talebi onaylandı' : 'Eğitim katılımı onaylandı') : talep ? 'Eğitim talebi reddedildi' : 'Eğitim katılımı reddedildi');
        await this.duyur([userId], await this.modulu(userId), onay ? (talep ? 'Eğitim talebiniz onaylandı' : 'Eğitim katılımınız onaylandı') : talep ? 'Eğitim talebiniz reddedildi' : 'Eğitim katılımınız reddedildi', `${kayit.name}, ${donemYaz(kayit.startDate, kayit.endDate)}.${not ? ` Not: ${not}` : ''}`, onay ? 'success' : 'warning', id);
        return { id };
    }

    async sil(kisi: string, id: string, gerekce: string | undefined, user: any) {
        const { id: userId, kendisi } = await this.ozluk.kimin(kisi, user), kayit = await this.kisisel(id, userId);
        if (kayit.batchId) throw new BadRequestException('Ekibe atanan eğitim, Mesleki Eğitim ekranından değiştirilir.');
        if (kendisi && !KENDI_SILEBILIR.includes(kayit.status)) throw new BadRequestException('Bu kaydı yalnızca yöneticiniz silebilir.');
        if (kendisi && ucretiOnayli(kayit)) throw new BadRequestException('Ücreti onaylanan eğitim silinemez. Gitmeyecekseniz kaydı açıp vazgeçtiğinizi bildirin.');
        if (!kendisi && !gerekce?.trim()) throw new BadRequestException('Silme gerekçesini yazın.');
        await this.durumYaz(kayit, { isDeleted: true, deletedAt: new Date(), deletedById: user.id, deleteReason: gerekce?.trim() || null });
        await this.kaydet(kayit, 'Eğitim kaydı silindi');
        const metin = `${kayit.name}, ${donemYaz(kayit.startDate, kayit.endDate)}.`;
        if (!kendisi) await this.duyur([userId], await this.modulu(userId), 'Eğitim kaydınız silindi', `${metin} Gerekçe: ${gerekce!.trim()}`, 'warning');
        else if (kayit.status !== EGITIM.RET) await this.yoneticilereDuyur(await this.yoneticiler(userId), user.displayName, kayit, 'Eğitimden vazgeçildi', false);
        return { success: true };
    }

    /** Talep eden de yönetici de aynı ayrıntıyı görür. */
    async ayrinti(kisi: string, id: string, user: any) {
        const { id: userId, kendisi } = await this.ozluk.kimin(kisi, user), k = await this.kisisel(id, userId), modul = await this.modulu(userId), bekliyor = KARAR_BEKLEYEN_EGITIM.includes(k.status), sorulan = tutar(k.ucret ?? k.tahminiUcret);
        const [yoneticileri, belgeler, isler, yilinki] = await Promise.all([
            this.yoneticiler(userId), this.belgeler(EGITIM_KANITI, id), k.status === EGITIM.ONAYDA && modul ? this.donemi(modul, userId, k.startDate, k.endDate, user, id) : [],
            !kendisi && k.status === EGITIM.ONAYDA && modul && sorulan ? yilinEgitimleri(this.prisma, modul, k.endDate.getUTCFullYear()) : null,
        ]);
        const yilToplami = (l: NonNullable<typeof yilinki>, kisi?: string) => (['harcanan', 'planlanan'] as const).reduce((t, a) => t + (kisi ? kisininUcreti(l, kisi, a) : ucretToplami(l, a)), 0);
        const { user: sahibi, batchId, ...bilgi } = k;
        return {
            ...bilgi, tahminiUcret: tutar(k.tahminiUcret), ucret: tutar(k.ucret), status: gorunenDurum(k), sahibi: sahibi.displayName, toplu: !!batchId, onaylayanlar: yoneticileri.map(y => y.displayName), belgeler, isler,
            kararVerebilir: !kendisi && bekliyor, geriAlabilir: !kendisi && !batchId && k.status === EGITIM.TAMAM,
            // Ücretli talebe karar verirken yılın onaylanmış ve ödenmiş toplamı görünür.
            yilUcreti: yilinki && { yil: k.endDate.getUTCFullYear(), kisi: yilToplami(yilinki, userId), ekip: yilToplami(yilinki) },
            vazgecebilir: kendisi && !batchId && k.status === EGITIM.PLANLANDI && !egitimBitti(k) && ucretiOnayli(k),
            katilimBildirebilir: kendisi && !batchId && egitimBitti(k) && [EGITIM.PLANLANDI, EGITIM.KATILMADI].includes(k.status as any),
        };
    }

    async sertifikaBelgesi(kisi: string, id: string, dosya: Express.Multer.File | undefined, user: any) {
        const { id: userId } = await this.ozluk.kimin(kisi, user);
        if (!(await this.prisma.userCertificate.findFirst({ where: { id, userId, isDeleted: false }, select: { id: true } }))) throw new NotFoundException('Sertifika bulunamadı.');
        await this.belgeyiYaz(SERTIFIKA_KANITI, id, dosya, user);
        return { id };
    }

    /** Yeni belge öncekinin yerine geçer. */
    private async belgeyiYaz(tur: string, id: string, dosya: Express.Multer.File | undefined, user: any) {
        const eski = await this.belgeler(tur, id);
        await this.kanitlar.ekle(tur, id, dosya, {}, user);
        await this.kanitlar.belgeleriSil(tur, eski.map(b => b.id));
    }
    private belgeler = (tur: string, id: string) => this.prisma.evidence.findMany({ where: { kaynakTuru: tur, kaynakId: id }, orderBy: { createdAt: 'desc' }, select: { id: true, ad: true } });

    private async kisisel(id: string, userId: string) {
        const kayit = await this.prisma.userTraining.findFirst({ where: { id, userId, isDeleted: false }, select: KISISEL });
        if (!kayit) throw new NotFoundException('Eğitim bulunamadı.');
        return kayit;
    }

    /** Bitmiş eğitimde katılım, bitmemiş eğitimde talep onaya gider. Karar verecek başka yönetici yoksa kayıt bekletilmez. */
    private ilkDurum(bilgi: { endDate: Date }, { aciklama }: { aciklama?: string | null }, belge: unknown, kendisi: boolean, yoneticiVar: boolean, user: any): AsamaBilgisi {
        const simdi = new Date(), bitti = egitimBitti(bilgi), bekler = kendisi && (yoneticiVar || !this.yonetir(user)), description = aciklama?.trim() || null;
        if (kendisi && bitti && !belge && (description?.length ?? 0) < 20) throw new BadRequestException('Katılım belgesini yükleyin. Belge yoksa nedenini en az 20 karakterle yazın.');
        const temiz = { description, kararVeren: null, kararTarihi: null, kararNotu: null };
        if (bitti) return { ...temiz, katilimTarihi: simdi, status: bekler ? EGITIM.KATILIM : EGITIM.TAMAM, ...(!bekler && { kararVeren: user.displayName, kararTarihi: simdi }) };
        return { ...temiz, katilimTarihi: null, status: bekler ? EGITIM.ONAYDA : EGITIM.PLANLANDI, onaylayan: bekler ? null : user.displayName, onayTarihi: bekler ? null : simdi };
    }
    private yonetir = (user: any) => IZIN_MODULLERI.some(m => yetkiliMi(user, IZIN_YONETICISI[m]));

    private async sonrasi(kayit: Awaited<ReturnType<EgitimService['kisisel']>>, kendisi: boolean, yoneticileri: { id: string; modul: EkipModulu }[], user: any, islem: string) {
        const bekliyor = KARAR_BEKLEYEN_EGITIM.includes(kayit.status);
        await this.kaydet(kayit, islem, kendisi && !bekliyor && kayit.status !== EGITIM.KATILMADI && kayit.status !== EGITIM.IPTAL ? 'Karar verecek başka yönetici yok.' : undefined);
        if (!kendisi) await this.duyur([kayit.userId], await this.modulu(kayit.userId), 'Eğitiminiz kaydedildi', `${kayit.name}, ${donemYaz(kayit.startDate, kayit.endDate)}.`, 'info', kayit.id);
        else if (bekliyor) await this.onayaDuyur(kayit.userId, user.displayName, kayit);
        else if (kayit.status === EGITIM.KATILMADI || kayit.status === EGITIM.IPTAL) await this.yoneticilereDuyur(yoneticileri, user.displayName, kayit, kayit.status === EGITIM.IPTAL ? 'Eğitimden vazgeçildi' : 'Eğitime katılmadı');
    }

    /** Aynı eğitim aynı günlerde iki kez kaydedilip saat iki kez sayılamaz. */
    private async mukerrerMi(kisiler: string[], { name, startDate, endDate }: { name: string; startDate: Date; endDate: Date }, haric?: string) {
        const sade = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, '');
        const ayni = (await this.prisma.userTraining.findMany({
            where: { userId: { in: kisiler }, isDeleted: false, status: { notIn: [EGITIM.IPTAL, EGITIM.RET] }, startDate: { lte: endDate }, endDate: { gte: startDate } }, select: { id: true, batchId: true, name: true, startDate: true, endDate: true, user: { select: { displayName: true } } },
        })).filter(k => k.id !== haric && (!haric || k.batchId !== haric) && sade(k.name) === sade(name));
        if (ayni.length) throw new ConflictException(`Bu eğitim zaten kayıtlı: ${ayni.map(k => k.user.displayName).join(', ')}, ${donemYaz(ayni[0].startDate, ayni[0].endDate)}.`);
    }

    /** Aynı anda verilen iki karardan yalnızca ilki geçerlidir. */
    private async durumYaz(kayit: { id: string; status: string }, data: Prisma.UserTrainingUpdateManyMutationInput) {
        const { count } = await this.prisma.userTraining.updateMany({ where: { id: kayit.id, status: kayit.status, isDeleted: false }, data });
        if (!count) throw new ConflictException('Kayıt bu sırada değişti. Sayfayı yenileyin.');
    }

    private kaydet = (e: { id: string; name: string; startDate: Date; endDate: Date; user: { displayName: string } }, action: string, ek?: string) =>
        this.kayitlar.createLog({ action, details: `${e.user.displayName}: ${e.name}, ${donemYaz(e.startDate, e.endDate)}.${ek ? ` ${ek}` : ''}`, targetType: 'UserTraining', targetId: e.id });

    // ------------------------------------------------------------ Bildirim

    private async moduller(kisiId: string): Promise<EkipModulu[]> {
        const uye = await Promise.all(IZIN_MODULLERI.map(m => this.ekip.ekipteMi(kisiId, m)));
        return IZIN_MODULLERI.filter((_, i) => uye[i]);
    }
    private modulu = async (kisiId: string) => (await this.moduller(kisiId))[0] ?? null;

    /** Kişinin ekiplerinde karar verebilecek, kişinin kendisi dışındaki yöneticiler */
    private async yoneticiler(kisiId: string, moduller?: EkipModulu[]) {
        const bulunan = new Map<string, { id: string; displayName: string; modul: EkipModulu }>();
        for (const modul of moduller ?? await this.moduller(kisiId)) {
            for (const y of await this.prisma.user.findMany({ where: { AND: [etkinYetkili(IZIN_YONETICISI[modul]), { id: { not: kisiId } }] }, orderBy: { displayName: 'asc' }, select: { id: true, displayName: true } })) if (!bulunan.has(y.id)) bulunan.set(y.id, { ...y, modul });
        }
        return [...bulunan.values()];
    }

    private yoneticilereDuyur = (yoneticileri: { id: string; modul: EkipModulu }[], kisi: string, e: IletidekiEgitim, title: string, bagli = true) => Promise.all(yoneticileri.map(y =>
        this.bildirimler.create({ userId: y.id, ...this.yoneticiyeIleti(y.modul, kisi, e, title, bagli) })));
    private yoneticiyeIleti = (modul: EkipModulu, kisi: string, e: IletidekiEgitim, title: string, bagli = true) =>
        ({ title, description: `${kisi}: ${e.name}, ${donemYaz(e.startDate, e.endDate)}${ucretYaz(e)}.`, type: 'info' as const, category: 'Eğitim', module: modul.toLowerCase(), link: `/${modul.toLowerCase()}/staff/training${bagli ? `?egitim=${e.id}&yil=${e.endDate.getUTCFullYear()}` : ''}` });

    /** Karar verecek yönetici hiç yoksa bildirim, yetkisi boşta kalan işler için sistem yöneticisine gider. */
    private async onayaDuyur(kisiId: string, kisi: string, e: IletidekiEgitim) {
        const title = e.status === EGITIM.ONAYDA ? 'Eğitim talebi onayınızı bekliyor' : 'Eğitim katılımı onayınızı bekliyor', yoneticileri = await this.yoneticiler(kisiId), modul = await this.modulu(kisiId);
        if (yoneticileri.length) await this.yoneticilereDuyur(yoneticileri, kisi, e, title);
        else if (modul) await this.bildirimler.notifyByPermission(IZIN_YONETICISI[modul], this.yoneticiyeIleti(modul, kisi, e, title), [kisiId]);
    }

    private duyur = (kisiler: string[], modul: EkipModulu | null, title: string, description: string, type: 'info' | 'success' | 'warning' = 'info', egitimId?: string) => {
        const m = (modul ?? 'AUDIT').toLowerCase();
        return Promise.all(kisiler.map(userId => this.bildirimler.create({ userId, title, description, type, category: 'Eğitim', module: m, link: `/${m}/profile?tab=training${egitimId ? `&egitim=${egitimId}` : ''}` })));
    };

    /** Onay bekleyen kayıt yöneticiye, bitip katılımı girilmeyen eğitim katılımı girecek kişiye hatırlatılır. */
    @ZamanlanmisGorev('55 8 * * 1-5', 'Bekleyen eğitim kayıtları')
    async hatirlat(simdi = new Date()) {
        if (!isGunuSayisi(simdi, simdi)) return;
        const zamani = (t: Date) => { const gecen = isGunuSayisi(t, simdi) - 1; return gecen > 0 && gecen % HATIRLATMA_GUNU === 0; };
        const biten = { lt: new Date(`${gunAnahtari(simdi)}T00:00:00Z`) }, etkin = { isActive: true, isDeleted: false };
        const [bekleyen, bildirilmeyen, toplu] = await Promise.all([
            this.prisma.userTraining.findMany({ where: { isDeleted: false, status: { in: KARAR_BEKLEYEN_EGITIM }, user: etkin }, select: { ...KISISEL, updated_at: true } }),
            this.prisma.userTraining.findMany({ where: { isDeleted: false, status: EGITIM.PLANLANDI, batchId: null, endDate: biten, user: etkin }, select: KISISEL }),
            this.prisma.trainingBatch.findMany({ where: { status: EGITIM.PLANLANDI, endDate: biten }, select: { id: true, name: true, modul: true, startDate: true, endDate: true } }),
        ]);
        for (const k of bekleyen) if (zamani(k.updated_at)) await this.onayaDuyur(k.userId, k.user.displayName, k);
        for (const k of bildirilmeyen) if (zamani(k.endDate)) await this.duyur([k.userId], await this.modulu(k.userId), 'Eğitime katılımınızı bildirin', `${k.name}, ${donemYaz(k.startDate, k.endDate)}. Katılım belgenizi yükleyin.`, 'warning', k.id);
        for (const e of toplu) if (zamani(e.endDate)) await this.bildirimler.notifyByPermission(IZIN_YONETICISI[e.modul as EkipModulu], { title: 'Eğitime katılanları kaydedin', description: `${e.name}, ${donemYaz(e.startDate, e.endDate)}.`, type: 'warning', category: 'Eğitim', module: e.modul.toLowerCase(), link: `/${e.modul.toLowerCase()}/staff/training?egitim=${e.id}&yil=${e.endDate.getUTCFullYear()}` });
    }
}
