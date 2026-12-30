import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Finding, Prisma } from '@prisma/client';
import { bulguGorusu, GORUS } from '../common/birim-gorusu';
import { yanitSonGunu } from './bulgu-suresi';
import { birimiYanitlayanlar } from '../common/birim-yanit';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { ekDurumu, ekOnayIster } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { etkinYetkili } from '../auth/permission.util';
import { gorulebilirBulgu } from './audit-access.util';
import { AKSIYON, bitmemis } from '../common/aksiyon';
import { DENETIM } from './denetim-durumu';
import { bildir, NotificationPayload } from '../common/notification/bildir';
import { tarihYaz } from '../common/tarih';
import { birimAlicilari, epostaEkle } from '../eposta/kuyruk';
import { TALEP_SURUYOR } from '../risk-kabulu/risk-kabulu-akisi';
import { riskKabuluBiter } from '../risk-kabulu/risk-kabulu-sonu';
import {
    BULGU, BULGU_AKISI, BULGU_ISLEMLERI, BulguBaglami, BulguIslemi, icerikDuzenlenebilir,
} from './finding-workflow';

type BulguKaydi = Finding & { audit: { supervisorId: string | null } | null };

/** Kendi penceresi ve ucu olan işlemler; genel uçtan çağrılamaz. */
const KENDI_UCU_OLAN: BulguIslemi[] = ['TEBLIG_ET', 'SURE_UZAT'];

/** Birime tebliğ edilmiş, sonuçlanmamış bulgular */
const RISK_KABULUNE_ACIK: string[] = [BULGU.TEBLIG_EDILDI, BULGU.REVIZYON, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.TARIHI_GECMIS, BULGU.DOGRULAMADA];

