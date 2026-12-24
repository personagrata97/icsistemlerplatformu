import { Injectable } from '@nestjs/common';
import { RISK_KANITI } from '../alert-system/alert.service';
import { UYARI, UYARI_ADI, UYARI_BITTI } from '../alert-system/uyari-akisi';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit/audit-access.util';
import { DENETIM } from '../audit/denetim-durumu';
import { ACIK_SAYILMAYAN } from '../audit/finding-workflow';
import { PanelService, type PanelIsi } from '../audit/panel/panel.service';
import { yetkiliMi } from '../auth/permission.util';
import { AKSIYON_ADI, AKSIYON_BITTI } from '../common/aksiyon';
import { PrismaService } from '../common/prisma.service';
import { ImzaService } from '../imza/imza.service';

export type IsModulu = 'audit' | 'control' | 'risk' | 'sanction';
/** Kişinin üzerindeki iş; panel ile aynı biçimdedir. */
export type Is = Omit<PanelIsi, 'tur'> & { tur: string };
/** Kişinin sorumlu olduğu ya da işlem yaptığı kayıt */
export interface Kaydim { id: string; tur: string; kod: string | null; baslik: string; birim: string | null; risk: string | null; durum: string; termin: Date | null; bitti: boolean; yol: string }
type Tarihli = Is & { t: Date };

/** Listede bir kez okunan kayıt sayısı; sınır aşılırsa ekranda söylenir. */
const EN_COK = 500, SEKMEDE = 8;
const EKSIKLIK_BITTI = ['Kapalı', 'Kapatıldı', 'İptal'];
const TEST_SONUCU: Record<string, string> = { ETKIN: 'Etkin', KISMEN_ETKIN: 'Kısmen Etkin', ETKIN_DEGIL: 'Etkin Değil' };
/** frontend/lib/yaptirim.ts ile aynı tutulur. */
const ESLESME: Record<string, string> = { ACIK: 'Yüksek Benzerlik', INCELEMEDE: 'İnceleme Bekliyor', DOGRULANDI: 'Eşleşme Doğrulandı', YANLIS_ESLESME: 'Yanlış Eşleşme' };

const sekme = (...gruplar: Tarihli[][]) => {
    const hepsi = gruplar.flat().sort((a, b) => a.t.getTime() - b.t.getTime());
    return { toplam: hepsi.length, kayitlar: hepsi.slice(0, SEKMEDE).map(({ t: _, ...i }): Is => i) };
};

/** Çalışma Alanım ekranının iş listesi ve kayıtları. Her modül aynı üç sekmeyi doldurur: onay, tamamlanacak iş, süren görev. */
@Injectable()
export class IslerimService {
    constructor(private readonly prisma: PrismaService, private readonly panel: PanelService, private readonly imzalar: ImzaService) { }

    async oku(modul: IsModulu, user: any): Promise<{ isler: Record<'onay' | 'calisma' | 'gorev', { toplam: number; kayitlar: Is[] }>; kayitlar: Kaydim[] }> {
        return modul === 'audit' ? this.denetim(user) : modul === 'control' ? this.kontrol(user) : modul === 'risk' ? this.risk(user) : this.masak(user);
    }

