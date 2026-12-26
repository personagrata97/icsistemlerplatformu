import type { Prisma, PrismaClient } from '@prisma/client';
import { UYARI_BITTI } from '../../alert-system/uyari-akisi';
import { getActiveGovernanceConfig, type GovernanceEvrenRiskiConfig } from '../../common/governance-config.types';
import { ozelligi } from '../../common/listeler/listeler';
import { AKTIF, ayEkle, SONUC } from '../../control/kontrol';
import { DENETIM } from '../denetim-durumu';
import { ACIK_SAYILMAYAN, BULGU, SONUCLANMIS } from '../finding-workflow';
import { ADIM, ETKINLIK as ADIM_ETKINLIGI, TEST_SONUCU } from '../program/program-akisi';

export const DUZEYLER = ['Düşük', 'Orta', 'Yüksek'] as const;
export const ETKINLIKLER = ['Zayıf', 'Orta', 'Güçlü'] as const;
export const SEVIYELER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'] as const;
export const DEGISIMLER = ['Yönetici', 'İş Akışı', 'Program'] as const;
export const KONU = 'Denetim Konusu';
export type Duzey = typeof DUZEYLER[number];
export type Seviye = typeof SEVIYELER[number];

/** Müfettişin birim için verdiği değerler */
export interface Degerlendirme {
    maliEtki: string | null; suistimal: string | null; islemHacmi: string | null; karmasiklik: string | null; kritiklik: string | null;
    calisanSayisi: number | null; degisim: string | null; kontrolEtkinligi: string | null;
}
/** Sistemdeki kayıtlardan gelen sayılar */
export interface Sinyaller {
    acikBulgu: Partial<Record<Seviye, number>>;
    kapananBulgu: Partial<Record<Seviye, number>>;
    etkinOlmayanKontrol: number;
    riskUyarisi: number;
}
export interface DokumSatiri { ad: string; deger: string; puan: number }
export interface Puan { dogal: number; dogalDuzey: Duzey; puan: number; seviye: Seviye; dokum: DokumSatiri[] }

const ETKENLER = [['maliEtki', 'Mali Etki'], ['suistimal', 'Suistimale Açıklık'], ['islemHacmi', 'İşlem Hacmi'], ['karmasiklik', 'İşin Zorluğu'], ['kritiklik', 'İş Durursa Etkisi']] as const;
const degeri = (d: string | null) => DUZEYLER.indexOf(d as Duzey) + 1;
const seviyesi = (puan: number, e: GovernanceEvrenRiskiConfig['seviyeEsikleri']): Seviye => (['Kritik', 'Yüksek', 'Orta'] as const).find(s => puan >= e[s]) ?? 'Düşük';
const say = (n: Partial<Record<Seviye, number>>) => SEVIYELER.filter(s => n[s]).map(s => `${n[s]} ${s.toLocaleLowerCase('tr-TR')}`).join(', ');
const topla = (sayilar: Partial<Record<Seviye, number>>, puanlar: Partial<Record<Seviye, number>>) => SEVIYELER.reduce((t, s) => t + (sayilar[s] ?? 0) * (puanlar[s] ?? 0), 0);

/** Kesirli payları, toplamları yuvarlanmış toplama eşit kalacak biçimde tam sayıya çevirir. */
function tamSayilar(paylar: number[], toplam: number): number[] {
    const tam = paylar.map(Math.floor), sira = paylar.map((p, i) => [p - tam[i], i] as const).sort((a, b) => b[0] - a[0]);
    for (let i = 0, kalan = toplam - tam.reduce((t, x) => t + x, 0); kalan > 0; i++, kalan--) tam[sira[i % sira.length][1]]++;
    return tam;
}

/**
 * Doğal risk, etkenlerin ağırlıklı ortalamasıdır; yakın zamanda değişen birimde artar. Kontrol etkinliği bunun ne kadarının kaldığını belirler,
 * üstüne bulgu, kontrol testi ve risk uyarılarının puanı eklenir. Dökümdeki satırların toplamı her zaman puana eşittir.
 * Etik bildirim ve MASAK vakası puana girmez: puandaki değişim, birim hakkında gizli bir inceleme olduğunu belli ederdi.
 */
