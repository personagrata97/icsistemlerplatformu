import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { yetkiliMi } from '../../auth/permission.util';
import { gecikmis, yaklasan } from '../../common/aksiyon';
import { gunAnahtari, isGunuSayisi } from '../../common/is-gunu';
import { islemAdi, moduldekiTurler } from '../../common/logs/log-catalog';
import { PrismaService } from '../../common/prisma.service';
import { IMZA, ImzaService } from '../../imza/imza.service';
import { EkipService } from '../../ekip/ekip.service';
import { IZIN } from '../../ekip/izin.dto';
import { doneminDenetimi, gorulebilirBulgu, gorulebilirDenetim } from '../audit-access.util';
import { BEKLEYEN_BEYAN } from '../beyan';
import { EKIP_ROLU } from '../denetim-ekibi';
import { KAGIT, kagitKosulu } from '../kagit/kagit-akisi';
import { DENETIM, DENETIM_ETKIN } from '../denetim-durumu';
import { ACIK_SAYILMAYAN, BULGU, SONUCLANMIS } from '../finding-workflow';
import { BELGE_TALEBI, talepYolu } from '../yazisma/belge-talebi';
import { PLAN } from '../plan/plan-akisi';
import { PROGRAM } from '../program/program-akisi';

/** Kullanıcının üzerindeki iş: neyi, hangi durumda, nerede */
export interface PanelIsi { id: string; tur: 'Bulgu' | 'Denetim' | 'Çalışma Programı' | 'Çalışma Kâğıdı' | 'Denetim Planı' | 'İmza' | 'İzin Talebi' | 'Efor' | 'Eğitim' | 'Belge Talebi'; kod: string | null; baslik: string; aciklama: string | null; durum: string; yol: string }

/** Bir sekmede gösterilen iş sayısı; toplamı ayrıca verilir. */
const EN_COK = 8;
const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'] as const;
const yilAraligi = (yil: number) => ({ gte: new Date(`${yil}-01-01T00:00:00+03:00`), lt: new Date(`${yil + 1}-01-01T00:00:00+03:00`) });
const yili = (t: Date) => new Date(t.getTime() + 3 * 3600_000).getUTCFullYear();
const ayi = (t: Date) => new Date(t.getTime() + 3 * 3600_000).getUTCMonth();

@Injectable()
export class PanelService {
    constructor(private prisma: PrismaService, private ekip: EkipService, private imzalar: ImzaService) { }

    /** Her sayı, kullanıcının listelerde görebildiği kayıtlardan çıkar. */
    async panel(user: any, yil?: number) {
        const bulgu: Prisma.FindingWhereInput = { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] };
        const denetim: Prisma.AuditWhereInput = { AND: [{ isDeleted: false }, gorulebilirDenetim(user)] };
        const yilBulgusu: Prisma.FindingWhereInput = { AND: [bulgu, { status: { notIn: [BULGU.TASLAK, BULGU.SILME_ONAYINDA] } }, ...(yil ? [{ created_at: yilAraligi(yil) }] : [])] };
        const yilDenetimi: Prisma.AuditWhereInput = {
            AND: [denetim, { status: { notIn: [DENETIM.TASLAK, DENETIM.IPTAL, DENETIM.SILME_ONAYINDA] } }, ...(yil ? [doneminDenetimi(yilAraligi(yil).gte, new Date(yilAraligi(yil).lt.getTime() - 1))] : [])],
        };
        const grafikYili = yil ?? yili(new Date());

