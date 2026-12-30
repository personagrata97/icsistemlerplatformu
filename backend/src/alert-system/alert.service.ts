import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { yetkiliMi } from '../auth/permission.util';
import { AKSIYON, AKSIYON_BITTI, bitmemis, durumKosullari, gecikmis, gelecekTermin, aksiyonDuzeltmesi, aksiyonKarari } from '../common/aksiyon';
import { AksiyonDurumuDto, AksiyonDuzeltDto, AksiyonListesiDto } from '../common/aksiyon.dto';
import { birimeBildir, yanitBirimiDenetle, yanitVerenBirimler } from '../common/birim-yanit';
import { farkliKisiOlmali } from '../common/four-eyes.util';
import { KanitService, type KanitGirdisi } from '../common/kanit/kanit.service';
import { ekDurumu } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationPayload, NotificationService } from '../common/notification/notification.service';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { altSinir, asilanLimit, dahaAgir, gostergeDegeri } from '../risk-engine/limitler';
import { GERCEKLESEN } from '../risk-engine/senaryo';
import { RiskAksiyonuDto, UyariAtaDto, UyariIslemDto, UyariListesiDto } from './alert.dto';
import { UYARI, UYARI_BITTI, UYARI_ISLEMLERI, uyariAkisi, UyariBaglami, UyariIslemi } from './uyari-akisi';
import { aramaKosulu } from '../common/arama';
import { tarihYaz } from '../common/tarih';

export const RISK_KANITI = 'RISK_AKSIYONU';
const kisi = { select: { id: true, displayName: true, title: true } };
const UYARI_ALANLARI = {
    kpi: { select: { aciklama: true, birim: true } }, atanan: kisi, kapatan: kisi,
    aksiyonlar: { select: { id: true, durum: true, terminTarihi: true } },
} satisfies Prisma.UyariInclude;
type Uyari = Prisma.UyariGetPayload<{ include: typeof UYARI_ALANLARI }>;
interface Yanit { gorus: string; aciklama: string }

/** Risk göstergelerindeki limit aşımları: uyarının doğması, birime atanması, aksiyonları ve kapatılması. */
@Injectable()
export class AlertService implements OnModuleInit {
    constructor(
        private prisma: PrismaService,
        private notificationService: NotificationService,
        private auditLogService: AuditLogService,
        private kanitlar: KanitService,
    ) { }

    onModuleInit() {
        akisBagla('RISK_UYARISI', {
            targetType: 'Uyari',
            oku: async id => { const u = await this.uyari(id); return { baglam: await this.baglam(u), ad: `${u.kpi.aciklama} uyarısı`, link: `/risk/alerts/${id}` }; },
            bekleyenler: async durumlar => (await this.prisma.uyari.findMany({ where: { durum: { in: durumlar } }, select: { uyari_id: true, durum: true, created_at: true } })).map(({ uyari_id: id, ...u }) => ({ id, ...u })),
        });
        this.kanitlar.kaynakTanimla(RISK_KANITI, {
            klasor: 'risk-evidence',
            kararYetkisi: 'RISK:ALERT_CLOSE',
            gorur: async (id, user) => yetkiliMi(user, 'RISK:VIEW') && (await this.prisma.riskAction.count({ where: { id } })) > 0,
            kayit: async id => {
                const a = await this.prisma.riskAction.findUnique({ where: { id }, include: { uyari: { include: { kpi: true } } } });
                return a && {
                    tur: 'Uyari', id: a.alertId, ad: `${a.uyari.kpi.aciklama} uyarısı`, module: 'risk',
                    // Belgeyi birim yüklediyse bağlantı birim ekranına, risk ekibi yüklediyse uyarıya gider.
                    adres: birimden => (birimden ? `/portal/RISK/${a.alertId}` : `/risk/alerts/${a.alertId}`),
                };
            },
            kararEngeli: async id => {
                const a = await this.prisma.riskAction.findUnique({ where: { id }, include: { uyari: { select: { durum: true } } } });
                return a && UYARI_BITTI.includes(a.uyari.durum) ? 'Kapanan uyarının belgesi hakkında karar verilemez.' : null;
            },
            kararSonrasi: (id, kabul) => this.kanitKarari(id, kabul),
            silinebilir: async id => {
                const a = await this.prisma.riskAction.findUnique({ where: { id }, include: { uyari: { select: { durum: true } } } });
                return Boolean(a && !UYARI_BITTI.includes(a.uyari.durum) && !AKSIYON_BITTI.includes(a.durum));
            },
            silmeSonrasi: async id => {
                if (!(await this.kanitlar.kararBekleyen(RISK_KANITI, id))) {
                    await this.prisma.riskAction.updateMany({ where: { id, durum: AKSIYON.KANIT_INCELEMEDE }, data: { durum: AKSIYON.ACIK } });
                }
            },
        });
    }