export function puanla(d: Degerlendirme, s: Sinyaller, k: GovernanceEvrenRiskiConfig): Puan | null {
    if (ETKENLER.some(([alan]) => !degeri(d[alan])) || !ETKINLIKLER.includes(d.kontrolEtkinligi as never)) return null;
    const { calisanSayisi: n, kontrolEtkinligi } = d;
    const etkenler = [
        ...ETKENLER.map(([alan, ad]) => ({ ad, deger: d[alan]!, duzey: degeri(d[alan]), agirlik: k.agirliklar[alan] })),
        // Çalışan sayısı yazılmamışsa ortalamaya katılmaz.
        ...(n === null ? [] : [{ ad: 'Çalışan Sayısı', deger: String(n), duzey: n >= k.calisanEsikleri.yuksek ? 3 : n >= k.calisanEsikleri.orta ? 2 : 1, agirlik: k.agirliklar.calisan }]),
    ].filter(e => e.agirlik > 0);
    const agirlik = etkenler.reduce((t, e) => t + e.agirlik, 0) || 1;
    const paylar = etkenler.map(e => (e.duzey * e.agirlik * 100) / (3 * agirlik)), temel = Math.round(paylar.reduce((t, p) => t + p, 0));
    const tam = tamSayilar(paylar, temel);
    const dokum: DokumSatiri[] = etkenler.map((e, i) => ({ ad: e.ad, deger: e.deger, puan: tam[i] }));
    const ekle = (ad: string, deger: string, puan: number) => { dokum.push({ ad, deger, puan }); return puan; };

    const dogal = Math.min(100, d.degisim ? Math.round(temel * (1 + k.degisimArtisi / 100)) : temel);
    if (dogal !== temel) ekle('Son Bir Yıldaki Değişim', d.degisim!, dogal - temel);
    const kalan = Math.round((dogal * k.kalanRiskOrani[kontrolEtkinligi as 'Orta']) / 100);
    ekle('Kontrol Etkinliği', kontrolEtkinligi!, kalan - dogal);

    let puan = kalan;
    const sinyal = (var_: boolean, ad: string, deger: string, ham: number, tavan: number) => { if (var_) puan += ekle(ad, ham > tavan ? `${deger} (en çok ${tavan} puan)` : deger, Math.min(ham, tavan)); };
    sinyal(!!say(s.acikBulgu), 'Açık Bulgular', say(s.acikBulgu), topla(s.acikBulgu, k.acikBulguPuani), k.acikBulguTavani);
    const kapanan = { Kritik: s.kapananBulgu.Kritik, 'Yüksek': s.kapananBulgu['Yüksek'] };
    sinyal(!!say(kapanan), `Son ${k.kapananBulguYili} Yılda Kapanan Bulgular`, say(kapanan), topla(kapanan, k.kapananBulguPuani), k.kapananBulguTavani);
    sinyal(s.etkinOlmayanKontrol > 0, 'Etkin Olmayan Kontroller', `${s.etkinOlmayanKontrol} kontrol`, s.etkinOlmayanKontrol * k.kontrolPuani, k.kontrolTavani);
    sinyal(s.riskUyarisi > 0, 'Açık Risk Uyarıları', `${s.riskUyarisi} uyarı`, s.riskUyarisi * k.uyariPuani, k.uyariTavani);
    if (puan > 100) puan += ekle('100 Puan Sınırı', 'Aşıldı', 100 - puan);

    const dogalDuzey = DUZEYLER[Math.min(3, Math.max(1, Math.round((dogal * 3) / 100))) - 1];
    return { dogal, dogalDuzey, puan, seviye: seviyesi(puan, k.seviyeEsikleri), dokum };
}

/** Risk haritasındaki hücrenin seviyesi: o doğal risk ve kontrol etkinliğinde, başka kayıt yokken çıkan seviye */
export const haritaSeviyesi = (dogal: Duzey, etkinlik: typeof ETKINLIKLER[number], k: GovernanceEvrenRiskiConfig): Seviye =>
    seviyesi(Math.round((degeri(dogal) * k.kalanRiskOrani[etkinlik]) / 3), k.seviyeEsikleri);

export type EvrenDb = Pick<PrismaClient, 'auditableUnit' | 'finding' | 'audit' | 'control' | 'controlItem' | 'uyari'>;
const GUVENCE_DISI = ['DANISMANLIK', 'TAKIP', 'SORUSTURMA'];