        const [durumlar, sahada, geciken, yaklasanAksiyon, denetimler, sonuclar, riskler, oncelikli, aylik, yillar, isler, sonBulgular, islemler] = await Promise.all([
            this.prisma.finding.groupBy({ by: ['status'], where: bulgu, _count: true }),
            this.prisma.audit.count({ where: { AND: [denetim, { status: DENETIM.SAHADA }] } }),
            this.prisma.findingAction.count({ where: { AND: [{ finding: bulgu }, gecikmis()] } }),
            this.prisma.findingAction.count({ where: { AND: [{ finding: bulgu }, yaklasan()] } }),
            this.prisma.audit.findMany({ where: yilDenetimi, select: { status: true, actualStartDate: true, actualEndDate: true } }),
            this.prisma.finding.groupBy({ by: ['status'], where: yilBulgusu, _count: true }),
            this.prisma.finding.groupBy({ by: ['risk'], where: yilBulgusu, _count: true }),
            this.prisma.finding.count({ where: { AND: [yilBulgusu, { risk: { in: ['Kritik', 'Yüksek'] }, status: { notIn: ACIK_SAYILMAYAN } }] } }),
            this.aylik(bulgu, grafikYili),
            this.yillar(bulgu, denetim),
            this.isler(user, bulgu, denetim),
            this.prisma.finding.findMany({ where: bulgu, take: 5, orderBy: { created_at: 'desc' }, select: { id: true, code: true, title: true, department: true, status: true, dueDate: true } }),
            yetkiliMi(user, 'AUDIT:LOG_VIEW') ? this.prisma.auditLog.findMany({
                where: { targetType: { in: moduldekiTurler('audit') }, kind: { not: 'view' } }, take: 5, orderBy: { sequence: 'desc' }, select: { id: true, action: true, user: true, date: true, details: true },
            }) : null,
        ]);
        const say = (...d: string[]) => durumlar.filter(x => d.includes(x.status)).reduce((t, x) => t + x._count, 0);
        const toplam = (l: { _count: number }[]) => l.reduce((t, x) => t + x._count, 0);
        const biten = denetimler.filter(d => d.status === DENETIM.TAMAMLANDI);
        const sureler = biten.filter(d => d.actualStartDate && d.actualEndDate).map(d => isGunuSayisi(d.actualStartDate!, d.actualEndDate!));

