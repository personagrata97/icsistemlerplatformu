import type { PrismaService } from '../common/prisma.service';
import { belgeKur, durumRengi, riskRengi, type Belge, type Kolon, type Renk } from '../common/belge/belge';
import { ORG } from '../common/org-config';
import { DENETIM } from './denetim-durumu';
import { PLAN, PLAN_TURU } from './plan/plan-akisi';
import { ACIK_SAYILMAYAN, BULGU, SONUCLANMIS } from './finding-workflow';

/** Dönem raporlarının içeriği. Çizim belge motorundadır; burada yalnızca hangi verinin hangi sırayla yazılacağı vardır. */
export type DonemRaporu = 'FAALIYET' | 'KURUL' | 'BULGU' | 'YASLANDIRMA' | 'RISK' | 'PLAN' | 'DENETIM';
export interface DonemRaporuIstegi { tur: DonemRaporu; baslik: string; donem: string; bas: Date; son: Date; no?: string | null; hazirlayan: string; filigran?: boolean; bilgiSistemleri?: boolean }

const GUN = 86_400_000;
const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const RISK: Kolon = { ad: 'Risk', etiket: riskRengi };
const DURUM: Kolon = { ad: 'Durum', etiket: durumRengi };
const tarih = (d?: Date | string | null) => { const t = d ? new Date(d) : null; return t && !isNaN(t.getTime()) ? t.toLocaleDateString('tr-TR') : null; };
const yuzde = (pay: number, payda: number) => (payda ? `%${Math.round((pay / payda) * 100)}` : '-');
const say = <T>(l: T[], anahtar: (x: T) => string | null | undefined) => { const m = new Map<string, number>(); for (const x of l) { const k = anahtar(x) || 'Belirtilmedi'; m.set(k, (m.get(k) ?? 0) + 1); } return m; };

async function veriler(prisma: PrismaService, { bas, son, bilgiSistemleri }: DonemRaporuIstegi) {
    const aralik = { gte: bas, lte: son };
    const denetimler = await prisma.audit.findMany({
        where: {
            isDeleted: false, status: { notIn: [DENETIM.TASLAK, DENETIM.IPTAL] },
            ...(bilgiSistemleri && { type: { contains: 'Bilgi' } }),
            // Denetim, gerçekleşen ya da planlanan tarihi döneme değiyorsa rapora girer.
            OR: [
                { actualStartDate: { lte: son }, OR: [{ actualEndDate: null }, { actualEndDate: { gte: bas } }] },
                { actualStartDate: null, plannedStartDate: { lte: son }, plannedEndDate: { gte: bas } },
                { actualStartDate: null, plannedStartDate: null, created_at: aralik },
            ],
        },
        include: { AuditableUnit: { select: { name: true } }, findings: { where: { isDeleted: false, status: { not: BULGU.TASLAK } }, orderBy: { created_at: 'asc' } } },
        orderBy: [{ plannedStartDate: 'asc' }, { auditCode: 'asc' }],
    });
    return { denetimler, bulgular: denetimler.flatMap(d => d.findings.map(f => ({ ...f, birim: f.department || d.AuditableUnit?.name || null, denetim: d.auditCode }))) };
}
type Denetim = Awaited<ReturnType<typeof veriler>>['denetimler'][number];
type Bulgu = Awaited<ReturnType<typeof veriler>>['bulgular'][number];

const acik = (f: { status: string }) => !ACIK_SAYILMAYAN.includes(f.status);
const geciken = (f: { status: string; dueDate: Date | null }) => acik(f) && !!f.dueDate && f.dueDate.getTime() < Date.now() - GUN;
const riskSirasi = (r: string) => { const i = RISKLER.indexOf(r); return i < 0 ? RISKLER.length : i; };

const riskDagilimi = (b: Belge, bulgular: { risk: string }[]) => b.dagilim(RISKLER.map(ad => ({ ad, sayi: bulgular.filter(f => f.risk === ad).length, renk: riskRengi(ad) })));
const denetimTablosu = (b: Belge, l: Denetim[]) => b.tablo({
    kolonlar: ['Denetim No', { ad: 'Denetim', hiza: 'left' }, 'Başlangıç', 'Bitiş', DURUM, 'Bulgu'],
    satirlar: l.map(d => [d.auditCode, [d.title, d.AuditableUnit?.name ?? d.type], tarih(d.actualStartDate ?? d.plannedStartDate), tarih(d.actualEndDate ?? d.plannedEndDate), d.status, d.findings.length]),
    bos: 'Bu dönemde yürütülen denetim yok.',
});
const bulguTablosu = (b: Belge, l: Bulgu[], bos = 'Bu dönemde yazılan bulgu yok.') => b.tablo({
    kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, RISK, DURUM, 'Termin'],
    satirlar: [...l].sort((x, y) => riskSirasi(x.risk) - riskSirasi(y.risk)).map(f => [f.code, [f.title, f.birim], f.risk, f.status, tarih(f.dueDate)]), bos,
});

