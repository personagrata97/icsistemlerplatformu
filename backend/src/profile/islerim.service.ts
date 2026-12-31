import { Injectable } from '@nestjs/common';
import { RISK_KANITI } from '../alert-system/alert.service';
import { UYARI, UYARI_ADI, UYARI_BITTI } from '../alert-system/uyari-akisi';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit/audit-access.util';
import { DENETIM } from '../audit/denetim-durumu';
import { ETIK } from '../audit/etik-akisi';
import { gorebilir } from '../audit/etik-gizlilik';
import { ACIK_SAYILMAYAN } from '../audit/finding-workflow';
import { PanelService, type PanelIsi } from '../audit/panel/panel.service';
import { yetkiliMi } from '../auth/permission.util';
import { AKSIYON_ADI, AKSIYON_BITTI } from '../common/aksiyon';
import { PrismaService } from '../common/prisma.service';
import { EkipService } from '../ekip/ekip.service';
import { AKTIF } from '../control/kontrol';
import { DEGERLENDIRME } from '../control/degerlendirme-akisi';
import { EKSIKLIK, EKSIKLIK_ADI, EKSIKLIK_BITTI } from '../control/eksiklik-akisi';
import { AKSIYON_KANITI, GECIKME } from '../control/eksiklik.service';
import { TEST, TEST_ADI } from '../control/test-akisi';
import { RISK_KABULU, RISK_KABULU_ADI, TALEP_SURUYOR } from '../risk-kabulu/risk-kabulu-akisi';
import { ESLESME, ESLESME_ADI, ESLESME_BEKLEYEN } from '../sanction/eslesme/eslesme-akisi';
import { INCELEME, INCELEME_ADI, NEDEN } from '../sanction/inceleme/inceleme-akisi';
import { VAKA, VAKA_ADI, VAKA_BITTI } from '../sanction/vaka/vaka-akisi';
import { uyariAdi } from '../sanction/vaka/vaka.service';
import { ImzaService } from '../imza/imza.service';

export type IsModulu = 'audit' | 'control' | 'risk' | 'sanction';
/** Kişinin üzerindeki iş; panel ile aynı biçimdedir. */
export type Is = Omit<PanelIsi, 'tur'> & { tur: string };
/** Kişinin sorumlu olduğu ya da işlem yaptığı kayıt */
export interface Kaydim { id: string; tur: string; kod: string | null; baslik: string; birim: string | null; risk: string | null; durum: string; termin: Date | null; bitti: boolean; yol: string }
type Tarihli = Is & { t: Date };

/** Listede bir kez okunan kayıt sayısı; sınır aşılırsa ekranda söylenir. */
const EN_COK = 500, SEKMEDE = 8;

const sekme = (...gruplar: Tarihli[][]) => {
    const hepsi = gruplar.flat().sort((a, b) => a.t.getTime() - b.t.getTime());
    return { toplam: hepsi.length, kayitlar: hepsi.slice(0, SEKMEDE).map(({ t: _, ...i }): Is => i) };
};