        return {
            aksiyonlar: {
                sahada, revizyon: say(BULGU.REVIZYON), onay: say(BULGU.GOZETIMDE, BULGU.MUDURDE), mutabakat: say(BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI),
                dogrulama: say(BULGU.DOGRULAMADA), geciken, yaklasan: yaklasanAksiyon,
            },
            gostergeler: {
                denetim: denetimler.length, bitenDenetim: biten.length, bulgu: toplam(sonuclar), sonuclananBulgu: toplam(sonuclar.filter(s => SONUCLANMIS.includes(s.status))), oncelikli,
                ortalamaSure: sureler.length ? Math.round(sureler.reduce((t, s) => t + s, 0) / sureler.length) : null,
                risk: Object.fromEntries(RISKLER.map(r => [r, riskler.find(x => x.risk === r)?._count ?? 0])),
            },
            grafikYili, aylik, yillar, isler, sonBulgular,
            islemler: islemler?.map(({ action, ...k }) => ({ ...k, islem: islemAdi(action) })) ?? null,
        };
    }

    /** Yönetici paneli: ana panelin verisine ekibin iş yükü, izinleri, beyanları ve silme talepleri eklenir. */
    async yonetici(user: any, yil?: number) {
        const denetim: Prisma.AuditWhereInput = { AND: [{ isDeleted: false }, gorulebilirDenetim(user)] };
        const [panel, surenler, personel, silinecekDenetim, silinecekBulgu] = await Promise.all([
            this.panel(user, yil),
            this.prisma.audit.findMany({
                where: { AND: [denetim, { status: DENETIM.SAHADA }] }, orderBy: { created_at: 'desc' },
                select: {
                    id: true, auditCode: true, title: true, type: true, status: true, department: true, supervisorId: true, actualStartDate: true, actualEndDate: true, plannedStartDate: true, plannedEndDate: true,
                    AuditableUnit: { select: { name: true } }, teamMembers: { where: { aktif: true }, select: { userId: true, rol: true } },
                },
            }),
            this.personel(),
            yetkiliMi(user, 'AUDIT:DELETE_APPROVE') ? this.prisma.audit.findMany({ where: { status: DENETIM.SILME_ONAYINDA, AND: gorulebilirDenetim(user) }, select: { id: true, auditCode: true, title: true, deletionReason: true, deletionComment: true } }) : [],
            yetkiliMi(user, 'AUDIT:DELETE_APPROVE') ? this.prisma.finding.findMany({ where: { status: BULGU.SILME_ONAYINDA, AND: gorulebilirBulgu(user) }, select: { id: true, code: true, title: true, deletionReason: true, deletionComment: true } }) : [],
        ]);
        return {
            ...panel,
            surenDenetimler: surenler.slice(0, 5).map(d => ({ id: d.id, auditCode: d.auditCode, title: d.title, type: d.type, status: d.status, birim: d.AuditableUnit?.name ?? d.department })),
            silmeTalepleri: [...silinecekDenetim.map(({ auditCode, ...d }) => ({ ...d, code: auditCode, type: 'Audit' })), ...silinecekBulgu.map(b => ({ ...b, type: 'Finding' }))],
            personel: personel.map(({ leaves, declarations, ...k }) => {
                const gorevler = surenler.flatMap(d => {
                    const rol = d.supervisorId === k.id ? EKIP_ROLU.GOZETIM : d.teamMembers.find(u => u.userId === k.id)?.rol;
                    return rol ? [{ auditId: d.id, title: d.title, role: rol === EKIP_ROLU.GOZETIM ? 'Gözetim Sorumlusu' : 'Müfettiş', gozetim: rol === EKIP_ROLU.GOZETIM, startDate: d.actualStartDate ?? d.plannedStartDate, endDate: d.actualEndDate ?? d.plannedEndDate }] : [];
                });
                return {
                    ...k, gorevler,
                    izinli: leaves.length > 0,
                    declarations: declarations.map(b => ({ id: b.id, status: b.status, year: b.year, hasConflict: b.hasConflict, createdAt: b.declaredAt ?? b.created_at, audit: b.audit })),
                };
            }),
        };
    }

    private async personel() {
        const ekip = (await this.ekip.liste('AUDIT')).filter(k => k.isActive).map(k => k.id);
        const bugun = new Date(`${gunAnahtari(new Date(Date.now() + 3 * 3600_000))}T00:00:00Z`);
        return this.prisma.user.findMany({
            where: { id: { in: ekip } }, orderBy: { displayName: 'asc' },
            select: {
                id: true, displayName: true, title: true,
                leaves: { where: { isDeleted: false, status: IZIN.ONAYLI, startDate: { lte: bugun }, endDate: { gte: bugun } }, select: { id: true } },
                declarations: {
                    where: { status: { in: BEKLEYEN_BEYAN } }, orderBy: { created_at: 'desc' },
                    select: {
                        id: true, status: true, year: true, hasConflict: true, declaredAt: true, created_at: true, audit: { select: { id: true, auditCode: true, title: true } },
                    },
                },
            },
        });
    }

    /** Yıl içinde açılan ve sonuçlanan bulgular. Sonuçlanma günü: doğrulama, risk kabulü, ikisi de yoksa son değişiklik. */
    private async aylik(bulgu: Prisma.FindingWhereInput, yil: number) {
        const kayitlar = await this.prisma.finding.findMany({
            where: { AND: [bulgu, { status: { not: BULGU.TASLAK } }, { OR: [{ created_at: yilAraligi(yil) }, { status: { in: SONUCLANMIS } }] }] },
            select: { status: true, created_at: true, verifiedAt: true, riskAcceptedAt: true, updated_at: true },
        });
        const aylar = Array.from({ length: 12 }, (_, i) => ({ ay: new Date(Date.UTC(yil, i, 15)).toLocaleString('tr-TR', { month: 'short' }), acilan: 0, sonuclanan: 0 }));
        for (const k of kayitlar) {
            if (yili(k.created_at) === yil) aylar[ayi(k.created_at)].acilan++;
            const bitis = SONUCLANMIS.includes(k.status) ? k.verifiedAt ?? k.riskAcceptedAt ?? k.updated_at : null;
            if (bitis && yili(bitis) === yil) aylar[ayi(bitis)].sonuclanan++;
        }
        return aylar;
    }

    private async yillar(bulgu: Prisma.FindingWhereInput, denetim: Prisma.AuditWhereInput) {
        const [b, d] = await Promise.all([
            this.prisma.finding.aggregate({ where: bulgu, _min: { created_at: true } }),
            this.prisma.audit.aggregate({ where: denetim, _min: { created_at: true, plannedStartDate: true, actualStartDate: true } }),
        ]);
        const bugun = yili(new Date());
        const ilk = Math.min(bugun, ...[b._min.created_at, d._min.created_at, d._min.plannedStartDate, d._min.actualStartDate].filter((t): t is Date => !!t).map(yili));
        return Array.from({ length: bugun - ilk + 1 }, (_, i) => bugun - i);
    }

    /** Kullanıcının kararını, düzeltmesini ya da çalışmasını bekleyen kayıtlar. Kendi hazırladığı kayıt onayına düşmez. */
    /** Çalışma Alanım ekranı aynı iş listesini gösterir. */
    islerim(user: any) {
        return this.isler(user, { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] }, { AND: [{ isDeleted: false }, gorulebilirDenetim(user)] });
    }

    private async isler(user: any, bulgu: Prisma.FindingWhereInput, denetim: Prisma.AuditWhereInput) {
        const id = String(user?.id ?? '');
        const [gozetim, bulguOnay, programKontrol, programOnay, denetimOnay, planOnay] = [
            yetkiliMi(user, 'AUDIT:FINDING_SUPERVISE'), yetkiliMi(user, 'AUDIT:FINDING_APPROVE'), yetkiliMi(user, 'AUDIT:PROGRAM_SUPERVISE'),
            yetkiliMi(user, 'AUDIT:PROGRAM_APPROVE'), yetkiliMi(user, 'AUDIT:AUDIT_APPROVE'), yetkiliMi(user, 'AUDIT:PLAN_APPROVE'),
        ];
        const gozetimimde: Prisma.AuditWhereInput = { OR: [{ supervisorId: id }, { teamMembers: { some: { userId: id, aktif: true, rol: EKIP_ROLU.GOZETIM } } }] };
        const benDegil = (...alanlar: string[]) => alanlar.map(a => ({ OR: [{ [a]: null }, { [a]: { not: id } }] }));
        const bulguSecimi = { id: true, code: true, title: true, department: true, status: true, updated_at: true } as const;
        const programSecimi = { id: true, baslik: true, onayDurumu: true, revisionNote: true, auditId: true, updatedAt: true, audit: { select: { auditCode: true, title: true } } } as const;
        const kagitSecimi = { id: true, title: true, status: true, auditId: true, updated_at: true, audit: { select: { auditCode: true, title: true } } } as const;
        const denetimSecimi = { id: true, auditCode: true, title: true, status: true, department: true, updated_at: true, AuditableUnit: { select: { name: true } } } as const;
        const eski = { updated_at: 'asc' } as const;

        const [oBulgu, oProgram, oDenetim, oKagit, oPlan, dBulgu, dProgram, dKagit, dTalep, gorevler] = await Promise.all([
            this.prisma.finding.findMany({
                where: {
                    AND: [bulgu, ...benDegil('createdById', 'submittedById', 'assignedUserId'), { OR: [
                        { status: BULGU.GOZETIMDE, ...(!gozetim && { audit: gozetimimde }) },
                        ...(bulguOnay ? [{ status: BULGU.MUDURDE, AND: benDegil('supervisorId') }] : []),
                    ] }],
                }, orderBy: eski, select: bulguSecimi,
            }),
            this.prisma.auditProgram.findMany({
                where: {
                    audit: denetim, AND: [...benDegil('createdById', 'submittedById', 'sorumluId'), { OR: [
                        { onayDurumu: PROGRAM.KONTROLDE, ...(!programKontrol && { audit: gozetimimde }) },
                        ...(programOnay ? [{ onayDurumu: PROGRAM.MUDURDE, AND: benDegil('kontrolEdenId') }] : []),
                    ] }],
                }, orderBy: { updatedAt: 'asc' }, select: programSecimi,
            }),
            this.prisma.audit.findMany({
                where: {
                    AND: [denetim, { teamMembers: { none: { userId: id, aktif: true, rol: { not: EKIP_ROLU.GOZETIM } } } }, { OR: [
                        { status: DENETIM.INCELEMEDE, ...(!gozetim && gozetimimde) },
                        ...(denetimOnay ? [{ status: DENETIM.MUDURDE }] : []),
                    ] }],
                }, orderBy: eski, select: denetimSecimi,
            }),
            this.prisma.auditWorkpaper.findMany({
                where: { ...kagitKosulu, status: { in: [KAGIT.TASLAK, KAGIT.INCELENDI] }, AND: benDegil('preparerId', 'reviewerId'), audit: { AND: [denetim, gozetimimde, { status: { in: [DENETIM.SAHADA, DENETIM.INCELEMEDE] } }] } },
                orderBy: eski, select: kagitSecimi,
            }),
            planOnay ? this.prisma.auditPlan.findMany({ where: { status: PLAN.ONAYDA, AND: benDegil('submittedById') }, orderBy: eski, select: { id: true, title: true, kind: true, status: true, updated_at: true } }) : [],
            this.prisma.finding.findMany({
                where: { AND: [bulgu, { status: { in: [BULGU.REVIZYON, BULGU.BIRIM_YANITLADI, BULGU.DOGRULAMADA] } }, { OR: [{ assignedUserId: id }, { assignedUserId: null, OR: [{ submittedById: id }, { createdById: id }] }] }] },
                orderBy: eski, select: bulguSecimi,
            }),
            this.prisma.auditProgram.findMany({ where: { audit: denetim, onayDurumu: PROGRAM.REVIZYON, OR: [{ sorumluId: id }, { sorumluId: null, createdById: id }] }, orderBy: { updatedAt: 'asc' }, select: programSecimi }),
            this.prisma.auditWorkpaper.findMany({ where: { ...kagitKosulu, status: KAGIT.REVIZYON, preparerId: id, audit: denetim }, orderBy: eski, select: kagitSecimi }),
            // Birimin yanıtladığı belge talebi, denetimi yapanın incelemesini bekler.
            this.prisma.belgeTalebi.findMany({
                where: { durum: BELGE_TALEBI.INCELENIYOR, audit: { AND: [denetim, { teamMembers: { some: { userId: id, aktif: true, rol: { not: EKIP_ROLU.GOZETIM } } } }] } },
                orderBy: { gonderimTarihi: 'asc' }, select: { id: true, auditId: true, ad: true, birim: true, durum: true, updated_at: true, audit: { select: { auditCode: true } } },
            }),
            this.prisma.audit.findMany({
                where: { AND: [denetim, { status: { in: DENETIM_ETKIN } }, { OR: [{ supervisorId: id }, { teamMembers: { some: { userId: id, aktif: true } } }] }] }, orderBy: { plannedEndDate: 'asc' }, select: denetimSecimi,
            }),
        ]);
        const deImza = (await this.imzalar.bekleyenler(user, 'audit')).map(b => ({ id: b.id, tur: 'İmza' as const, kod: null, baslik: b.ad, aciklama: null, durum: IMZA.BEKLIYOR, yol: b.yol, t: b.tarih }));
        const sekme = (...gruplar: (PanelIsi & { t: Date })[][]) => {
            const hepsi = gruplar.flat().sort((a, b) => a.t.getTime() - b.t.getTime());
            return { toplam: hepsi.length, kayitlar: hepsi.slice(0, EN_COK).map(({ t, ...k }) => k as PanelIsi) };
        };
        const deBulgu = (l: typeof oBulgu) => l.map(b => ({ id: b.id, tur: 'Bulgu' as const, kod: b.code, baslik: b.title, aciklama: b.department, durum: b.status, yol: `/audit/findings/${b.id}`, t: b.updated_at }));
        const deProgram = (l: typeof oProgram) => l.map(p => ({ id: p.id, tur: 'Çalışma Programı' as const, kod: p.audit.auditCode, baslik: p.baslik, aciklama: p.audit.title, durum: p.onayDurumu, yol: `/audit/audits/${p.auditId}?tab=audit_program`, t: p.updatedAt }));
        const deKagit = (l: typeof oKagit) => l.map(k => ({ id: k.id, tur: 'Çalışma Kâğıdı' as const, kod: k.audit.auditCode, baslik: k.title, aciklama: k.audit.title, durum: k.status, yol: `/audit/audits/${k.auditId}?tab=attachments`, t: k.updated_at }));
        const deDenetim = (l: typeof oDenetim) => l.map(d => ({ id: d.id, tur: 'Denetim' as const, kod: d.auditCode, baslik: d.title, aciklama: d.AuditableUnit?.name ?? d.department, durum: d.status, yol: `/audit/audits/${d.id}`, t: d.updated_at }));
        const dePlan = oPlan.map(p => ({ id: p.id, tur: 'Denetim Planı' as const, kod: null, baslik: p.title, aciklama: p.kind, durum: p.status, yol: `/audit/plan/${p.id}`, t: p.updated_at }));
        const gorev = deDenetim(gorevler);
        return {
            onay: sekme(deBulgu(oBulgu), deProgram(oProgram), deDenetim(oDenetim), deKagit(oKagit), dePlan, await this.ekip.onayBekleyenler('AUDIT', user)),
            calisma: sekme(deImza, deBulgu(dBulgu), deProgram(dProgram), deKagit(dKagit), dTalep.map(t => ({ id: t.id, tur: 'Belge Talebi' as const, kod: t.audit.auditCode, baslik: t.ad, aciklama: t.birim, durum: t.durum, yol: talepYolu(t), t: t.updated_at }))),
            gorev: { toplam: gorev.length, kayitlar: gorev.slice(0, EN_COK).map(({ t, ...k }) => k as PanelIsi) },
        };
    }
}