    private async denetim(user: any) {
        const id = user.id as string, benim = { OR: [{ assignedUserId: id }, { submittedById: id }, { createdById: id }] };
        const [isler, denetimler, bulgular, aksiyonlar, etik] = await Promise.all([
            this.panel.islerim(user),
            this.prisma.audit.findMany({
                where: { AND: [{ isDeleted: false }, gorulebilirDenetim(user), { OR: [{ supervisorId: id }, { teamMembers: { some: { userId: id, aktif: true } } }] }] }, orderBy: { created_at: 'desc' }, take: EN_COK,
                select: { id: true, auditCode: true, title: true, department: true, riskLevel: true, status: true, plannedEndDate: true, AuditableUnit: { select: { name: true } } },
            }),
            this.prisma.finding.findMany({
                where: { AND: [{ isDeleted: false }, gorulebilirBulgu(user), benim] }, orderBy: { created_at: 'desc' }, take: EN_COK,
                select: { id: true, code: true, title: true, department: true, risk: true, status: true, dueDate: true },
            }),
            this.prisma.findingAction.findMany({
                where: { finding: { AND: [{ isDeleted: false }, gorulebilirBulgu(user), benim] } }, orderBy: { terminTarihi: 'asc' }, take: EN_COK,
                select: { id: true, aksiyonTanimi: true, durum: true, terminTarihi: true, findingId: true, finding: { select: { code: true, department: true, risk: true } } },
            }),
            this.prisma.ethicsReport.findMany({ where: { assigneeId: id }, orderBy: { created_at: 'desc' }, take: EN_COK, select: { id: true, recordNo: true, type: true, status: true } }),
        ]);
        const kayitlar: Kaydim[] = [
            ...denetimler.map(d => ({ id: d.id, tur: 'Denetim', kod: d.auditCode, baslik: d.title, birim: d.AuditableUnit?.name ?? d.department, risk: d.riskLevel, durum: d.status, termin: d.plannedEndDate, bitti: ([DENETIM.TAMAMLANDI, DENETIM.IPTAL] as string[]).includes(d.status), yol: `/audit/audits/${d.id}` })),
            ...bulgular.map(b => ({ id: b.id, tur: 'Bulgu', kod: b.code, baslik: b.title, birim: b.department, risk: b.risk, durum: b.status, termin: b.dueDate, bitti: ACIK_SAYILMAYAN.includes(b.status), yol: `/audit/findings/${b.id}` })),
            ...aksiyonlar.map(a => ({ id: a.id, tur: 'Aksiyon', kod: a.finding.code, baslik: a.aksiyonTanimi, birim: a.finding.department, risk: a.finding.risk, durum: AKSIYON_ADI[a.durum] ?? a.durum, termin: a.terminTarihi, bitti: AKSIYON_BITTI.includes(a.durum), yol: `/audit/findings/${a.findingId}` })),
            ...etik.map(e => ({ id: e.id, tur: 'Etik Bildirim', kod: e.recordNo, baslik: e.type, birim: null, risk: null, durum: e.status, termin: null, bitti: e.status === 'Kapatıldı', yol: `/audit/ethics?id=${e.id}` })),
        ];
        return { isler, kayitlar };
    }

    private async kontrol(user: any) {
        const id = user.id as string, karar = yetkiliMi(user, 'CONTROL:DEFICIENCY_DECIDE'), beyan = yetkiliMi(user, 'CONTROL:ASSESSMENT_REVIEW');
        const [kanitlar, beyanlar, uyusmazlar, kontroller, testler, eksikler, imzalar] = await Promise.all([
            karar ? this.prisma.controlActionEvidence.findMany({
                where: { approvalStatus: 'BEKLEMEDE', uploadedById: { not: id }, deficiency: { isDeleted: false } }, include: { deficiency: { select: { id: true, code: true, title: true } } },
            }) : [],
            beyan ? this.prisma.controlSelfAssessment.findMany({
                where: { isDeleted: false, OR: [{ verificationResult: null }, { verificationResult: 'BEKLEMEDE' }] }, include: { control: { select: { code: true, title: true } } },
            }) : [],
            karar ? this.prisma.controlDeficiency.findMany({ where: { isDeleted: false, conciliationStatus: 'UYUSMAZLIK', status: { notIn: EKSIKLIK_BITTI } } }) : [],
            this.prisma.controlItem.findMany({ where: { isDeleted: false, OR: [{ creatorId: id }, { owner: user.displayName }] }, orderBy: { code: 'asc' }, take: EN_COK }),
            this.prisma.controlTest.findMany({ where: { isDeleted: false, testerId: id }, include: { control: { select: { code: true, title: true, department: true } } }, orderBy: { testDate: 'desc' }, take: EN_COK }),
            this.prisma.controlDeficiency.findMany({
                where: { isDeleted: false, OR: [{ sentToUnitById: id }, { evaluatedById: id }, { notifiedById: id }, { test: { testerId: id } }] }, orderBy: { created_at: 'desc' }, take: EN_COK,
            }),
            this.imzaIsleri(user, 'control'),
        ]);
        const eksiklik = (d: typeof eksikler[number]): Tarihli => ({ id: d.id, tur: 'Kontrol Eksikliği', kod: d.code, baslik: d.title, aciklama: d.responsibleUnit, durum: d.status, yol: `/control/deficiencies?id=${d.id}`, t: d.updated_at });
        const kayitlar: Kaydim[] = [
            ...eksikler.map(d => ({ id: d.id, tur: 'Kontrol Eksikliği', kod: d.code, baslik: d.title, birim: d.responsibleUnit, risk: d.severity, durum: d.status, termin: d.dueDate, bitti: EKSIKLIK_BITTI.includes(d.status), yol: `/control/deficiencies?id=${d.id}` })),
            ...kontroller.map(k => ({ id: k.id, tur: 'Kontrol', kod: k.code, baslik: k.title, birim: k.department, risk: null, durum: k.status, termin: null, bitti: k.status !== 'Aktif', yol: '/control/inventory' })),
            ...testler.map(t => ({ id: t.id, tur: 'Kontrol Testi', kod: t.control.code, baslik: t.control.title, birim: t.control.department, risk: null, durum: TEST_SONUCU[t.result] ?? t.result, termin: null, bitti: true, yol: '/control/testing' })),
        ];
        return {
            isler: {
                onay: sekme(
                    kanitlar.map(k => ({ id: k.id, tur: 'Kanıt', kod: k.deficiency.code, baslik: k.fileName, aciklama: k.deficiency.title, durum: 'Onay Bekliyor', yol: `/control/deficiencies?id=${k.deficiencyId}`, t: k.uploadedAt })),
                    beyanlar.map(b => ({ id: b.id, tur: 'Öz Değerlendirme', kod: b.control.code, baslik: b.control.title, aciklama: b.department, durum: 'Onay Bekliyor', yol: '/control/rcsa', t: b.created_at })),
                ),
                calisma: sekme(imzalar, uyusmazlar.map(eksiklik)), gorev: sekme(eksikler.filter(d => !EKSIKLIK_BITTI.includes(d.status)).map(eksiklik)),
            }, kayitlar,
        };
    }