/** Çalışma Alanım ekranının iş listesi ve kayıtları. Her modül aynı üç sekmeyi doldurur: onay, tamamlanacak iş, süren görev. */
@Injectable()
export class IslerimService {
    constructor(private readonly prisma: PrismaService, private readonly panel: PanelService, private readonly imzalar: ImzaService, private readonly ekip: EkipService) { }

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
            this.prisma.ethicsReport.findMany({ where: { AND: [gorebilir(id), { assigneeId: id }] }, orderBy: { created_at: 'desc' }, take: EN_COK, select: { id: true, recordNo: true, type: true, status: true } }),
        ]);
        const kayitlar: Kaydim[] = [
            ...denetimler.map(d => ({ id: d.id, tur: 'Denetim', kod: d.auditCode, baslik: d.title, birim: d.AuditableUnit?.name ?? d.department, risk: d.riskLevel, durum: d.status, termin: d.plannedEndDate, bitti: ([DENETIM.TAMAMLANDI, DENETIM.IPTAL] as string[]).includes(d.status), yol: `/audit/audits/${d.id}` })),
            ...bulgular.map(b => ({ id: b.id, tur: 'Bulgu', kod: b.code, baslik: b.title, birim: b.department, risk: b.risk, durum: b.status, termin: b.dueDate, bitti: ACIK_SAYILMAYAN.includes(b.status), yol: `/audit/findings/${b.id}` })),
            ...aksiyonlar.map(a => ({ id: a.id, tur: 'Aksiyon', kod: a.finding.code, baslik: a.aksiyonTanimi, birim: a.finding.department, risk: a.finding.risk, durum: AKSIYON_ADI[a.durum] ?? a.durum, termin: a.terminTarihi, bitti: AKSIYON_BITTI.includes(a.durum), yol: `/audit/findings/${a.findingId}` })),
            ...etik.map(e => ({ id: e.id, tur: 'Etik Bildirim', kod: e.recordNo, baslik: e.type, birim: null, risk: null, durum: e.status, termin: null, bitti: e.status === ETIK.KAPANDI, yol: `/audit/ethics/${e.id}` })),
        ];
        return { isler, kayitlar };
    }

    private async kontrol(user: any) {
        const id = user.id as string, karar = yetkiliMi(user, 'CONTROL:DEFICIENCY_DECIDE');
        const kontrol = { select: { code: true, title: true, department: true } };
        // Birimin süresinde yanıtlamadığı eksiklikte de sıra İç Kontroldedir. Risk kabulü istendiyse birim beklenmez.
        const kabulIstenen = (await this.prisma.riskKabulu.findMany({ where: { kaynak: 'KONTROL', durum: { in: TALEP_SURUYOR } }, select: { kayitId: true } })).map(k => k.kayitId);
        const [kanitlar, onaydakiTestler, beyanlar, siradakiler, kontroller, testler, eksikler, imzalar, ekipOnaylari] = await Promise.all([
            karar ? this.prisma.evidence.findMany({ where: { kaynakTuru: AKSIYON_KANITI, dogrulandiMi: false, gecersizMi: false, yukleyenId: { not: id } } }) : [],
            yetkiliMi(user, 'CONTROL:TEST_APPROVE') ? this.prisma.controlTest.findMany({ where: { status: TEST.ONAYDA, testerId: { not: id } }, include: { control: kontrol } }) : [],
            yetkiliMi(user, 'CONTROL:ASSESSMENT_REVIEW') ? this.prisma.controlAssessment.findMany({ where: { status: DEGERLENDIRME.YANITLANDI } }) : [],
            karar ? this.prisma.controlDeficiency.findMany({ where: { OR: [{ status: { in: [EKSIKLIK.YANITLANDI, EKSIKLIK.UST_YONETIMDE] } }, { status: EKSIKLIK.TASLAK, createdById: { not: id } }, { ...GECIKME.YANIT(), id: { notIn: kabulIstenen } }] } }) : [],
            this.prisma.controlItem.findMany({ where: { OR: [{ creatorId: id }, { ownerId: id }] }, orderBy: { code: 'asc' }, take: EN_COK }),
            this.prisma.controlTest.findMany({ where: { testerId: id }, include: { control: kontrol }, orderBy: { testDate: 'desc' }, take: EN_COK }),
            this.prisma.controlDeficiency.findMany({ where: { createdById: id }, include: { aksiyonlar: { select: { durum: true, terminTarihi: true } } }, orderBy: { created_at: 'desc' }, take: EN_COK }),
            this.imzaIsleri(user, 'control'), this.ekip.onayBekleyenler('CONTROL', user),
        ]);
        const aksiyonu = new Map((await this.prisma.controlAction.findMany({ where: { id: { in: kanitlar.map(k => k.kaynakId) } }, include: { eksiklik: { select: { code: true, title: true } } } })).map(a => [a.id, a]));
        const eksiklik = (d: typeof siradakiler[number]): Tarihli => ({ id: d.id, tur: 'Kontrol Eksikliği', kod: d.code, baslik: d.title, aciklama: d.responsibleUnit, durum: EKSIKLIK_ADI[d.status], yol: `/control/deficiencies/${d.id}`, t: d.updated_at });
        const test = (t: typeof testler[number]): Tarihli => ({ id: t.id, tur: 'Kontrol Testi', kod: t.control.code, baslik: t.control.title, aciklama: t.control.department, durum: TEST_ADI[t.status], yol: `/control/testing?id=${t.id}`, t: t.updated_at });
        const termin = (d: typeof eksikler[number]) => d.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum)).map(a => a.terminTarihi).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
        const kayitlar: Kaydim[] = [
            ...eksikler.map(d => ({ id: d.id, tur: 'Kontrol Eksikliği', kod: d.code, baslik: d.title, birim: d.responsibleUnit, risk: d.severity, durum: EKSIKLIK_ADI[d.status], termin: termin(d), bitti: EKSIKLIK_BITTI.includes(d.status), yol: `/control/deficiencies/${d.id}` })),
            ...kontroller.map(k => ({ id: k.id, tur: 'Kontrol', kod: k.code, baslik: k.title, birim: k.department, risk: null, durum: k.status, termin: null, bitti: k.status !== AKTIF, yol: `/control/inventory/${k.id}` })),
            ...testler.map(t => ({ id: t.id, tur: 'Kontrol Testi', kod: t.control.code, baslik: t.control.title, birim: t.control.department, risk: null, durum: TEST_ADI[t.status], termin: null, bitti: t.status === TEST.ONAYLANDI, yol: `/control/testing?id=${t.id}` })),
        ];
        return {
            isler: {
                onay: sekme(
                    kanitlar.flatMap(k => {
                        const a = aksiyonu.get(k.kaynakId);
                        return a ? [{ id: k.id, tur: 'Kanıt', kod: a.eksiklik.code, baslik: k.ad, aciklama: a.eksiklik.title, durum: 'Onay Bekliyor', yol: `/control/deficiencies/${a.deficiencyId}`, t: k.createdAt }] : [];
                    }),
                    onaydakiTestler.map(test),
                    beyanlar.map(b => ({ id: b.id, tur: 'Öz Değerlendirme', kod: null, baslik: b.donem, aciklama: b.department, durum: 'Onay Bekliyor', yol: `/control/rcsa/${b.id}`, t: b.respondedAt ?? b.updated_at })),
                    ekipOnaylari,
                ),
                calisma: sekme(imzalar, siradakiler.map(eksiklik), testler.filter(t => ([TEST.TASLAK, TEST.IADE] as string[]).includes(t.status)).map(test)),
                gorev: sekme(eksikler.filter(d => !EKSIKLIK_BITTI.includes(d.status) && !siradakiler.some(s => s.id === d.id)).map(eksiklik)),
            }, kayitlar,
        };
    }

    private async risk(user: any) {
        const duzenler = yetkiliMi(user, 'RISK:EDIT');
        const [talepler, siradakiler, aksiyonlar, belgeler, kapananlar, ekipOnaylari] = await Promise.all([
            yetkiliMi(user, 'RISK:ACCEPTANCE_REVIEW') ? this.prisma.riskKabulu.findMany({ where: { durum: RISK_KABULU.GORUSTE, isteyenId: { not: user.id }, birim: { notIn: user.birimler ?? [] } } }) : [],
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
            this.ekip.onayBekleyenler('RISK', user),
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
                }), ekipOnaylari),
                calisma: sekme(talepler.map(k => ({ id: k.id, tur: 'Risk Kabulü', kod: k.kayitNo, baslik: k.konu, aciklama: k.birim, durum: RISK_KABULU_ADI[k.durum], yol: `/risk/acceptances/${k.id}`, t: k.asamaTarihi })), siradakiler.map(u => ({ id: u.uyari_id, tur: 'Risk Uyarısı', kod: null, baslik: u.kpi.aciklama ?? u.mesaj ?? '-', aciklama: u.birimId, durum: UYARI_ADI[u.durum] ?? u.durum, yol: `/risk/alerts/${u.uyari_id}`, t: u.tarih }))),
                gorev: sekme(acik.map(a => ({ id: a.id, tur: 'Aksiyon', kod: null, baslik: a.aksiyonTanimi, aciklama: a.uyari.birimId, durum: AKSIYON_ADI[a.durum] ?? a.durum, yol: `/risk/alerts/${a.alertId}`, t: a.terminTarihi }))),
            }, kayitlar,
        };
    }

    /** Müşteri adı yazılmaz; adı görme yetkisi eşleşmenin kendi ekranında denetlenir. */
    private async masak(user: any) {
        const karar = yetkiliMi(user, 'SANCTION:MATCH_DECIDE'), onay = yetkiliMi(user, 'SANCTION:MATCH_APPROVE');
        const kisi = { entity: { select: { adSoyad: true } } } as const;
        const [inceler, kararVerir] = [yetkiliMi(user, 'SANCTION:CASE_WORK'), yetkiliMi(user, 'SANCTION:CASE_DECIDE')];
        const vakaBenim = { OR: [{ sorumluId: user.id }, { onerenId: user.id }, { kararVerenId: user.id }] };
        const [vakalar, acik, onaydakiler, kararlarim, onaylar, dosyalarim] = await Promise.all([
            inceler || kararVerir ? this.prisma.masakVaka.findMany({ where: { OR: [{ durum: { notIn: VAKA_BITTI } }, vakaBenim] }, select: { id: true, no: true, konu: true, durum: true, sorumluId: true, onerenId: true, kararVerenId: true, created_at: true, uyarilar: { select: { kaynak: true, senaryo: true }, orderBy: { created_at: 'desc' }, take: 1 } }, orderBy: { created_at: 'desc' }, take: EN_COK }) : [],
            karar ? this.prisma.sanctionMatch.findMany({ where: { durum: { in: ESLESME_BEKLEYEN } }, include: kisi }) : [],
            onay ? this.prisma.sanctionMatch.findMany({ where: { durum: ESLESME.ONAYDA, onerenId: { not: user.id } }, include: kisi }) : [],
            this.prisma.sanctionMatch.findMany({ where: { OR: [{ kararVerenId: user.id }, { onerenId: user.id }] }, include: kisi, orderBy: { created_at: 'desc' }, take: EN_COK }),
            onay ? this.prisma.musteriIncelemesi.findMany({ where: { durum: INCELEME.ONAYDA, onerenId: { not: user.id } } }) : [],
            this.prisma.musteriIncelemesi.findMany({ where: { OR: [{ sorumluId: user.id }, { onerenId: user.id }, { kararVerenId: user.id }, ...(karar ? [{ sorumluId: null, durum: INCELEME.INCELEMEDE }] : [])] }, orderBy: { created_at: 'desc' }, take: EN_COK }),
        ]);
        const dosya = (d: typeof dosyalarim[number]): Tarihli => ({ id: d.id, tur: 'Müşteri İncelemesi', kod: d.no, baslik: NEDEN[d.neden as keyof typeof NEDEN], aciklama: null, durum: INCELEME_ADI[d.durum], yol: `/sanction/reviews/${d.id}`, t: d.created_at });
        const bekleyenDosya = dosyalarim.filter(d => d.durum === INCELEME.INCELEMEDE && (!d.sorumluId || d.sorumluId === user.id));
        const vaka = (v: typeof vakalar[number]): Tarihli => ({ id: v.id, tur: 'Şüpheli İşlem', kod: v.no, baslik: v.konu, aciklama: v.uyarilar[0] ? uyariAdi(v.uyarilar[0]) : null, durum: VAKA_ADI[v.durum], yol: `/sanction/cases/${v.id}`, t: v.created_at });
        const vakaIs = (...durumlar: string[]) => vakalar.filter(v => durumlar.includes(v.durum));
        const eslesme = (m: typeof acik[number]): Tarihli => ({ id: m.id, tur: 'Liste Eşleşmesi', kod: null, baslik: m.entity.adSoyad, aciklama: `Benzerlik ${m.skor}`, durum: ESLESME_ADI[m.durum] ?? m.durum, yol: `/sanction/results?kayit=${m.id}`, t: m.created_at });
        const kayitlar: Kaydim[] = [
            ...vakalar.filter(v => [v.sorumluId, v.onerenId, v.kararVerenId].includes(user.id)).map(v => ({ id: v.id, tur: 'Şüpheli İşlem', kod: v.no, baslik: v.konu, birim: null, risk: null, durum: VAKA_ADI[v.durum], termin: null, bitti: VAKA_BITTI.includes(v.durum), yol: `/sanction/cases/${v.id}` })),
            ...kararlarim.map(m => ({ id: m.id, tur: 'Liste Eşleşmesi', kod: null, baslik: m.entity.adSoyad, birim: null, risk: null, durum: ESLESME_ADI[m.durum] ?? m.durum, termin: null, bitti: m.durum !== ESLESME.ONAYDA, yol: `/sanction/results?kayit=${m.id}` })),
            ...dosyalarim.filter(d => [d.sorumluId, d.onerenId, d.kararVerenId].includes(user.id)).map(d => ({ id: d.id, tur: 'Müşteri İncelemesi', kod: d.no, baslik: NEDEN[d.neden as keyof typeof NEDEN], birim: null, risk: null, durum: INCELEME_ADI[d.durum], termin: null, bitti: d.durum === INCELEME.SONUCLANDI, yol: `/sanction/reviews/${d.id}` })),
        ];
        return {
            isler: {
                onay: sekme(onaylar.map(dosya), onaydakiler.map(eslesme), kararVerir ? [...vakaIs(VAKA.KARARDA).filter(v => v.onerenId !== user.id), ...vakaIs(VAKA.HAZIR)].map(vaka) : [], await this.ekip.onayBekleyenler('SANCTION', user)),
                calisma: sekme(inceler ? vakaIs(VAKA.INCELEMEDE, VAKA.HAZIRLIK).filter(v => !v.sorumluId || v.sorumluId === user.id).map(vaka) : [], acik.map(eslesme), karar ? bekleyenDosya.map(dosya) : []),
                gorev: sekme(dosyalarim.filter(d => d.durum === INCELEME.ONAYDA && d.onerenId === user.id).map(dosya)),
            }, kayitlar,
        };
    }

    private imzaIsleri = async (user: any, modul: string): Promise<Tarihli[]> => (await this.imzalar.bekleyenler(user, modul)).map(b => ({ id: b.id, tur: 'İmza', kod: null, baslik: b.ad, aciklama: null, durum: 'İmza Bekliyor', yol: b.yol, t: b.tarih }));
}
