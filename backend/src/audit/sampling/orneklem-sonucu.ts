import { nitelikOrneklemBuyuklugu, nitelikUstSinir, parasalBirimOrneklemBuyuklugu, parasalDegerlendir } from './sampling-math';
import type { SecimKurali } from './sampling-selection';
import type { OrneklemeYontemi } from './yontemler';

export const INCELEME_SONUCU = { UYGUN: 'Uygun', AYKIRI: 'Aykırı', INCELENEMEDI: 'İncelenemedi' } as const;
export type IncelemeSonucu = keyof typeof INCELEME_SONUCU;
export const KANAATLER = ['Kabul', 'Şartlı Kabul', 'Red'] as const;
export type Kanaat = typeof KANAATLER[number];
/** frontend/lib/sampling.ts ile aynı tutulur. */
export const KANAAT_ADI: Record<Kanaat, string> = { Kabul: 'Güvenilebilir', 'Şartlı Kabul': 'Koşullu güvenilebilir', Red: 'Güvenilemez' };

/** TUMU dışındakilerde kayıtlar taramanın sonucuna göre süzülmüştür; sonuç evrene genellenmez. */
export type Kapsam = 'TUMU' | 'AYKIRI' | 'AYKIRI_EKSIK';

export interface SecimParametreleri {
    kaynak: 'DOSYA' | 'SISTEM';
    yontem: OrneklemeYontemi;
    istenen: number;
    kurallar?: SecimKurali[];
    grupKolonu?: string;
    tutarKolonu?: string;
    siralamaVar?: boolean;
    kapsam?: Kapsam;
    /** Kontrolün çalışma sıklığı ve Denetim Kuralları'nda bu sıklık için yazan en az kayıt sayısı */
    siklik?: string;
    enAzKayit?: number;
    tolereTutar?: number;
    beklenenTutar?: number;
    /** Parasal birim: seçime giren kayıtların toplamı, doğrudan alınan kayıt sayısı ve seçim aralığı */
    evrenTutari?: number;
    kesin?: number;
    aralik?: number;
    tarama?: { kaynakAdi: string; taranan: number; aykiri: number; eksik: number; kapsamDisi: number };
}

export interface SonucGirdisi {
    method: string; populationSize: number; sampleSize: number; incelenen: number; deviationsFound: number;
    confidenceLevel: unknown; errorRate: unknown;
}
export interface IncelenenKayit { sonuc: string; hataliTutar: number | null; tutar: number | null; sira: number }
export interface OrneklemSonucu {
    /** Sonucun düz cümlesi; ekran, PDF ve Excel aynı cümleyi yazar */
    cumle: string;
    tarama: string | null;
    satirlar: { ad: string; deger: string; aciklama: string }[];
    /** null: yöntem ya da kayıt sayısı kanaat hesaplamaya yetmiyor, kararı müfettiş verir */
    oneri: 'Kabul' | 'Red' | null;
}