    // ------------------------------------------------------------ Uyarının doğması

    /**
     * Hesaplanan değeri göstergenin limitleriyle karşılaştırır. Bir göstergenin tek açık uyarısı olur:
     * aşım sürüyorsa o uyarı güncellenir, limitin içine dönüldüyse üzerine yazılır; uyarıyı yine yetkili kapatır.
     */
    async degerlendir(kpiKodu: string, deger: number): Promise<void> {
        const [kpi, son] = await Promise.all([
            this.prisma.riskKpi.findUnique({ where: { kpi_kodu: kpiKodu }, include: { limitler: true } }),
            this.prisma.uyari.findFirst({ where: { kpi_kodu: kpiKodu, senaryo_kodu: GERCEKLESEN }, orderBy: { tarih: 'desc' } }),
        ]);
        if (!kpi || !Number.isFinite(deger)) return;
        const limit = asilanLimit(deger, kpi.limitler);
        const acik = son && !UYARI_BITTI.includes(son.durum) ? son : null;
        // Aşım sürerken kapatılan uyarı: gösterge limitin içine dönmedikçe ya da aşım ağırlaşmadıkça yeniden açılmaz.
        const asimdaKapanan = son && !acik && !son.normaleDonme ? son : null;
        const simdi = new Date();

        if (!limit) {
            if (asimdaKapanan) await this.prisma.uyari.update({ where: { uyari_id: asimdaKapanan.uyari_id }, data: { normaleDonme: simdi } });
            if (!acik) return;
            await this.prisma.uyari.update({ where: { uyari_id: acik.uyari_id }, data: { gerceklesen_deger: deger, sonOlcumTarihi: simdi, normaleDonme: acik.normaleDonme ?? simdi } });
            if (!acik.normaleDonme) {
                await this.auditLogService.createLog({
                    action: 'Gösterge limitin içine döndü', details: `${kpi.aciklama}: ${gostergeDegeri(deger, kpi.birim)}.`, targetType: 'Uyari', targetId: acik.uyari_id,
                });
                await this.notificationService.notifyByPermission('RISK:ALERT_CLOSE', {
                    title: 'Gösterge limitin içine döndü', description: `${kpi.aciklama}: ${gostergeDegeri(deger, kpi.birim)}. Uyarıyı değerlendirip kapatabilirsiniz.`,
                    type: 'info', module: 'risk', link: `/risk/alerts/${acik.uyari_id}`,
                });
            }
            return;
        }

        if (asimdaKapanan && !dahaAgir(limit, { seviye: asimdaKapanan.risk_seviyesi, esik_deger: asimdaKapanan.esik_deger })) return;
        const esik = Number(limit.esik_deger);
        const yon = altSinir(limit) ? 'alt sınır' : 'üst sınır';
        const mesaj = `${kpi.aciklama} ${gostergeDegeri(deger, kpi.birim)} oldu, ${yon} ${gostergeDegeri(esik, kpi.birim)}.`;
        const olcum = { esik_deger: esik, gerceklesen_deger: deger, risk_seviyesi: limit.seviye, mesaj, sonOlcumTarihi: simdi };
        if (acik) {
            await this.prisma.uyari.update({ where: { uyari_id: acik.uyari_id }, data: { ...olcum, normaleDonme: null } });
            if (!dahaAgir(limit, { seviye: acik.risk_seviyesi, esik_deger: acik.esik_deger }) && !acik.normaleDonme) return;
        }
        const id = acik?.uyari_id ?? (await this.prisma.uyari.create({ data: { ...olcum, kpi_kodu: kpiKodu, senaryo_kodu: GERCEKLESEN, durum: UYARI.ACIK } })).uyari_id;
        const bildirim: NotificationPayload = {
            title: limit.seviye === 'RED' ? 'Limit aşımı' : 'Erken uyarı', description: mesaj, type: limit.seviye === 'RED' ? 'error' : 'warning', module: 'risk',
        };
        await this.notificationService.notifyByPermission('RISK:ALERT_CLOSE', { ...bildirim, link: `/risk/alerts/${id}` });
        // Teftiş limit aşımından haberdar olur; bulguya dönüştürme kararını kendisi verir.
        if (limit.seviye === 'RED') {
            await this.notificationService.notifyByPermission('AUDIT:PLAN_APPROVE', { ...bildirim, title: 'Risk Yönetimi: limit aşımı', module: 'audit', link: '/audit/finding-candidates' });
        }
    }

