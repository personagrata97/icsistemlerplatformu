import { BadRequestException, ConflictException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { UYARI_ADI, UYARI_BITTI } from '../alert-system/uyari-akisi';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit/audit-access.util';
import { AuditTeamService } from '../audit/audit-team.service';
import { DENETIM, DENETIM_ETKIN } from '../audit/denetim-durumu';
import { EKIP_ROLU_ADI } from '../audit/denetim-ekibi';
import { ETIK_INCELEYENDE } from '../audit/etik-akisi';
import { gorebilir } from '../audit/etik-gizlilik';
import { EtikIncelemeService } from '../audit/etik-inceleme.service';
import { SONUCLANMIS } from '../audit/finding-workflow';
import { SONUCA_ACIK } from '../audit/program/program-akisi';
import type { YetkiKodu } from '../auth/permission-catalog';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { birimden } from '../common/birim-yanit';
import { PrismaService } from '../common/prisma.service';
import { EKSIKLIK_ACIK, EKSIKLIK_ADI } from '../control/eksiklik-akisi';
import { TEST, TEST_ADI } from '../control/test-akisi';
import type { EkipModulu } from '../ekip/ekip.service';
import { INCELEME, INCELEME_ADI } from '../sanction/inceleme/inceleme-akisi';
import { VAKA_ACIK, VAKA_ADI } from '../sanction/vaka/vaka-akisi';
import { DevirDto, DevirTuru } from './devir.dto';

interface Is { id: string; kod: string; ad: string; durum: string; ayrinti: string | null; /** Yanıt ya da sorumluluk birime aitse devralacak kişi de o birimde çalışır */ birim: string | null }
interface Tur {
    modul: EkipModulu; ad: string;
    /** Bu türü devredebilmek için modül yöneticiliğine ek olarak aranan yetki */
    yetki?: YetkiKodu;
    /** Devralacak kişide aranan yetki; yoksa birimde çalışması yeter */
    aday: YetkiKodu | null;
    kayitlar(kisiId: string, user: any): Promise<Is[]>;
    devret(is: Is, eskiId: string, yeniId: string, dto: DevirDto, user: any): Promise<unknown>;
    hedef: string;
}
const KISI = { id: true, displayName: true, title: true, department: true } as const;

/** Bir kişinin üzerindeki açık işlerin başkasına geçirilmesi. Her tür kendi kaydının kuralıyla devredilir; devredilemeyen iş nedeniyle birlikte yerinde kalır. */
@Injectable()
export class DevirService {
    private readonly logger = new Logger(DevirService.name);
    constructor(
        private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly bildirimler: NotificationService,
        private readonly ekip: AuditTeamService, private readonly etik: EtikIncelemeService,
    ) { }

    /** Sıra önemlidir: denetim görevi bulgudan önce geçer, çünkü süren denetimin bulgusunu yalnızca ekipteki kişi izler. */
    private readonly turler: Record<DevirTuru, Tur> = {
        DENETIM: {
            modul: 'AUDIT', ad: 'Denetim Görevleri', aday: 'AUDIT:EDIT', hedef: 'Audit',
            kayitlar: async (kisiId, user) => {
                const denetimler = await this.prisma.audit.findMany({
                    where: { AND: [gorulebilirDenetim(user), { isDeleted: false, status: { in: [DENETIM.TASLAK, ...DENETIM_ETKIN] }, teamMembers: { some: { userId: kisiId, aktif: true } } }] }, orderBy: { created_at: 'desc' },
                    select: {
                        id: true, auditCode: true, title: true, status: true, teamMembers: { where: { userId: kisiId, aktif: true }, select: { rol: true } },
                        auditPrograms: { select: { steps: { where: { assigneeId: kisiId, status: { in: SONUCA_ACIK } }, select: { id: true } } } },
                    },
                });
                return denetimler.map(d => {
                    const adim = d.auditPrograms.reduce((t, p) => t + p.steps.length, 0);
                    return { id: d.id, kod: d.auditCode ?? '', ad: d.title, durum: d.status, birim: null, ayrinti: [EKIP_ROLU_ADI[d.teamMembers[0].rol], adim ? `${adim} test adımı` : ''].filter(Boolean).join(' · ') };
                });
            },
            devret: (is, eskiId, yeniId, dto, user) => this.ekip.devret(is.id, eskiId, yeniId, dto.cakismaKabul, user),
        },
        BULGU: {
            modul: 'AUDIT', ad: 'Bulgu Takibi', aday: 'AUDIT:EDIT', hedef: 'Finding',
            kayitlar: async (kisiId, user) => (await this.prisma.finding.findMany({
                where: { AND: [gorulebilirBulgu(user), { isDeleted: false, assignedUserId: kisiId, status: { notIn: SONUCLANMIS } }] }, orderBy: { created_at: 'desc' },
                select: { id: true, code: true, title: true, status: true, audit: { select: { auditCode: true, title: true } } },
            })).map(b => ({ id: b.id, kod: b.code ?? '', ad: b.title, durum: b.status, birim: null, ayrinti: b.audit.auditCode ?? b.audit.title })),
            devret: async (is, eskiId, yeniId) => {
                const { auditId } = await this.prisma.finding.findUniqueOrThrow({ where: { id: is.id }, select: { auditId: true } });
                await this.ekip.bulguDevralabilir(auditId, yeniId);
                return this.yazildi(this.prisma.finding.updateMany({ where: { id: is.id, assignedUserId: eskiId }, data: { assignedUserId: yeniId } }));
            },
        },
        ETIK: {
            modul: 'AUDIT', ad: 'Etik Bildirimler', yetki: 'ETHICS:ASSIGN', aday: 'ETHICS:INVESTIGATE', hedef: 'EthicsReport',
            kayitlar: async (kisiId, user) => (await this.prisma.ethicsReport.findMany({ where: { AND: [gorebilir(user.id), { assigneeId: kisiId, status: { in: ETIK_INCELEYENDE } }] }, orderBy: { created_at: 'desc' }, select: { id: true, recordNo: true, type: true, status: true } }))
                .map(b => ({ id: b.id, kod: b.recordNo ?? '', ad: b.type, durum: b.status, birim: null, ayrinti: null })),
            devret: (is, _eskiId, yeniId, _dto, user) => this.etik.devret(is.id, yeniId, user),
        },
        KONTROL: {
            modul: 'CONTROL', ad: 'Kontrol Sorumluluğu', aday: null, hedef: 'ControlItem',
            kayitlar: async kisiId => (await this.prisma.controlItem.findMany({ where: { ownerId: kisiId, status: 'Aktif' }, orderBy: { code: 'asc' }, select: { id: true, code: true, title: true, status: true, department: true } }))
                .map(k => ({ id: k.id, kod: k.code, ad: k.title, durum: k.status, birim: k.department, ayrinti: k.department })),
            devret: (is, eskiId, yeniId) => this.yazildi(this.prisma.controlItem.updateMany({ where: { id: is.id, ownerId: eskiId, status: 'Aktif' }, data: { ownerId: yeniId } })),
        },
        TEST: {
            modul: 'CONTROL', ad: 'Tamamlanmamış Testler', aday: 'CONTROL:TEST_EXECUTE', hedef: 'ControlTest',
            kayitlar: async kisiId => (await this.prisma.controlTest.findMany({
                where: { testerId: kisiId, status: { in: [TEST.TASLAK, TEST.IADE] } }, orderBy: { created_at: 'desc' }, select: { id: true, status: true, control: { select: { code: true, title: true, department: true } } },
            })).map(t => ({ id: t.id, kod: t.control.code, ad: t.control.title, durum: TEST_ADI[t.status], birim: null, ayrinti: t.control.department })),
            devret: async (is, eskiId, yeniId) => {
                const t = await this.prisma.controlTest.findUniqueOrThrow({ where: { id: is.id }, select: { control: { select: { ownerId: true } } } });
                if (t.control.ownerId === yeniId) throw new BadRequestException('Kontrolün sorumlusu bu kontrolü test edemez.');
                return this.yazildi(this.prisma.controlTest.updateMany({ where: { id: is.id, testerId: eskiId, status: { in: [TEST.TASLAK, TEST.IADE] } }, data: { testerId: yeniId } }));
            },
        },
        EKSIKLIK: {
            modul: 'CONTROL', ad: 'Eksiklik Sorumluluğu', aday: 'CONTROL:UNIT_RESPOND', hedef: 'ControlDeficiency',
            kayitlar: async kisiId => (await this.prisma.controlDeficiency.findMany({
                where: { responsibleUserId: kisiId, status: { in: EKSIKLIK_ACIK } }, orderBy: { code: 'asc' }, select: { id: true, code: true, title: true, status: true, responsibleUnit: true },
            })).map(e => ({ id: e.id, kod: e.code, ad: e.title, durum: EKSIKLIK_ADI[e.status], birim: e.responsibleUnit, ayrinti: e.responsibleUnit })),
            devret: (is, eskiId, yeniId) => this.yazildi(this.prisma.controlDeficiency.updateMany({ where: { id: is.id, responsibleUserId: eskiId, status: { in: EKSIKLIK_ACIK } }, data: { responsibleUserId: yeniId } })),
        },
        UYARI: {
            modul: 'RISK', ad: 'Risk Uyarıları', aday: 'RISK:UNIT_RESPOND', hedef: 'Uyari',
            kayitlar: async kisiId => (await this.prisma.uyari.findMany({
                where: { atananId: kisiId, durum: { notIn: UYARI_BITTI } }, select: { uyari_id: true, durum: true, birimId: true, mesaj: true, kpi: { select: { aciklama: true } } },
            })).map(u => ({ id: u.uyari_id, kod: '', ad: u.kpi.aciklama, durum: UYARI_ADI[u.durum], birim: u.birimId, ayrinti: u.birimId })),
            devret: (is, eskiId, yeniId) => this.yazildi(this.prisma.uyari.updateMany({ where: { uyari_id: is.id, atananId: eskiId, durum: { notIn: UYARI_BITTI } }, data: { atananId: yeniId } })),
        },
        VAKA: {
            modul: 'SANCTION', ad: 'Şüpheli İşlemler', yetki: 'SANCTION:CASE_DECIDE', aday: 'SANCTION:CASE_WORK', hedef: 'MasakVaka',
            kayitlar: async kisiId => (await this.prisma.masakVaka.findMany({ where: { sorumluId: kisiId, durum: { in: VAKA_ACIK } }, orderBy: { created_at: 'desc' }, select: { id: true, no: true, konu: true, durum: true } }))
                .map(v => ({ id: v.id, kod: v.no, ad: v.konu, durum: VAKA_ADI[v.durum], birim: null, ayrinti: null })),
            devret: (is, eskiId, yeniId) => this.yazildi(this.prisma.masakVaka.updateMany({ where: { id: is.id, sorumluId: eskiId, durum: { in: VAKA_ACIK } }, data: { sorumluId: yeniId } })),
        },
        INCELEME: {
            modul: 'SANCTION', ad: 'Müşteri İncelemeleri', aday: 'SANCTION:SCREEN', hedef: 'MusteriIncelemesi',
            kayitlar: async kisiId => (await this.prisma.musteriIncelemesi.findMany({
                where: { sorumluId: kisiId, durum: { not: INCELEME.SONUCLANDI } }, orderBy: { created_at: 'desc' }, select: { id: true, no: true, durum: true, musteri: { select: { ad_soyad: true } } },
            })).map(i => ({ id: i.id, kod: i.no, ad: i.musteri.ad_soyad, durum: INCELEME_ADI[i.durum], birim: null, ayrinti: null })),
            devret: (is, eskiId, yeniId) => this.yazildi(this.prisma.musteriIncelemesi.updateMany({ where: { id: is.id, sorumluId: eskiId, durum: { not: INCELEME.SONUCLANDI } }, data: { sorumluId: yeniId } })),
        },
    };

    private async yazildi(islem: Promise<{ count: number }>) {
        if (!(await islem).count) throw new ConflictException('Kayıt bu sırada değişti.');
    }

    private modulunTurleri(modul: EkipModulu, user: any) {
        return (Object.entries(this.turler) as [DevirTuru, Tur][]).filter(([, t]) => t.modul === modul && (!t.yetki || yetkiliMi(user, t.yetki)));
    }

    private async kisi(id: string) {
        const k = await this.prisma.user.findFirst({ where: { id, isDeleted: false }, select: { ...KISI, isActive: true } });
        if (!k) throw new NotFoundException('Kişi bulunamadı.');
        return k;
    }

    private adaylar(tur: Tur, birim: string | null, kisiId: string) {
        return this.prisma.user.findMany({
            where: { AND: [tur.aday ? etkinYetkili(tur.aday) : { isActive: true }, { isDeleted: false, id: { not: kisiId } }, birim ? birimden(birim) : {}] }, select: KISI, orderBy: { displayName: 'asc' },
        });
    }

    /** Kişinin modüldeki açık işleri ve her grubu devralabilecek kişiler */
    async oku(modul: EkipModulu, kisiId: string, user: any) {
        const { isActive, department, ...kisi } = await this.kisi(kisiId);
        const gruplar = await Promise.all(this.modulunTurleri(modul, user).map(async ([tur, t]) => {
            const isler = await t.kayitlar(kisiId, user);
            return Promise.all([...new Set(isler.map(i => i.birim))].map(async birim => ({
                tur, ad: t.ad, birim, kayitlar: isler.filter(i => i.birim === birim).map(({ birim: _b, ...i }) => i),
                adaylar: (await this.adaylar(t, birim, kisiId)).map(a => ({ id: a.id, ad: a.displayName, unvan: a.title })),
            })));
        }));
        return { kisi: { ...kisi, birim: department, aktif: isActive }, gruplar: gruplar.flat() };
    }

    async devret(modul: EkipModulu, kisiId: string, dto: DevirDto, user: any) {
        const eski = await this.kisi(kisiId), turler = this.modulunTurleri(modul, user);
        const devredilen = new Map<string, { ad: string; isler: string[] }>(), kalan: { tur: DevirTuru; id: string; kod: string; ad: string; neden: string; cakisma: boolean }[] = [];
        for (const [kod, tur] of turler) {
            const secilen = dto.isler.filter(i => i.tur === kod);
            if (!secilen.length) continue;
            const isler = new Map((await tur.kayitlar(kisiId, user)).map(i => [i.id, i]));
            const adaylar = new Map<string | null, Map<string, string>>();
            for (const { id, devralanId } of secilen) {
                const is = isler.get(id);
                if (!is) continue; // Başka biri bu sırada devretti ya da iş bitti; listede artık yoktur.
                try {
                    if (!adaylar.has(is.birim)) adaylar.set(is.birim, new Map((await this.adaylar(tur, is.birim, kisiId)).map(a => [a.id, a.displayName ?? ''])));
                    const yeniAd = adaylar.get(is.birim)!.get(devralanId);
                    if (yeniAd === undefined) throw new BadRequestException('Seçilen kişi bu işi devralamaz.');
                    await tur.devret(is, kisiId, devralanId, dto, user);
                    await this.kayitlar.createLog({ action: 'İş devredildi', details: `${is.kod || is.ad}: ${eski.displayName} yerine ${yeniAd}. Gerekçe: ${dto.gerekce}`, targetType: tur.hedef, targetId: id, user: user.id, ...(kod === 'DENETIM' && { auditId: id }) });
                    const satir = devredilen.get(devralanId) ?? { ad: yeniAd, isler: [] };
                    satir.isler.push(kod);
                    devredilen.set(devralanId, satir);
                } catch (e) {
                    if (!(e instanceof HttpException)) this.logger.error(`İş devredilemedi: ${kod} ${id}`, e as Error);
                    const govde = e instanceof HttpException ? e.getResponse() as { code?: string } : null;
                    kalan.push({ tur: kod, id, kod: is.kod, ad: is.ad, neden: e instanceof HttpException ? e.message : 'İşlem tamamlanamadı.', cakisma: govde?.code === 'TAKVIM_CAKISMASI' });
                }
            }
        }
        await this.bildir(modul, eski.displayName ?? '', devredilen, user);
        return { devredilen: [...devredilen.values()].reduce((t, d) => t + d.isler.length, 0), kalan };
    }

    /** Devralan kişiye tek bildirim gider. Denetim ve etik kendi görevlendirme bildirimini ayrıca gönderir. */
    private async bildir(modul: EkipModulu, eskiAd: string, devredilen: Map<string, { isler: string[] }>, user: any) {
        for (const [userId, { isler }] of devredilen) {
            const kalan = isler.filter(t => t !== 'DENETIM' && t !== 'ETIK').length;
            if (!kalan || userId === user.id) continue;
            const birimde = isler.some(t => t === 'EKSIKLIK' || t === 'UYARI');
            await this.bildirimler.create({
                userId, title: 'Size iş devredildi', description: `${eskiAd} üzerindeki ${kalan} iş size devredildi.`, type: 'info', category: 'Görev', module: modul.toLowerCase(), link: birimde ? '/portal' : `/${modul.toLowerCase()}/profile`,
            });
        }
    }
}
