import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { belgeKur, durumRengi, riskRengi, type BelgeAyari, type Hucre, type Kolon } from '../../common/belge/belge';
import { wordKur, type BelgeYazici } from '../../common/belge/word';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { ORG } from '../../common/org-config';
import { PrismaService } from '../../common/prisma.service';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit-access.util';
import { EKIBIYLE, ekipGorunumu } from '../denetim-ekibi';
import { DENETIM } from '../denetim-durumu';
import { birimeAcikKosulu } from '../finding-visibility';
import { BULGU } from '../finding-workflow';
import { PLAN, PLAN_TURU } from '../plan/plan-akisi';
import { PlanService } from '../plan/plan.service';
import { SamplingService } from '../sampling.service';
import type { BelgeBicimi, YaziBelgesiDto } from './belge.dto';
import { orneklemBelgesi, orneklemListesi } from './orneklem-belgesi';
import { baslikYazimi, yaziParcalari } from './yazi-metni';

export interface HazirBelge { icerik: Buffer; ad: string; bicim: BelgeBicimi }

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const RISK: Kolon = { ad: 'Risk', etiket: riskRengi };
const DURUM: Kolon = { ad: 'Durum', etiket: durumRengi };
const SORUSTURMA_KISILERI = ['İncelenen', 'Bilgisine Başvurulan'];
const tarih = (d?: Date | string | null) => { const t = d ? new Date(d) : null; return t && !isNaN(t.getTime()) ? t.toLocaleDateString('tr-TR') : null; };
const donem = (a?: Date | null, b?: Date | null) => [tarih(a), tarih(b)].filter(Boolean).join(' - ') || null;
const tutar = (n: unknown, birim = 'TRY') => (n === null || n === undefined ? null : `${Number(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${birim === 'TRY' ? 'TL' : birim}`);

/** Denetim sayfasından indirilen belgenin adı denetimin aşamasına göre değişir; frontend/lib/belgeler.ts ile aynı tutulur. */
export const denetimBelgesiAdi = (durum: string, tur: string): string => {
    if (durum === DENETIM.TASLAK || durum === DENETIM.PLANLANDI) return 'Denetim Bildirimi';
    if (durum === DENETIM.SAHADA || durum === DENETIM.INCELEMEDE) return 'Denetim Çalışma Planı';
    return /Raporu$/.test(tur) ? tur : `${tur.replace(/ Denetimi$/, ' Denetim')} Raporu`;
};

