import { bulguGorusu, GORUS_ADI } from '../../common/birim-gorusu';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { belgeKur, durumRengi, riskRengi, type BelgeAyari, type Hucre, type Kolon } from '../../common/belge/belge';
import { wordKur, type BelgeYazici } from '../../common/belge/word';
import { belgedekiBulgular, belgeKaydet } from '../../common/belge/belge-kaydi';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { ImzaService, type ImzaciTanimi } from '../../imza/imza.service';
import { kabulMetinleri } from '../../risk-kabulu/risk-kabulu-sonu';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { ORG } from '../../common/org-config';
import { ozelligi } from '../../common/listeler/listeler';
import { PrismaService } from '../../common/prisma.service';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit-access.util';
import { EKIBIYLE, ekipGorunumu } from '../denetim-ekibi';
import { ASAMA_ADI, type PortalDenetimi } from '../../unit-portal/unit-portal.types';
import { DENETIM } from '../denetim-durumu';
import { birimeAcikKosulu } from '../finding-visibility';
import { BULGU } from '../finding-workflow';
import { KAGIT, RAPOR_EKI_TURLERI } from '../kagit/kagit-akisi';
import { ADIM } from '../program/program-akisi';
import { PLAN, PLAN_TURU } from '../plan/plan-akisi';
import { PlanService } from '../plan/plan.service';
import { OrneklemListesiDto } from '../sampling/orneklem.dto';
import { SamplingService } from '../sampling.service';
import { CALISMA_KAGIDI, KISI, onaylariYaz, testAdiminiYaz, testAdimiIliskileri, type YazilacakAdim } from './calisma-kagidi';
import type { BelgeBicimi, YaziBelgesiDto } from './belge.dto';
import { orneklemBelgesi, orneklemListesi } from './orneklem-belgesi';
import { baslikYazimi, yaziParcalari } from './yazi-metni';
import { donemYaz, tarihSaatYaz, tarihYaz } from '../../common/tarih';

export interface HazirBelge { icerik: Buffer; ad: string; bicim: BelgeBicimi }

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const RISK: Kolon = { ad: 'Risk', etiket: riskRengi };
const DURUM: Kolon = { ad: 'Durum', etiket: durumRengi };
const SORUSTURMA_KISILERI = ['İncelenen', 'Bilgisine Başvurulan'];
const tutar = (n: unknown, birim = 'TRY') => (n === null || n === undefined ? null : `${Number(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${birim === 'TRY' ? 'TL' : birim}`);

/** Denetim sayfasından indirilen belgenin adı denetimin aşamasına göre değişir; frontend/lib/belgeler.ts ile aynı tutulur. */
export const denetimBelgesiAdi = (durum: string, tur: string): string => {
    if (durum === DENETIM.TASLAK || durum === DENETIM.PLANLANDI) return 'Denetim Bildirimi';
    if (durum === DENETIM.SAHADA || durum === DENETIM.INCELEMEDE) return 'Denetim Çalışma Planı';
    return /Raporu$/.test(tur) ? tur : `${tur.replace(/ Denetimi$/, ' Denetim')} Raporu`;
};

/** Teftişin tek kayda bağlı belgeleri. Yalnızca kaydı görebilen kişi indirebilir; her indirme işlem kaydına yazılır. */
/** Birimin görüşü ve gerekçesi; görüş yazılmadan yalnız gerekçe basılırsa kısmi katılım fark edilmez. */
function birimYanitiMetni(f: { isAgreed: boolean | null; disagreementReason: string | null; departmentResponse: string | null }, yanit?: string | null): string | null {
    const gorus = bulguGorusu(f), metin = yanit || f.departmentResponse;
    return gorus ? `${{ KATILIYOR: 'Birim bulguya katılıyor.', KISMEN_KATILIYOR: 'Birim bulguya kısmen katılıyor.', KATILMIYOR: 'Birim bulguya katılmıyor.' }[gorus]}${metin ? `\n${metin}` : ''}` : metin;
}