const adet = (n: number) => n.toLocaleString('tr-TR');
const yuzde = (oran: number) => `%${(oran * 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`;
const tl = (n: number) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`;
/** Yuvarlama kararı tersine çevirmesin diye üst sınır yukarı yuvarlanır. */
const yukari = (oran: number) => Math.ceil(oran * 10000 - 1e-6) / 10000;

export const parametreleriOku = (metin: string | null | undefined): SecimParametreleri => {
    try { return JSON.parse(metin || '{}'); } catch { return {} as SecimParametreleri; }
};

export function orneklemSonucu(o: SonucGirdisi, p: SecimParametreleri, kayitlar: IncelenenKayit[] = []): OrneklemSonucu {
    const { populationSize: evren, sampleSize: orneklem, incelenen, deviationsFound: aykiri } = o;
    const guven = Number(o.confidenceLevel ?? 95) / 100;
    const incelenemeyen = kayitlar.filter(k => k.sonuc === 'INCELENEMEDI').length;
    const t = p.tarama;
    const tarama = t ? [
        `${t.kaynakAdi} taramasında ${adet(t.taranan)} kaydın tamamı kurala göre denetlendi: ${adet(t.aykiri)} kayıt aykırı`,
        t.eksik ? `, ${adet(t.eksik)} kayıtta karar için gereken bilgi eksik` : '', '.',
        t.kapsamDisi ? ` ${adet(t.kapsamDisi)} kayıt kuralın kapsamı dışında kaldı.` : '',
    ].join('') : null;
    const bulunan = aykiri === 0 ? 'aykırı kayıt bulunmadı' : aykiri === incelenemeyen ? `${adet(incelenemeyen)} kayıt incelenemedi`
        : `${adet(aykiri - incelenemeyen)} kayıt aykırı bulundu${incelenemeyen ? `, ${adet(incelenemeyen)} kayıt incelenemedi` : ''}`;
    const bulunanSatir = {
        ad: 'Aykırı Kayıt', deger: incelenen ? `${adet(aykiri)} (${yuzde(aykiri / incelenen)})` : '0',
        aciklama: incelenemeyen ? 'İncelenen kayıtlar içindeki payı. Belgesine ulaşılamayan kayıt da aykırı sayılır.' : 'İncelenen kayıtlar içindeki payı',
    };
    const yalniz = (cumle: string, satirlar = [bulunanSatir]): OrneklemSonucu => ({ cumle, tarama, satirlar, oneri: null });

    if (incelenen < orneklem) {
        return yalniz(incelenen === 0 ? `${adet(orneklem)} kayıt incelenecek.`
            : `${adet(orneklem)} kayıttan ${adet(incelenen)} kayıt incelendi, ${bulunan}. Sonuç, kalan ${adet(orneklem - incelenen)} kayıt da incelenince hesaplanır.`, incelenen ? [bulunanSatir] : []);
    }
    const giris = orneklem === evren ? `${adet(evren)} kaydın tamamı incelendi, ${bulunan}` : `${adet(evren)} kayıttan ${adet(orneklem)} kayıt incelendi, ${bulunan}`;
    if (p.kapsam && p.kapsam !== 'TUMU') return yalniz(`${giris}. Kayıtlar taramada öne çıkanlardan seçildiği için sonuç yalnız incelenen kayıtlar için geçerlidir.`);

    if (o.method === 'Parasal Birim' && p.evrenTutari && p.aralik !== undefined) {
        const incelemeler = kayitlar.map(k => ({ tutar: k.tutar ?? 0, hata: k.sonuc === 'INCELENEMEDI' ? k.tutar ?? 0 : k.sonuc === 'AYKIRI' ? k.hataliTutar ?? 0 : 0, kesin: k.sira <= (p.kesin ?? 0) }));
        const s = parasalDegerlendir(incelemeler, p.aralik, guven);
        const ust = Math.min(s.ustSinir, p.evrenTutari);
        const sinir = p.tolereTutar ?? 0, kabul = ust <= sinir + 0.005;
        const gerekli = sinir ? parasalBirimOrneklemBuyuklugu({ guvenDuzeyi: guven, defterDegeri: p.evrenTutari, tolereEdilebilirTutar: sinir, beklenenTutar: 0 }) : 0;
        const yetersiz = !kabul && s.bulunan === 0;
        return {
            tarama, oneri: !sinir || yetersiz ? null : kabul ? 'Kabul' : 'Red',
            cumle: `${giris}${s.bulunan ? `, bu kayıtlardaki hata ${tl(s.bulunan)}` : ''}. ${yuzde(guven)} güvenle, toplam ${tl(p.evrenTutari)} içindeki hata en çok ${tl(ust)}. ${!sinir ? ''
                : yetersiz ? `Kabul sınırı ${tl(sinir)}; bu sonucu söylemek için en az ${adet(gerekli)} kayıt incelenmesi gerekir.`
                    : `Kabul sınırı ${tl(sinir)} olduğu için tutarlara ${kabul ? 'güvenilebilir' : 'güvenilemez'}.`}`.trim(),
            satirlar: [
                bulunanSatir,
                { ad: 'Bulunan Hata', deger: tl(s.bulunan), aciklama: 'İncelenen kayıtlardaki hatalı tutarların toplamı' },
                { ad: 'Tahmini Toplam Hata', deger: tl(Math.min(s.tahmin, p.evrenTutari)), aciklama: 'Örneklemdeki hata oranı incelenmeyen kayıtlara da uygulanarak bulunur' },
                { ad: 'En Çok Hata', deger: tl(ust), aciklama: `Gerçek hatanın bundan fazla olma ihtimali en çok ${yuzde(1 - guven)}` },
                ...(sinir ? [{ ad: 'Kabul Sınırı', deger: tl(sinir), aciklama: `Toplam tutarın ${yuzde(sinir / p.evrenTutari)} kadarı` }] : []),
            ],
        };
    }

    if (orneklem !== evren && !['Rastgele', 'Sistematik', 'Tabakalı'].includes(o.method)) {
        return yalniz(`${giris}. ${o.method === 'Küme' ? 'Sonuç yalnız seçilen gruplar için geçerlidir.' : 'Sonuç yalnız incelenen kayıtlar için geçerlidir.'}`);
    }

    const sinir = Number(o.errorRate ?? 5) / 100;
    const ust = nitelikUstSinir({ orneklem, sapma: aykiri, guvenDuzeyi: guven, evren });
    const kabul = ust <= sinir + 1e-9;
    const gerekli = Math.max(p.enAzKayit ?? 0, nitelikOrneklemBuyuklugu({ guvenDuzeyi: guven, tolereEdilebilirOran: sinir, beklenenOran: 0, evren }).orneklem);
    const yetersiz = !kabul && aykiri === 0;
    const hukum = `Kabul sınırı ${yuzde(sinir)} olduğu için kontrole ${kabul ? 'güvenilebilir' : 'güvenilemez'}.`;
    return {
        tarama, oneri: yetersiz ? null : kabul ? 'Kabul' : 'Red',
        cumle: orneklem === evren ? `${giris}${aykiri ? ` (${yuzde(aykiri / evren)})` : ''}. ${hukum}`
            : `${giris}. ${yuzde(guven)} güvenle, bütün kayıtlar içindeki aykırı kayıt en çok ${adet(Math.round(ust * evren))} (${yuzde(yukari(ust))}). ${yetersiz
                ? `Kabul sınırı ${yuzde(sinir)}; bu sonucu söylemek için en az ${adet(gerekli)} kayıt incelenmesi gerekir.` : hukum}`,
        satirlar: [
            bulunanSatir,
            ...(orneklem === evren ? [] : [{ ad: 'En Çok Aykırı Kayıt', deger: `${adet(Math.round(ust * evren))} (${yuzde(yukari(ust))})`, aciklama: `Bütün kayıtlar için. Gerçek sayının bundan fazla olma ihtimali en çok ${yuzde(1 - guven)}` }]),
            { ad: 'Kabul Sınırı', deger: `${yuzde(sinir)} (${adet(Math.floor(sinir * evren + 1e-9))} kayıt)`, aciklama: 'Aykırı kayıt bu sınırı aşarsa kontrole güvenilemez' },
            ...(orneklem === evren ? [] : [{ ad: 'Gereken Kayıt', deger: `${adet(gerekli)}, incelenen ${adet(orneklem)}`, aciklama: 'Bu güven düzeyi ve sınır için en az kayıt sayısı' }]),
        ],
    };
}
