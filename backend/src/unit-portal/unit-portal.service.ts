import { etkinYetkili } from '../auth/permission.util';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Evidence, Finding, Prisma } from '@prisma/client';
import { biriminBulgulari, biriminDenetimleri, biriminTalepleri, birimeGorunenDurum } from '../audit/audit-access.util';
import { EKIBIYLE, ekipGorunumu } from '../audit/denetim-ekibi';
import { AlertService, RISK_KANITI } from '../alert-system/alert.service';
import { UYARI, UYARI_BITTI } from '../alert-system/uyari-akisi';
import { AuditLogService } from '../common/logs/audit-log.service';
import { gostergeDegeri } from '../risk-engine/limitler';
import { AKSIYON, AKSIYON_BITTI, gelecekTermin } from '../common/aksiyon';
import { KanitService } from '../common/kanit/kanit.service';
import { aksiyonPlaniYaz } from '../audit/finding-action';
import { BULGU } from '../audit/finding-workflow';
import { gunFarki, subeMi, terminKontrolu } from '../audit/bulgu-suresi';
import { FindingService } from '../audit/finding.service';
import { birimeAcikMi } from '../audit/finding-visibility';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { EKSIKLIK, EKSIKLIK_BITTI } from '../control/eksiklik-akisi';
import { AKSIYON_KANITI, eksiklikNoktalari, EksiklikService } from '../control/eksiklik.service';
import { AksiyonDto, KanitDto, SureUzatmaDto, TamamlaDto, YanitDto } from './dto/unit-portal.dto';
import { Asama, Kaynak, KAYNAK_YETKISI, PortalDenetimi, PortalDetayi, PortalKaydi } from './unit-portal.types';
import { bulguGorusu, GORUS, GORUS_ADI, Nokta, NOKTA_ADI, noktalariOku, OLCUM_GORUSU, yanitMetni } from '../common/birim-gorusu';
import { birimiYanitlayan } from '../common/birim-yanit';
import { tarihYaz } from '../common/tarih';
import { RISK_KABULU } from '../risk-kabulu/risk-kabulu-akisi';
import type { KabulKaydi } from '../risk-kabulu/risk-kabulu.service';
import { RiskKabuluService } from '../risk-kabulu/risk-kabulu.service';
import type { RiskKabuluTalebiDto } from '../risk-kabulu/risk-kabulu.dto';

const GUN_MS = 86400000;
const RISK_SEVIYESI: Record<string, string> = { RED: 'Kritik', YELLOW: 'Orta', GREEN: 'Düşük' };

type RiskUyarisi = Prisma.UyariGetPayload<{ include: { kpi: true; aksiyonlar: true } }>;
type Eksiklik = Prisma.ControlDeficiencyGetPayload<{ include: { control: { select: { code: true; title: true } }; aksiyonlar: true } }>;
/** Birim ekranını kullanan kişi ve adına yanıt verebileceği birimler */
export interface PortalKisisi { id: string; ad: string; birimler: string[]; kaynaklar: Kaynak[] }

const bulguNoktalari = (x: Finding): Nokta[] => ['TESPIT', 'RISK', ...(x.criteria ? ['DAYANAK' as const] : []), ...(x.rootCause ? ['KOK_NEDEN' as const] : []), ...(x.recommendation ? ['ONERI' as const] : [])];
const noktaListesi = (noktalar: Nokta[]) => noktalar.map(kod => ({ kod, ad: NOKTA_ADI[kod] }));

export function bulguAsamasi(b: Pick<Finding, 'status'>): Asama {
    switch (b.status) {
        case BULGU.TEBLIG_EDILDI:
        case BULGU.REVIZYON:
            return 'YANIT_BEKLIYOR';
        case BULGU.BIRIM_YANITLADI:
        case BULGU.DOGRULAMADA:
            return 'INCELEMEDE';
        case BULGU.TAKIPTE:
        case BULGU.TARIHI_GECMIS:
            return 'AKSIYONDA';
        default:
            return 'KAPANDI';
    }
}

function eksiklikAsamasi(x: Eksiklik): Asama {
    if (EKSIKLIK_BITTI.includes(x.status)) return 'KAPANDI';
    if (x.status === EKSIKLIK.BIRIMDE) return 'YANIT_BEKLIYOR';
    if (x.status !== EKSIKLIK.AKSIYONDA) return 'INCELEMEDE';
    // Üst yönetim aksiyon kararı verdiyse planı birim girer; birimin yapacağı iş kalmadıysa sıra İç Kontroldedir.
    return x.aksiyonlar.length && x.aksiyonlar.every(a => a.durum !== AKSIYON.ACIK) ? 'INCELEMEDE' : 'AKSIYONDA';
}

function uyariAsamasi(x: RiskUyarisi): Asama {
    if (UYARI_BITTI.includes(x.durum)) return 'KAPANDI';
    if (x.durum === UYARI.YANITLANDI) return 'INCELEMEDE';
    if (x.durum !== UYARI.AKSIYONDA) return 'YANIT_BEKLIYOR';
    // Birimin yapacağı iş kalmadıysa sıra Risk Yönetimindedir.
    return x.aksiyonlar.every(a => a.durum !== AKSIYON.ACIK) ? 'INCELEMEDE' : 'AKSIYONDA';
}