@Injectable()
export class DenetimBelgeleriService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly kayitlar: AuditLogService,
        private readonly planlar: PlanService,
        private readonly orneklemler: SamplingService,
        private readonly imzalar: ImzaService,
    ) { }

    private kur(ayar: BelgeAyari, bicim: BelgeBicimi = 'pdf'): BelgeYazici { return bicim === 'docx' ? wordKur(ayar) : belgeKur(ayar); }

    /** Raporu denetimi yürüten bütün müfettişler imzalar; yöneticinin imzası kurum ayarıdır ve en sona kalır. Gözetim sorumlusunun kontrolü gözden geçirme kaydıyla belgelenir. */
    private raporImzacilari(d: { team: { id: string; name: string; title: string }[]; type: string }): ImzaciTanimi[] {
        return [
            ...d.team.filter(u => u.id).map(u => ({ userId: u.id, ad: u.name, unvan: u.title || 'Müfettiş' })),
            ...(getActiveGovernanceConfig().workflow.managerSignsAuditReport ? [{ yetki: 'AUDIT:AUDIT_APPROVE' as const, unvan: ORG.headTitle, sira: 2 }] : []),
        ];
    }

    /** Onaylanan raporun metni dondurulur ve müfettişlerin imzasına açılır. */
    async imzayaAc(id: string, user: any) {
        const d = await this.denetim(id, user);
        if (d.status !== DENETIM.TAMAMLANDI) throw new BadRequestException('Rapor, denetim tamamlanınca imzaya açılır.');
        if (await this.imzalar.aktif('Audit', id)) throw new ConflictException('Rapor daha önce imzaya açılmış.');
        const { ad, ayar, yaz } = ozelligi('DENETIM_TURU', d.type) === 'SORUSTURMA' ? this.sorusturmaTaslagi(d) : await this.raporTaslagi(d, user);
        const { yazici, metin } = belgeKaydet(ayar);
        yaz(yazici);
        await this.imzalar.imzayaAc('Audit', id, [d.auditCode, ad].filter(Boolean).join(' - '), metin(), this.raporImzacilari(d));
        return this.imzaDurumu(id, user);
    }

    async imzaDurumu(id: string, user: any) {
        await this.denetim(id, user);
        return this.imzalar.gorunum(await this.imzalar.aktif('Audit', id), user);
    }

    /** İmzaya açılmış rapor. Kişinin göremediği bir bulgu içeriyorsa null döner; o kişiye görebildiği kayıtlardan rapor hazırlanır. */
    private async imzaliRapor(id: string, user: any) {
        const belge = await this.imzalar.aktif('Audit', id);
        if (!belge) return null;
        const bulgular = belgedekiBulgular(belge.icerik);
        return await this.prisma.finding.count({ where: { AND: [{ id: { in: bulgular } }, gorulebilirBulgu(user)] } }) === bulgular.length ? belge : null;
    }

    private async imzaliRaporuVer(belge: NonNullable<Awaited<ReturnType<ImzaService['aktif']>>>, bicim: BelgeBicimi): Promise<HazirBelge> {
        const icerik = await this.imzalar.ciz(belge, bicim);
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: belge.ad, targetType: 'Audit', targetId: belge.kaynakId });
        return { icerik, ad: belge.ad, bicim };
    }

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
        if (birim && d.isConfidential) throw new BadRequestException('Gizli denetim için birim raporu hazırlanamaz.');
        const imzali = d.status === DENETIM.TAMAMLANDI ? await this.imzaliRapor(id, user) : null;
        if (imzali && !birim) return this.imzaliRaporuVer(imzali, bicim);
        const { ad, ayar, yaz } = await this.raporTaslagi(d, user, birim), b = this.kur(ayar, bicim);
        yaz(b);
        if (ad === 'Denetim Bildirimi') b.imza([{ unvan: ORG.headTitle }]);
        const imzalayanlar = birim ? imzali?.imzalar.filter(i => i.imzaTarihi) ?? [] : [];
        if (imzalayanlar.length) b.bilgi([['Raporun Aslını İmzalayanlar', imzalayanlar.map(i => `${i.ad} (${tarihSaatYaz(i.imzaTarihi)})`).join(', ')]], { sutun: 1 });
        return this.ver(b, [d.auditCode, birim, ad].filter(Boolean).join(' - '), ['Audit', id], bicim);
    }

    private async raporTaslagi(d: Awaited<ReturnType<DenetimBelgeleriService['denetim']>>, user: any, birim?: string): Promise<{ ad: string; ayar: BelgeAyari; yaz: (b: BelgeYazici) => void }> {
        const bulgular = await this.prisma.finding.findMany({
            where: {
                AND: [
                    { auditId: d.id, isDeleted: false, status: { notIn: [BULGU.TASLAK, BULGU.SILME_ONAYINDA, BULGU.SILINDI] } }, gorulebilirBulgu(user),
                    // Birime giden nüshada yalnızca birime tebliğ edilmiş bulgular bulunur.
                    ...(birim ? [{ department: birim, isConfidential: false }, birimeAcikKosulu()] : []),
                ],
            },
            include: { conciliation: { select: { response: true } }, findingActions: { orderBy: { terminTarihi: 'asc' } } }, orderBy: { created_at: 'asc' },
        });
        const kabuller = await kabulMetinleri(this.prisma, 'TEFTIS', bulgular.map(f => f.id));
        if (birim && !bulgular.length) throw new BadRequestException('Bu birime tebliğ edilmiş bulgu yok.');
        bulgular.sort((a, b) => RISKLER.indexOf(a.risk) - RISKLER.indexOf(b.risk));

        const ad = denetimBelgesiAdi(d.status, d.type), raporMu = /Raporu$/.test(ad);
        const ayar: BelgeAyari = {
            ad: birim ? `${ad} (Birim Raporu)` : ad, kayit: [d.auditCode, birim ?? d.birim].filter(Boolean).join(' · '), filigran: raporMu && d.status !== DENETIM.TAMAMLANDI && 'TASLAK',
            kapak: {
                konu: birim ?? d.birim, baslik: ad, altBaslik: d.title, no: d.auditCode, ...(!raporMu && { noAdi: 'Denetim No' }),
                bilgiler: [[raporMu ? 'Rapor Tarihi' : 'Tarih', tarihYaz(new Date())], ['Denetim Türü', d.type], ['İncelenen Dönem', d.period], ['Denetim Tarihi', donemYaz(d.actualStartDate ?? d.plannedStartDate, d.actualEndDate ?? d.plannedEndDate)],
                    ['Görevli Müfettişler', d.team.map(u => u.name).join(', ')], ['Gözetim Sorumlusu', d.supervisor]],
            },
        };
        return { ad, ayar, yaz: b => this.raporuYaz(b, d, bulgular, { raporMu, birim, kabuller }) };
    }

    private raporuYaz(b: BelgeYazici, d: Awaited<ReturnType<DenetimBelgeleriService['denetim']>>, bulgular: Prisma.FindingGetPayload<{ include: { conciliation: { select: { response: true } }; findingActions: true } }>[], { raporMu, birim, kabuller }: { raporMu: boolean; birim?: string; kabuller: Map<string, string> }) {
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
            b.tablo({ kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, RISK, DURUM, 'Termin'], satirlar: bulgular.map(f => [f.code, [f.title, cokBirimli ? f.department : null], f.risk, f.status, tarihYaz(f.dueDate)]), baglar: bulgular.map(f => f.id) });
            b.baslik('Bulguların Ayrıntısı');
            for (const f of bulgular) {
                b.bulgu({
                    anahtar: f.id,
                    baslik: [f.code, f.title].filter(Boolean).join(' · '), etiketler: [[f.risk, riskRengi(f.risk)], [f.status, durumRengi(f.status)]],
                    kunye: [['Birim', cokBirimli ? f.department : null], ['Termin', tarihYaz(f.dueDate)], ['Tahmini Mali Etki', f.financialImpact ? tutar(f.financialImpact) : null]],
                    alanlar: [['Tespit', f.description], ['Dayanak', f.criteria], ['Kök Neden', f.rootCause], ['Etki', f.effect], ['Öneri', f.recommendation], ['Birim Yanıtı', birimYanitiMetni(f, f.conciliation?.response)],
                        ['Teftiş Kurulunun Görüşü', f.yanitDegerlendirmesi], ['Risk Kabulü', kabuller.get(f.id)],
                        ['Aksiyon Planı', f.findingActions.map(a => `${a.aksiyonTanimi} (${[a.sorumlu, tarihYaz(a.terminTarihi)].filter(Boolean).join(', ')})`).join('\n')]],
                });
            }
        } else if (raporMu) { b.baslik('Bulgular'); b.paragraf('Denetim sonucunda bulgu yazılmadı.'); }
    }

    /** Denetlenen birimin indirdiği özet; yalnızca kendisine tebliğ edilmiş bulguları içerir. */
    /** Birimin indirdiği özet. Birimin ekranda gördüğü denetim ve bulgularla aynıdır, denetimin iç aşamaları yazılmaz. */
    async denetimOzeti(d: PortalDenetimi): Promise<HazirBelge> {
        const b = this.kur({ ad: 'Denetim Özeti', kayit: d.no ?? undefined }), birimYazar = d.birimler.length > 1;
        b.belgeBasligi(d.ad, 'Denetim Özeti');
        b.bilgi([
            ['Denetim No', d.no], ['Durum', d.durum, durumRengi(d.durum)], ['Birim', d.birimler.join(', ')], ['Denetim Tarihi', donemYaz(d.baslangic, d.bitis)],
            ['İncelenen Dönem', d.donem], ['Denetim Ekibi', d.ekip.map(k => k.ad).join(', ') || null], ['Gözetim Sorumlusu', d.gozetim],
        ]);
        if (d.kapsam) { b.baslik('Kapsam'); b.paragraf(d.kapsam); }
        b.baslik('Birime Tebliğ Edilen Bulgular');
        b.tablo({
            kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, ...(birimYazar ? ['Birim'] : []), RISK, DURUM, 'Son Tarih'],
            satirlar: d.bulgular.map(f => [f.kod, f.baslik, ...(birimYazar ? [f.birim] : []), f.seviye, ASAMA_ADI[f.asama], tarihYaz(f.sonTarih)]), bos: 'Birime tebliğ edilen bulgu yok.',
        });
        return this.ver(b, `${d.no || 'Denetim'} - Denetim Özeti`, ['Audit', d.id]);
    }

    async mutabakatFormu(id: string, user: any): Promise<HazirBelge> {
        const f = await this.prisma.finding.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirBulgu(user)] },
            include: { audit: { select: { auditCode: true, title: true } }, conciliation: { select: { response: true, isAgreed: true, signedBy: true, signedAt: true } }, findingActions: { orderBy: { terminTarihi: 'asc' } } },
        });
        if (!f) throw new NotFoundException('Bulgu bulunamadı.');
        const ad = 'Bulgu Mutabakat Formu', c = f.conciliation, gorus = bulguGorusu(f);
        const b = this.kur({ ad, kayit: [f.code, f.department].filter(Boolean).join(' · ') });
        b.belgeBasligi(f.title, ad);
        b.bilgi([['Bulgu No', f.code], ['Birim', f.department], ['Termin', tarihYaz(f.dueDate)], ['Risk', f.risk, riskRengi(f.risk)], ['Durum', f.status, durumRengi(f.status)], ['Denetim', [f.audit?.auditCode, f.audit?.title].filter(Boolean).join(' · ')]], { sutun: 3 });
        b.baslik('Bulgu');
        b.alanlar([['Tespit', f.description], ['Dayanak', f.criteria], ['Kök Neden', f.rootCause], ['Etki', f.effect], ['Öneri', f.recommendation]]);
        b.baslik('Birim Yanıtı');
        b.bilgi([['Birimin Görüşü', gorus && GORUS_ADI[gorus], gorus ? ({ KATILIYOR: 'yesil', KISMEN_KATILIYOR: 'turuncu', KATILMIYOR: 'kirmizi' } as const)[gorus] : undefined], ['Yanıt Tarihi', tarihYaz(f.responseDate)]]);
        const yanit = c?.response || f.departmentResponse;
        if (yanit || !gorus) b.paragraf(yanit || 'Birim henüz yanıt vermedi.');
        if (f.yanitDegerlendirmesi) { b.altBaslik('Teftiş Kurulunun Görüşü'); b.paragraf(f.yanitDegerlendirmesi); }
        const kabul = (await kabulMetinleri(this.prisma, 'TEFTIS', [f.id])).get(f.id);
        if (kabul) { b.baslik('Risk Kabulü'); b.paragraf(kabul); }
        if (f.findingActions.length) {
            b.baslik('Aksiyon Planı');
            b.tablo({ kolonlar: [{ ad: 'Aksiyon', hiza: 'left' }, { ad: 'Sorumlu', hiza: 'left' }, 'Termin'], satirlar: f.findingActions.map(a => [a.aksiyonTanimi, a.sorumlu, tarihYaz(a.terminTarihi)]) });
        }
        if (c?.signedAt) b.imza([{ ad: c.signedBy, unvan: 'Birim Yetkilisi', imza: c.signedAt }]);
        return this.ver(b, `${f.code || 'Bulgu'} - ${ad}`, ['Finding', id]);
    }

    /** Soruşturma ya da inceleme raporu. Bildirimde bulunan kişi rapora yazılmaz. */
    async sorusturmaRaporu(id: string, user: any, bicim: BelgeBicimi = 'pdf'): Promise<HazirBelge> {
        const d = await this.denetim(id, user), imzali = d.status === DENETIM.TAMAMLANDI ? await this.imzaliRapor(id, user) : null;
        if (imzali) return this.imzaliRaporuVer(imzali, bicim);
        const { ad, ayar, yaz } = this.sorusturmaTaslagi(d), b = this.kur(ayar, bicim);
        yaz(b);
        return this.ver(b, [d.auditCode, ad].filter(Boolean).join(' - '), ['Audit', id], bicim);
    }

    private sorusturmaTaslagi(d: Awaited<ReturnType<DenetimBelgeleriService['denetim']>>): { ad: string; ayar: BelgeAyari; yaz: (b: BelgeYazici) => void } {
        const ad = `${d.type.replace(/ Raporu$/, '')} Raporu`;
        const ayar: BelgeAyari = {
            ad, kayit: d.auditCode ?? undefined, filigran: d.status !== DENETIM.TAMAMLANDI && 'TASLAK',
            kapak: { konu: d.title, baslik: ad, no: d.auditCode, bilgiler: [['Rapor Tarihi', tarihYaz(new Date())], ['Görevli Müfettişler', d.team.map(u => u.name).join(', ')], ['Gözetim Sorumlusu', d.supervisor]] },
        };
        return { ad, ayar, yaz: b => this.sorusturmayiYaz(b, d) };
    }

    private sorusturmayiYaz(b: BelgeYazici, d: Awaited<ReturnType<DenetimBelgeleriService['denetim']>>) {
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
    }

    async yazi(id: string, dto: YaziBelgesiDto, user: any): Promise<HazirBelge> {
        const d = await this.denetim(id, user);
        const b = belgeKur({ ad: dto.ad, kayit: `Tarih: ${tarihYaz(dto.tarih || new Date())}` });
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

    /** Tek test adımının çalışma kâğıdı */
    async testAdimi(id: string, user: any, bicim: BelgeBicimi = 'pdf'): Promise<HazirBelge> {
        const [adim] = await this.testAdimlari({ id }, user);
        if (!adim) throw new NotFoundException('Test adımı bulunamadı.');
        const d = await this.denetim(adim.program.auditId, user), { no } = adim, onayli = adim.status === ADIM.ONAYLANDI;
        const b = this.kur({ ad: CALISMA_KAGIDI, kayit: [d.auditCode, no].filter(Boolean).join(' · '), filigran: !onayli && 'TASLAK' }, bicim);
        b.belgeBasligi(adim.title, CALISMA_KAGIDI);
        b.bilgi([['Denetim', [d.auditCode, d.title].filter(Boolean).join(' · ')], ['Denetlenen Birim', d.birim], ['İncelenen Dönem', d.period], ['Çalışma Programı', `${no} ${adim.program.baslik}`]]);
        testAdiminiYaz(b, adim);
        return this.ver(b, [d.auditCode, CALISMA_KAGIDI, no].filter(Boolean).join(' - '), ['Audit', d.id], bicim);
    }

    /** Sonucu girilmiş bütün test adımları, program sırasıyla tek dosyada */
    async calismaKagitlari(id: string, user: any, bicim: BelgeBicimi = 'pdf'): Promise<HazirBelge> {
        const d = await this.denetim(id, user);
        const adimlar = (await this.testAdimlari({ program: { auditId: id } }, user)).filter(a => a.status !== ADIM.PLANLANDI);
        if (!adimlar.length) throw new BadRequestException('Bu denetimde sonucu girilmiş test adımı yok.');
        const ad = 'Çalışma Kâğıtları', onayli = adimlar.every(a => a.status === ADIM.ONAYLANDI);
        const b = this.kur({
            ad, kayit: [d.auditCode, d.birim].filter(Boolean).join(' · '), filigran: !onayli && 'TASLAK',
            kapak: {
                konu: d.birim, baslik: ad, altBaslik: d.title, no: d.auditCode, noAdi: 'Denetim No',
                bilgiler: [['Denetim Türü', d.type], ['İncelenen Dönem', d.period], ['Görevli Müfettişler', d.team.map(u => u.name).join(', ')], ['Gözetim Sorumlusu', d.supervisor]],
            },
        }, bicim);
        b.baslik('Test Adımları');
        b.tablo({
            kolonlar: ['No', { ad: 'Test Adımı', hiza: 'left' }, { ad: 'Çalışmayı Yapan', hiza: 'left' }, { ad: 'Sonuç', etiket: durumRengi }, DURUM],
            satirlar: adimlar.map(a => [a.no, [a.title, a.program.baslik], a.testedBy?.displayName, a.testResult, a.status]),
        });
        adimlar.forEach(a => { b.baslik(`${a.no} ${a.title}`, { numara: false }); testAdiminiYaz(b, a, true); });
        return this.ver(b, [d.auditCode, ad].filter(Boolean).join(' - '), ['Audit', id], bicim);
    }

    /** Dosya olarak yüklenen çalışma kâğıdının künyesi, sürümleri ve onayları; dosyanın önüne konur. */
    async onaySayfasi(id: string, user: any): Promise<HazirBelge> {
        const k = await this.prisma.auditWorkpaper.findFirst({
            where: { id, isDeleted: false, category: { notIn: RAPOR_EKI_TURLERI } },
            include: { preparer: KISI, reviewer: KISI, supervisor: KISI, notes: { orderBy: { created_at: 'asc' } }, history: { orderBy: { version: 'desc' } } },
        });
        if (!k) throw new NotFoundException('Çalışma kâğıdı bulunamadı.');
        const d = await this.denetim(k.auditId, user), onayli = k.status === KAGIT.ONAYLANDI;
        const yukleyenler = new Map((await this.prisma.user.findMany({ where: { id: { in: k.history.flatMap(h => h.createdBy ?? []) } }, select: { id: true, displayName: true } })).map(u => [u.id, u.displayName]));
        const ad = 'Çalışma Kâğıdı Onay Sayfası', b = this.kur({ ad, kayit: d.auditCode ?? undefined, filigran: !onayli && 'TASLAK' });
        b.belgeBasligi(k.title, ad);
        b.bilgi([['Denetim', [d.auditCode, d.title].filter(Boolean).join(' · ')], ['Denetlenen Birim', d.birim], ['İncelenen Dönem', d.period], ['Dosya Türü', k.fileType], ['Sürüm', k.version], ['Durum', k.status, durumRengi(k.status)]]);
        if (k.aciklama) { b.baslik('Açıklama'); b.paragraf(k.aciklama); }
        onaylariYaz(b, [['Hazırlayan', k.preparer, k.preparedAt ?? k.created_at], ['Gözden Geçiren', k.reviewedAt ? k.reviewer : null, k.reviewedAt], ['Onaylayan', onayli ? k.supervisor : null, k.supervisorApprovedAt]]);
        if (k.notes.length) { b.baslik('Revizyon Notları'); b.tablo({ kolonlar: ['Tarih', { ad: 'Yazan', hiza: 'left' }, { ad: 'Not', hiza: 'left' }], satirlar: k.notes.map(n => [tarihSaatYaz(n.created_at), n.authorName, n.text]) }); }
        if (k.history.length) {
            b.baslik('Sürümler');
            b.tablo({
                kolonlar: ['Sürüm', 'Tarih', { ad: 'Yükleyen', hiza: 'left' }, { ad: 'Değişiklik', hiza: 'left' }],
                satirlar: [[k.version, tarihSaatYaz(k.preparedAt ?? k.created_at), k.preparer?.displayName, k.surumNotu], ...k.history.map(h => [h.version, tarihSaatYaz(h.createdAt), yukleyenler.get(h.createdBy ?? ''), h.changeReason])],
            });
        }
        return this.ver(b, [d.auditCode, k.title, 'Onay Sayfası'].filter(Boolean).join(' - '), ['AuditWorkpaper', id]);
    }

    private async testAdimlari(kosul: Prisma.AuditTestWhereInput, user: any): Promise<YazilacakAdim[]> {
        const adimlar = await this.prisma.auditTest.findMany({
            where: { AND: [kosul, { program: { audit: gorulebilirDenetim(user) } }] }, include: testAdimiIliskileri(user), orderBy: [{ program: { sira: 'asc' } }, { sira: 'asc' }, { created_at: 'asc' }],
        });
        const kanitlar = await this.prisma.evidence.findMany({
            where: { kaynakTuru: 'PROGRAM_ADIMI', gecersizMi: false, kaynakId: { in: adimlar.map(a => a.id) } }, include: { yukleyen: { select: { displayName: true } } }, orderBy: { createdAt: 'asc' },
        });
        const siralar = await this.prisma.auditTest.findMany({ where: { programId: { in: adimlar.map(a => a.programId) } }, orderBy: [{ sira: 'asc' }, { created_at: 'asc' }], select: { id: true, programId: true } });
        return adimlar.map(a => ({
            ...a, kanitlar: kanitlar.filter(k => k.kaynakId === a.id),
            no: `${a.program.sira}.${siralar.filter(x => x.programId === a.programId).findIndex(x => x.id === a.id) + 1}`,
        }));
    }

    /** Yönetim Kurulu onayına sunulan denetim planı */
    async plan(id: string, user: any): Promise<HazirBelge> {
        const [plan, fark] = [await this.planlar.getir(id, user), await this.planlar.karsilastir(id, user)];
        const cokYillik = plan.kind === PLAN_TURU.COK_YILLIK, gun = plan.satirlar.reduce((t, s) => t + s.plannedDays, 0);
        const onayli = plan.status === PLAN.ONAYLANDI || plan.status === PLAN.KALKTI, revizyon = plan.versionNo > 1;
        type Satir = (typeof plan.satirlar)[number];
        const satirDonemi = (s: Pick<Satir, 'year' | 'startDate' | 'endDate'>) => (cokYillik ? String(s.year) : donemYaz(s.startDate, s.endDate));
        const b = this.kur({
            ad: plan.title, kayit: revizyon ? `Sürüm ${plan.versionNo}` : undefined, filigran: !onayli && 'TASLAK',
            kapak: {
                konu: cokYillik ? `${plan.startYear} - ${plan.endYear}` : `${plan.startYear} Yılı`, baslik: cokYillik ? 'Çok Yıllık Denetim Planı' : 'Denetim Planı', altBaslik: revizyon ? `Sürüm ${plan.versionNo}` : null,
                bilgiler: [['Hazırlayan', plan.hazirlayan], ...(plan.gonderen ? [['Onaya Gönderen', `${plan.gonderen}, ${tarihSaatYaz(plan.submittedAt)}`] as [string, Hucre]] : []), ['Durum', plan.status], ['Denetim Sayısı', plan.satirlar.length], ['Planlanan Süre', `${gun.toLocaleString('tr-TR')} iş günü`],
                    ...(onayli ? [['Yönetim Kurulu Kararı', [tarihYaz(plan.decisionDate), plan.decisionNo].filter(Boolean).join(' / ')] as [string, Hucre]] : [])],
            },
        });
        if (plan.description) { b.baslik('Açıklama'); b.paragraf(plan.description); }
        if (plan.revisionReason) { b.baslik('Revizyon Gerekçesi'); b.paragraf(plan.revisionReason); }
        if (revizyon && fark) {
            const ALAN: Record<string, string> = { title: 'Başlık', unitName: 'Birim', auditType: 'Tür', year: 'Yıl', startDate: 'Başlangıç', endDate: 'Bitiş', plannedDays: 'Planlanan gün' };
            const deger = (s: any, a: string) => (/Date$/.test(a) ? tarihYaz(s[a]) : s[a]) ?? '-';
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

    async orneklem(id: string, sutunlar: string[], user: any): Promise<HazirBelge> {
        const o = await this.orneklemler.getById(id, user);
        const b = belgeKur({ ad: 'Örnekleme Raporu', kayit: o.audit.auditCode ?? undefined, yatay: true });
        orneklemBelgesi(b, o, sutunlar);
        return this.ver(b, `Örnekleme Raporu - ${o.title}`, ['AuditSample', id]);
    }

    async orneklemListesi(suzgec: OrneklemListesiDto, user: any): Promise<HazirBelge> {
        const b = belgeKur({ ad: 'Örneklem Listesi', yatay: true });
        const { items } = await this.orneklemler.listele({ ...suzgec, page: 1, pageSize: 1000 }, user);
        orneklemListesi(b, items);
        return this.ver(b, 'Örneklem Listesi', ['AuditSample', null]);
    }
}