/** Bulgunun durumunu değiştiren tek yer. Kurallar finding-workflow.ts içindedir. */
@Injectable()
export class FindingWorkflowService implements OnModuleInit {
    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
    ) { }

    onModuleInit() {
        akisBagla('BULGU', {
            targetType: 'Finding',
            oku: async (id, user) => { const { bulgu, baglam } = await this.yukle(id, user); return { baglam, ayar: getActiveGovernanceConfig().workflow, ad: bulgu.code || bulgu.title, link: `/audit/findings/${id}` }; },
            bekleyenler: durumlar => this.prisma.finding.findMany({ where: { isDeleted: false, status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...b }) => ({ ...b, durum }))),
        });
    }

    /** Kullanıcının bu bulguda yapabileceği işlemler */
    async sunulanlar(id: string, user: any) {
        const { bulgu, baglam } = await this.yukle(id, user);
        return {
            durum: bulgu.status,
            duzenlenebilir: icerikDuzenlenebilir(bulgu),
            acikAksiyon: baglam.acikAksiyon,
            bekleyenItiraz: baglam.bekleyenItiraz,
            islemler: BULGU_AKISI.sunulan(baglam, user, getActiveGovernanceConfig().workflow),
        };
    }

    /** İşlemi yapar: yetki, dört göz ve zorunlu bilgi denetiminden sonra durumu değiştirir, kaydeder, ilgililere bildirir. */
    async uygula(id: string, islem: BulguIslemi, not: string | undefined, user: any) {
        if (KENDI_UCU_OLAN.includes(islem)) throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        return this.yurut(id, islem, not, user);
    }

    /** Ek bilgi isteyen işlemler (tebliğ) kendi alanlarını `ek` ile verir. */
    async yurut(id: string, islem: BulguIslemi, not: string | undefined, user: any, ek: Prisma.FindingUpdateManyMutationInput = {}) {
        const { bulgu, metin } = await this.denetle(id, islem, not, user);
        const { hedef, veri } = this.sonuc(bulgu, islem, metin, user);

        await this.durumYaz(bulgu, hedef, { ...veri, ...ek });
        if (islem === 'KAPAT') await this.aksiyonlariKapat(id, true, user.id);
        if (islem === 'TEBLIGI_GERI_AL') await this.birimSureciniKapat(id, metin!, user);
        if (islem === 'TEBLIGI_GERI_AL' || islem === 'YENIDEN_AC') await riskKabuluBiter(this.prisma, 'TEFTIS', id, `${islem === 'YENIDEN_AC' ? 'Bulgu yeniden açıldı' : 'Bulgunun tebliği geri alındı'}. ${metin}`);
        if (islem.endsWith('_IADE') || ['REVIZYONA_AL', 'TEBLIGI_GERI_AL', 'YENIDEN_AC'].includes(islem)) {
            await this.prisma.reviewNote.create({
                data: { text: metin!, authorId: user.id, authorName: user.displayName || user.username, type: 'BULGU', findingId: id },
            });
        }
        const ad = bulgu.code || bulgu.title;
        await this.auditLogService.createLog({
            action: BULGU_ISLEMLERI[islem].kayit,
            details: `"${ad}" bulgusu "${bulgu.status}" durumundan "${hedef}" durumuna alındı.${metin ? ` Not: ${metin}` : ''}`,
            targetType: 'Finding',
            targetId: id,
        });
        await this.ilgililereBildir(bulgu, islem, hedef, metin, user);
        await akisIlerledi('BULGU', id);
        return { success: true, durum: hedef };
    }

    /** İşlem yapılabilir mi? Yapılamıyorsa nedeniyle birlikte hata verir. */
    async denetle(id: string, islem: BulguIslemi, not: string | undefined, user: any) {
        const { bulgu, baglam } = await this.yukle(id, user);
        const metin = BULGU_AKISI.denetle(islem, baglam, user, getActiveGovernanceConfig().workflow, not, 'Bulgunun');
        return { bulgu, baglam, metin };
    }

    /**
     * Kullanıcı düğmesine bağlı olmayan geçişler (kanıtın gelmesi, itiraz kararı, terminin geçmesi).
     * Bulgu beklenen durumlardan birinde değilse dokunmaz ve false döner.
     */
    async kendiliginden(id: string, kaynaklar: string[], hedef: string, neden: string, ek: Prisma.FindingUpdateManyMutationInput = {}): Promise<boolean> {
        const { count } = await this.prisma.finding.updateMany({
            where: { id, isDeleted: false, status: { in: kaynaklar } }, data: { ...ek, status: hedef },
        });
        if (count === 0) return false;
        if (hedef === BULGU.RISK_KABUL) await this.aksiyonlariKapat(id, false);
        const bulgu = await this.prisma.finding.findUniqueOrThrow({ where: { id } });
        await this.auditLogService.createLog({ action: 'Durum Güncellendi', details: neden, targetType: 'Finding', targetId: id });
        await akisIlerledi('BULGU', id);
        return true;
    }

    /** Yetkili yönetici riski kabul etti: bulgu sonuçlanır, aksiyonları ve bekleyen süre talebi kapanır. */
    async riskKabulEdildi(id: string, k: { kabulEden: string; gerekce: string; tarih: Date; bitis: Date }) {
        const oldu = await this.kendiliginden(id, RISK_KABULUNE_ACIK, BULGU.RISK_KABUL, `Risk kabul edildi. Kabul eden: ${k.kabulEden}. Bitiş: ${tarihYaz(k.bitis)}.`, {
            isRiskAccepted: true, riskAcceptanceJustification: k.gerekce, riskAcceptedBy: k.kabulEden, riskAcceptedAt: k.tarih, yanitIadeGerekcesi: null,
        });
        if (!oldu) throw new ConflictException('Bulgu bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.prisma.extensionRequest.updateMany({ where: { findingId: id, status: 'Beklemede' }, data: { status: 'Geçersiz', notes: 'Risk kabul edildi.' } });
    }

    /** Kabulü biten bulguda birim yeniden aksiyon planı girer. */
    async riskKabuluSonaErdi(id: string, neden: string) {
        await this.kendiliginden(id, [BULGU.RISK_KABUL], BULGU.REVIZYON, neden, {
            isRiskAccepted: false, riskAcceptanceJustification: null, riskAcceptedBy: null, riskAcceptedAt: null, yanitIadeGerekcesi: neden, yanitSonTarihi: yanitSonGunu(),
        });
    }

    /** Sonucu beklenen talep reddedilince birimin yanıt süresi baştan işler. */
    async yanitSuresiniYenile(id: string) {
        await this.prisma.finding.updateMany({ where: { id, status: { in: [BULGU.TEBLIG_EDILDI, BULGU.REVIZYON] }, notificationDate: { not: null } }, data: { yanitSonTarihi: yanitSonGunu() } });
    }

    private async yukle(id: string, user: any): Promise<{ bulgu: BulguKaydi; baglam: BulguBaglami }> {
        const bulgu = await this.prisma.finding.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirBulgu(user)] },
            include: { audit: { select: { supervisorId: true, status: true } } },
        });
        if (!bulgu) throw new NotFoundException('Bulgu bulunamadı.');

        const kimlikler = (where: Prisma.UserWhereInput) => this.prisma.user.findMany({ where, select: { id: true } }).then(k => k.map(x => x.id));
        const [ekipGozetimi, onaylayanlar, silmeOnaylayanlar, acikAksiyon, itiraz, sureTalebi, kabulTalebi] = await Promise.all([
            this.prisma.auditTeamMember.findMany({ where: { auditId: bulgu.auditId, aktif: true, rol: 'GOZETIM' }, select: { userId: true } }),
            kimlikler(etkinYetkili('AUDIT:FINDING_APPROVE')),
            kimlikler(etkinYetkili('AUDIT:DELETE_APPROVE')),
            this.prisma.findingAction.count({ where: { findingId: id, ...bitmemis() } }),
            this.prisma.findingObjection.count({ where: { findingId: id, durum: { in: ['BEKLEMEDE', 'INCELEMEDE'] } } }),
            this.prisma.extensionRequest.count({ where: { findingId: id, status: 'Beklemede' } }),
            this.prisma.riskKabulu.count({ where: { kaynak: 'TEFTIS', kayitId: id, durum: { in: TALEP_SURUYOR } } }),
        ]);
        const zorunlu: Array<[string, unknown]> = [
            ['bulgu içeriği', bulgu.description], ['kök neden', bulgu.rootCause], ['müfettiş önerisi', bulgu.recommendation],
            ['risk seviyesi', bulgu.risk], ['sorumlu birim', bulgu.department],
            ['önceki bulgu', !bulgu.isRecurring || bulgu.recurringFindingId || bulgu.recurringNote],
        ];
        return {
            bulgu,
            baglam: {
                durum: bulgu.status, ek: await ekDurumu(this.prisma, 'BULGU', bulgu),
                denetimTamam: bulgu.audit?.status === DENETIM.TAMAMLANDI,
                gonderenId: bulgu.submittedById,
                risk: bulgu.risk,
                tebligEdildi: bulgu.notificationDate !== null,
                denetimdeGiderildi: bulgu.resolvedDuringAudit,
                hazirlayanlar: [bulgu.createdById, bulgu.lastEditedById, bulgu.submittedById, bulgu.assignedUserId],
                gozetimiOnaylayanId: bulgu.supervisorDecision === 'ONAY' ? bulgu.supervisorId : null,
                gozetimSorumlulari: [bulgu.audit?.supervisorId, ...ekipGozetimi.map(e => e.userId)].filter((x): x is string => Boolean(x)),
                onaylayanlar,
                silmeOnaylayanlar,
                silmeTalepEdenId: bulgu.deletionRequestedById,
                eksikAlanlar: zorunlu.filter(([, deger]) => !deger || (typeof deger === 'string' && !deger.trim())).map(([ad]) => ad),
                acikAksiyon,
                bekleyenItiraz: itiraz > 0,
                bekleyenSureTalebi: sureTalebi > 0, bekleyenKabul: kabulTalebi > 0,
                birimVar: Boolean(bulgu.department?.trim()),
                yanitlayanId: bulgu.yanitlayanId, kismenKatildi: bulguGorusu(bulgu) === GORUS.KISMEN,
                terminVar: bulgu.dueDate !== null,
            },
        };
    }

    private sonuc(bulgu: BulguKaydi, islem: BulguIslemi, metin: string | null, user: any): { hedef: string; veri: Prisma.FindingUpdateManyMutationInput & Prisma.FindingUncheckedUpdateManyInput } {
        const simdi = new Date();
        const gozetim = (karar: string) => ({ supervisorId: user.id, supervisorReviewAt: simdi, supervisorDecision: karar, supervisorNote: metin });
        const mudur = (karar: string) => ({ managerId: user.id, managerApprovalAt: simdi, managerDecision: karar, managerNote: metin });
        const onaySonrasi = bulgu.resolvedDuringAudit ? BULGU.DENETIMDE_GIDERILDI : BULGU.TEBLIGE_HAZIR;
        const temizOnay = {
            submittedById: user.id, submittedToSupervisorAt: simdi,
            supervisorId: null, supervisorReviewAt: null, supervisorDecision: null, supervisorNote: null,
            managerId: null, managerApprovalAt: null, managerDecision: null, managerNote: null,
        };
        switch (islem) {
            case 'GOZETIME_GONDER': return { hedef: BULGU.GOZETIMDE, veri: temizOnay };
            case 'MUDURE_GONDER': return { hedef: BULGU.MUDURDE, veri: temizOnay };
            case 'GOZETIM_IADE': return { hedef: BULGU.REVIZYON, veri: gozetim('IADE') };
            case 'GOZETIM_ONAY': {
                const mudurGerekli = getActiveGovernanceConfig().workflow.requireManagerApprovalForNotification;
                return { hedef: mudurGerekli ? BULGU.MUDURDE : onaySonrasi, veri: gozetim('ONAY') };
            }
            case 'MUDUR_IADE': return { hedef: BULGU.REVIZYON, veri: mudur('IADE') };
            case 'MUDUR_ONAY': return { hedef: onaySonrasi, veri: mudur('ONAY') };
            case 'REVIZYONA_AL': return { hedef: BULGU.REVIZYON, veri: mudur('IADE') };
            case 'TEBLIG_ET': return { hedef: BULGU.TEBLIG_EDILDI, veri: { notificationDate: simdi } };
            case 'TAKIBE_AL': return { hedef: BULGU.TAKIPTE, veri: bulguGorusu(bulgu) === GORUS.KISMEN ? { yanitDegerlendirmesi: metin } : {} };
            case 'DOGRULAMAYA_AL': return { hedef: BULGU.DOGRULAMADA, veri: {} };
            case 'DOGRULAMA_RED': return { hedef: BULGU.TAKIPTE, veri: {} };
            case 'KAPAT': return {
                hedef: BULGU.TAMAMLANDI,
                veri: { verifiedAt: simdi, verifiedBy: user.displayName || user.username, closingRemarks: metin },
            };
            case 'SILME_TALEBI': return {
                hedef: BULGU.SILME_ONAYINDA,
                veri: { previousStatus: bulgu.status, deletionRequestedById: user.id, deletionReason: metin },
            };
            case 'SILME_ONAY': return { hedef: BULGU.SILINDI, veri: { isDeleted: true, deletedAt: simdi, deletedById: user.id } };
            case 'GERI_CEK': return {
                hedef: BULGU.TASLAK,
                veri: { ...temizOnay, submittedById: null, submittedToSupervisorAt: null },
            };
            case 'YANITI_IADE_ET': return { hedef: BULGU.REVIZYON, veri: { yanitIadeGerekcesi: metin } };
            case 'TEBLIGI_GERI_AL': return {
                hedef: BULGU.REVIZYON,
                veri: {
                    ...mudur('IADE'), notificationDate: null, responseDate: null, departmentResponse: null, isAgreed: null, disagreementReason: null, actionPlan: null,
                    yanitIadeGerekcesi: null, yanitlayanId: null, katilmadigiNoktalar: null, yanitDegerlendirmesi: null,
                },
            };
            case 'YENIDEN_AC': {
                // Risk kabulünde aksiyonlar kapanmıştır, birim yeniden plan girer.
                const yanitBekler = bulgu.isAgreed === false || bulgu.status === BULGU.RISK_KABUL;
                return {
                    hedef: !bulgu.notificationDate || yanitBekler ? BULGU.REVIZYON : bulgu.responseDate ? BULGU.TAKIPTE : BULGU.TEBLIG_EDILDI,
                    veri: {
                        verifiedAt: null, verifiedBy: null, closingRemarks: null, isRiskAccepted: false, riskAcceptanceJustification: null, riskAcceptedBy: null, riskAcceptedAt: null,
                        ...(bulgu.notificationDate && yanitBekler && { yanitIadeGerekcesi: metin }),
                    },
                };
            }
            case 'SILME_GERI_CEK':
            case 'SILME_RED': return {
                hedef: bulgu.previousStatus || BULGU.TASLAK,
                veri: { previousStatus: null, deletionRequestedById: null, deletionReason: null, deletionComment: null },
            };
            default: throw new BadRequestException('Bu işlem yapılamadı.');
        }
    }

    private async durumYaz(bulgu: BulguKaydi, hedef: string, veri: Prisma.FindingUncheckedUpdateManyInput) {
        // Sıra birime geçtiğinde yanıt süresi baştan işler; silme talebinden dönüşte önceki süre geçerlidir.
        const teblig = veri.notificationDate === undefined ? bulgu.notificationDate : veri.notificationDate;
        const birimde = !!teblig && veri.previousStatus !== null && [BULGU.TEBLIG_EDILDI, BULGU.REVIZYON].some(d => d === hedef);
        const { count } = await this.prisma.finding.updateMany({
            where: { id: bulgu.id, status: bulgu.status, isDeleted: false }, data: { ...veri, status: hedef, ...(birimde && { yanitSonTarihi: yanitSonGunu() }) },
        });
        if (count === 0) throw new ConflictException('Bulgu bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
    }

    /**
     * Bulgu sonuçlanınca takip edilecek aksiyon kalmaz. Doğrulayarak kapatmak bekleyen belgelerin de kabulüdür;
     * risk kabulünde aksiyonlar yapılmadan kapanır.
     */
    private async aksiyonlariKapat(findingId: string, yapildi: boolean, kapatanId?: string) {
        const simdi = new Date();
        if (yapildi) {
            const aksiyonlar = await this.prisma.findingAction.findMany({ where: { findingId }, select: { id: true } });
            await this.prisma.evidence.updateMany({
                where: { kaynakTuru: 'AKSIYON', kaynakId: { in: aksiyonlar.map(a => a.id) }, dogrulandiMi: false, gecersizMi: false },
                data: { dogrulandiMi: true, dogrulayanId: kapatanId, dogrulamaTarihi: simdi },
            });
        }
        await this.prisma.findingAction.updateMany({
            where: { findingId, ...bitmemis() }, data: { durum: yapildi ? AKSIYON.TAMAMLANDI : AKSIYON.KAPATILDI, tamamlanmaTarihi: simdi },
        });
    }

    /** Tebliği geri alınan bulguda birimin bekleyen itirazı ve süre talebi sonuçlanır, açık aksiyonları kapanır; bulgu yeniden tebliğ edilince birim baştan yanıtlar. */
    private async birimSureciniKapat(findingId: string, gerekce: string, user: any) {
        const simdi = new Date();
        await this.aksiyonlariKapat(findingId, false);
        await this.prisma.findingObjection.updateMany({
            where: { findingId, durum: { in: ['BEKLEMEDE', 'INCELEMEDE'] } },
            data: { durum: 'KABUL_EDILDI', kararVerenId: user.id, kararTarihi: simdi, kararGerekce: `Bulgunun tebliği geri alındı. ${gerekce}` },
        });
        await this.prisma.extensionRequest.updateMany({ where: { findingId, status: 'Beklemede' }, data: { status: 'Geçersiz', notes: 'Bulgunun tebliği geri alındı.' } });
    }

    /** Yanıt verebilecek birim kullanıcıları */
    private async birim(bulgu: BulguKaydi) {
        return birimiYanitlayanlar(this.prisma, 'AUDIT:UNIT_RESPOND', bulgu.department);
    }

    private async ilgililereBildir(bulgu: BulguKaydi, islem: BulguIslemi, hedef: string, metin: string | null, user: any) {
        const ad = bulgu.code || bulgu.title;
        const yetkililer = async (kod: Parameters<typeof etkinYetkili>[0]) =>
            (await this.prisma.user.findMany({ where: etkinYetkili(kod), select: { id: true } })).map(k => k.id);
        const hazirlayanlar = [bulgu.createdById, bulgu.submittedById, bulgu.assignedUserId];

        let alicilar: Array<string | null | undefined> = [];
        let baslik = '', epostasiz = false;
        let tur: NotificationPayload['type'] = 'info';
        if (hedef === BULGU.GOZETIMDE) {
            const ekip = await this.prisma.auditTeamMember.findMany({ where: { auditId: bulgu.auditId, aktif: true, rol: 'GOZETIM' }, select: { userId: true } });
            [alicilar, baslik, tur] = [ekOnayIster('BULGU', 'GOZETIM_ONAY', bulgu.created_at) ? [] : [bulgu.audit?.supervisorId, ...ekip.map(e => e.userId)], 'Gözetim onayı bekleyen bulgu', 'warning'];
        } else if (hedef === BULGU.MUDURDE) {
            [alicilar, baslik, tur] = [ekOnayIster('BULGU', 'MUDUR_ONAY', bulgu.created_at) ? [] : await yetkililer('AUDIT:FINDING_APPROVE'), 'Müdür onayı bekleyen bulgu', 'warning'];
        } else if (islem === 'TEBLIGI_GERI_AL' || islem === 'YENIDEN_AC') {
            [alicilar, baslik, tur] = [hazirlayanlar, islem === 'YENIDEN_AC' ? 'Bulgu yeniden açıldı' : 'Bulgunun tebliği geri alındı', 'warning'];
        } else if (hedef === BULGU.REVIZYON && islem !== 'YANITI_IADE_ET') {
            [alicilar, baslik, tur] = [hazirlayanlar, 'Bulgu için revizyon istendi', 'error'];
        } else if (islem === 'MUDUR_ONAY' || islem === 'GOZETIM_ONAY') {
            [alicilar, baslik, tur] = [hazirlayanlar, 'Bulgu onaylandı', 'success'];
        } else if (islem === 'TEBLIG_ET') {
            [alicilar, baslik, tur, epostasiz] = [await this.birim(bulgu), 'Biriminize bulgu tebliğ edildi', 'warning', await this.tebligEpostasi(bulgu, user)];
        } else if (islem === 'SILME_TALEBI') {
            [alicilar, baslik, tur] = [await yetkililer('AUDIT:DELETE_APPROVE'), 'Onay bekleyen silme talebi', 'warning'];
        } else if (islem === 'SILME_ONAY' || islem === 'SILME_RED') {
            [alicilar, baslik] = [[bulgu.deletionRequestedById], islem === 'SILME_ONAY' ? 'Silme talebi onaylandı' : 'Silme talebi reddedildi'];
        } else if (hedef === BULGU.TAMAMLANDI) {
            [alicilar, baslik, tur] = [hazirlayanlar, `Bulgu sonuçlandı: ${hedef}`, 'success'];
        }
        // Birim, kendisine tebliğ edilmiş bulgudaki değişikliği kendi ekranından öğrenir.
        const birimeBaslik = bulgu.notificationDate && { TAKIBE_AL: bulgu.status === BULGU.BIRIM_YANITLADI ? 'Yanıtınız incelendi, aksiyonlarınız takibe alındı' : '', YANITI_IADE_ET: 'Bulguya verdiğiniz yanıt iade edildi', TEBLIGI_GERI_AL: 'Biriminize tebliğ edilen bulgu geri alındı', YENIDEN_AC: 'Biriminizin bulgusu yeniden açıldı', KAPAT: 'Biriminizin bulgusu kapatıldı' }[islem as string];
        if (birimeBaslik) {
            const birim = await this.birim(bulgu);
            await bildir(this.prisma, birim, { title: birimeBaslik, description: metin ? `${ad}: ${metin}` : ad, type: islem === 'KAPAT' ? 'success' : islem === 'TAKIBE_AL' ? 'info' : 'warning', category: 'Bulgu', link: islem === 'TEBLIGI_GERI_AL' ? '/portal' : `/portal/TEFTIS/${bulgu.id}` });
        }
        await bildir(this.prisma, alicilar.filter(k => k !== user.id), {
            title: baslik, description: `${ad}${metin ? `: ${metin}` : ''}`, type: tur, category: 'Bulgu', epostasiz,
            link: islem === 'TEBLIG_ET' ? `/portal/TEFTIS/${bulgu.id}` : islem === 'SILME_ONAY' ? '/audit/findings' : `/audit/findings/${bulgu.id}`,
        });
    }

    /** Tebliğ, birimin organizasyon kartındaki adreslere gider. */
    private async tebligEpostasi(bulgu: BulguKaydi, user: any): Promise<boolean> {
        const [alicilar, denetim] = await Promise.all([birimAlicilari(this.prisma, bulgu.department), this.prisma.audit.findUnique({ where: { id: bulgu.auditId }, select: { title: true } })]);
        return epostaEkle(this.prisma, 'BULGU_TEBLIG', {
            ...alicilar, yol: `/portal/TEFTIS/${bulgu.id}`, gonderenId: user.id, hedef: { tur: 'Finding', id: bulgu.id },
            alanlar: {
                'Bulgu No': bulgu.code, 'Bulgu Başlığı': bulgu.title, 'Risk Seviyesi': bulgu.risk, Birim: bulgu.department, Denetim: denetim?.title,
                'Yanıt Son Tarihi': tarihYaz(yanitSonGunu()),
            },
        });
    }
}