/** Evrendeki birimler; puanı, son denetimi ve sıradaki denetimiyle. Plan önerileri, raporlar ve ekranlar aynı sonucu kullanır. */
export async function evreniHesapla(db: EvrenDb, where: Prisma.AuditableUnitWhereInput = {}, simdi = new Date()) {
    const { evrenRiski: k, samplingAndRisk: { auditFrequencyYears: araliklar } } = getActiveGovernanceConfig();
    const birimler = await db.auditableUnit.findMany({ where, include: { orgUnit: { select: { type: true, isActive: true } }, degerlendiren: { select: { displayName: true } } }, orderBy: { name: 'asc' } });
    if (!birimler.length) return [];
    const kapanisSiniri = new Date(simdi); kapanisSiniri.setFullYear(simdi.getFullYear() - k.kapananBulguYili);
    // Gizli denetim ve bulgular, puandan anlaşılmasın diye hesaba katılmaz.
    const [bulgular, denetimler, kontroller, envanter, uyarilar] = await Promise.all([
        db.finding.findMany({
            where: {
                isDeleted: false, isConfidential: false, audit: { isDeleted: false, isConfidential: false },
                OR: [{ status: { notIn: ACIK_SAYILMAYAN } }, { status: BULGU.RISK_KABUL }, { status: { in: SONUCLANMIS }, updated_at: { gte: kapanisSiniri } }],
            },
            select: { risk: true, status: true, department: true, audit: { select: { auditableUnitId: true } } },
        }),
        db.audit.findMany({
            where: { isDeleted: false, isConfidential: false, status: DENETIM.TAMAMLANDI, auditableUnitId: { not: null } },
            select: { id: true, auditCode: true, type: true, opinion: true, auditableUnitId: true, actualEndDate: true, updated_at: true },
        }),
        db.control.findMany({
            where: { aktif: true, risk: { aktif: true, process: { aktif: true } } },
            select: {
                controlItemId: true, controlItem: { select: { sonTestSonucu: true } }, risk: { select: { process: { select: { unitId: true } } } },
                tests: { where: { status: ADIM.ONAYLANDI, program: { audit: { isDeleted: false, isConfidential: false } } }, orderBy: { reviewedAt: 'desc' }, take: 1, select: { testResult: true, operatingEffectiveness: true } },
            },
        }),
        db.controlItem.findMany({ where: { status: AKTIF, sonTestSonucu: SONUC.ETKIN_DEGIL }, select: { id: true, department: true } }),
        db.uyari.findMany({ where: { durum: { notIn: UYARI_BITTI }, risk_seviyesi: 'RED' }, select: { birimId: true } }),
    ]);

    return birimler.map(({ orgUnit, degerlendiren, ...b }) => {
        const type = orgUnit?.type ?? KONU, sube = ozelligi('BIRIM_TURU', type) === 'SUBE';
        // Bulgu, denetlenen birimin yanında tebliğ edildiği birimin de riskidir.
        const ilgili = bulgular.filter(f => f.audit?.auditableUnitId === b.id || (b.orgUnitId && f.department === b.name));
        const sayac = (liste: typeof bulgular) => liste.reduce<Partial<Record<Seviye, number>>>((t, f) => ({ ...t, [f.risk]: (t[f.risk as Seviye] ?? 0) + 1 }), {});
        // Kabul edilen risk giderilmiş sayılmaz.
        const kapandi = (f: typeof bulgular[number]) => SONUCLANMIS.includes(f.status) && f.status !== BULGU.RISK_KABUL;
        const kendi = kontroller.filter(c => c.risk.process.unitId === b.id), bagli = new Set(kendi.map(c => c.controlItemId));
        const etkinDegil = (c: typeof kontroller[number]) => c.controlItem?.sonTestSonucu === SONUC.ETKIN_DEGIL
            || c.tests.some(t => t.testResult === TEST_SONUCU.BASARISIZ || t.operatingEffectiveness === ADIM_ETKINLIGI.DEGIL);
        const sinyaller: Sinyaller = {
            acikBulgu: sayac(ilgili.filter(f => !kapandi(f))), kapananBulgu: sayac(ilgili.filter(kapandi)),
            etkinOlmayanKontrol: kendi.filter(etkinDegil).length + (b.orgUnitId ? envanter.filter(e => e.department === b.name && !bagli.has(e.id)).length : 0),
            riskUyarisi: b.orgUnitId ? uyarilar.filter(u => u.birimId === b.name).length : 0,
        };
        const hesap = puanla(b, sinyaller, k);
        const seviye = (b.elleSeviye as Seviye | null) ?? hesap?.seviye ?? null;

        const [son] = denetimler.filter(d => d.auditableUnitId === b.id && !GUVENCE_DISI.includes(ozelligi('DENETIM_TURU', d.type) ?? ''))
            .map(d => ({ id: d.id as string | null, no: d.auditCode, sonuc: d.opinion, tarih: d.actualEndDate ?? d.updated_at })).sort((x, y) => +y.tarih - +x.tarih);
        const sonDenetim = !son || (b.oncekiDenetim && b.oncekiDenetim > son.tarih) ? (b.oncekiDenetim ? { id: null, no: null, sonuc: null, tarih: b.oncekiDenetim } : null) : son;
        const aralik = b.denetimAraligi ?? (seviye ? araliklar[seviye === 'Kritik' ? 'Yüksek' : seviye][sube ? 'branch' : 'hq'] : null);
        return {
            ...b, type, sube, degerlendiren: degerlendiren?.displayName ?? null, hesap, seviye, sinyaller, acikBulguSayisi: Object.values(sinyaller.acikBulgu).reduce((t, n) => t + n!, 0),
            sonDenetim, aralik, siradakiDenetim: sonDenetim && aralik ? ayEkle(sonDenetim.tarih, aralik * 12) : null,
            degerlendirmeBekliyor: !hesap || !b.degerlendirildi || ayEkle(b.degerlendirildi, k.degerlendirmeAyi) < simdi,
        };
    });
}
export type EvrenBirimi = Awaited<ReturnType<typeof evreniHesapla>>[number];