/** Teftişin tek kayda bağlı belgeleri. Yalnızca kaydı görebilen kişi indirebilir; her indirme işlem kaydına yazılır. */
@Injectable()
export class DenetimBelgeleriService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly kayitlar: AuditLogService,
        private readonly planlar: PlanService,
        private readonly orneklemler: SamplingService,
    ) { }

    private kur(ayar: BelgeAyari, bicim: BelgeBicimi = 'pdf'): BelgeYazici { return bicim === 'docx' ? wordKur(ayar) : belgeKur(ayar); }

    private imzacilar(ekip: { name: string; title?: string | null }[]) { return ekip.map(u => ({ ad: u.name, unvan: u.title || 'Müfettiş' })); }

    private async ver(b: BelgeYazici, ad: string, kayit: [tur: string, kimlik: string | null], bicim: BelgeBicimi = 'pdf'): Promise<HazirBelge> {
        const icerik = await b.bitir();
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: ad, targetType: kayit[0], targetId: kayit[1] });
        return { icerik, ad, bicim };
    }

    private async denetim(id: string, user: any) {
        const denetim = await this.prisma.audit.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] }, include: { ...EKIBIYLE, AuditableUnit: { select: { name: true } } },
        });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        return { ...denetim, ...ekipGorunumu(denetim), birim: denetim.AuditableUnit?.name || denetim.department || null };
    }

    /** Denetimde bulgusu olan birimler; birime özel nüsha bunlardan biri için hazırlanır. */
    async birimler(id: string, user: any): Promise<string[]> {
        await this.denetim(id, user);
        const l = await this.prisma.finding.findMany({
            where: { AND: [{ auditId: id, isDeleted: false, isConfidential: false, department: { not: null } }, birimeAcikKosulu(), gorulebilirBulgu(user)] }, select: { department: true }, distinct: ['department'],
        });
        return l.map(f => f.department!).filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr'));
    }

    async denetimBelgesi(id: string, user: any, { bicim = 'pdf', birim }: { bicim?: BelgeBicimi; birim?: string } = {}): Promise<HazirBelge> {
        const d = await this.denetim(id, user);
        if (birim && d.isConfidential) throw new BadRequestException('Gizli denetimden birime özel nüsha hazırlanamaz.');
        const bulgular = await this.prisma.finding.findMany({
            where: {
                AND: [
                    { auditId: id, isDeleted: false, status: { notIn: [BULGU.TASLAK, BULGU.SILME_ONAYINDA, BULGU.SILINDI] } }, gorulebilirBulgu(user),
                    // Birime giden nüshada yalnızca birime tebliğ edilmiş bulgular bulunur.
                    ...(birim ? [{ department: birim, isConfidential: false }, birimeAcikKosulu()] : []),
                ],
            },
            include: { conciliation: { select: { response: true } }, findingActions: { orderBy: { terminTarihi: 'asc' } } }, orderBy: { created_at: 'asc' },
        });
        if (birim && !bulgular.length) throw new BadRequestException('Bu birime tebliğ edilmiş bulgu yok.');
        bulgular.sort((a, b) => RISKLER.indexOf(a.risk) - RISKLER.indexOf(b.risk));

        const ad = denetimBelgesiAdi(d.status, d.type), raporMu = /Raporu$/.test(ad);
        const b = this.kur({
            ad: birim ? `${ad} (Birim Nüshası)` : ad, kayit: [d.auditCode, birim ?? d.birim].filter(Boolean).join(' · '), filigran: raporMu && d.status !== DENETIM.TAMAMLANDI && 'TASLAK',
            kapak: {
                konu: birim ?? d.birim, baslik: ad, altBaslik: d.title, no: d.auditCode,
                bilgiler: [['Belge Tarihi', tarih(new Date())], ['Denetim Türü', d.type], ['İncelenen Dönem', d.period], ['Denetim Tarihi', donem(d.actualStartDate ?? d.plannedStartDate, d.actualEndDate ?? d.plannedEndDate)],
                    ['Görevli Müfettişler', d.team.map(u => u.name).join(', ')], ['Gözetim Sorumlusu', d.supervisor]],
            },
        }, bicim);

        const ozet = birim ? null : d.executiveSummary;
        if (raporMu && (bulgular.length || ozet)) {
            b.baslik(birim ? 'Özet' : 'Yönetici Özeti');
            if (ozet) b.paragraf(ozet);
            if (bulgular.length) b.sayilar([{ ad: 'Bulgu', deger: bulgular.length, renk: 'mavi' }, ...RISKLER.slice(0, 3).map(r => ({ ad: `${r} riskli`, deger: bulgular.filter(f => f.risk === r).length, renk: riskRengi(r) }))]);
            if (d.opinion && !birim) b.kutu('Denetim Görüşü', d.opinion);
        }
        const metinler = [['Amaç', d.objective], ['Kapsam', d.scope], ['Yöntem', d.methodology], ['Dayanak', d.criteria]].filter(([, m]) => m);
        if (metinler.length) {
            b.baslik('Denetimin Amacı ve Kapsamı');
            for (const [a, m] of metinler) { b.altBaslik(a!); b.paragraf(m); }
        }
        if (bulgular.length) {
            // Bütün bulgular aynı birimdeyse birim kapakta yazar, her satırda yinelenmez.
            const cokBirimli = new Set(bulgular.map(f => f.department).filter(Boolean)).size > 1;
            b.baslik('Bulgular');
            b.tablo({ kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, RISK, DURUM, 'Termin'], satirlar: bulgular.map(f => [f.code, [f.title, cokBirimli ? f.department : null], f.risk, f.status, tarih(f.dueDate)]), baglar: bulgular.map(f => f.id) });
            b.baslik('Bulguların Ayrıntısı');
            for (const f of bulgular) {
                b.bulgu({
                    anahtar: f.id,
                    baslik: [f.code, f.title].filter(Boolean).join(' · '), etiketler: [[f.risk, riskRengi(f.risk)], [f.status, durumRengi(f.status)]],
                    kunye: [['Birim', cokBirimli ? f.department : null], ['Termin', tarih(f.dueDate)], ['Finansal Etki', f.financialImpact ? tutar(f.financialImpact) : null]],
                    alanlar: [['Tespit', f.description], ['Kriter', f.criteria], ['Kök Neden', f.rootCause], ['Etki', f.effect], ['Öneri', f.recommendation], ['Birim Yanıtı', f.conciliation?.response || f.departmentResponse],
                        ['Aksiyon Planı', f.findingActions.map(a => `${a.aksiyonTanimi} (${[a.sorumlu, tarih(a.terminTarihi)].filter(Boolean).join(', ')})`).join('\n')]],
                });
            }
        } else if (raporMu) { b.baslik('Bulgular'); b.paragraf('Denetim sonucunda bulgu yazılmadı.'); }
        // Bildirimi birim yöneticisi, raporu denetimi yapan bütün müfettişler imzalar. Yöneticinin rapora imzası kurum ayarıdır;
        // gözetim sorumlusunun kontrolü imzayla değil, sistemdeki gözden geçirme kaydıyla belgelenir.
        const yonetici = { unvan: ORG.headTitle }, bildirim = ad === 'Denetim Bildirimi';
        b.imza(bildirim ? [yonetici] : [
            ...this.imzacilar(d.team),
            ...(raporMu && getActiveGovernanceConfig().workflow.managerSignsAuditReport ? [yonetici] : []),
        ]);
        return this.ver(b, [d.auditCode, birim, ad].filter(Boolean).join(' - '), ['Audit', id], bicim);
    }

    /** Denetlenen birimin indirdiği özet; yalnızca kendisine tebliğ edilmiş bulguları içerir. */
    async denetimOzeti(id: string, user: any): Promise<HazirBelge> {
        const d = await this.denetim(id, user);
        const bulgular = await this.prisma.finding.findMany({ where: { AND: [{ auditId: id, isDeleted: false }, gorulebilirBulgu(user), birimeAcikKosulu()] }, orderBy: { created_at: 'asc' } });
        const b = this.kur({ ad: 'Denetim Özeti', kayit: d.auditCode ?? undefined });
        b.belgeBasligi(d.title, 'Denetim Özeti');
        b.bilgi([['Denetim No', d.auditCode], ['Durum', d.status, durumRengi(d.status)], ['Birim', d.birim], ['İncelenen Dönem', d.period]]);
        b.baslik('Birime Tebliğ Edilen Bulgular');
        b.tablo({ kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, RISK, DURUM, 'Termin'], satirlar: bulgular.map(f => [f.code, f.title, f.risk, f.status, tarih(f.dueDate)]), bos: 'Birime tebliğ edilen bulgu yok.' });
        return this.ver(b, `${d.auditCode || 'Denetim'} - Denetim Özeti`, ['Audit', id]);
    }

    async mutabakatFormu(id: string, user: any): Promise<HazirBelge> {
        const f = await this.prisma.finding.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirBulgu(user)] },
            include: { audit: { select: { auditCode: true, title: true } }, conciliation: { select: { response: true, isAgreed: true, signedBy: true, signedAt: true } }, findingActions: { orderBy: { terminTarihi: 'asc' } } },
        });
        if (!f) throw new NotFoundException('Bulgu bulunamadı.');
        const ad = 'Bulgu Mutabakat Formu', c = f.conciliation;
        const b = this.kur({ ad, kayit: [f.code, f.department].filter(Boolean).join(' · ') });
        b.belgeBasligi(f.title, ad);
        b.bilgi([['Bulgu No', f.code], ['Birim', f.department], ['Termin', tarih(f.dueDate)], ['Risk', f.risk, riskRengi(f.risk)], ['Durum', f.status, durumRengi(f.status)], ['Denetim', [f.audit?.auditCode, f.audit?.title].filter(Boolean).join(' · ')]], { sutun: 3 });
        b.baslik('Bulgu');
        b.alanlar([['Tespit', f.description], ['Kriter', f.criteria], ['Kök Neden', f.rootCause], ['Öneri', f.recommendation]]);
        b.baslik('Birim Yanıtı');
        const katildi = c?.isAgreed ?? f.isAgreed;
        b.bilgi([['Birimin Görüşü', katildi === null || katildi === undefined ? null : katildi ? 'Mutabık' : 'Mutabık Değil', katildi ? 'yesil' : 'kirmizi'], ['Yanıt Tarihi', tarih(f.responseDate)]]);
        b.paragraf(c?.response || f.departmentResponse || 'Birim henüz yanıt vermedi.');
        if (f.findingActions.length) {
            b.baslik('Aksiyon Planı');
            b.tablo({ kolonlar: [{ ad: 'Aksiyon', hiza: 'left' }, { ad: 'Sorumlu', hiza: 'left' }, 'Termin'], satirlar: f.findingActions.map(a => [a.aksiyonTanimi, a.sorumlu, tarih(a.terminTarihi)]) });
        }
        b.imza([{ ad: c?.signedBy, unvan: 'Birim Yetkilisi' }, { unvan: 'Müfettiş' }]);
        return this.ver(b, `${f.code || 'Bulgu'} - ${ad}`, ['Finding', id]);
    }

    /** Soruşturma ya da inceleme raporu. Bildirimde bulunan kişi rapora yazılmaz. */
    async sorusturmaRaporu(id: string, user: any, bicim: BelgeBicimi = 'pdf'): Promise<HazirBelge> {
        const d = await this.denetim(id, user), ad = `${d.type.replace(/ Raporu$/, '')} Raporu`;
        const b = this.kur({
            ad, kayit: d.auditCode ?? undefined, filigran: d.status !== DENETIM.TAMAMLANDI && 'TASLAK',
            kapak: { konu: d.title, baslik: ad, no: d.auditCode, bilgiler: [['Belge Tarihi', tarih(new Date())], ['Görevli Müfettişler', d.team.map(u => u.name).join(', ')], ['Gözetim Sorumlusu', d.supervisor]] },
        }, bicim);
        b.baslik('Olay Bilgileri');
        b.bilgi([['Olay Türü', d.fraudType], ['Zarar Tutarı', tutar(d.financialImpact, d.currency ?? 'TRY')], ['Disiplin Önerisi', d.disciplinaryAction]]);
        let kisiler: { name: string; title: string; role: string }[] = [];
        try { const k = JSON.parse(d.involvedParties || '[]'); if (Array.isArray(k)) kisiler = k.filter(x => SORUSTURMA_KISILERI.includes(x?.role)); } catch { /* eski serbest metin kayıt */ }
        if (kisiler.length) {
            b.baslik('Dosyadaki Kişiler');
            b.tablo({ kolonlar: [{ ad: 'Adı Soyadı', hiza: 'left' }, { ad: 'Ünvanı', hiza: 'left' }, 'Rolü'], satirlar: kisiler.map(k => [k.name, k.title, k.role]) });
        }
        for (const [bolum, m] of [['Olay ve İddialar', d.investigationSummary], ['İnceleme ve Tespitler', d.investigationFindings], ['Sonuç ve Kanaat', d.investigationOpinion]] as const) {
            if (m) { b.baslik(bolum); b.paragraf(m); }
        }
        b.imza(this.imzacilar(d.team));
        return this.ver(b, [d.auditCode, ad].filter(Boolean).join(' - '), ['Audit', id], bicim);
    }

    async yazi(id: string, dto: YaziBelgesiDto, user: any): Promise<HazirBelge> {
        const d = await this.denetim(id, user);
        const b = belgeKur({ ad: dto.ad, kayit: `Tarih: ${tarih(dto.tarih || new Date())}` });
        const parcalar = yaziParcalari(dto.metin);
        parcalar.forEach((p, i) => {
            if (p.tur === 'kunye') b.bilgi(p.satirlar);
            else if (p.tur === 'baslik') b.altBaslik(baslikYazimi(p.metin));
            else if (p.tur === 'madde') { if (parcalar[i - 1]?.tur !== 'madde') { const l: string[] = []; for (let j = i; parcalar[j]?.tur === 'madde'; j++) l.push((parcalar[j] as { metin: string }).metin); b.maddeler(l); } }
            // Hitap ilk satırda, imza son satırdadır
            else b.paragraf(p.metin, i === 0 ? { yazi: 'Y' } : i === parcalar.length - 1 ? { yazi: 'Y', hiza: 'right' } : {});
        });
        return this.ver(b, `${d.auditCode || 'Denetim'} - ${dto.ad}`, ['Audit', id]);
    }

    /** Yönetim Kurulu onayına sunulan denetim planı */
    async plan(id: string, user: any): Promise<HazirBelge> {
        const [plan, fark] = [await this.planlar.getir(id, user), await this.planlar.karsilastir(id, user)];
        const cokYillik = plan.kind === PLAN_TURU.COK_YILLIK, gun = plan.satirlar.reduce((t, s) => t + s.plannedDays, 0);
        const onayli = plan.status === PLAN.ONAYLANDI || plan.status === PLAN.KALKTI, revizyon = plan.versionNo > 1;
        type Satir = (typeof plan.satirlar)[number];
        const satirDonemi = (s: Pick<Satir, 'year' | 'startDate' | 'endDate'>) => (cokYillik ? String(s.year) : donem(s.startDate, s.endDate));
        const b = this.kur({
            ad: plan.title, kayit: revizyon ? `Sürüm ${plan.versionNo}` : undefined, filigran: !onayli && 'TASLAK',
            kapak: {
                konu: cokYillik ? `${plan.startYear} - ${plan.endYear}` : `${plan.startYear} Yılı`, baslik: cokYillik ? 'Çok Yıllık Denetim Planı' : 'Denetim Planı', altBaslik: revizyon ? `Sürüm ${plan.versionNo}` : null,
                bilgiler: [['Hazırlayan', plan.hazirlayan], ['Durum', plan.status], ['Denetim Sayısı', plan.satirlar.length], ['Planlanan Süre', `${gun.toLocaleString('tr-TR')} iş günü`],
                    ...(onayli ? [['Yönetim Kurulu Kararı', [tarih(plan.decisionDate), plan.decisionNo].filter(Boolean).join(' / ')] as [string, Hucre]] : [])],
            },
        });
        if (plan.description) { b.baslik('Açıklama'); b.paragraf(plan.description); }
        if (plan.revisionReason) { b.baslik('Revizyon Gerekçesi'); b.paragraf(plan.revisionReason); }
        if (revizyon && fark) {
            const ALAN: Record<string, string> = { title: 'Başlık', unitName: 'Birim', auditType: 'Tür', year: 'Yıl', startDate: 'Başlangıç', endDate: 'Bitiş', plannedDays: 'Planlanan gün' };
            const deger = (s: any, a: string) => (/Date$/.test(a) ? tarih(s[a]) : s[a]) ?? '-';
            const ozet = (s: any) => `${satirDonemi(s) ?? '-'}, ${s.plannedDays} iş günü`;
            const satirlar: Hucre[][] = [
                ...fark.eklenen.map(s => ['Eklendi', s.title, ozet(s)]), ...fark.cikarilan.map(s => ['Çıkarıldı', s.title, ozet(s)]),
                ...fark.degisen.map(x => ['Değişti', x.yeni.title, x.alanlar.map(a => `${ALAN[a] ?? a}: ${deger(x.onceki, a)} yerine ${deger(x.yeni, a)}`).join('\n')]),
            ];
            if (satirlar.length) { b.baslik('Önceki Sürüme Göre Değişiklikler'); b.tablo({ kolonlar: ['Değişiklik', { ad: 'Denetim', hiza: 'left' }, { ad: 'Ayrıntı', hiza: 'left' }], satirlar }); }
        }
        b.baslik('Planlanan Denetimler');
        b.tablo({ kolonlar: ['Sıra', { ad: 'Denetim', hiza: 'left' }, 'Tür', RISK, 'Dönem', 'İş Günü'], satirlar: plan.satirlar.map((s, i) => [i + 1, [s.title, s.unitName], s.auditType, s.riskLevel, satirDonemi(s), s.plannedDays || null]), bos: 'Planda denetim yok.' });
        const gerekceli = plan.satirlar.filter(s => s.rationale);
        if (gerekceli.length) { b.baslik('Plana Alma Gerekçeleri'); b.tablo({ kolonlar: [{ ad: 'Denetim', hiza: 'left' }, { ad: 'Gerekçe', hiza: 'left' }], satirlar: gerekceli.map(s => [s.title, s.rationale]) }); }
        if (plan.kapasite && !onayli) {
            b.baslik('Denetim Kaynağı');
            b.sayilar([{ ad: 'Denetçi', deger: plan.kapasite.kisi, renk: 'gri' }, { ad: 'Kullanılabilir iş günü', deger: plan.kapasite.gun, renk: 'gri' }, { ad: 'Planlanan iş günü', deger: gun, renk: 'mavi' }, { ad: 'Kalan iş günü', deger: plan.kapasite.gun - gun, renk: plan.kapasite.gun < gun ? 'kirmizi' : 'yesil' }]);
        }
        if (!onayli) b.imza([{ unvan: 'Denetim Komitesi' }, { unvan: 'Yönetim Kurulu' }]);
        return this.ver(b, plan.title + (revizyon ? ` Sürüm ${plan.versionNo}` : ''), ['AuditPlan', id]);
    }

    async orneklem(id: string, kolonlar: string[], user: any): Promise<HazirBelge> {
        const o = await this.orneklemler.getById(id, user);
        const b = belgeKur({ ad: 'Örnekleme Raporu', kayit: o.audit?.auditCode ?? undefined, yatay: true });
        orneklemBelgesi(b, o, kolonlar);
        return this.ver(b, `Örnekleme Raporu - ${o.title}`, ['AuditSample', id]);
    }

    async orneklemListesi(suzgec: Record<string, string>, user: any): Promise<HazirBelge> {
        const b = belgeKur({ ad: 'Örneklem Listesi', yatay: true });
        const { items } = await this.orneklemler.getAll({ auditId: suzgec.auditId, method: suzgec.method, status: suzgec.status, conclusions: suzgec.conclusions, search: suzgec.search, page: 1, pageSize: 1000 }, user);
        orneklemListesi(b, items);
        return this.ver(b, 'Örneklem Listesi', ['AuditSample', null]);
    }
}
