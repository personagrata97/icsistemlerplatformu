import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ControlDeficiency, Finding, Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { AlertService } from '../alert-system/alert.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { AuditRiskService } from '../audit/audit-risk.service';
import { AKSIYON, AKSIYON_BITTI, aksiyonPlaniYaz } from '../audit/finding-action';
import { BULGU } from '../audit/finding-workflow';
import { validateFindingDueDate } from '../audit/finding-policy.validator';
import { FindingService } from '../audit/finding.service';
import { birimeAcikKosulu, birimeAcikMi } from '../audit/finding-visibility';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ControlService } from '../control/control.service';
import { AksiyonDto, KanitDto, SureUzatmaDto, TamamlaDto, YanitDto } from './dto/unit-portal.dto';
import { Asama, Kaynak, PortalDetayi, PortalKaydi } from './unit-portal.types';

const GUN_MS = 86400000;
const KANIT_KLASORU: Record<Kaynak, string> = { TEFTIS: 'evidence', KONTROL: 'control-evidence', RISK: 'risk-evidence' };
const GORUS_ETIKETI = { KATILIYOR: 'Katılıyor', KISMEN_KATILIYOR: 'Kısmen katılıyor', KATILMIYOR: 'Katılmıyor' } as const;
const RISK_SEVIYESI: Record<string, string> = { RED: 'Kritik', YELLOW: 'Orta', GREEN: 'Düşük' };

type RiskUyarisi = Prisma.UyariGetPayload<{ include: { kpi: true } }>;
type Eksiklik = ControlDeficiency & { control: { department: string | null } };
interface Birim { id: string; ad: string; birim: string; kaynaklar: Kaynak[] }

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

function eksiklikAsamasi(durum: string): Asama {
    if (durum === 'Mutabakata Gönderildi') return 'YANIT_BEKLIYOR';
    if (durum === 'Uyuşmazlık') return 'INCELEMEDE';
    return ['Kapalı', 'Kapatıldı', 'İptal'].includes(durum) ? 'KAPANDI' : 'AKSIYONDA';
}