function gecikmis(sonTarih: Date | null, asama: Asama): boolean {
    // Termin günü dolmadan gecikme sayılmaz.
    return asama !== 'KAPANDI' && asama !== 'INCELEMEDE' && sonTarih !== null && Date.now() >= sonTarih.getTime() + GUN_MS;
}

@Injectable()
export class UnitPortalService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly findingService: FindingService,
        private readonly eksiklikler: EksiklikService,
        private readonly alertService: AlertService,
        private readonly auditLogService: AuditLogService,
        private readonly notificationService: NotificationService,
        private readonly kanitServisi: KanitService,
        private readonly kabuller: RiskKabuluService,
    ) { }

    /** Birime iletilmiş bütün kayıtlar; yanıt bekleyenler ve süresi yakın olanlar önce. */
    async list(b: PortalKisisi): Promise<PortalKaydi[]> {
        const birim = { in: b.birimler };
        const [bulgular, eksiklikler, uyarilar] = await Promise.all([
            this.prisma.finding.findMany({
                where: biriminBulgulari(b.birimler),
            }),
            this.prisma.controlDeficiency.findMany({
                where: { responsibleUnit: birim, status: { not: EKSIKLIK.TASLAK } }, include: { control: { select: { code: true, title: true } }, aksiyonlar: true },
            }),
            this.prisma.uyari.findMany({ where: { birimId: birim, durum: { not: UYARI.ARSIV } }, include: { kpi: true, aksiyonlar: true } }),
        ]);
        const [bulguTalepleri, eksiklikTalepleri] = await Promise.all([this.kabuller.surenTalep('TEFTIS', bulgular.map(x => x.id)), this.kabuller.surenTalep('KONTROL', eksiklikler.map(x => x.id))]);
        const talep = new Map([...bulguTalepleri, ...eksiklikTalepleri].map(t => [t.kayitId, t]));
        const oncelik: Record<Asama, number> = { YANIT_BEKLIYOR: 0, AKSIYONDA: 1, INCELEMEDE: 2, KAPANDI: 3 };
        return [
            ...bulgular.map(x => this.bulguKaydi(x)),
            ...eksiklikler.map(x => this.eksiklikKaydi(x)),
            ...uyarilar.map(x => this.uyariKaydi(x)),
        ].filter(k => b.kaynaklar.includes(k.kaynak)).map(k => this.taleple(k, talep.get(k.id))).sort((x, y) => Number(y.gecikti) - Number(x.gecikti) || oncelik[x.asama] - oncelik[y.asama]
            || (x.sonTarih?.getTime() ?? Infinity) - (y.sonTarih?.getTime() ?? Infinity));
    }

    /** Birimde yapılan ve birimin haberdar edildiği denetimler, birime tebliğ edilmiş bulgularıyla */
    async denetimler(b: PortalKisisi): Promise<PortalDenetimi[]> {
        const denetimler = await this.prisma.audit.findMany({
            where: biriminDenetimleri(b.birimler), orderBy: { created_at: 'desc' },
            include: { ...EKIBIYLE, findings: { where: biriminBulgulari(b.birimler), orderBy: { created_at: 'asc' } }, belgeTalepleri: { where: biriminTalepleri(b.birimler), select: { birim: true } } },
        });
        const talep = new Map((await this.kabuller.surenTalep('TEFTIS', denetimler.flatMap(d => d.findings.map(f => f.id)))).map(t => [t.kayitId, t]));
        return denetimler.map(d => {
            const { team, supervisor } = ekipGorunumu(d), ilgili = [d.department, ...d.findings.map(f => f.department), ...d.belgeTalepleri.map(t => t.birim)];
            return {
                id: d.id, no: d.auditCode, ad: d.title, birimler: b.birimler.filter(x => ilgili.includes(x)), kapsam: d.scope, donem: d.period, durum: birimeGorunenDurum(d.status),
                baslangic: d.actualStartDate ?? d.plannedStartDate ?? d.startDate, bitis: d.actualEndDate ?? d.plannedEndDate ?? d.endDate,
                ekip: team.map(k => ({ ad: k.name, unvan: k.title || null, gorev: k.role })), gozetim: supervisor, bulgular: d.findings.map(f => this.taleple(this.bulguKaydi(f), talep.get(f.id))),
            };
        });
    }

    async denetim(id: string, b: PortalKisisi): Promise<PortalDenetimi> {
        const d = (await this.denetimler(b)).find(x => x.id === id);
        if (!d) throw new NotFoundException('Denetim bulunamadı.');
        return d;
    }

    async detail(kaynak: Kaynak, id: string, b: PortalKisisi): Promise<PortalDetayi> {
        if (!b.kaynaklar.includes(kaynak)) throw new ForbiddenException('Bu kayda erişim yetkiniz yok.');
        if (kaynak === 'RISK') return this.uyariDetayi(await this.uyari(id, b));
        const detay = kaynak === 'TEFTIS' ? await this.bulguDetayi(await this.bulgu(id, b)) : await this.eksiklikDetayi(await this.eksiklik(id, b));
        const [talep] = await this.kabuller.surenTalep(kaynak, [id]);
        // Talep sonuçlanana kadar sıra birimde değildir.
        if (talep) return { ...this.taleple(detay, talep), islemler: { yanitla: false, aksiyonEkle: false, kanitYukle: false, tamamla: false, sureUzat: false, riskKabulu: false } };
        const { sonuc: kabulSonucu, sonaErdi, istendi } = await this.kabuller.kaydinSonuclari(kaynak, id, detay.tebligTarihi);
        const sonra = (t?: Date | null) => !!t && !(detay.yanit?.tarih && t < detay.yanit.tarih);
        // Riskin kabulünü isteyen birim tespiti kabul etmiştir. Talep reddedilince itiraza dönülmez.
        const itirazEngeli = detay.itirazEngeli ?? (istendi ? 'Risk kabulü istediğiniz için tespite itiraz edemezsiniz.' : null);
        return { ...detay, itirazEngeli, kabulSonucu: kabulSonucu && { ...kabulSonucu, yeni: sonra(kabulSonucu.sonucTarihi) }, kabulSonaErdi: !!detay.iadeGerekcesi && sonra(sonaErdi?.sonucTarihi), islemler: { ...detay.islemler, riskKabulu: !kabulSonucu && (detay.asama === 'YANIT_BEKLIYOR' || detay.asama === 'AKSIYONDA') } };
    }

    /** Risk kabulü istenen kayıt, talep sonuçlanana kadar incelemede görünür. İade edilen talep yeniden birimi bekler. */
    private taleple<T extends PortalKaydi>(k: T, talep?: { id: string; durum: string }): T {
        return talep ? { ...k, asama: talep.durum === RISK_KABULU.IADEDE ? 'YANIT_BEKLIYOR' as const : 'INCELEMEDE' as const, gecikti: false, riskKabulu: { id: talep.id, durum: talep.durum } } : k;
    }

    /** Risk kabulü, yanıt bekleyen ya da aksiyonu süren kayıt için istenir. */
    private async kabulKaydi(kaynak: Kaynak, id: string, b: PortalKisisi): Promise<KabulKaydi> {
        const k = await this.detail(kaynak, id, b);
        if (kaynak === 'RISK' || (!k.islemler.riskKabulu && !k.riskKabulu && !k.kabulSonucu)) throw new ConflictException('Bu kayıt için şu anda risk kabulü istenemez.');
        return { kaynak, id, no: k.kod, konu: k.baslik, seviye: k.seviye, birim: k.birim, tebligTarihi: k.tebligTarihi };
    }

    async kabulHazirligi(kaynak: Kaynak, id: string, b: PortalKisisi) { return this.kabuller.hazirlik(await this.kabulKaydi(kaynak, id, b)); }

    async kabulIste(kaynak: Kaynak, id: string, dto: RiskKabuluTalebiDto, b: PortalKisisi, user: any) {
        const kayit = await this.kabulKaydi(kaynak, id, b);
        const talepId = await this.kabuller.iste(kayit, dto, user);
        const detay = await this.detail(kaynak, id, b);
        await this.sorumluyaBildir(detay, b, 'Biriminiz adına risk kabulü istendi', `İsteyen: ${b.ad}.`);
        return { id: talepId };
    }

    async respond(kaynak: Kaynak, id: string, dto: YanitDto, b: PortalKisisi): Promise<PortalDetayi> {
        const detay = await this.detail(kaynak, id, b);
        if (!detay.islemler.yanitla) throw new ConflictException('Bu kayıt şu anda yanıt beklemiyor. Sayfayı yenileyin.');

        if (dto.gorus === GORUS.KATILMIYOR && detay.itirazEngeli) throw new BadRequestException(`${detay.itirazEngeli} Aksiyon planınızı girin.`);
        if (kaynak !== 'TEFTIS' && kaynak !== 'KONTROL' && dto.gorus === GORUS.KISMEN) throw new BadRequestException('Ölçülen değerin doğru olup olmadığını seçin.');
        if (kaynak === 'TEFTIS') {
            await this.bulguyuYanitla(await this.bulgu(id, b), dto, b);
        } else if (kaynak === 'KONTROL') {
            await this.eksiklikler.birimYaniti(id, { ...dto, aksiyonlar: dto.gorus === 'KATILMIYOR' ? [] : dto.aksiyonlar ?? [] }, detay.birim, b.id);
        } else {
            const { metin } = yanitMetni(dto.gorus, dto.aciklama, undefined, []);
            if (!metin) throw new BadRequestException('Limit aşımının nedenini yazın.');
            await this.alertService.birimYaniti(id, { gorus: dto.gorus, aciklama: metin }, detay.birim, b.id);
        }
        await this.sorumluyaBildir(detay, b, 'Biriminiz adına yanıt verildi', `${b.ad}: ${(kaynak === 'RISK' ? OLCUM_GORUSU : GORUS_ADI)[dto.gorus]}.`);
        return this.detail(kaynak, id, b);
    }

    async addAction(kaynak: Kaynak, id: string, dto: AksiyonDto, b: PortalKisisi): Promise<PortalDetayi> {
        const detay = await this.detail(kaynak, id, b);
        if (!detay.islemler.aksiyonEkle) throw new ConflictException('Bu kayda şu anda aksiyon girilemez.');
        if (kaynak === 'TEFTIS') {
            const bulgu = await this.bulgu(id, b);
            const terminTarihi = await this.terminiDenetle(bulgu, dto.termin);
            if (bulgu.dueDate) this.bulguTerminiAsilmaz(bulgu.dueDate, terminTarihi);
            await this.prisma.findingAction.create({
                data: { findingId: id, aksiyonTanimi: dto.tanim, terminTarihi, sorumlu: dto.sorumlu || null, olusturanId: b.id },
            });
            await this.logla(b, 'Birim aksiyon ekledi', `"${dto.tanim}" aksiyonu eklendi.`, id);
            await this.denetcilereBildir(bulgu, 'Bulguya aksiyon eklendi', `${bulgu.department}, ${bulgu.code ?? bulgu.title} için yeni aksiyon bildirdi.`);
            return this.detail(kaynak, id, b);
        }
        if (kaynak === 'KONTROL') {
            await this.eksiklikler.birimAksiyonu(id, dto, detay.birim, b.id);
        } else {
            await this.alertService.birimAksiyonu(id, dto, detay.birim, b.id);
        }
        return this.detail(kaynak, id, b);
    }

    async addEvidence(kaynak: Kaynak, id: string, dosya: Express.Multer.File, dto: KanitDto, b: PortalKisisi): Promise<PortalDetayi> {
        const detay = await this.detail(kaynak, id, b);
        if (!detay.islemler.kanitYukle) throw new ConflictException('Bu kayda şu anda belge eklenemez.');
        // Teftişte takipteki aksiyonun belgesi aksiyona, öteki aşamalarda bulguya bağlanır.
        const secilebilir = kaynak !== 'TEFTIS' || detay.asama === 'AKSIYONDA' ? detay.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum ?? '')) : [];
        if ((kaynak !== 'TEFTIS' || secilebilir.length > 0) && !secilebilir.some(a => a.id === dto.aksiyonId)) {
            throw new BadRequestException('Belgenin ait olduğu aksiyonu seçin.');
        }
        const bilgi = { aciklama: dto.aciklama, kanitTuru: 'Belge', eldeEdilmeYontemi: 'Birim tarafından iletildi', kaynagi: detay.birim, birimden: true };
        if (kaynak === 'RISK') {
            await this.alertService.kanitEkle(dto.aksiyonId as string, dosya, bilgi, b);
        } else if (kaynak === 'TEFTIS') {
            const aksiyonId = secilebilir.length > 0 ? (dto.aksiyonId as string) : null;
            const kanit = await this.kanitServisi.ekle(aksiyonId ? 'AKSIYON' : 'BULGU', aksiyonId ?? id, dosya, bilgi, b);
            if (aksiyonId) await this.prisma.findingAction.update({ where: { id: aksiyonId }, data: { durum: AKSIYON.KANIT_INCELEMEDE } });
            await this.logla(b, 'Birim belge ekledi', `"${kanit.ad}" belgesi eklendi.`, id);
        } else {
            await this.eksiklikler.kanitEkle(dto.aksiyonId as string, dosya, bilgi, b, detay.birim);
        }
        return this.detail(kaynak, id, b);
    }

    /** İndirilecek belgenin sunucudaki yolu; belge birimin kendi kaydına ait değilse bulunamaz. */
    async evidenceFile(kaynak: Kaynak, id: string, kanitId: string, b: PortalKisisi): Promise<{ yol: string; ad: string }> {
        const detay = await this.detail(kaynak, id, b);
        const kanit = detay.kanitlar.find(k => k.id === kanitId && k.indirilebilir);
        if (!kanit) throw new NotFoundException('Belge bulunamadı.');
        return this.kanitServisi.dosyaYolu(await this.prisma.evidence.findUniqueOrThrow({ where: { id: kanitId } }));
    }

    async complete(id: string, dto: TamamlaDto, b: PortalKisisi): Promise<PortalDetayi> {
        const bulgu = await this.bulgu(id, b);
        const detay = await this.bulguDetayi(bulgu);
        if (!detay.islemler.tamamla) throw new ConflictException('Bu bulgu şu anda doğrulamaya gönderilemez.');
        if (!detay.kanitlar.some(k => k.durum !== 'RED')) {
            throw new BadRequestException('Aksiyonun tamamlandığını gösteren en az bir belge ekleyin.');
        }
        const belgesiz = detay.aksiyonlar.filter(a => a.durum === AKSIYON.ACIK);
        if (belgesiz.length > 0) throw new BadRequestException(`Belgesi eklenmemiş aksiyon var: ${belgesiz.map(a => a.tanim).join(', ')}`);
        await this.durumDegistir(bulgu, { status: BULGU.DOGRULAMADA });
        await this.yazisma(id, dto.aciklama, detay.birim, b);
        await this.logla(b, 'Birim doğrulamaya gönderdi', `${bulgu.code ?? bulgu.title}: ${dto.aciklama}`, id);
        await this.denetcilereBildir(bulgu, 'Bulgu doğrulama bekliyor', `${bulgu.department}, ${bulgu.code ?? bulgu.title} için aksiyonların tamamlandığını bildirdi.`);
        await this.sorumluyaBildir(detay, b, 'Biriminizin bulgusu doğrulamaya gönderildi', `Gönderen: ${b.ad}.`);
        return this.detail('TEFTIS', id, b);
    }

    async requestExtension(id: string, dto: SureUzatmaDto, dosya: Express.Multer.File | undefined, b: PortalKisisi): Promise<PortalDetayi> {
        const bulgu = await this.bulgu(id, b);
        const detay = await this.bulguDetayi(bulgu);
        if (!detay.islemler.sureUzat || !bulgu.dueDate) throw new ConflictException('Bu bulgu için şu anda süre uzatma istenemez.');
        const yeni = gelecekTermin(dto.yeniTarih);
        await this.findingService.createExtensionRequest(
            { findingId: id, requestedDeadline: yeni.toISOString(), reason: dto.gerekce, ustOnaylayan: dto.ustOnaylayan }, dosya, { id: b.id, displayName: b.ad }, true,
        );
        await this.denetcilereBildir(bulgu, 'Süre uzatma talebi', `${bulgu.department}, ${bulgu.code ?? bulgu.title} için süre uzatma istedi.`);
        await this.sorumluyaBildir(detay, b, 'Biriminiz adına süre uzatma istendi', `İsteyen: ${b.ad}. Yeni tarih: ${tarihYaz(yeni)}.`);
        return this.detail('TEFTIS', id, b);
    }

    async withdrawExtension(id: string, talepId: string, b: PortalKisisi) {
        const bulgu = await this.bulgu(id, b);
        await this.findingService.uzatmaTalebiniGeriCek(talepId, { id: b.id }, bulgu.id);
        await this.denetcilereBildir(bulgu, 'Süre uzatma talebi geri çekildi', `${bulgu.department}, ${bulgu.code ?? bulgu.title} için istediği süre uzatmayı geri çekti.`);
        return this.detail('TEFTIS', id, b);
    }

    // ---------------------------------------------------------------- Teftiş

    private async bulgu(id: string, b: PortalKisisi): Promise<Finding> {
        const bulgu = await this.prisma.finding.findUnique({ where: { id } });
        if (!bulgu || bulgu.isDeleted) throw new NotFoundException('Bulgu bulunamadı.');
        if (!bulgu.department || !b.birimler.includes(bulgu.department) || bulgu.isConfidential || !birimeAcikMi(bulgu)) {
            throw new ForbiddenException('Bu bulgu biriminize tebliğ edilmemiş.');
        }
        return bulgu;
    }

    private bulguKaydi(x: Finding): PortalKaydi {
        const asama = bulguAsamasi(x), sonTarih = asama === 'YANIT_BEKLIYOR' ? x.yanitSonTarihi ?? x.dueDate : x.dueDate;
        return {
            kaynak: 'TEFTIS', id: x.id, birim: x.department ?? '', kod: x.code, baslik: x.title, seviye: x.risk, asama,
            tebligTarihi: x.notificationDate, sonTarih, gecikti: gecikmis(sonTarih, asama),
        };
    }

    /** Reddedilen itiraz aynı tebliğ için yenilenemez; yenilenirse bulgu sürekli askıda kalır. */
    private async itirazReddedildi(x: Finding): Promise<boolean> {
        return !!x.notificationDate && (await this.prisma.findingObjection.count({ where: { findingId: x.id, durum: 'REDDEDILDI', itirazTarihi: { gte: x.notificationDate } } })) > 0;
    }

    private async bulguDetayi(x: Finding): Promise<PortalDetayi> {
        const [itirazBitti, denetim, aksiyonlar, kanitlar, uzatmalar, yazismalar] = await Promise.all([
            this.itirazReddedildi(x),
            this.prisma.audit.findUnique({ where: { id: x.auditId }, select: { title: true, auditCode: true } }),
            this.prisma.findingAction.findMany({ where: { findingId: x.id }, orderBy: { created_at: 'asc' } }),
            // Müfettişin topladığı kanıtlar iç belgedir; birim yalnızca kendi ilettiklerini görür.
            this.prisma.evidence.findMany({ where: { kaynakTuru: 'BULGU', kaynakId: x.id, birimden: true } }),
            this.prisma.extensionRequest.findMany({ where: { findingId: x.id }, orderBy: { createdAt: 'desc' } }),
            this.prisma.conciliationMessage.findMany({ where: { findingId: x.id }, orderBy: { created_at: 'asc' } }),
        ]);
        const aksiyonBelgeleri = await this.prisma.evidence.findMany({ where: { kaynakTuru: 'AKSIYON', kaynakId: { in: aksiyonlar.map(a => a.id) }, birimden: true } });
        const belgeler = [...kanitlar, ...aksiyonBelgeleri].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        const kayit = this.bulguKaydi(x);
        const { asama } = kayit;
        const acik = asama !== 'KAPANDI';
        const gorus = bulguGorusu(x);
        return {
            ...kayit,
            enGecTermin: x.terminBirimden && asama === 'YANIT_BEKLIYOR' ? null : x.dueDate,
            denetim: denetim ? [denetim.auditCode, denetim.title].filter(Boolean).join(' - ') : null,
            iadeGerekcesi: asama === 'YANIT_BEKLIYOR' ? x.yanitIadeGerekcesi : null,
            bolumler: this.bolumler([
                ['Tespit', x.description], ['Dayanak', x.criteria], ['Kök Neden', x.rootCause], ['Öneri', x.recommendation],
                ['Sonuç', acik ? null : x.closingRemarks],
            ]),
            yanit: gorus && x.responseDate ? { gorus: GORUS_ADI[gorus], gorusKodu: gorus, aciklama: x.departmentResponse ?? '', noktalar: noktalariOku(x.katilmadigiNoktalar), degerlendirme: x.yanitDegerlendirmesi, tarih: x.responseDate } : null,
            katilmamaNoktalari: noktaListesi(bulguNoktalari(x)),
            itirazEngeli: itirazBitti ? 'İtirazınız reddedildi, aynı tespite yeniden itiraz edemezsiniz.' : null,
            aksiyonlar: aksiyonlar.map(a => ({ id: a.id, tanim: a.aksiyonTanimi, termin: a.terminTarihi, sorumlu: a.sorumlu, durum: a.durum })),
            kanitlar: belgeler.map(k => this.belge(k, aksiyonlar)),
            sureUzatmalar: uzatmalar.map(u => ({ id: u.id, yeniTarih: u.requestedDeadline, gerekce: u.reason, durum: u.status, not: u.notes, ustOnaylayan: u.ustOnaylayan, tarih: u.createdAt, isteyenId: u.requestorId })),
            yazismalar: yazismalar.map(m => ({ id: m.id, gonderen: m.senderName, mesaj: m.message, tarih: m.created_at })),
            islemler: {
                yanitla: asama === 'YANIT_BEKLIYOR', aksiyonEkle: asama === 'AKSIYONDA', kanitYukle: acik, tamamla: asama === 'AKSIYONDA',
                // Termini müfettiş verdiyse birim yanıttan önce de süre isteyebilir.
                sureUzat: (asama === 'AKSIYONDA' || (asama === 'YANIT_BEKLIYOR' && !x.terminBirimden)) && x.dueDate !== null && !uzatmalar.some(u => u.status === 'Beklemede'),
            },
        };
    }

    private async bulguyuYanitla(bulgu: Finding, dto: YanitDto, b: PortalKisisi) {
        const katiliyor = dto.gorus !== 'KATILMIYOR';
        const aksiyonlar = katiliyor ? dto.aksiyonlar ?? [] : [];
        if (katiliyor && aksiyonlar.length === 0) throw new BadRequestException('En az bir aksiyon ve termin tarihi girin.');
        const sabitTermin = bulgu.terminBirimden ? null : bulgu.dueDate;
        for (const a of aksiyonlar) {
            const termin = await this.terminiDenetle(bulgu, a.termin);
            if (sabitTermin) this.bulguTerminiAsilmaz(sabitTermin, termin);
        }
        const terminler = aksiyonlar.map(a => new Date(a.termin).getTime());
        const planMetni = aksiyonlar.map((a, i) => `${i + 1}. ${a.tanim}`).join('\n') || null;
        const { metin, noktalar } = yanitMetni(dto.gorus, dto.aciklama, dto.noktalar, bulguNoktalari(bulgu));
        const gerekce = dto.gorus === 'KATILIYOR' ? null : metin;
        const mutabakat = {
            status: { KATILIYOR: 'Mutabık', KISMEN_KATILIYOR: 'Kısmen Mutabık', KATILMIYOR: 'Red' }[dto.gorus],
            response: metin, responseDate: new Date().toISOString(), isAgreed: katiliyor, disagreementReason: gerekce, actionPlan: planMetni,
        };

        await this.prisma.$transaction(async tx => {
            const { count } = await tx.finding.updateMany({
                where: { id: bulgu.id, status: bulgu.status },
                data: {
                    status: BULGU.BIRIM_YANITLADI, departmentResponse: metin, yanitlayanId: b.id, katilmadigiNoktalar: noktalar, yanitDegerlendirmesi: null, isAgreed: katiliyor, disagreementReason: gerekce,
                    actionPlan: planMetni, responseDate: new Date(), lastEditedAt: new Date(), yanitIadeGerekcesi: null,
                    // Termini müfettiş vermediyse birimin son aksiyon tarihi bulgunun termini olur; yanıt yenilenirse termin de yenilenir.
                    ...(!sabitTermin && { dueDate: terminler.length ? new Date(Math.max(...terminler)) : null, terminBirimden: terminler.length > 0 }),
                },
            });
            if (count === 0) throw new ConflictException('Bulgu bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            await tx.auditConciliation.upsert({ where: { findingId: bulgu.id }, update: mutabakat, create: { findingId: bulgu.id, ...mutabakat } });
            await aksiyonPlaniYaz(tx, bulgu.id, aksiyonlar.map(a => ({ tanim: a.tanim, termin: new Date(a.termin), sorumlu: a.sorumlu })), b.id);
            if (dto.gorus === 'KATILMIYOR') {
                const bekleyen = await tx.findingObjection.findFirst({ where: { findingId: bulgu.id, durum: 'BEKLEMEDE' } });
                if (bekleyen) await tx.findingObjection.update({ where: { id: bekleyen.id }, data: { itirazGerekce: metin! } });
                else await tx.findingObjection.create({ data: { findingId: bulgu.id, itirazEdenId: b.id, itirazGerekce: metin! } });
            }
        });
        await this.logla(b, 'Birim yanıtladı', `${bulgu.code ?? bulgu.title}: ${GORUS_ADI[dto.gorus]}.`, bulgu.id);
        await this.denetcilereBildir(bulgu, 'Bulguya birim yanıtı', `${bulgu.department}, ${bulgu.code ?? bulgu.title} için yanıt verdi: ${GORUS_ADI[dto.gorus]}.`);
    }

    private async durumDegistir(bulgu: Finding, data: Prisma.FindingUpdateManyMutationInput) {
        const { count } = await this.prisma.finding.updateMany({ where: { id: bulgu.id, status: bulgu.status }, data: { ...data, lastEditedAt: new Date() } });
        if (count === 0) throw new ConflictException('Bulgu bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
    }

    private yazisma(findingId: string, message: string, birim: string, b: PortalKisisi) {
        return this.prisma.conciliationMessage.create({
            data: { findingId, senderId: b.id, senderName: `${b.ad} (${birim})`, senderRole: 'Department', message, status: 'Submitted' },
        });
    }

    private async denetcilereBildir(bulgu: Finding, title: string, description: string) {
        const denetim = await this.prisma.audit.findUnique({ where: { id: bulgu.auditId }, select: { creatorId: true, supervisorId: true } });
        const adaylar = [bulgu.assignedUserId, bulgu.submittedById, bulgu.supervisorId, denetim?.creatorId, denetim?.supervisorId].filter((x): x is string => Boolean(x));
        const alicilar = await this.prisma.user.findMany({ where: { AND: [{ id: { in: adaylar } }, etkinYetkili('AUDIT:VIEW')] }, select: { id: true } });
        await Promise.all(alicilar.map(a => this.notificationService.create({
            userId: a.id, title, description, type: 'info', category: 'Bulgu', module: 'audit', link: `/audit/findings/${bulgu.id}`,
        })));
    }

    // ---------------------------------------------------------------- İç Kontrol

    private async eksiklik(id: string, b: PortalKisisi): Promise<Eksiklik> {
        const x = await this.prisma.controlDeficiency.findUnique({ where: { id }, include: { control: { select: { code: true, title: true } }, aksiyonlar: { orderBy: { created_at: 'asc' } } } });
        if (!x || !b.birimler.includes(x.responsibleUnit) || x.status === EKSIKLIK.TASLAK) throw new NotFoundException('Kontrol eksikliği bulunamadı.');
        return x;
    }

    private eksiklikKaydi(x: Eksiklik): PortalKaydi {
        const asama = eksiklikAsamasi(x);
        const terminler = x.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum)).map(a => a.terminTarihi.getTime());
        const sonTarih = asama === 'YANIT_BEKLIYOR' ? x.replyDeadline : terminler.length ? new Date(Math.min(...terminler)) : null;
        return { kaynak: 'KONTROL', id: x.id, birim: x.responsibleUnit, kod: x.code, baslik: x.title, seviye: x.severity, asama, tebligTarihi: x.sentToUnitAt, sonTarih, gecikti: gecikmis(sonTarih, asama) };
    }

    private async eksiklikDetayi(x: Eksiklik): Promise<PortalDetayi> {
        const kayit = this.eksiklikKaydi(x);
        const kanitlar = await this.kanitServisi.kaynaginKanitlari(AKSIYON_KANITI, x.aksiyonlar.map(a => a.id));
        const gorus = x.unitResponse, suruyor = x.status === EKSIKLIK.AKSIYONDA;
        return {
            ...kayit,
            enGecTermin: null,
            denetim: null,
            iadeGerekcesi: x.status === EKSIKLIK.BIRIMDE ? x.returnReason : null,
            bolumler: this.bolumler([
                ['Eksiklik', x.description], ['Kontrol', `${x.control.code} ${x.control.title}`],
                ['Kök Neden', x.rootCause], ['Öneri', x.recommendation], [`Üst Yönetim Kararı${x.kararMakami ? ` (${x.kararMakami})` : ''}`, x.kararGerekcesi], ['Sonuç', x.closingRemarks],
            ]),
            yanit: gorus && x.unitRespondedAt ? { gorus: GORUS_ADI[gorus] ?? gorus, gorusKodu: gorus, aciklama: x.unitResponseReason ?? '', noktalar: noktalariOku(x.katilmadigiNoktalar), degerlendirme: x.yanitDegerlendirmesi, tarih: x.unitRespondedAt } : null,
            katilmamaNoktalari: noktaListesi(eksiklikNoktalari(x)),
            aksiyonlar: x.aksiyonlar.map(a => ({ id: a.id, tanim: a.aksiyonTanimi, termin: a.terminTarihi, sorumlu: a.sorumlu, durum: a.durum })),
            kanitlar: kanitlar.map(k => this.belge(k, x.aksiyonlar)),
            sureUzatmalar: [],
            yazismalar: [],
            islemler: {
                yanitla: kayit.asama === 'YANIT_BEKLIYOR', aksiyonEkle: suruyor, kanitYukle: suruyor && x.aksiyonlar.some(a => !AKSIYON_BITTI.includes(a.durum)), tamamla: false, sureUzat: false,
            },
        };
    }

    // ---------------------------------------------------------------- Risk

    private async uyari(id: string, b: PortalKisisi): Promise<RiskUyarisi> {
        const x = await this.prisma.uyari.findUnique({ where: { uyari_id: id }, include: { kpi: true, aksiyonlar: { orderBy: { created_at: 'asc' } } } });
        if (!x || x.durum === UYARI.ARSIV) throw new NotFoundException('Risk uyarısı bulunamadı.');
        if (!x.birimId || !b.birimler.includes(x.birimId)) throw new ForbiddenException('Bu risk uyarısı biriminize atanmamış.');
        return x;
    }

    private uyariKaydi(x: RiskUyarisi): PortalKaydi {
        const asama = uyariAsamasi(x);
        const terminler = x.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum)).map(a => a.terminTarihi.getTime());
        const sonTarih = terminler.length ? new Date(Math.min(...terminler)) : null;
        return {
            kaynak: 'RISK', id: x.uyari_id, birim: x.birimId ?? '', kod: null, baslik: `${x.kpi.aciklama} limit aşımı`,
            seviye: RISK_SEVIYESI[x.risk_seviyesi] ?? x.risk_seviyesi, asama, tebligTarihi: x.atanmaTarihi ?? x.tarih, sonTarih, gecikti: gecikmis(sonTarih, asama),
        };
    }

    private async uyariDetayi(x: RiskUyarisi): Promise<PortalDetayi> {
        const kayit = this.uyariKaydi(x);
        const kanitlar = await this.kanitServisi.kaynaginKanitlari(RISK_KANITI, x.aksiyonlar.map(a => a.id));
        const surecAcik = x.durum === UYARI.YANITLANDI || x.durum === UYARI.AKSIYONDA;
        const deger = (d: Prisma.Decimal) => gostergeDegeri(Number(d), x.kpi.birim);
        return {
            ...kayit,
            enGecTermin: null,
            denetim: null,
            iadeGerekcesi: x.durum === UYARI.ATANDI ? x.iadeGerekcesi : null,
            bolumler: this.bolumler([
                ['Uyarı', x.mesaj],
                ['Son Ölçüm', `${deger(x.gerceklesen_deger)} (limit ${deger(x.esik_deger)}), ${tarihYaz(x.sonOlcumTarihi)}`], ['Kapatma Gerekçesi', x.kapanisGerekcesi],
            ]),
            yanit: x.birimYaniti ? { gorus: OLCUM_GORUSU[x.birimYaniti] ?? x.birimYaniti, gorusKodu: x.birimYaniti, aciklama: x.yanitGerekcesi ?? '', noktalar: [], degerlendirme: null, tarih: x.yanitTarihi } : null,
            katilmamaNoktalari: [],
            aksiyonlar: x.aksiyonlar.map(a => ({ id: a.id, tanim: a.aksiyonTanimi, termin: a.terminTarihi, sorumlu: a.sorumlu, durum: a.durum })),
            kanitlar: kanitlar.map(k => this.belge(k, x.aksiyonlar)),
            sureUzatmalar: [],
            yazismalar: [],
            islemler: {
                yanitla: kayit.asama === 'YANIT_BEKLIYOR', aksiyonEkle: surecAcik, kanitYukle: surecAcik && x.aksiyonlar.some(a => !AKSIYON_BITTI.includes(a.durum)),
                tamamla: false, sureUzat: false,
            },
        };
    }

    // ---------------------------------------------------------------- Ortak

    private belge(k: Evidence, aksiyonlar: { id: string; aksiyonTanimi: string }[]): PortalDetayi['kanitlar'][number] {
        return {
            id: k.id, ad: k.ad, aciklama: k.aciklama, tarih: k.createdAt, durum: k.gecersizMi ? 'RED' : k.dogrulandiMi ? 'KABUL' : 'BEKLIYOR',
            redGerekcesi: k.gecersizlikGerekcesi, indirilebilir: Boolean(k.dosyaId), aksiyon: aksiyonlar.find(a => a.id === k.kaynakId)?.aksiyonTanimi ?? null,
        };
    }

    private bolumler(liste: [string, string | null][]) {
        return liste.filter((x): x is [string, string] => Boolean(x[1]?.trim())).map(([baslik, metin]) => ({ baslik, metin }));
    }

    private async terminiDenetle(bulgu: Finding, termin: string): Promise<Date> {
        const dueDate = gelecekTermin(termin);
        const denetim = await this.prisma.audit.findUnique({ where: { id: bulgu.auditId }, select: { type: true } });
        terminKontrolu({ termin: dueDate, baslangic: bulgu.notificationDate, risk: bulgu.risk, cozum: bulgu.solutionCategory, sube: await subeMi(this.prisma, denetim?.type, bulgu.department) });
        return dueDate;
    }

    private bulguTerminiAsilmaz(bulguTermini: Date, aksiyonTermini: Date) {
        if (gunFarki(bulguTermini, aksiyonTermini) > 0) {
            throw new BadRequestException(`Aksiyonun termini bulgunun termininden (${tarihYaz(bulguTermini)}) sonra olamaz. Daha geç bir tarih için önce süre uzatma isteyin.`);
        }
    }

    /** Birim adına başkası işlem yaptıysa birim sorumlusu öğrenir. */
    private async sorumluyaBildir(k: PortalKaydi, b: PortalKisisi, title: string, ayrinti: string) {
        const sorumlu = await this.prisma.user.findFirst({ where: { AND: [birimiYanitlayan(KAYNAK_YETKISI[k.kaynak], k.birim), { id: { not: b.id }, sorumluBirimler: { some: { name: k.birim } } }] }, select: { id: true } });
        if (!sorumlu) return;
        await this.notificationService.create({
            userId: sorumlu.id, title, description: `${[k.kod, k.baslik].filter(Boolean).join(' ')}. ${ayrinti}`, type: 'info', category: 'Birim Yanıtı', module: 'portal', link: `/portal/${k.kaynak}/${k.id}`,
        });
    }

    private logla(b: PortalKisisi, action: string, details: string, targetId: string) {
        return this.auditLogService.createLog({ user: b.ad, action, details, targetType: 'Finding', targetId });
    }
}
