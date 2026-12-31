import { kalanGun } from '../common/is-gunu';
import { ekDurumu } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { AKSIYON, AKSIYON_BITTI, aksiyonDuzeltmesi, aksiyonKarari, bitmemis, durumKosullari, gecikmis, gelecekTermin, terminSiniri } from '../common/aksiyon';
import { AksiyonDurumuDto, AksiyonDuzeltDto, AksiyonListesiDto } from '../common/aksiyon.dto';
import { aramaKosulu } from '../common/arama';
import { birimeBildir, yanitBirimiDenetle } from '../common/birim-yanit';
import { type Gorus, GORUS, type KatilmamaNoktasi, type Nokta, yanitMetni } from '../common/birim-gorusu';
import { farkliKisiOlmali } from '../common/four-eyes.util';
import { KanitService, type KanitGirdisi } from '../common/kanit/kanit.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationPayload, NotificationService } from '../common/notification/notification.service';
import { NumaraService } from '../common/numara/numara.service';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { DEGERLENDIRME } from './degerlendirme-akisi';
import { EKSIKLIK, EKSIKLIK_BITTI, EKSIKLIK_ISLEMLERI, eksiklikAkisi, EksiklikBaglami, EksiklikIslemi } from './eksiklik-akisi';
import { bol, kisi, kontrolOzeti, SONUC } from './kontrol';
import { EksiklikDto, EksiklikGonderDto, EksiklikIslemDto, EksiklikListesiDto, KontrolAksiyonuDto, SureDto, UstYonetimKarariDto, YeniEksiklikDto } from './kontrol.dto';
import { TEST } from './test-akisi';
import { tarihYaz } from '../common/tarih';
import { yanitSonGunu } from '../audit/bulgu-suresi';
import { TALEP_SURUYOR } from '../risk-kabulu/risk-kabulu-akisi';
import { riskKabuluBiter } from '../risk-kabulu/risk-kabulu-sonu';

export const AKSIYON_KANITI = 'KONTROL_AKSIYONU';
const ALANLAR = {
    control: { select: { ...kontrolOzeti.select, processName: true, riskTitle: true } }, createdBy: kisi, responsibleUser: kisi, closedBy: kisi,
    test: { select: { id: true, testDate: true, result: true, sampleSize: true, deviationCount: true } },
    assessmentItem: { select: { rating: true, assessment: { select: { id: true, donem: true } } } },
    aksiyonlar: { select: { id: true, durum: true, terminTarihi: true } },
} satisfies Prisma.ControlDeficiencyInclude;
type Eksiklik = Prisma.ControlDeficiencyGetPayload<{ include: typeof ALANLAR }>;
export interface BirimYaniti { gorus: Gorus; aciklama?: string; noktalar?: KatilmamaNoktasi[]; aksiyonlar: KontrolAksiyonuDto[] }
/** Kısmen katılan birimin itiraz edebileceği noktalar */
export const eksiklikNoktalari = (e: { rootCause: string | null; recommendation: string | null }): Nokta[] =>
    ['TESPIT', 'ONEM', ...(e.rootCause ? ['KOK_NEDEN' as const] : []), ...(e.recommendation ? ['ONERI' as const] : [])];

/** Yanıt süresi ya da aksiyon termini geçmiş eksiklikler */
export const GECIKME: Record<string, () => Prisma.ControlDeficiencyWhereInput> = {
    YANIT: () => ({ status: EKSIKLIK.BIRIMDE, replyDeadline: { lt: terminSiniri() } }),
    AKSIYON: () => ({ status: EKSIKLIK.AKSIYONDA, aksiyonlar: { some: gecikmis() } }),
};

/** Kontrol eksikliği: açılması, birime gönderilmesi, birimin yanıtı, aksiyonların izlenmesi ve kapatılması. */
@Injectable()
export class EksiklikService implements OnModuleInit {
    constructor(
        private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService, private kanitlar: KanitService, private numaralar: NumaraService,
    ) { }