const YAZANLAR: Record<DonemRaporu, (b: Belge, p: PrismaService, i: DonemRaporuIstegi) => Promise<void>> = {
    async FAALIYET(b, p, i) {
        const { denetimler, bulgular } = await veriler(p, i);
        const efor = await p.auditTimesheet.findMany({
            where: { date: { gte: i.bas.toISOString().slice(0, 10), lte: i.son.toISOString().slice(0, 10) } }, include: { user: { select: { displayName: true } } },
        });
        const saat = new Map<string, number>();
        for (const e of efor) saat.set(e.user?.displayName ?? 'Belirtilmedi', (saat.get(e.user?.displayName ?? 'Belirtilmedi') ?? 0) + Number(e.hours || 0));
        const toplamSaat = [...saat.values()].reduce((t, s) => t + s, 0);
        const biten = denetimler.filter(d => d.status === DENETIM.TAMAMLANDI).length;
        b.baslik('Dönemin Özeti');
        b.sayilar([
            { ad: 'Yürütülen denetim', deger: denetimler.length, renk: 'mavi' }, { ad: 'Tamamlanan denetim', deger: biten, renk: 'yesil' },
            { ad: 'Yazılan bulgu', deger: bulgular.length, renk: 'mavi' }, { ad: 'Sonuçlanan bulgu', deger: bulgular.filter(f => SONUCLANMIS.includes(f.status)).length, renk: 'yesil' },
        ]);
        b.altBaslik('Denetimlerin durumu');
        b.dagilim([...say(denetimler, d => d.status)].map(([ad, sayi]) => ({ ad, sayi, renk: durumRengi(ad) })));
        b.altBaslik('Bulguların risk dağılımı');
        riskDagilimi(b, bulgular);
        b.baslik('Denetimler');
        denetimTablosu(b, denetimler);
        b.baslik('Bulgular');
        bulguTablosu(b, bulgular);
        if (saat.size) {
            b.baslik('Ekibin Çalışma Süresi');
            b.tablo({
                kolonlar: [{ ad: 'Personel', hiza: 'left' }, 'Saat', 'Pay'],
                satirlar: [...saat].sort((x, y) => y[1] - x[1]).map(([ad, s]) => [ad, s.toLocaleString('tr-TR', { maximumFractionDigits: 1 }), yuzde(s, toplamSaat)]),
            });
        }
    },
    async KURUL(b, p, i) {
        const { denetimler, bulgular } = await veriler(p, i);
        const oncelikli = bulgular.filter(f => acik(f) && ['Kritik', 'Yüksek'].includes(f.risk));
        b.baslik('Öne Çıkanlar');
        b.sayilar([
            { ad: 'Yürütülen denetim', deger: denetimler.length, renk: 'mavi' }, { ad: 'Yazılan bulgu', deger: bulgular.length, renk: 'mavi' },
            { ad: 'Açık kritik ve yüksek bulgu', deger: oncelikli.length, renk: 'yuksek' }, { ad: 'Termini geçen bulgu', deger: bulgular.filter(geciken).length, renk: 'kirmizi' },
        ]);
        riskDagilimi(b, bulgular);
        b.baslik('Açık Kritik ve Yüksek Riskli Bulgular');
        bulguTablosu(b, oncelikli, 'Açık kritik ya da yüksek riskli bulgu yok.');
        b.baslik('Dönemde Yürütülen Denetimler');
        denetimTablosu(b, denetimler);
    },
    async BULGU(b, p, i) {
        const { bulgular } = await veriler(p, i);
        b.baslik('Bulguların Dağılımı');
        b.sayilar([
            { ad: 'Yazılan bulgu', deger: bulgular.length, renk: 'mavi' }, { ad: 'Açık bulgu', deger: bulgular.filter(acik).length, renk: 'turuncu' },
            { ad: 'Termini geçen bulgu', deger: bulgular.filter(geciken).length, renk: 'kirmizi' }, { ad: 'Sonuçlanan bulgu', deger: bulgular.filter(f => SONUCLANMIS.includes(f.status)).length, renk: 'yesil' },
        ]);
        b.altBaslik('Risk düzeyine göre');
        riskDagilimi(b, bulgular);
        b.altBaslik('Duruma göre');
        b.dagilim([...say(bulgular, f => f.status)].map(([ad, sayi]) => ({ ad, sayi, renk: durumRengi(ad) })));
        b.baslik('Birimlere Göre');
        const birimler = [...say(bulgular, f => f.birim)].sort((x, y) => y[1] - x[1]);
        b.tablo({
            kolonlar: [{ ad: 'Birim', hiza: 'left' }, ...RISKLER, 'Toplam', 'Açık'],
            satirlar: birimler.map(([ad, n]) => { const l = bulgular.filter(f => (f.birim || 'Belirtilmedi') === ad); return [ad, ...RISKLER.map(r => l.filter(f => f.risk === r).length), n, l.filter(acik).length]; }),
            bos: 'Bu dönemde yazılan bulgu yok.',
        });
        b.baslik('Bulgu Listesi');
        bulguTablosu(b, bulgular);
    },
    async YASLANDIRMA(b, p) {
        // Yaşlandırma dönemden bağımsızdır; raporun alındığı günde açık olan bütün bulgular girer.
        const l = (await p.finding.findMany({ where: { isDeleted: false, status: { notIn: ACIK_SAYILMAYAN } }, include: { audit: { select: { AuditableUnit: { select: { name: true } } } } } }))
            .map(f => ({ ...f, birim: f.department || f.audit?.AuditableUnit?.name || null, yas: Math.max(0, Math.floor((Date.now() - (f.notificationDate ?? f.created_at).getTime()) / GUN)) }))
            .sort((x, y) => y.yas - x.yas);
        const DILIMLER: [string, number, number, Renk][] = [['0-30 gün', 0, 30, 'yesil'], ['31-90 gün', 31, 90, 'mavi'], ['91-180 gün', 91, 180, 'turuncu'], ['181-365 gün', 181, 365, 'orta'], ['365 günden uzun', 366, Infinity, 'kirmizi']];
        b.baslik('Açık Bulguların Yaşı');
        b.paragraf(`${tarih(new Date())} günü itibarıyla açık bulgular. Yaş, bulgunun birime tebliğ edildiği günden, tebliğ edilmediyse yazıldığı günden sayılır.`);
        b.sayilar([{ ad: 'Açık bulgu', deger: l.length, renk: 'mavi' }, { ad: 'Termini geçen', deger: l.filter(geciken).length, renk: 'kirmizi' }, { ad: 'Ortalama yaş (gün)', deger: l.length ? Math.round(l.reduce((t, f) => t + f.yas, 0) / l.length) : '-', renk: 'gri' }]);
        b.dagilim(DILIMLER.map(([ad, a, z, renk]) => ({ ad, sayi: l.filter(f => f.yas >= a && f.yas <= z).length, renk })));
        b.baslik('Bulgu Listesi');
        b.tablo({
            kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, RISK, DURUM, 'Yaş (gün)', 'Termin', 'Gecikme (gün)'],
            satirlar: l.map(f => [f.code, [f.title, f.birim], f.risk, f.status, f.yas, tarih(f.dueDate), geciken(f) ? Math.floor((Date.now() - f.dueDate!.getTime()) / GUN) : null]), bos: 'Açık bulgu yok.',
        });
    },
    async RISK(b, p) {
        const birimler = await p.auditableUnit.findMany({ orderBy: [{ riskScore: 'desc' }, { name: 'asc' }] });
        b.baslik('Denetim Evreninin Risk Dağılımı');
        b.paragraf(`${tarih(new Date())} günü itibarıyla denetim evrenindeki birim ve süreçler.`);
        b.sayilar([{ ad: 'Birim ve süreç', deger: birimler.length, renk: 'mavi' }, ...RISKLER.slice(0, 3).map(r => ({ ad: `${r} riskli`, deger: birimler.filter(u => u.riskLevel === r).length, renk: riskRengi(r) }))]);
        b.dagilim(RISKLER.map(ad => ({ ad, sayi: birimler.filter(u => u.riskLevel === ad).length, renk: riskRengi(ad) })));
        b.baslik('Birim ve Süreçler');
        b.tablo({
            kolonlar: [{ ad: 'Birim', hiza: 'left' }, 'Tür', RISK, 'Doğal Risk', 'Kontrol Etkinliği', 'Risk Puanı', 'Artık Risk Puanı', 'Son Denetim'],
            satirlar: birimler.map(u => [u.name, u.type, u.riskLevel, u.inherentRisk, u.controlEffectiveness, u.riskScore, u.residualRiskScore, tarih(u.lastAuditDate)]), bos: 'Denetim evreninde birim yok.',
        });
    },
    async PLAN(b, p, i) {
        const yil = i.bas.getFullYear();
        const plan = await p.auditPlan.findFirst({
            where: { kind: PLAN_TURU.YILLIK, startYear: yil, status: PLAN.ONAYLANDI }, orderBy: { versionNo: 'desc' },
            include: { items: { include: { audit: { select: { auditCode: true, status: true, actualStartDate: true, actualEndDate: true } } }, orderBy: { startDate: 'asc' } } },
        });
        b.baslik('Planın Gerçekleşmesi');
        if (!plan) return b.paragraf(`${yil} yılı için onaylı denetim planı yok.`);
        const biten = plan.items.filter(s => s.audit?.status === DENETIM.TAMAMLANDI).length, acilan = plan.items.filter(s => s.audit).length;
        b.sayilar([
            { ad: 'Plandaki denetim', deger: plan.items.length, renk: 'mavi' }, { ad: 'Başlatılan', deger: acilan, renk: 'mavi' },
            { ad: 'Tamamlanan', deger: biten, renk: 'yesil' }, { ad: 'Gerçekleşme', deger: yuzde(biten, plan.items.length), renk: 'gri' },
        ]);
        b.baslik('Plandaki Denetimler');
        b.tablo({
            kolonlar: [{ ad: 'Denetim', hiza: 'left' }, RISK, 'Planlanan', 'Süre (gün)', 'Denetim No', DURUM],
            satirlar: plan.items.map(s => [[s.title, s.unitName], s.riskLevel, [tarih(s.startDate), tarih(s.endDate)].filter(Boolean).join(' - '), s.plannedDays, s.audit?.auditCode, s.audit?.status ?? 'Başlatılmadı']), bos: 'Planda denetim yok.',
        });
    },
    async DENETIM(b, p, i) {
        const { denetimler, bulgular } = await veriler(p, i);
        b.baslik('Yönetici Özeti');
        b.sayilar([
            { ad: 'Yürütülen denetim', deger: denetimler.length, renk: 'mavi' }, { ad: 'Yazılan bulgu', deger: bulgular.length, renk: 'mavi' },
            { ad: 'Açık bulgu', deger: bulgular.filter(acik).length, renk: 'turuncu' }, { ad: 'Termini geçen bulgu', deger: bulgular.filter(geciken).length, renk: 'kirmizi' },
        ]);
        riskDagilimi(b, bulgular);
        b.baslik('Denetimler');
        denetimTablosu(b, denetimler);
        b.baslik('Bulgular');
        for (const f of [...bulgular].sort((x, y) => riskSirasi(x.risk) - riskSirasi(y.risk))) {
            b.altBaslik([f.code, f.title].filter(Boolean).join(' · '), 150);
            b.bilgi([['Risk', f.risk, riskRengi(f.risk)], ['Durum', f.status, durumRengi(f.status)], ['Birim', f.birim], ['Termin', tarih(f.dueDate)], ['Tespit', f.description], ['Öneri', f.recommendation]]);
        }
        if (!bulgular.length) b.paragraf('Bu dönemde yazılan bulgu yok.');
    },
};

export async function donemRaporu(prisma: PrismaService, istek: DonemRaporuIstegi): Promise<Buffer> {
    const b = belgeKur({
        ad: istek.baslik, kayit: istek.no ? `${istek.no} · ${istek.donem}` : istek.donem, filigran: istek.filigran && ORG.confidentiality, hazirlayan: istek.hazirlayan,
        kapak: { konu: istek.donem, baslik: istek.baslik.replace(/^Yıllık /, ''), no: istek.no, bilgiler: [['Hazırlayan', istek.hazirlayan], ['Rapor Tarihi', tarih(new Date())]] },
    });
    if (istek.tur === 'DENETIM') b.icindekiler();
    await YAZANLAR[istek.tur](b, prisma, istek);
    b.imza([{ unvan: 'Hazırlayan', ad: istek.hazirlayan }, { unvan: ORG.headTitle }]);
    return b.bitir();
}