    // ------------------------------------------------------------ Uyarılar

    async listele(filtre: UyariListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(filtre);
        const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);
        const durumlar = bol(filtre.durum);
        const seviyeler = bol(filtre.seviye);
        const where: Prisma.UyariWhereInput = {
            durum: durumlar.length ? { in: durumlar } : { not: UYARI.ARSIV },
            ...(seviyeler.length && { risk_seviyesi: { in: seviyeler } }),
            ...aramaKosulu(filtre.ara, ['mesaj', 'birimId', 'kpi.aciklama', 'atanan.displayName']),
        };
        const say = (...durum: string[]) => this.prisma.uyari.count({ where: { durum: { in: durum } } });
        const [items, total, yeni, yanitBekleyen, yanitlanan, aksiyonda] = await Promise.all([
            this.prisma.uyari.findMany({ where, include: UYARI_ALANLARI, skip, take, orderBy: [{ [filtre.sortBy ?? 'tarih']: filtre.sortDir ?? 'desc' }, { uyari_id: 'asc' }] }),
            this.prisma.uyari.count({ where }),
            say(UYARI.ACIK), say(UYARI.ATANDI), say(UYARI.YANITLANDI), say(UYARI.AKSIYONDA),
        ]);
        return { ...buildPaginatedResponse(items, total, page, pageSize), ozet: { yeni, yanitBekleyen, yanitlanan, aksiyonda } };
    }

    birimler() {
        return yanitVerenBirimler(this.prisma, 'RISK:UNIT_RESPOND');
    }

    private async uyari(id: string): Promise<Uyari> {
        const uyari = await this.prisma.uyari.findUnique({ where: { uyari_id: id }, include: UYARI_ALANLARI });
        if (!uyari) throw new NotFoundException('Risk uyarısı bulunamadı.');
        return uyari;
    }

    private async baglam(u: Uyari): Promise<UyariBaglami> {
        const baskaAcik = u.durum === UYARI.KAPANDI && await this.prisma.uyari.count({
            where: { kpi_kodu: u.kpi_kodu, senaryo_kodu: u.senaryo_kodu, uyari_id: { not: u.uyari_id }, durum: { notIn: UYARI_BITTI } },
        }) > 0;
        return {
            baskaAcik, durum: u.durum, yanitlayanId: u.yanitlayanId, ek: await ekDurumu(this.prisma, 'RISK_UYARISI', { id: u.uyari_id, created_at: u.created_at }), normaleDondu: u.normaleDonme !== null,
            bitmemisAksiyon: u.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum)).length,
            tamamlananAksiyon: u.aksiyonlar.filter(a => a.durum === AKSIYON.TAMAMLANDI).length,
        };
    }

    async getir(id: string, user: any) {
        const uyari = await this.uyari(id);
        const [yanitlayan, aksiyonlar, history] = await Promise.all([
            uyari.yanitlayanId ? this.prisma.user.findUnique({ where: { id: uyari.yanitlayanId }, select: { displayName: true } }) : null,
            this.prisma.riskAction.findMany({ where: { alertId: id }, include: { olusturan: kisi }, orderBy: { created_at: 'asc' } }),
            this.auditLogService.getHistory({ targetType: 'Uyari', targetId: id }),
        ]);
        return { ...uyari, yanitlayan: yanitlayan?.displayName ?? null, aksiyonlar: await this.kanitlariyla(aksiyonlar), islemler: uyariAkisi.sunulan(await this.baglam(uyari), user, null), history };
    }

    private async kanitlariyla<T extends { id: string }>(aksiyonlar: T[]) {
        const kanitlar = await this.kanitlar.kaynaginKanitlari(RISK_KANITI, aksiyonlar.map(a => a.id));
        return aksiyonlar.map(a => ({ ...a, evidences: kanitlar.filter(k => k.kaynakId === a.id) }));
    }

    /** Penceresi olmayan akış işlemleri */
    async islem(id: string, { islem, not }: UyariIslemDto, user: any) {
        const uyari = await this.uyari(id);
        const ad = islem as UyariIslemi;
        const metin = uyariAkisi.denetle(ad, await this.baglam(uyari), user, null, not, 'Uyarı');
        if (ad === 'YANITI_IADE_ET') {
            await this.yaz(uyari, ad, { durum: UYARI.ATANDI, iadeGerekcesi: metin }, `Gerekçe: ${metin}`);
            await this.birime(uyari, { title: 'Yanıtınız iade edildi', description: `${uyari.kpi.aciklama} uyarısı. Gerekçe: ${metin}`, type: 'warning' });
        } else if (ad === 'BIRIMDEN_GERI_AL') {
            await this.yaz(uyari, ad, { durum: UYARI.ACIK, birimId: null, atananId: null, atanmaTarihi: null, birimYaniti: null, yanitGerekcesi: null, yanitTarihi: null, yanitlayanId: null, iadeGerekcesi: null }, `Birim: ${uyari.birimId}. Gerekçe: ${metin}`);
            await birimeBildir(this.prisma, 'RISK:UNIT_RESPOND', uyari.birimId ?? '', uyari.atananId, {
                title: 'Risk uyarısı geri alındı', description: `${uyari.kpi.aciklama} uyarısı için yanıtınız beklenmiyor. Gerekçe: ${metin}`, type: 'info', module: 'risk', link: '/portal',
            });
        } else if (ad === 'YENIDEN_AC') {
            // Kapanmadan önceki aşamaya döner.
            const durum = uyari.aksiyonlar.length ? UYARI.AKSIYONDA : uyari.birimYaniti ? UYARI.YANITLANDI : uyari.birimId ? UYARI.ATANDI : UYARI.ACIK;
            await this.yaz(uyari, ad, { durum, kapanisGerekcesi: null, kapatanId: null, kapanisTarihi: null }, `Gerekçe: ${metin}`);
            if (uyari.birimId) await this.birime(uyari, { title: 'Risk uyarısı yeniden açıldı', description: `${uyari.kpi.aciklama} uyarısı. Gerekçe: ${metin}`, type: 'warning' });
        } else if (ad === 'KAPAT') {
            await this.yaz(uyari, ad, { durum: UYARI.KAPANDI, kapanisGerekcesi: metin, kapatanId: user.id, kapanisTarihi: new Date() }, `Gerekçe: ${metin}`);
            if (uyari.birimId) await this.birime(uyari, { title: 'Risk uyarısı kapatıldı', description: `${uyari.kpi.aciklama} uyarısı kapatıldı.`, type: 'info' });
        } else {
            throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        }
        return this.getir(id, user);
    }

    async ata(id: string, dto: UyariAtaDto, user: any) {
        const uyari = await this.uyari(id);
        uyariAkisi.denetle('BIRIME_ATA', await this.baglam(uyari), user, null, undefined, 'Uyarı');
        await yanitBirimiDenetle(this.prisma, 'RISK:UNIT_RESPOND', dto.birim, dto.atananId);
        const atanan = dto.atananId ? await this.prisma.user.findUnique({ where: { id: dto.atananId }, select: { displayName: true } }) : null;
        // Başka birime geçen uyarıda önceki birimin yanıtı kalmaz.
        const degisti = uyari.birimId !== dto.birim;
        await this.yaz(uyari, 'BIRIME_ATA', {
            durum: UYARI.ATANDI, birimId: dto.birim, atananId: dto.atananId ?? null, atanmaTarihi: new Date(),
            ...(degisti && { birimYaniti: null, yanitGerekcesi: null, yanitTarihi: null, yanitlayanId: null, iadeGerekcesi: null }),
        }, `Birim: ${dto.birim}${atanan ? `, sorumlu: ${atanan.displayName}` : ''}.`);
        await this.birime({ ...uyari, birimId: dto.birim, atananId: dto.atananId ?? null }, { title: 'Yanıtınız bekleniyor: risk uyarısı', description: uyari.mesaj ?? uyari.kpi.aciklama, type: 'warning' });
        return this.getir(id, user);
    }

    /** Durum bu sırada değiştiyse yazmaz. */
    private async yaz(uyari: Pick<Uyari, 'uyari_id' | 'durum'>, islem: UyariIslemi | null, data: Prisma.UyariUncheckedUpdateManyInput, ayrinti: string, kayit?: string) {
        const { count } = await this.prisma.uyari.updateMany({ where: { uyari_id: uyari.uyari_id, durum: uyari.durum }, data });
        if (count === 0) throw new ConflictException('Uyarı bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.auditLogService.createLog({ action: kayit ?? UYARI_ISLEMLERI[islem as UyariIslemi].kayit, details: ayrinti, targetType: 'Uyari', targetId: uyari.uyari_id });
        await akisIlerledi('RISK_UYARISI', uyari.uyari_id);
    }

    private birime(u: Pick<Uyari, 'uyari_id' | 'birimId' | 'atananId'>, veri: Omit<NotificationPayload, 'module' | 'link'>) {
        return birimeBildir(this.prisma, 'RISK:UNIT_RESPOND', u.birimId ?? '', u.atananId, { ...veri, module: 'risk', link: `/portal/RISK/${u.uyari_id}` }, veri.type === 'warning' ? 'UYARI_BIRIME' : undefined);
    }

    // ------------------------------------------------------------ Birim (kendi ekranından)

    async birimYaniti(id: string, { gorus, aciklama }: Yanit, birim: string, userId: string) {
        const uyari = await this.uyari(id);
        if (uyari.birimId !== birim || uyari.durum !== UYARI.ATANDI) throw new ConflictException('Bu uyarı şu anda yanıt beklemiyor. Sayfayı yenileyin.');
        await this.yaz(uyari, null, { durum: UYARI.YANITLANDI, birimYaniti: gorus, yanitGerekcesi: aciklama, yanitTarihi: new Date(), yanitlayanId: userId, iadeGerekcesi: null, atananId: uyari.atananId ?? userId }, aciklama, 'Birim uyarıyı yanıtladı');
        await this.notificationService.notifyByPermission('RISK:EDIT', { title: 'Risk uyarısına birim yanıtı', description: `${birim}: ${uyari.kpi.aciklama}`, type: 'info', module: 'risk', link: `/risk/alerts/${id}` });
    }

    async birimAksiyonu(id: string, dto: RiskAksiyonuDto, birim: string, userId: string) {
        const uyari = await this.uyari(id);
        if (uyari.birimId !== birim || !UYARI_ISLEMLERI.AKSIYON_EKLE.kaynak.includes(uyari.durum)) throw new ConflictException('Bu uyarıya şu anda aksiyon girilemez.');
        await this.aksiyonYaz(uyari, dto, userId);
        await this.notificationService.notifyByPermission('RISK:EDIT', { title: 'Uyarıya aksiyon eklendi', description: `${birim}: ${dto.tanim}`, type: 'info', module: 'risk', link: `/risk/alerts/${id}` });
    }

    // ------------------------------------------------------------ Aksiyonlar

    async aksiyonlar(filtre: AksiyonListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(filtre);
        const kosullar = durumKosullari(filtre.durum);
        const where: Prisma.RiskActionWhereInput = {
            AND: [
                ...(kosullar.length ? [{ OR: kosullar }] : []),
                aramaKosulu(filtre.ara, ['aksiyonTanimi', 'sorumlu', 'uyari.birimId', 'uyari.kpi.aciklama']),
            ],
        };
        const say = (ek: Prisma.RiskActionWhereInput) => this.prisma.riskAction.count({ where: ek });
        const [kayitlar, total, acik, incelemede, geciken, tamamlanan] = await Promise.all([
            this.prisma.riskAction.findMany({
                where, skip, take, orderBy: [{ [filtre.sortBy ?? 'terminTarihi']: filtre.sortDir ?? 'asc' }, { id: 'asc' }],
                include: { olusturan: kisi, uyari: { select: { uyari_id: true, birimId: true, durum: true, risk_seviyesi: true, kpi: { select: { aciklama: true } } } } },
            }),
            this.prisma.riskAction.count({ where }),
            say(bitmemis()), say({ durum: AKSIYON.KANIT_INCELEMEDE }), say(gecikmis()), say({ durum: AKSIYON.TAMAMLANDI }),
        ]);
        return { ...buildPaginatedResponse(await this.kanitlariyla(kayitlar), total, page, pageSize), ozet: { acik, incelemede, geciken, tamamlanan } };
    }

    async aksiyonEkle(id: string, dto: RiskAksiyonuDto, user: any) {
        const uyari = await this.uyari(id);
        uyariAkisi.denetle('AKSIYON_EKLE', await this.baglam(uyari), user, null, undefined, 'Uyarı');
        await this.aksiyonYaz(uyari, dto, user.id);
        await this.birime(uyari, { title: 'Biriminize aksiyon eklendi', description: `${uyari.kpi.aciklama} uyarısı: ${dto.tanim}`, type: 'info' });
        return this.getir(id, user);
    }

    private async aksiyonYaz(uyari: Uyari, dto: RiskAksiyonuDto, olusturanId: string) {
        const terminTarihi = gelecekTermin(dto.termin);
        await this.yaz(uyari, 'AKSIYON_EKLE', { durum: UYARI.AKSIYONDA }, `"${dto.tanim}", termin: ${tarihYaz(terminTarihi)}.`);
        await this.prisma.riskAction.create({ data: { alertId: uyari.uyari_id, aksiyonTanimi: dto.tanim, terminTarihi, sorumlu: dto.sorumlu || null, olusturanId } });
    }

    private async acikAksiyon(id: string) {
        const aksiyon = await this.prisma.riskAction.findUnique({ where: { id }, include: { uyari: { include: UYARI_ALANLARI } } });
        if (!aksiyon) throw new NotFoundException('Aksiyon bulunamadı.');
        if (UYARI_BITTI.includes(aksiyon.uyari.durum)) throw new BadRequestException('Kapanan uyarının aksiyonu değiştirilemez.');
        return aksiyon;
    }

    async kanitEkle(aksiyonId: string, dosya: Express.Multer.File | undefined, bilgi: KanitGirdisi, user: any) {
        const aksiyon = await this.acikAksiyon(aksiyonId);
        if (AKSIYON_BITTI.includes(aksiyon.durum)) throw new BadRequestException('Tamamlanan aksiyona belge eklenemez.');
        const kanit = await this.kanitlar.ekle(RISK_KANITI, aksiyonId, dosya, bilgi, user);
        await this.prisma.riskAction.update({ where: { id: aksiyonId }, data: { durum: AKSIYON.KANIT_INCELEMEDE } });
        await this.auditLogService.createLog({ action: 'Kanıt eklendi', details: `"${aksiyon.aksiyonTanimi}" aksiyonuna "${kanit.ad}" eklendi.`, targetType: 'Uyari', targetId: aksiyon.alertId });
        await this.notificationService.notifyByPermission('RISK:ALERT_CLOSE', {
            title: 'Belge incelemenizi bekliyor', description: `${aksiyon.uyari.kpi.aciklama} uyarısı: ${kanit.ad}`, type: 'info', module: 'risk', link: `/risk/alerts/${aksiyon.alertId}`,
        });
        return kanit;
    }

    /** Belge beklenmeden verilen karar: yerinde görülen aksiyon tamamlanır, gereği kalmayan kapatılır, yetersiz bulunan yeniden açılır. */
    async aksiyonDurumu(id: string, { durum, aciklama }: AksiyonDurumuDto, user: any) {
        const aksiyon = await this.acikAksiyon(id);
        const tamam = durum === AKSIYON.TAMAMLANDI;
        if (tamam) {
            farkliKisiOlmali([aksiyon.olusturanId], user.id, 'Kendi eklediğiniz aksiyonu tamamlandı olarak işaretleyemezsiniz.');
            if (await this.kanitlar.kararBekleyen(RISK_KANITI, id)) throw new BadRequestException('Aksiyonun incelenmeyi bekleyen belgesi var. Önce belge hakkında karar verin.');
        }
        const { kosul, data, ad } = aksiyonKarari(durum);
        const { count } = await this.prisma.riskAction.updateMany({ where: { id, durum: kosul }, data });
        if (count === 0) throw new ConflictException('Aksiyon bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.auditLogService.createLog({
            action: ad, details: `"${aksiyon.aksiyonTanimi}". Açıklama: ${aciklama}`, targetType: 'Uyari', targetId: aksiyon.alertId,
        });
        if (!tamam) await this.birime(aksiyon.uyari, { title: data.tamamlanmaTarihi ? 'Aksiyon yapılmadan kapatıldı' : 'Aksiyon yeniden açıldı', description: `"${aksiyon.aksiyonTanimi}". ${aciklama}`, type: data.tamamlanmaTarihi ? 'info' : 'warning' });
        return { success: true };
    }

    async aksiyonDuzelt(id: string, dto: AksiyonDuzeltDto) {
        const aksiyon = await this.acikAksiyon(id);
        const { count } = await this.prisma.riskAction.updateMany({ where: { id, durum: { notIn: AKSIYON_BITTI } }, data: aksiyonDuzeltmesi(aksiyon, dto) });
        if (!count) throw new ConflictException('Sonuçlanan aksiyon düzeltilemez. Önce yeniden açın.');
        await this.auditLogService.createLog({ action: 'Aksiyon düzeltildi', details: `"${dto.tanim}". Gerekçe: ${dto.gerekce}`, targetType: 'Uyari', targetId: aksiyon.alertId });
        await this.birime(aksiyon.uyari, { title: 'Aksiyon düzeltildi', description: `"${dto.tanim}". Gerekçe: ${dto.gerekce}`, type: 'info' });
        return { success: true };
    }

    /** Belge hakkındaki kararı aksiyona yansıtır; karar bekleyen belge kalmadıysa aksiyon tamamlanır. */
    private async kanitKarari(id: string, kabul: boolean) {
        if (!kabul) await this.prisma.riskAction.updateMany({ where: { id, durum: { not: AKSIYON.KAPATILDI } }, data: { durum: AKSIYON.ACIK, tamamlanmaTarihi: null } });
        else if (!(await this.kanitlar.kararBekleyen(RISK_KANITI, id))) {
            await this.prisma.riskAction.updateMany({ where: { id, durum: { notIn: AKSIYON_BITTI } }, data: { durum: AKSIYON.TAMAMLANDI, tamamlanmaTarihi: new Date() } });
        }
    }
}