    onModuleInit() {
        akisBagla('KONTROL_EKSIKLIGI', {
            targetType: 'ControlDeficiency',
            oku: async id => { const e = await this.bul(id); return { baglam: await this.baglam(e), ad: `${e.code} ${e.title}`, link: `/control/deficiencies/${id}` }; },
            bekleyenler: durumlar => this.prisma.controlDeficiency.findMany({ where: { status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...e }) => ({ ...e, durum }))),
        });
        const aksiyon = (id: string) => this.prisma.controlAction.findUnique({ where: { id }, include: { eksiklik: { select: { code: true, status: true, responsibleUnit: true } } } });
        this.kanitlar.kaynakTanimla(AKSIYON_KANITI, {
            klasor: 'control-evidence', kararYetkisi: 'CONTROL:DEFICIENCY_DECIDE',
            gorur: async (id, user) => yetkiliMi(user, 'CONTROL:VIEW') && !!(await aksiyon(id)),
            kayit: async id => {
                const a = await aksiyon(id);
                return a && {
                    tur: 'ControlDeficiency', id: a.deficiencyId, ad: `${a.eksiklik.code} numaralı eksiklik`, module: 'control',
                    adres: birimden => (birimden ? `/portal/KONTROL/${a.deficiencyId}` : `/control/deficiencies/${a.deficiencyId}`),
                };
            },
            kararEngeli: async id => ((await aksiyon(id))?.eksiklik.status === EKSIKLIK.AKSIYONDA ? null : 'Belge hakkında karar, aksiyonlar sürerken verilir.'),
            kararSonrasi: (id, kabul) => this.kanitKarari(id, kabul),
            silinebilir: async id => {
                const a = await aksiyon(id);
                return a?.eksiklik.status === EKSIKLIK.AKSIYONDA && !AKSIYON_BITTI.includes(a.durum);
            },
            silmeSonrasi: async id => {
                if (!(await this.kanitlar.kararBekleyen(AKSIYON_KANITI, id))) await this.prisma.controlAction.updateMany({ where: { id, durum: AKSIYON.KANIT_INCELEMEDE }, data: { durum: AKSIYON.ACIK } });
            },
        });
    }

    // ------------------------------------------------------------ Liste ve kayıt

    async listele(f: EksiklikListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const [durumlar, riskler, birimler, gecikme] = [bol(f.durum), bol(f.risk), bol(f.birim), bol(f.gecikme)];
        const where: Prisma.ControlDeficiencyWhereInput = {
            AND: [
                durumlar.length ? { status: { in: durumlar } } : {}, riskler.length ? { severity: { in: riskler } } : {}, birimler.length ? { responsibleUnit: { in: birimler } } : {},
                gecikme.length ? { OR: gecikme.flatMap(g => (Object.prototype.hasOwnProperty.call(GECIKME, g) ? [GECIKME[g]()] : [])) } : {},
                aramaKosulu(f.ara, ['code', 'title', 'responsibleUnit', 'control.code', 'control.title']),
            ],
        };
        const say = (w: Prisma.ControlDeficiencyWhereInput) => this.prisma.controlDeficiency.count({ where: w });
        const [items, total, taslak, birimde, kararBekleyen, aksiyonda, geciken, tumBirimler] = await Promise.all([
            this.prisma.controlDeficiency.findMany({ where, include: ALANLAR, skip, take, orderBy: [{ [f.sortBy ?? 'created_at']: f.sortDir ?? 'desc' }, { id: 'asc' }] }),
            say(where), say({ status: EKSIKLIK.TASLAK }), say({ status: EKSIKLIK.BIRIMDE }), say({ status: { in: [EKSIKLIK.YANITLANDI, EKSIKLIK.UST_YONETIMDE] } }), say({ status: EKSIKLIK.AKSIYONDA }),
            say({ OR: Object.values(GECIKME).map(g => g()) }), this.prisma.controlDeficiency.groupBy({ by: ['responsibleUnit'], orderBy: { responsibleUnit: 'asc' } }),
        ]);
        return { ...buildPaginatedResponse(items, total, page, pageSize), ozet: { taslak, birimde, kararBekleyen, aksiyonda, geciken }, birimler: tumBirimler.map(b => b.responsibleUnit) };
    }

    private async bul(id: string): Promise<Eksiklik> {
        const e = await this.prisma.controlDeficiency.findUnique({ where: { id }, include: ALANLAR });
        if (!e) throw new NotFoundException('Kontrol eksikliği bulunamadı.');
        return e;
    }

    private async baglam(e: Eksiklik): Promise<EksiklikBaglami> {
        return {
            durum: e.status, ek: await ekDurumu(this.prisma, 'KONTROL_EKSIKLIGI', e), acanId: e.createdById, gorus: e.unitResponse, yanitlayanId: e.unitResponseById,
            baskaYetkili: (await this.prisma.user.count({ where: { AND: [etkinYetkili('CONTROL:DEFICIENCY_DECIDE'), { id: { not: e.createdById } }] } })) > 0,
            bitmemisAksiyon: e.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum)).length, tamamlananAksiyon: e.aksiyonlar.filter(a => a.durum === AKSIYON.TAMAMLANDI).length, kararVar: !!e.kararTarihi,
            yanitBekleniyor: e.status === EKSIKLIK.BIRIMDE && e.replyDeadline && kalanGun(e.replyDeadline) >= 0 ? e.replyDeadline : null,
            bekleyenKabul: (await this.prisma.riskKabulu.count({ where: { kaynak: 'KONTROL', kayitId: e.id, durum: { in: TALEP_SURUYOR } } })) > 0,
        };
    }

    async getir(id: string, user: any) {
        const e = await this.bul(id);
        const [aksiyonlar, yanitlayan, history, baglam] = await Promise.all([
            this.aksiyonlariOku(id), e.unitResponseById ? this.prisma.user.findUnique({ where: { id: e.unitResponseById }, ...kisi }) : null,
            this.kayitlar.getHistory({ targetType: 'ControlDeficiency', targetId: id }), this.baglam(e),
        ]);
        return { ...e, aksiyonlar, yanitlayan, history, islemler: eksiklikAkisi.sunulan(baglam, user, null) };
    }

    async aksiyonlariOku(id: string) {
        return this.kanitlariyla(await this.prisma.controlAction.findMany({ where: { deficiencyId: id }, include: { olusturan: kisi }, orderBy: { created_at: 'asc' } }));
    }

    private async kanitlariyla<T extends { id: string }>(aksiyonlar: T[]) {
        const kanitlar = await this.kanitlar.kaynaginKanitlari(AKSIYON_KANITI, aksiyonlar.map(a => a.id));
        return aksiyonlar.map(a => ({ ...a, evidences: kanitlar.filter(k => k.kaynakId === a.id) }));
    }

    async olustur(dto: YeniEksiklikDto, user: any) {
        const kontrol = await this.prisma.controlItem.findUnique({ where: { id: dto.controlId } });
        if (!kontrol) throw new BadRequestException('Seçilen kontrol bulunamadı.');
        if (dto.testId) {
            const t = await this.prisma.controlTest.findUnique({ where: { id: dto.testId } });
            if (!t || t.controlId !== dto.controlId || t.status !== TEST.ONAYLANDI || t.result === SONUC.ETKIN) throw new BadRequestException('Eksiklik, bu kontrolün onaylanmış ve etkin bulunmamış testinden açılır.');
        }
        if (dto.assessmentItemId) {
            const d = await this.prisma.controlAssessmentItem.findUnique({ where: { id: dto.assessmentItemId }, include: { assessment: true, deficiencies: { where: { status: { not: EKSIKLIK.IPTAL } } } } });
            if (!d || d.controlId !== dto.controlId || d.assessment.status !== DEGERLENDIRME.ONAYLANDI || d.rating === SONUC.ETKIN) throw new BadRequestException('Eksiklik, birimin onaylanmış ve etkin bulunmamış değerlendirmesinden açılır.');
            if (d.deficiencies.length) throw new ConflictException(`Bu değerlendirmeden ${d.deficiencies[0].code} numaralı eksiklik açılmış.`);
        }
        const code = await this.numaralar.sonraki('KONTROL_EKSIKLIGI');
        const e = await this.prisma.controlDeficiency.create({ data: { ...dto, testId: dto.testId || null, assessmentItemId: dto.assessmentItemId || null, code, responsibleUnit: kontrol.department, createdById: user.id } });
        await this.kayitlar.createLog({ action: 'Kontrol eksikliği açıldı', details: `${code} ${dto.title}`, targetType: 'ControlDeficiency', targetId: e.id });
        return { id: e.id, code };
    }

    async guncelle(id: string, dto: EksiklikDto, user: any) {
        const e = await this.bul(id);
        eksiklikAkisi.denetle('DUZENLE', await this.baglam(e), user, null, undefined, 'Eksiklik');
        await this.yaz(e, 'DUZENLE', { ...dto });
        return this.getir(id, user);
    }

    // ------------------------------------------------------------ Akış

    async islem(id: string, { islem, not }: EksiklikIslemDto, user: any) {
        const e = await this.bul(id);
        const ad = islem as EksiklikIslemi;
        const metin = eksiklikAkisi.denetle(ad, await this.baglam(e), user, null, not, 'Eksiklik');
        const konu = `${e.code} ${e.title}`;
        if (ad === 'SIL') {
            const { count } = await this.prisma.controlDeficiency.deleteMany({ where: { id, status: e.status } });
            if (!count) throw new ConflictException('Eksiklik bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            await this.kayitlar.createLog({ action: EKSIKLIK_ISLEMLERI.SIL.kayit, details: `${konu}. Gerekçe: ${metin}`, targetType: 'ControlDeficiency', targetId: id });
            await akisIlerledi('KONTROL_EKSIKLIGI', id);
        } else if (ad === 'YANITI_IADE_ET') {
            await this.yaz(e, ad, { status: EKSIKLIK.BIRIMDE, returnReason: metin }, `Gerekçe: ${metin}`);
            await this.birime(e, { title: 'Yanıtınız iade edildi', description: `${konu}. Gerekçe: ${metin}`, type: 'warning' });
        } else if (ad === 'UST_YONETIME_SUN') {
            const yanitsiz = e.status === EKSIKLIK.BIRIMDE ? 'Birim süresinde yanıt vermedi. ' : '';
            await this.yaz(e, ad, { status: EKSIKLIK.UST_YONETIMDE, yanitDegerlendirmesi: metin }, `${yanitsiz}İç Kontrolün görüşü: ${metin}`);
            await this.birime(e, { title: 'Eksiklik üst yönetime sunuldu', description: yanitsiz ? `${konu}. Yanıt süresi doldu.` : konu, type: 'info' });
        } else if (ad === 'PLANI_KABUL_ET') {
            await this.yaz(e, ad, { status: EKSIKLIK.AKSIYONDA, ...(e.unitResponse === GORUS.KISMEN && { yanitDegerlendirmesi: metin }) }, metin ? `Değerlendirme: ${metin}` : undefined);
            await this.birime(e, { title: 'Aksiyon planınız kabul edildi', description: metin ? `${konu}. ${metin}` : konu, type: 'success' });
        } else if (ad === 'GERI_CEK') {
            await this.yaz(e, ad, { status: EKSIKLIK.IPTAL, closingRemarks: metin, closedById: user.id, closedAt: new Date() }, `Gerekçe: ${metin}`);
            await this.aksiyonlariKapat(id);
            await this.birime(e, { title: 'Eksiklik geri çekildi', description: `${konu}. Gerekçe: ${metin}`, type: 'info' });
        } else if (ad === 'DUZELTMEYE_AL') {
            await this.yaz(e, ad, { status: EKSIKLIK.TASLAK, sentToUnitAt: null, replyDeadline: null, yanitDegerlendirmesi: null }, `Gerekçe: ${metin}`);
            await this.birime(e, { title: 'Eksiklik düzeltilmek üzere geri alındı', description: `${konu}. Düzeltildikten sonra yeniden gönderilecek.`, type: 'info' });
        } else if (ad === 'YENIDEN_AC') {
            // Risk kabulüyle kapanan eksiklikte birim yeniden plan girer, ötekilerde aksiyonlar yeniden izlenir.
            await this.yaz(e, ad, e.riskKabul ? this.yenidenBirimde(metin!) : { status: EKSIKLIK.AKSIYONDA, closingRemarks: null, closedById: null, closedAt: null }, `Gerekçe: ${metin}`);
            await this.birime(e, { title: 'Eksiklik yeniden açıldı', description: `${konu}. Gerekçe: ${metin}`, type: 'warning' });
        } else if (ad === 'KAPAT') {
            await this.yaz(e, ad, { status: EKSIKLIK.KAPANDI, closingRemarks: metin, closedById: user.id, closedAt: new Date() }, metin!);
            await this.birime(e, { title: 'Eksiklik kapatıldı', description: konu, type: 'success' });
        } else {
            throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        }
        if (ad === 'GERI_CEK' || ad === 'DUZELTMEYE_AL' || ad === 'YENIDEN_AC') await riskKabuluBiter(this.prisma, 'KONTROL', id, `${EKSIKLIK_ISLEMLERI[ad].kayit}. ${metin}`);
        return { success: true };
    }

    async gonder(id: string, { birim, kisiId, sonYanit }: EksiklikGonderDto, user: any) {
        const e = await this.bul(id);
        eksiklikAkisi.denetle('BIRIME_GONDER', await this.baglam(e), user, null, undefined, 'Eksiklik');
        await yanitBirimiDenetle(this.prisma, 'CONTROL:UNIT_RESPOND', birim, kisiId);
        const replyDeadline = gelecekTermin(sonYanit);
        await this.yaz(e, 'BIRIME_GONDER', { status: EKSIKLIK.BIRIMDE, responsibleUnit: birim, responsibleUserId: kisiId || null, sentToUnitAt: new Date(), replyDeadline }, `Birim: ${birim}, son yanıt: ${tarihYaz(replyDeadline)}.`);
        await this.birime({ ...e, responsibleUnit: birim, responsibleUserId: kisiId || null }, { title: 'Yanıtınız bekleniyor: kontrol eksikliği', description: `${e.code} ${e.title}`, type: 'warning' });
        return this.getir(id, user);
    }

    /** Uzlaşılamayan eksiklikte üst yönetim aksiyon alınmasına karar verir. Riskin kabulü birimin ayrı talebiyle yürür. */
    async karar(id: string, { makam, tarih, gerekce }: UstYonetimKarariDto, user: any) {
        const e = await this.bul(id);
        const islem = e.status === EKSIKLIK.AKSIYONDA ? 'KARARI_DUZELT' : 'KARAR_GIR';
        eksiklikAkisi.denetle(islem, await this.baglam(e), user, null, undefined, 'Eksiklik');
        if (new Date(tarih) >= terminSiniri(1)) throw new BadRequestException('Karar tarihi ileri bir gün olamaz.');
        await this.yaz(e, islem, { kararMakami: makam, kararTarihi: new Date(tarih), kararGerekcesi: gerekce, status: EKSIKLIK.AKSIYONDA }, `${makam}: Aksiyon alınacak. ${gerekce}`);
        await this.birime(e, { title: 'Üst yönetim aksiyon kararı verdi', description: `${e.code} ${e.title}. ${gerekce}`, type: 'warning' });
        return this.getir(id, user);
    }

    /** Yetkili yönetici riski kabul etti: eksiklik kapanır, süren aksiyonlar yapılmadan kapanır. */
    async riskKabulEdildi(id: string, k: { kabulEden: string; gerekce: string; tarih: Date; bitis: Date; kisiId: string }) {
        const e = await this.bul(id);
        if (e.status !== EKSIKLIK.BIRIMDE && e.status !== EKSIKLIK.AKSIYONDA) throw new ConflictException('Eksiklik bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.yaz(e, null, {
            status: EKSIKLIK.KAPANDI, riskKabul: true, kararMakami: k.kabulEden, kararTarihi: k.tarih, kararGerekcesi: k.gerekce, closedById: k.kisiId, closedAt: k.tarih, returnReason: null,
        }, `Kabul eden: ${k.kabulEden}. Bitiş: ${tarihYaz(k.bitis)}.`, 'Risk kabul edildi');
        await this.aksiyonlariKapat(id);
    }

    /** Kabulü biten eksiklikte birim yeniden aksiyon planı girer. */
    async riskKabuluSonaErdi(id: string, neden: string) {
        const e = await this.bul(id);
        if (e.status === EKSIKLIK.KAPANDI && e.riskKabul) await this.yaz(e, null, this.yenidenBirimde(neden), neden, 'Risk kabulü sona erdi');
    }

    /** Sonucu beklenen talep reddedilince birimin yanıt süresi baştan işler. */
    async yanitSuresiniYenile(id: string) {
        await this.prisma.controlDeficiency.updateMany({ where: { id, status: EKSIKLIK.BIRIMDE }, data: { replyDeadline: yanitSonGunu() } });
    }

    private yenidenBirimde = (neden: string) => ({
        status: EKSIKLIK.BIRIMDE, riskKabul: false, kararMakami: null, kararTarihi: null, kararGerekcesi: null, closedById: null, closedAt: null, closingRemarks: null, returnReason: neden, replyDeadline: yanitSonGunu(),
    });
    private aksiyonlariKapat = (deficiencyId: string) => this.prisma.controlAction.updateMany({ where: { deficiencyId, durum: { notIn: AKSIYON_BITTI } }, data: { durum: AKSIYON.KAPATILDI, tamamlanmaTarihi: new Date() } });

    async sureDegistir(id: string, { tarih, gerekce }: SureDto, user: any) {
        const e = await this.bul(id);
        eksiklikAkisi.denetle('SURE_DEGISTIR', await this.baglam(e), user, null, undefined, 'Eksiklik');
        const replyDeadline = gelecekTermin(tarih);
        await this.yaz(e, 'SURE_DEGISTIR', { replyDeadline }, `Yeni tarih: ${tarihYaz(replyDeadline)}. Gerekçe: ${gerekce}`);
        await this.birime(e, { title: 'Son yanıt tarihi değişti', description: `${e.code} ${e.title}: ${tarihYaz(replyDeadline)}`, type: 'info' });
        return this.getir(id, user);
    }

    /** Durum bu sırada değiştiyse yazmaz. */
    private async yaz(e: Pick<Eksiklik, 'id' | 'status' | 'code' | 'title'>, islem: EksiklikIslemi | null, data: Prisma.ControlDeficiencyUncheckedUpdateManyInput, ayrinti?: string, kayit?: string) {
        const { count } = await this.prisma.controlDeficiency.updateMany({ where: { id: e.id, status: e.status }, data });
        if (!count) throw new ConflictException('Eksiklik bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.kayitlar.createLog({ action: kayit ?? EKSIKLIK_ISLEMLERI[islem!].kayit, details: [`${e.code} ${e.title}.`, ayrinti].filter(Boolean).join(' '), targetType: 'ControlDeficiency', targetId: e.id });
        await akisIlerledi('KONTROL_EKSIKLIGI', e.id);
    }

    private birime(e: Pick<Eksiklik, 'id' | 'responsibleUnit' | 'responsibleUserId'>, veri: Omit<NotificationPayload, 'module' | 'link'>) {
        return birimeBildir(this.prisma, 'CONTROL:UNIT_RESPOND', e.responsibleUnit, e.responsibleUserId, { ...veri, module: 'control', link: `/portal/KONTROL/${e.id}` }, veri.type === 'warning' ? 'EKSIKLIK_BIRIME' : undefined);
    }

    private icKontrole(veri: Omit<NotificationPayload, 'module'>) {
        return this.bildirimler.notifyByPermission('CONTROL:DEFICIENCY_DECIDE', { ...veri, module: 'control' });
    }

    // ------------------------------------------------------------ Birim (kendi ekranından)

    private async biriminki(id: string, birim: string, durum: string, ileti: string) {
        const e = await this.bul(id);
        if (e.responsibleUnit !== birim || e.status === EKSIKLIK.TASLAK) throw new NotFoundException('Kontrol eksikliği bulunamadı.');
        if (e.status !== durum) throw new ConflictException(ileti);
        return e;
    }

    async birimYaniti(id: string, { gorus, aciklama, noktalar, aksiyonlar }: BirimYaniti, birim: string, userId: string) {
        const e = await this.biriminki(id, birim, EKSIKLIK.BIRIMDE, 'Bu eksiklik şu anda yanıt beklemiyor. Sayfayı yenileyin.');
        if (gorus !== 'KATILMIYOR' && !aksiyonlar.length) throw new BadRequestException('Eksikliği nasıl gidereceğinizi en az bir aksiyonla bildirin.');
        const yanit = yanitMetni(gorus, aciklama, noktalar, eksiklikNoktalari(e));
        const plan = aksiyonlar.map(a => ({ deficiencyId: id, aksiyonTanimi: a.tanim, sorumlu: a.sorumlu?.trim() || null, terminTarihi: gelecekTermin(a.termin), olusturanId: userId }));
        await this.yaz(e, null, { status: EKSIKLIK.YANITLANDI, unitResponse: gorus, unitResponseReason: yanit.metin, katilmadigiNoktalar: yanit.noktalar, yanitDegerlendirmesi: null, unitResponseById: userId, unitRespondedAt: new Date(), returnReason: null }, undefined, 'Birim eksikliği yanıtladı');
        // İade edilen yanıttaki plan yerine yenisi geçer; aksiyon aşaması başlamadığından bu aksiyonlarda belge yoktur.
        await this.prisma.$transaction([this.prisma.controlAction.deleteMany({ where: { deficiencyId: id } }), this.prisma.controlAction.createMany({ data: plan })]);
        await this.icKontrole({ title: 'Kontrol eksikliğine birim yanıtı', description: `${birim}: ${e.code} ${e.title}`, type: 'info', link: `/control/deficiencies/${id}` });
    }

    async birimAksiyonu(id: string, dto: KontrolAksiyonuDto, birim: string, userId: string) {
        const e = await this.biriminki(id, birim, EKSIKLIK.AKSIYONDA, 'Bu eksikliğe şu anda aksiyon girilemez.');
        await this.aksiyonYaz(e, dto, userId);
        await this.icKontrole({ title: 'Eksikliğe aksiyon eklendi', description: `${birim}: ${dto.tanim}`, type: 'info', link: `/control/deficiencies/${id}` });
    }

    // ------------------------------------------------------------ Aksiyonlar

    async aksiyonlar(f: AksiyonListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const kosullar = durumKosullari(f.durum);
        // Yalnızca kabul edilmiş planın aksiyonları izlenir; yanıttaki öneriler eksikliğin kendi ekranındadır.
        const izlenen: Prisma.ControlActionWhereInput = { eksiklik: { status: { in: [EKSIKLIK.AKSIYONDA, ...EKSIKLIK_BITTI] } } };
        const where: Prisma.ControlActionWhereInput = {
            AND: [izlenen, ...(kosullar.length ? [{ OR: kosullar }] : []), aramaKosulu(f.ara, ['aksiyonTanimi', 'sorumlu', 'eksiklik.responsibleUnit', 'eksiklik.code', 'eksiklik.title'])],
        };
        const say = (ek: Prisma.ControlActionWhereInput) => this.prisma.controlAction.count({ where: { AND: [izlenen, ek] } });
        const [kayitlar, total, acik, incelemede, geciken, tamamlanan] = await Promise.all([
            this.prisma.controlAction.findMany({
                where, skip, take, orderBy: [{ [f.sortBy ?? 'terminTarihi']: f.sortDir ?? 'asc' }, { id: 'asc' }],
                include: { olusturan: kisi, eksiklik: { select: { id: true, code: true, title: true, severity: true, status: true, responsibleUnit: true } } },
            }),
            this.prisma.controlAction.count({ where }), say(bitmemis()), say({ durum: AKSIYON.KANIT_INCELEMEDE }), say(gecikmis()), say({ durum: AKSIYON.TAMAMLANDI }),
        ]);
        return { ...buildPaginatedResponse(await this.kanitlariyla(kayitlar), total, page, pageSize), ozet: { acik, incelemede, geciken, tamamlanan } };
    }

    async aksiyonEkle(id: string, dto: KontrolAksiyonuDto, user: any) {
        const e = await this.bul(id);
        eksiklikAkisi.denetle('AKSIYON_EKLE', await this.baglam(e), user, null, undefined, 'Eksiklik');
        await this.aksiyonYaz(e, dto, user.id);
        await this.birime(e, { title: 'Biriminize aksiyon eklendi', description: `${e.code} numaralı eksiklik: ${dto.tanim}`, type: 'info' });
        return this.getir(id, user);
    }

    private async aksiyonYaz(e: Eksiklik, dto: KontrolAksiyonuDto, olusturanId: string) {
        const terminTarihi = gelecekTermin(dto.termin);
        await this.prisma.controlAction.create({ data: { deficiencyId: e.id, aksiyonTanimi: dto.tanim, terminTarihi, sorumlu: dto.sorumlu?.trim() || null, olusturanId } });
        await this.kayitlar.createLog({ action: EKSIKLIK_ISLEMLERI.AKSIYON_EKLE.kayit, details: `${e.code}: "${dto.tanim}", termin: ${tarihYaz(terminTarihi)}.`, targetType: 'ControlDeficiency', targetId: e.id });
        await akisIlerledi('KONTROL_EKSIKLIGI', e.id);
    }

    private async acikAksiyon(id: string) {
        const a = await this.prisma.controlAction.findUnique({ where: { id }, include: { eksiklik: true } });
        if (!a) throw new NotFoundException('Aksiyon bulunamadı.');
        if (a.eksiklik.status !== EKSIKLIK.AKSIYONDA) throw new ConflictException('Aksiyonlar, plan kabul edildikten sonra eksiklik kapanana kadar güncellenir.');
        return a;
    }

    /** Birim ekranından yüklenen belge */
    async kanitEkle(aksiyonId: string, dosya: Express.Multer.File | undefined, bilgi: KanitGirdisi, user: any, birim: string) {
        const a = await this.acikAksiyon(aksiyonId);
        if (a.eksiklik.responsibleUnit !== birim) throw new NotFoundException('Aksiyon bulunamadı.');
        if (AKSIYON_BITTI.includes(a.durum)) throw new BadRequestException('Tamamlanan aksiyona belge eklenemez.');
        const kanit = await this.kanitlar.ekle(AKSIYON_KANITI, aksiyonId, dosya, bilgi, user);
        await this.prisma.controlAction.update({ where: { id: aksiyonId }, data: { durum: AKSIYON.KANIT_INCELEMEDE } });
        await this.kayitlar.createLog({ action: 'Kanıt eklendi', details: `"${a.aksiyonTanimi}" aksiyonuna "${kanit.ad}" eklendi.`, targetType: 'ControlDeficiency', targetId: a.deficiencyId });
        await this.icKontrole({ title: 'Belge incelemenizi bekliyor', description: `${a.eksiklik.code} numaralı eksiklik: ${kanit.ad}`, type: 'info', link: `/control/deficiencies/${a.deficiencyId}` });
        return kanit;
    }

    /** Belge beklenmeden verilen karar: yerinde görülen aksiyon tamamlanır, gereği kalmayan kapatılır, yetersiz bulunan yeniden açılır. */
    async aksiyonDurumu(id: string, { durum, aciklama }: AksiyonDurumuDto, user: any) {
        const a = await this.acikAksiyon(id);
        const tamam = durum === AKSIYON.TAMAMLANDI;
        if (tamam) {
            farkliKisiOlmali([a.olusturanId], user.id, 'Kendi eklediğiniz aksiyonu tamamlandı olarak işaretleyemezsiniz.');
            if (await this.kanitlar.kararBekleyen(AKSIYON_KANITI, id)) throw new BadRequestException('Aksiyonun incelenmeyi bekleyen belgesi var. Önce belge hakkında karar verin.');
        }
        const { kosul, data, ad } = aksiyonKarari(durum);
        const { count } = await this.prisma.controlAction.updateMany({ where: { id, durum: kosul }, data });
        if (!count) throw new ConflictException('Aksiyon bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.kayitlar.createLog({ action: ad, details: `"${a.aksiyonTanimi}". Açıklama: ${aciklama}`, targetType: 'ControlDeficiency', targetId: a.deficiencyId });
        if (!tamam) await this.birime(a.eksiklik, { title: data.tamamlanmaTarihi ? 'Aksiyon yapılmadan kapatıldı' : 'Aksiyon yeniden açıldı', description: `"${a.aksiyonTanimi}". ${aciklama}`, type: data.tamamlanmaTarihi ? 'info' : 'warning' });
        return { success: true };
    }

    async aksiyonDuzelt(id: string, dto: AksiyonDuzeltDto) {
        const a = await this.acikAksiyon(id);
        const { count } = await this.prisma.controlAction.updateMany({ where: { id, durum: { notIn: AKSIYON_BITTI } }, data: aksiyonDuzeltmesi(a, dto) });
        if (!count) throw new ConflictException('Sonuçlanan aksiyon düzeltilemez. Önce yeniden açın.');
        await this.kayitlar.createLog({ action: 'Aksiyon düzeltildi', details: `"${dto.tanim}". Gerekçe: ${dto.gerekce}`, targetType: 'ControlDeficiency', targetId: a.deficiencyId });
        await this.birime(a.eksiklik, { title: 'Aksiyon düzeltildi', description: `"${dto.tanim}". Gerekçe: ${dto.gerekce}`, type: 'info' });
        return { success: true };
    }

    /** Belge hakkındaki kararı aksiyona yansıtır; karar bekleyen belge kalmadıysa aksiyon tamamlanır. Eksikliği yine yetkili kapatır. */
    private async kanitKarari(id: string, kabul: boolean) {
        if (!kabul) await this.prisma.controlAction.updateMany({ where: { id, durum: { not: AKSIYON.KAPATILDI } }, data: { durum: AKSIYON.ACIK, tamamlanmaTarihi: null } });
        else if (!(await this.kanitlar.kararBekleyen(AKSIYON_KANITI, id))) await this.prisma.controlAction.updateMany({ where: { id, durum: { notIn: AKSIYON_BITTI } }, data: { durum: AKSIYON.TAMAMLANDI, tamamlanmaTarihi: new Date() } });
    }
}