function uyariAsamasi(durum: string): Asama {
    if (durum === 'RESPONSE_SUBMITTED') return 'INCELEMEDE';
    if (durum === 'IN_ACTION') return 'AKSIYONDA';
    return durum === 'CLOSED' || durum === 'Kapalı' ? 'KAPANDI' : 'YANIT_BEKLIYOR';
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
        private readonly controlService: ControlService,
        private readonly alertService: AlertService,
        private readonly auditRiskService: AuditRiskService,
        private readonly auditLogService: AuditLogService,
        private readonly notificationService: NotificationService,
    ) { }

    /** Birime iletilmiş bütün kayıtlar; yanıt bekleyenler ve süresi yakın olanlar önce. */
    async list(b: Birim): Promise<PortalKaydi[]> {
        const [bulgular, eksiklikler, uyarilar] = await Promise.all([
            this.prisma.finding.findMany({
                where: { isDeleted: false, isConfidential: false, AND: [birimeAcikKosulu(), { OR: [{ department: b.birim }, { assignedUserId: b.id }] }] },
            }),
            this.prisma.controlDeficiency.findMany({
                where: {
                    isDeleted: false, status: { not: 'Taslak' }, sentToUnitAt: { not: null },
                    OR: [{ responsibleUnit: b.birim }, { responsibleUnit: null, control: { department: b.birim } }],
                },
                include: { control: { select: { department: true } } },
            }),
            this.prisma.uyari.findMany({ where: { birimId: b.birim }, include: { kpi: true } }),
        ]);
        const aksiyonlar = await this.prisma.riskAction.groupBy({
            by: ['alertId'], where: { alertId: { in: uyarilar.map(u => u.uyari_id) }, durum: { not: 'Tamamlandı' } }, _min: { terminTarihi: true },
        });
        const terminler = new Map(aksiyonlar.map(a => [a.alertId, a._min.terminTarihi]));
        const oncelik: Record<Asama, number> = { YANIT_BEKLIYOR: 0, AKSIYONDA: 1, INCELEMEDE: 2, KAPANDI: 3 };
        return [
            ...bulgular.map(x => this.bulguKaydi(x)),
            ...eksiklikler.map(x => this.eksiklikKaydi(x)),
            ...uyarilar.map(x => this.uyariKaydi(x, terminler.get(x.uyari_id) ?? null)),
        ].filter(k => b.kaynaklar.includes(k.kaynak)).sort((x, y) => Number(y.gecikti) - Number(x.gecikti) || oncelik[x.asama] - oncelik[y.asama]
            || (x.sonTarih?.getTime() ?? Infinity) - (y.sonTarih?.getTime() ?? Infinity));
    }

    async detail(kaynak: Kaynak, id: string, b: Birim): Promise<PortalDetayi> {
        if (!b.kaynaklar.includes(kaynak)) throw new ForbiddenException('Bu kayda erişim yetkiniz yok.');
        if (kaynak === 'TEFTIS') return this.bulguDetayi(await this.bulgu(id, b));
        if (kaynak === 'KONTROL') return this.eksiklikDetayi(await this.eksiklik(id, b));
        return this.uyariDetayi(await this.uyari(id, b));
    }

    async respond(kaynak: Kaynak, id: string, dto: YanitDto, b: Birim): Promise<PortalDetayi> {
        const detay = await this.detail(kaynak, id, b);
        if (!detay.islemler.yanitla) throw new ConflictException('Bu kayıt şu anda yanıt beklemiyor. Sayfayı yenileyin.');

        if (kaynak === 'TEFTIS') {
            await this.bulguyuYanitla(await this.bulgu(id, b), dto, b);
        } else if (kaynak === 'KONTROL') {
            await this.controlService.submitUnitResponse(id, dto.gorus, dto.aciklama, b.id, b.birim);
        } else {
            await this.alertService.submitUnitResponse(id, dto.gorus, dto.aciklama, b.id, b.birim);
            await this.notificationService.notifyByPermission('RISK:EDIT', {
                title: 'Risk Uyarısına Birim Yanıtı', description: `${b.birim}: ${detay.baslik}`, type: 'info', module: 'risk', link: '/risk/alerts',
            });
        }
        return this.detail(kaynak, id, b);
    }

    async addAction(kaynak: Kaynak, id: string, dto: AksiyonDto, b: Birim): Promise<PortalDetayi> {
        const detay = await this.detail(kaynak, id, b);
        if (!detay.islemler.aksiyonEkle) throw new ConflictException('Bu kayda şu anda aksiyon girilemez.');
        if (kaynak === 'TEFTIS') {
            const bulgu = await this.bulgu(id, b);
            const terminTarihi = this.terminiDenetle(bulgu, dto.termin);
            if (bulgu.dueDate && terminTarihi > bulgu.dueDate) {
                throw new BadRequestException(`Aksiyonun termini bulgunun termin tarihinden (${bulgu.dueDate.toLocaleDateString('tr-TR')}) sonra olamaz. Daha geç bir tarih için süre uzatma isteyin.`);
            }
            await this.prisma.findingAction.create({
                data: { findingId: id, aksiyonTanimi: dto.tanim, terminTarihi, sorumlu: dto.sorumlu || null, olusturanId: b.id },
            });
            await this.logla(b, 'Birim aksiyon ekledi', `"${dto.tanim}" aksiyonu eklendi.`, id);
            await this.denetcilereBildir(bulgu, 'Bulguya Aksiyon Eklendi', `${b.birim}, ${bulgu.code ?? bulgu.title} için yeni aksiyon bildirdi.`);
            return this.detail(kaynak, id, b);
        }
        const termin = this.gelecekTarih(dto.termin);
        if (kaynak === 'KONTROL') {
            const metin = dto.sorumlu ? `${dto.tanim}\nSorumlu: ${dto.sorumlu}` : dto.tanim;
            await this.controlService.submitUnitActionPlan(id, metin, termin.toISOString(), b.id, b.birim);
        } else {
            const metin = dto.sorumlu ? `${dto.tanim} (Sorumlu: ${dto.sorumlu})` : dto.tanim;
            await this.alertService.createAction(id, metin, undefined, b.birim, termin, b.id, b.birim);
        }
        return this.detail(kaynak, id, b);
    }

    async addEvidence(kaynak: Kaynak, id: string, dosya: Express.Multer.File, dto: KanitDto, b: Birim): Promise<PortalDetayi> {
        const detay = await this.detail(kaynak, id, b);
        if (!detay.islemler.kanitYukle) throw new ConflictException('Bu kayda şu anda belge eklenemez.');
        // Teftişte takipteki aksiyonun belgesi aksiyona, öteki aşamalarda bulguya bağlanır.
        const secilebilir = kaynak === 'RISK' ? detay.aksiyonlar
            : kaynak === 'TEFTIS' && detay.asama === 'AKSIYONDA' ? detay.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum ?? '')) : [];
        if ((kaynak === 'RISK' || secilebilir.length > 0) && !secilebilir.some(a => a.id === dto.aksiyonId)) {
            throw new BadRequestException('Belgenin ait olduğu aksiyonu seçin.');
        }
        const ad = path.basename(Buffer.from(dosya.originalname, 'latin1').toString('utf8')).replace(/[\\/:*?"<>|]/g, '_');
        const saklanan = `${id}_${Date.now()}_${ad}`;
        const klasor = path.join(process.cwd(), 'uploads', KANIT_KLASORU[kaynak]);
        await fs.promises.mkdir(klasor, { recursive: true });
        const yol = path.join(klasor, saklanan);
        await fs.promises.writeFile(yol, dosya.buffer);
        const aciklama = dto.aciklama || ad;
        try {
            if (kaynak === 'TEFTIS') {
                const aksiyonId = secilebilir.length > 0 ? (dto.aksiyonId as string) : null;
                await this.prisma.evidence.create({
                    data: {
                        kaynakTuru: aksiyonId ? 'AKSIYON' : 'BULGU', kaynakId: aksiyonId ?? id, dosyaId: saklanan, ad, aciklama, kanitTuru: 'Belge',
                        eldeEdilmeYontemi: 'Birim tarafından iletildi', kaynagi: b.birim, yukleyenId: b.id,
                    },
                });
                if (aksiyonId) await this.prisma.findingAction.update({ where: { id: aksiyonId }, data: { durum: AKSIYON.KANIT_INCELEMEDE } });
                await this.logla(b, 'Birim Belge Ekledi', `"${ad}" belgesi eklendi.`, id);
            } else if (kaynak === 'KONTROL') {
                await this.controlService.uploadEvidence(id, ad, aciklama, b.id, saklanan, b.birim);
            } else {
                await this.alertService.uploadActionEvidence(dto.aksiyonId as string, saklanan, aciklama, b.id, b.birim);
            }
        } catch (hata) {
            await fs.promises.unlink(yol).catch(() => undefined);
            throw hata;
        }
        return this.detail(kaynak, id, b);
    }

    /** İndirilecek belgenin sunucudaki yolu; belge birimin kendi kaydına ait değilse bulunamaz. */
    async evidenceFile(kaynak: Kaynak, id: string, kanitId: string, b: Birim): Promise<{ yol: string; ad: string }> {
        const detay = await this.detail(kaynak, id, b);
        const kanit = detay.kanitlar.find(k => k.id === kanitId && k.indirilebilir);
        if (!kanit) throw new NotFoundException('Belge bulunamadı.');
        const saklanan = kaynak === 'TEFTIS'
            ? (await this.prisma.evidence.findUnique({ where: { id: kanitId } }))?.dosyaId
            : kaynak === 'KONTROL'
                ? (await this.prisma.controlActionEvidence.findUnique({ where: { id: kanitId } }))?.filePath
                : (await this.prisma.riskActionEvidence.findUnique({ where: { id: kanitId } }))?.dosyaId;
        const yol = path.join(process.cwd(), 'uploads', KANIT_KLASORU[kaynak], path.basename(saklanan ?? ''));
        if (!saklanan || !fs.existsSync(yol)) throw new NotFoundException('Belge dosyası sunucuda bulunamadı.');
        return { yol, ad: kanit.ad };
    }

    async complete(id: string, dto: TamamlaDto, b: Birim): Promise<PortalDetayi> {
        const bulgu = await this.bulgu(id, b);
        const detay = await this.bulguDetayi(bulgu);
        if (!detay.islemler.tamamla) throw new ConflictException('Bu bulgu şu anda doğrulamaya gönderilemez.');
        if (!detay.kanitlar.some(k => k.durum !== 'RED')) {
            throw new BadRequestException('Aksiyonun tamamlandığını gösteren en az bir belge ekleyin.');
        }
        const belgesiz = detay.aksiyonlar.filter(a => a.durum === AKSIYON.ACIK);
        if (belgesiz.length > 0) throw new BadRequestException(`Belgesi eklenmemiş aksiyon var: ${belgesiz.map(a => a.tanim).join('; ')}`);
        await this.durumDegistir(bulgu, { status: BULGU.DOGRULAMADA });
        await this.yazisma(id, dto.aciklama, b);
        await this.logla(b, 'Birim Doğrulamaya Gönderdi', `${bulgu.code ?? bulgu.title}: ${dto.aciklama}`, id);
        await this.denetcilereBildir(bulgu, 'Bulgu Doğrulama Bekliyor', `${b.birim}, ${bulgu.code ?? bulgu.title} için aksiyonların tamamlandığını bildirdi.`);
        return this.detail('TEFTIS', id, b);
    }

    async requestExtension(id: string, dto: SureUzatmaDto, b: Birim): Promise<PortalDetayi> {
        const bulgu = await this.bulgu(id, b);
        const detay = await this.bulguDetayi(bulgu);
        if (!detay.islemler.sureUzat || !bulgu.dueDate) throw new ConflictException('Bu bulgu için şu anda süre uzatma istenemez.');
        const yeni = this.gelecekTarih(dto.yeniTarih);
        await this.findingService.createExtensionRequest(
            { findingId: id, requestedDeadline: yeni.toISOString(), reason: dto.gerekce, gmyOnayi: dto.gmyOnayi }, { id: b.id, displayName: b.ad },
        );
        await this.denetcilereBildir(bulgu, 'Süre Uzatma Talebi', `${b.birim}, ${bulgu.code ?? bulgu.title} için süre uzatma istedi.`);
        return this.detail('TEFTIS', id, b);
    }

    // ---------------------------------------------------------------- Teftiş

    private async bulgu(id: string, b: Birim): Promise<Finding> {
        const bulgu = await this.prisma.finding.findUnique({ where: { id } });
        if (!bulgu || bulgu.isDeleted) throw new NotFoundException('Bulgu bulunamadı.');
        if ((bulgu.department !== b.birim && bulgu.assignedUserId !== b.id) || bulgu.isConfidential || !birimeAcikMi(bulgu)) {
            throw new ForbiddenException('Bu bulgu biriminize tebliğ edilmemiş.');
        }
        return bulgu;
    }

    private bulguKaydi(x: Finding): PortalKaydi {
        const asama = bulguAsamasi(x);
        return {
            kaynak: 'TEFTIS', id: x.id, kod: x.code, baslik: x.title, seviye: x.risk, asama,
            tebligTarihi: x.notificationDate, sonTarih: x.dueDate, gecikti: gecikmis(x.dueDate, asama),
        };
    }

    private async bulguDetayi(x: Finding): Promise<PortalDetayi> {
        const [denetim, aksiyonlar, kanitlar, uzatmalar, yazismalar] = await Promise.all([
            this.prisma.audit.findUnique({ where: { id: x.auditId }, select: { title: true, auditCode: true } }),
            this.prisma.findingAction.findMany({ where: { findingId: x.id }, orderBy: { created_at: 'asc' } }),
            // Müfettişin topladığı kanıtlar iç belgedir; birim yalnızca kendi ilettiklerini görür.
            this.prisma.evidence.findMany({ where: { kaynakTuru: 'BULGU', kaynakId: x.id, yukleyen: { department: x.department } } }),
            this.prisma.extensionRequest.findMany({ where: { findingId: x.id }, orderBy: { createdAt: 'desc' } }),
            this.prisma.conciliationMessage.findMany({ where: { findingId: x.id }, orderBy: { created_at: 'asc' } }),
        ]);
        const aksiyonBelgeleri = await this.prisma.evidence.findMany({ where: { kaynakTuru: 'AKSIYON', kaynakId: { in: aksiyonlar.map(a => a.id) } } });
        const belgeler = [...kanitlar, ...aksiyonBelgeleri].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        const kayit = this.bulguKaydi(x);
        const { asama } = kayit;
        const acik = asama !== 'KAPANDI';
        const gorus = x.isAgreed === null ? null : !x.isAgreed ? 'KATILMIYOR' : x.disagreementReason ? 'KISMEN_KATILIYOR' : 'KATILIYOR';
        return {
            ...kayit,
            denetim: denetim ? [denetim.auditCode, denetim.title].filter(Boolean).join(' - ') : null,
            bolumler: this.bolumler([
                ['Tespit', x.description], ['Dayanak', x.criteria], ['Kök Neden', x.rootCause], ['Öneri', x.recommendation],
                ['Sonuç', acik ? null : x.closingRemarks],
            ]),
            yanit: gorus && x.responseDate ? { gorus: GORUS_ETIKETI[gorus], aciklama: x.departmentResponse ?? '', tarih: x.responseDate } : null,
            aksiyonlar: aksiyonlar.map(a => ({ id: a.id, tanim: a.aksiyonTanimi, termin: a.terminTarihi, sorumlu: a.sorumlu, durum: a.durum })),
            kanitlar: belgeler.map(k => ({
                id: k.id, ad: k.ad, aciklama: k.aciklama, tarih: k.createdAt, durum: k.gecersizMi ? 'RED' : k.dogrulandiMi ? 'KABUL' : 'BEKLIYOR',
                redGerekcesi: k.gecersizlikGerekcesi, indirilebilir: Boolean(k.dosyaId),
                aksiyon: aksiyonlar.find(a => a.id === k.kaynakId)?.aksiyonTanimi ?? null,
            })),
            sureUzatmalar: uzatmalar.map(u => ({ id: u.id, yeniTarih: u.requestedDeadline, gerekce: u.reason, durum: u.status, not: u.notes, tarih: u.createdAt })),
            yazismalar: yazismalar.map(m => ({ id: m.id, gonderen: m.senderName, mesaj: m.message, tarih: m.created_at })),
            islemler: {
                yanitla: asama === 'YANIT_BEKLIYOR', aksiyonEkle: asama === 'AKSIYONDA', kanitYukle: acik, tamamla: asama === 'AKSIYONDA',
                sureUzat: asama === 'AKSIYONDA' && x.dueDate !== null && !uzatmalar.some(u => u.status === 'Beklemede'),
            },
        };
    }

    private async bulguyuYanitla(bulgu: Finding, dto: YanitDto, b: Birim) {
        const katiliyor = dto.gorus !== 'KATILMIYOR';
        const aksiyonlar = katiliyor ? dto.aksiyonlar ?? [] : [];
        if (katiliyor && aksiyonlar.length === 0) throw new BadRequestException('En az bir aksiyon ve termin tarihi girin.');
        for (const a of aksiyonlar) this.terminiDenetle(bulgu, a.termin);
        const terminler = aksiyonlar.map(a => new Date(a.termin).getTime());
        const planMetni = aksiyonlar.map((a, i) => `${i + 1}. ${a.tanim}`).join('\n') || null;
        const gerekce = dto.gorus === 'KATILIYOR' ? null : dto.aciklama;
        const mutabakat = {
            status: { KATILIYOR: 'Mutabık', KISMEN_KATILIYOR: 'Kısmen Mutabık', KATILMIYOR: 'Red' }[dto.gorus],
            response: dto.aciklama, responseDate: new Date().toISOString(), isAgreed: katiliyor, disagreementReason: gerekce, actionPlan: planMetni,
            magicToken: null,
        };

        await this.prisma.$transaction(async tx => {
            const { count } = await tx.finding.updateMany({
                where: { id: bulgu.id, status: bulgu.status },
                data: {
                    status: BULGU.BIRIM_YANITLADI, departmentResponse: dto.aciklama, isAgreed: katiliyor, disagreementReason: gerekce,
                    actionPlan: planMetni, responseDate: new Date(), lastEditedAt: new Date(),
                    ...(!bulgu.dueDate && terminler.length > 0 && { dueDate: new Date(Math.max(...terminler)) }),
                },
            });
            if (count === 0) throw new ConflictException('Bulgu bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            await tx.auditConciliation.upsert({ where: { findingId: bulgu.id }, update: mutabakat, create: { findingId: bulgu.id, ...mutabakat } });
            await aksiyonPlaniYaz(tx, bulgu.id, aksiyonlar.map(a => ({ tanim: a.tanim, termin: new Date(a.termin), sorumlu: a.sorumlu })), b.id);
            if (dto.gorus === 'KATILMIYOR') {
                const bekleyen = await tx.findingObjection.findFirst({ where: { findingId: bulgu.id, durum: 'BEKLEMEDE' } });
                if (bekleyen) await tx.findingObjection.update({ where: { id: bekleyen.id }, data: { itirazGerekce: dto.aciklama } });
                else await tx.findingObjection.create({ data: { findingId: bulgu.id, itirazEdenId: b.id, itirazGerekce: dto.aciklama } });
            }
        });
        await this.auditRiskService.updateOpenFindingsCount(bulgu.auditId);
        await this.logla(b, 'Birim Yanıtı', `${bulgu.code ?? bulgu.title}: ${GORUS_ETIKETI[dto.gorus]}.`, bulgu.id);
        await this.denetcilereBildir(bulgu, 'Bulguya Birim Yanıtı', `${b.birim}, ${bulgu.code ?? bulgu.title} için yanıt verdi: ${GORUS_ETIKETI[dto.gorus]}.`);
    }

    private async durumDegistir(bulgu: Finding, data: Prisma.FindingUpdateManyMutationInput) {
        const { count } = await this.prisma.finding.updateMany({ where: { id: bulgu.id, status: bulgu.status }, data: { ...data, lastEditedAt: new Date() } });
        if (count === 0) throw new ConflictException('Bulgu bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
    }

    private yazisma(findingId: string, message: string, b: Birim) {
        return this.prisma.conciliationMessage.create({
            data: { findingId, senderId: b.id, senderName: `${b.ad} (${b.birim})`, senderRole: 'Department', message, status: 'Submitted' },
        });
    }

    private async denetcilereBildir(bulgu: Finding, title: string, description: string) {
        const denetim = await this.prisma.audit.findUnique({ where: { id: bulgu.auditId }, select: { creatorId: true, supervisorId: true } });
        const adaylar = [bulgu.submittedById, bulgu.supervisorId, denetim?.creatorId, denetim?.supervisorId].filter((x): x is string => Boolean(x));
        const alicilar = await this.prisma.user.findMany({ where: { id: { in: adaylar }, isActive: true }, select: { id: true } });
        await Promise.all(alicilar.map(a => this.notificationService.create({
            userId: a.id, title, description, type: 'info', category: 'BULGU', module: 'audit', link: `/audit/findings/${bulgu.id}`,
        })));
    }

    // ---------------------------------------------------------------- İç Kontrol

    private async eksiklik(id: string, b: Birim): Promise<Eksiklik> {
        const x = await this.prisma.controlDeficiency.findUnique({ where: { id }, include: { control: { select: { department: true } } } });
        if (!x || x.isDeleted) throw new NotFoundException('Kontrol eksikliği bulunamadı.');
        if ((x.responsibleUnit ?? x.control.department) !== b.birim || x.status === 'Taslak' || !x.sentToUnitAt) {
            throw new ForbiddenException('Bu kontrol eksikliği biriminize iletilmemiş.');
        }
        return x;
    }

    private eksiklikKaydi(x: Eksiklik): PortalKaydi {
        const asama = eksiklikAsamasi(x.status);
        const sonTarih = asama === 'YANIT_BEKLIYOR' ? x.replyDeadline : x.dueDate;
        return {
            kaynak: 'KONTROL', id: x.id, kod: x.code, baslik: x.title, seviye: x.severity, asama,
            tebligTarihi: x.sentToUnitAt, sonTarih, gecikti: gecikmis(sonTarih, asama),
        };
    }

    private async eksiklikDetayi(x: Eksiklik): Promise<PortalDetayi> {
        const kanitlar = await this.prisma.controlActionEvidence.findMany({ where: { deficiencyId: x.id }, orderBy: { uploadedAt: 'desc' } });
        const kayit = this.eksiklikKaydi(x);
        const gorus = x.unitResponse as keyof typeof GORUS_ETIKETI | null;
        return {
            ...kayit,
            denetim: null,
            bolumler: this.bolumler([['Eksiklik', x.description], ['Kök Neden', x.rootCause], ['İç Kontrol Değerlendirmesi', x.evaluationReason]]),
            yanit: gorus && GORUS_ETIKETI[gorus] ? { gorus: GORUS_ETIKETI[gorus], aciklama: x.unitResponseReason ?? '', tarih: x.unitRespondedAt } : null,
            aksiyonlar: x.actionPlan ? [{ id: null, tanim: x.actionPlan, termin: x.dueDate, sorumlu: null, durum: null }] : [],
            kanitlar: kanitlar.map(k => ({
                id: k.id, ad: k.fileName, aciklama: k.description, tarih: k.uploadedAt, durum: this.kanitDurumu(k.approvalStatus),
                redGerekcesi: k.rejectionReason, indirilebilir: Boolean(k.filePath),
            })),
            sureUzatmalar: [],
            yazismalar: [],
            islemler: {
                yanitla: kayit.asama === 'YANIT_BEKLIYOR', aksiyonEkle: kayit.asama === 'AKSIYONDA',
                kanitYukle: kayit.asama === 'AKSIYONDA' && Boolean(x.actionPlan), tamamla: false, sureUzat: false,
            },
        };
    }

    // ---------------------------------------------------------------- Risk

    private async uyari(id: string, b: Birim): Promise<RiskUyarisi> {
        const x = await this.prisma.uyari.findUnique({ where: { uyari_id: id }, include: { kpi: true } });
        if (!x) throw new NotFoundException('Risk uyarısı bulunamadı.');
        if (x.birimId !== b.birim) throw new ForbiddenException('Bu risk uyarısı biriminize atanmamış.');
        return x;
    }

    private uyariKaydi(x: RiskUyarisi, sonTarih: Date | null): PortalKaydi {
        const asama = uyariAsamasi(x.durum);
        return {
            kaynak: 'RISK', id: x.uyari_id, kod: null, baslik: `${x.kpi.aciklama} limit aşımı`,
            seviye: RISK_SEVIYESI[x.risk_seviyesi] ?? x.risk_seviyesi, asama, tebligTarihi: x.tarih, sonTarih, gecikti: gecikmis(sonTarih, asama),
        };
    }

    private async uyariDetayi(x: RiskUyarisi): Promise<PortalDetayi> {
        const aksiyonlar = await this.prisma.riskAction.findMany({ where: { alertId: x.uyari_id }, include: { evidences: true }, orderBy: { created_at: 'asc' } });
        const terminler = aksiyonlar.filter(a => a.durum !== 'Tamamlandı' && a.terminTarihi).map(a => (a.terminTarihi as Date).getTime());
        const kayit = this.uyariKaydi(x, terminler.length > 0 ? new Date(Math.min(...terminler)) : null);
        const acik = kayit.asama !== 'KAPANDI';
        const gorus = x.birimYaniti as keyof typeof GORUS_ETIKETI | null;
        const sayi = (d: Prisma.Decimal) => Number(d).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
        return {
            ...kayit,
            denetim: null,
            bolumler: this.bolumler([
                ['Uyarı', x.mesaj], ['Ölçüm', `Gerçekleşen değer: ${sayi(x.gerceklesen_deger)}\nLimit: ${sayi(x.esik_deger)}`], ['Kapanış Gerekçesi', x.kapanisGerekcesi],
            ]),
            yanit: gorus ? { gorus: GORUS_ETIKETI[gorus] ?? gorus, aciklama: x.yanitGerekcesi ?? '', tarih: x.yanitTarihi } : null,
            aksiyonlar: aksiyonlar.map(a => ({ id: a.id, tanim: a.aksiyonTanimi, termin: a.terminTarihi, sorumlu: null, durum: a.durum })),
            kanitlar: aksiyonlar.flatMap(a => a.evidences).map(k => ({
                id: k.id, ad: (k.dosyaId ?? k.aciklama).replace(new RegExp(`^${x.uyari_id}_\\d+_`), ''), aciklama: k.aciklama, tarih: k.yuklemeTarihi,
                durum: this.kanitDurumu(k.onayDurumu), redGerekcesi: k.rejectionReason, indirilebilir: Boolean(k.dosyaId),
            })),
            sureUzatmalar: [],
            yazismalar: [],
            islemler: {
                yanitla: kayit.asama === 'YANIT_BEKLIYOR', aksiyonEkle: acik && Boolean(x.birimYaniti), kanitYukle: acik && aksiyonlar.length > 0,
                tamamla: false, sureUzat: false,
            },
        };
    }

    // ---------------------------------------------------------------- Ortak

    private kanitDurumu(durum: string): 'BEKLIYOR' | 'KABUL' | 'RED' {
        return durum === 'ONAYLANDI' ? 'KABUL' : durum === 'REDDEDILDI' ? 'RED' : 'BEKLIYOR';
    }

    private bolumler(liste: [string, string | null][]) {
        return liste.filter((x): x is [string, string] => Boolean(x[1]?.trim())).map(([baslik, metin]) => ({ baslik, metin }));
    }

    private terminiDenetle(bulgu: Finding, termin: string): Date {
        const dueDate = this.gelecekTarih(termin);
        validateFindingDueDate({
            dueDate, notificationDate: bulgu.notificationDate, risk: bulgu.risk, category: bulgu.category,
            isBranch: (bulgu.department ?? '').toLocaleLowerCase('tr-TR').includes('şube'),
        });
        return dueDate;
    }

    private gelecekTarih(deger: string): Date {
        const d = new Date(deger);
        const bugun = new Date(new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10));
        if (d < bugun) throw new BadRequestException('Termin tarihi geçmiş bir gün olamaz.');
        return d;
    }

    private logla(b: Birim, action: string, details: string, targetId: string) {
        return this.auditLogService.createLog({ user: b.ad, action, details, targetType: 'Finding', targetId });
    }
}