    private async risk(user: any) {
        const duzenler = yetkiliMi(user, 'RISK:EDIT');
        const [siradakiler, aksiyonlar, belgeler, kapananlar] = await Promise.all([
            // Sıra Risk Yönetiminde: birime atanacak, yanıtı değerlendirilecek ya da limitin içine döndüğü için kapatılabilecek uyarılar
            duzenler ? this.prisma.uyari.findMany({
                where: { OR: [{ durum: { in: [UYARI.ACIK, UYARI.YANITLANDI] } }, { durum: { notIn: UYARI_BITTI }, normaleDonme: { not: null } }] }, include: { kpi: { select: { aciklama: true } } },
            }) : [],
            this.prisma.riskAction.findMany({
                where: { olusturanId: user.id, uyari: { durum: { not: UYARI.ARSIV } } }, orderBy: { terminTarihi: 'asc' }, take: EN_COK,
                include: { uyari: { select: { birimId: true, risk_seviyesi: true, kpi: { select: { aciklama: true } } } } },
            }),
            duzenler ? this.prisma.evidence.findMany({ where: { kaynakTuru: RISK_KANITI, dogrulandiMi: false, gecersizMi: false, yukleyenId: { not: user.id } } }) : [],
            this.prisma.uyari.findMany({ where: { kapatanId: user.id }, include: { kpi: { select: { aciklama: true } } }, orderBy: { tarih: 'desc' }, take: EN_COK }),
        ]);
        const aksiyonu = new Map((await this.prisma.riskAction.findMany({ where: { id: { in: belgeler.map(b => b.kaynakId) } }, select: { id: true, alertId: true, aksiyonTanimi: true } })).map(a => [a.id, a]));
        const acik = aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum));
        const kayitlar: Kaydim[] = [
            ...aksiyonlar.map(a => ({ id: a.id, tur: 'Aksiyon', kod: null, baslik: a.aksiyonTanimi, birim: a.uyari.birimId, risk: a.uyari.risk_seviyesi, durum: AKSIYON_ADI[a.durum] ?? a.durum, termin: a.terminTarihi, bitti: AKSIYON_BITTI.includes(a.durum), yol: `/risk/alerts/${a.alertId}` })),
            ...kapananlar.map(u => ({ id: u.uyari_id, tur: 'Risk Uyarısı', kod: null, baslik: u.kpi.aciklama ?? u.mesaj ?? '-', birim: u.birimId, risk: u.risk_seviyesi, durum: UYARI_ADI[u.durum] ?? u.durum, termin: null, bitti: true, yol: `/risk/alerts/${u.uyari_id}` })),
        ];
        return {
            isler: {
                onay: sekme(belgeler.flatMap(b => {
                    const a = aksiyonu.get(b.kaynakId);
                    return a ? [{ id: b.id, tur: 'Kanıt', kod: null, baslik: b.ad, aciklama: a.aksiyonTanimi, durum: 'Doğrulama Bekliyor', yol: `/risk/alerts/${a.alertId}`, t: b.createdAt }] : [];
                })),
                calisma: sekme(siradakiler.map(u => ({ id: u.uyari_id, tur: 'Risk Uyarısı', kod: null, baslik: u.kpi.aciklama ?? u.mesaj ?? '-', aciklama: u.birimId, durum: UYARI_ADI[u.durum] ?? u.durum, yol: `/risk/alerts/${u.uyari_id}`, t: u.tarih }))),
                gorev: sekme(acik.map(a => ({ id: a.id, tur: 'Aksiyon', kod: null, baslik: a.aksiyonTanimi, aciklama: a.uyari.birimId, durum: AKSIYON_ADI[a.durum] ?? a.durum, yol: `/risk/alerts/${a.alertId}`, t: a.terminTarihi }))),
            }, kayitlar,
        };
    }

    /** Müşteri adı yazılmaz; adı görme yetkisi eşleşmenin kendi ekranında denetlenir. */
    private async masak(user: any) {
        const adlar = [user.displayName, user.username].filter(Boolean) as string[], karar = yetkiliMi(user, 'SANCTION:MATCH_DECIDE'), onay = yetkiliMi(user, 'SANCTION:MATCH_APPROVE');
        const kisi = { entity: { select: { adSoyad: true } } } as const;
        const [acik, kararlarim, onaylar, dosyalarim] = await Promise.all([
            karar ? this.prisma.sanctionMatch.findMany({ where: { durum: { in: ['ACIK', 'INCELEMEDE'] } }, include: kisi }) : [],
            this.prisma.sanctionMatch.findMany({ where: { karariVeren: { in: adlar } }, include: kisi, orderBy: { kararTarihi: 'desc' }, take: EN_COK }),
            onay ? this.prisma.enhancedDueDiligence.findMany({ where: { ustOnayGerekli: true, ustOnayDurumu: 'BEKLIYOR', inceleyenUser: { notIn: adlar } } }) : [],
            this.prisma.enhancedDueDiligence.findMany({ where: { inceleyenUser: { in: adlar } }, orderBy: { created_at: 'desc' }, take: EN_COK }),
        ]);
        const dosyaDurumu = (d: typeof dosyalarim[number]) => (d.ustOnayGerekli && d.ustOnayDurumu === 'BEKLIYOR' ? 'Onay Bekliyor' : 'Tamamlandı');
        const dosya = (d: typeof dosyalarim[number]): Tarihli => ({ id: d.id, tur: 'Müşteri İncelemesi', kod: null, baslik: d.iddiaTuru, aciklama: d.kaynakAd, durum: 'Onay Bekliyor', yol: '/sanction/edd', t: d.created_at });
        const kayitlar: Kaydim[] = [
            ...kararlarim.map(m => ({ id: m.id, tur: 'Liste Eşleşmesi', kod: null, baslik: m.entity.adSoyad, birim: null, risk: null, durum: ESLESME[m.durum] ?? m.durum, termin: null, bitti: true, yol: '/sanction/results' })),
            ...dosyalarim.map(d => ({ id: d.id, tur: 'Müşteri İncelemesi', kod: null, baslik: d.iddiaTuru, birim: null, risk: null, durum: dosyaDurumu(d), termin: null, bitti: dosyaDurumu(d) !== 'Onay Bekliyor', yol: '/sanction/edd' })),
        ];
        return {
            isler: {
                onay: sekme(onaylar.map(dosya)),
                calisma: sekme(acik.map(m => ({ id: m.id, tur: 'Liste Eşleşmesi', kod: null, baslik: m.entity.adSoyad, aciklama: `Benzerlik %${m.skor}`, durum: ESLESME[m.durum] ?? m.durum, yol: '/sanction/results', t: m.created_at }))),
                gorev: sekme(dosyalarim.filter(d => dosyaDurumu(d) === 'Onay Bekliyor').map(dosya)),
            }, kayitlar,
        };
    }

    private imzaIsleri = async (user: any, modul: string): Promise<Tarihli[]> => (await this.imzalar.bekleyenler(user, modul)).map(b => ({ id: b.id, tur: 'İmza', kod: null, baslik: b.ad, aciklama: null, durum: 'İmza Bekliyor', yol: b.yol, t: b.tarih }));
}
