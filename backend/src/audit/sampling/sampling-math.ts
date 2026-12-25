import { BadRequestException } from '@nestjs/common';

/**
 * Örneklem hesaplarının tek kaynağı.
 *
 * Nitelik örneklemesinde (kontrol işledi / işlemedi) örneklem büyüklüğü ve üst sapma sınırı
 * normal dağılım yaklaşımıyla değil kesin dağılımla hesaplanır:
 *  - Evren büyüklüğü biliniyorsa hipergeometrik dağılım (iadesiz seçim, sonlu evren),
 *  - bilinmiyorsa binom dağılımı.
 * Aynı dağılım hem büyüklüğü belirlerken hem sonucu değerlendirirken kullanıldığı için
 * hesaplanan büyüklükte ve izin verilen sapma sayısında test her zaman kabul verir.
 */

export const AZAMI_ORNEKLEM = 5000;

/** Oranlar 0-1 aralığındadır (yüzde 5 = 0.05). */
export interface NitelikBuyuklukGirdisi {
    guvenDuzeyi: number;
    tolereEdilebilirOran: number;
    beklenenOran: number;
    evren?: number;
}

export interface NitelikBuyuklukSonucu {
    orneklem: number;
    izinVerilenSapma: number;
}

const EPS = 1e-9;

const LANCZOS = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** ln Γ(x), x > 0 */
export function lnGamma(x: number): number {
    if (x < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
    }
    const y = x - 1;
    let a = 0.99999999999980993;
    const t = y + 7.5;
    for (let i = 0; i < LANCZOS.length; i++) a += LANCZOS[i] / (y + i + 1);
    return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(a);
}

function lnKombinasyon(n: number, k: number): number {
    if (k < 0 || k > n) return -Infinity;
    if (k === 0 || k === n) return 0;
    return lnGamma(n + 1) - lnGamma(k + 1) - lnGamma(n - k + 1);
}

/** P(X ≤ k), X ~ Binom(n, p) */
export function binomCdf(k: number, n: number, p: number): number {
    if (k < 0) return 0;
    if (k >= n) return 1;
    if (p <= 0) return 1;
    if (p >= 1) return 0;
    let toplam = 0;
    for (let i = 0; i <= k; i++) {
        toplam += Math.exp(lnKombinasyon(n, i) + i * Math.log(p) + (n - i) * Math.log1p(-p));
    }
    return Math.min(1, toplam);
}

/** P(X ≤ k); N kayıtlık evrende D sapma varken iadesiz seçilen n kayıttaki sapma sayısı X */
export function hipergeometrikCdf(k: number, N: number, D: number, n: number): number {
    if (k < 0) return 0;
    const alt = Math.max(0, n - (N - D));
    const ust = Math.min(n, D);
    if (k >= ust) return 1;
    const payda = lnKombinasyon(N, n);
    let toplam = 0;
    for (let i = alt; i <= k; i++) {
        toplam += Math.exp(lnKombinasyon(D, i) + lnKombinasyon(N - D, n - i) - payda);
    }
    return Math.min(1, toplam);
}

function guvenKontrol(guvenDuzeyi: number): void {
    if (!Number.isFinite(guvenDuzeyi) || guvenDuzeyi <= 0 || guvenDuzeyi >= 1) {
        throw new BadRequestException('Güven düzeyi %0 ile %100 arasında olabilir.');
    }
}

function evrenKontrol(evren: number | undefined): void {
    if (evren !== undefined && (!Number.isInteger(evren) || evren < 1)) {
        throw new BadRequestException('Evren büyüklüğü için 1 ya da daha büyük bir tam sayı girin.');
    }
}

/** Kontrol testi için en küçük yeterli örneklem büyüklüğü. */
export function nitelikOrneklemBuyuklugu(g: NitelikBuyuklukGirdisi): NitelikBuyuklukSonucu {
    guvenKontrol(g.guvenDuzeyi);
    evrenKontrol(g.evren);
    if (!Number.isFinite(g.tolereEdilebilirOran) || g.tolereEdilebilirOran <= 0 || g.tolereEdilebilirOran >= 1) {
        throw new BadRequestException('Tolere edilebilir sapma oranı %0\'dan büyük, %100\'den küçük olabilir.');
    }
    if (!Number.isFinite(g.beklenenOran) || g.beklenenOran < 0) {
        throw new BadRequestException('Beklenen sapma oranı negatif olamaz.');
    }
    if (g.beklenenOran >= g.tolereEdilebilirOran) {
        throw new BadRequestException('Beklenen sapma oranı, tolere edilebilir orandan büyük ya da ona eşit olamaz.');
    }

    const kabulEsigi = 1 - g.guvenDuzeyi + EPS;
    const N = g.evren;
    // Tolere edilebilir oranı aşan en küçük sapma sayısı
    const asimSayisi = N !== undefined ? Math.floor(N * g.tolereEdilebilirOran + EPS) + 1 : 0;
    const ustSinir = N !== undefined ? Math.min(N, AZAMI_ORNEKLEM) : AZAMI_ORNEKLEM;

    for (let n = 1; n <= ustSinir; n++) {
        const k = g.beklenenOran === 0 ? 0 : Math.ceil(n * g.beklenenOran - EPS);
        const olasilik = N !== undefined
            ? hipergeometrikCdf(k, N, asimSayisi, n)
            : binomCdf(k, n, g.tolereEdilebilirOran);
        if (olasilik <= kabulEsigi) return { orneklem: n, izinVerilenSapma: k };
    }

    if (N !== undefined && N <= AZAMI_ORNEKLEM) {
        // Evrenin tamamı incelenir; belirsizlik kalmaz.
        return { orneklem: N, izinVerilenSapma: Math.floor(N * g.tolereEdilebilirOran + EPS) };
    }
    throw new BadRequestException(
        'Girilen değerlerle örneklem büyüklüğü 5.000\'i aşıyor. Tolere edilebilir oranı artırın veya beklenen oranı düşürün.',
    );
}

/**
 * Evrendeki gerçek sapma oranının tek yönlü üst sınırı (0-1).
 * Örneklemde hiç sapma bulunmaması gerçek oranın sıfır olduğu anlamına gelmez.
 */
export function nitelikUstSinir(p: { orneklem: number; sapma: number; guvenDuzeyi: number; evren?: number }): number {
    guvenKontrol(p.guvenDuzeyi);
    sapmaKontrol(p.orneklem, p.sapma, p.evren);
    const alfa = 1 - p.guvenDuzeyi + EPS;

    if (p.evren !== undefined) {
        const N = p.evren;
        let alt = p.sapma;
        let ust = N - (p.orneklem - p.sapma);
        // Olasılık alfa'yı aşan en büyük sapma sayısı
        while (alt < ust) {
            const orta = Math.ceil((alt + ust) / 2);
            if (hipergeometrikCdf(p.sapma, N, orta, p.orneklem) > alfa) alt = orta;
            else ust = orta - 1;
        }
        return alt / N;
    }

    if (p.sapma >= p.orneklem) return 1;
    let alt = 0;
    let ust = 1;
    while (ust - alt > 1e-9) {
        const orta = (alt + ust) / 2;
        if (binomCdf(p.sapma, p.orneklem, orta) > alfa) alt = orta;
        else ust = orta;
    }
    return (alt + ust) / 2;
}

function sapmaKontrol(orneklem: number, sapma: number, evren?: number): void {
    evrenKontrol(evren);
    if (!Number.isInteger(orneklem) || orneklem < 1) {
        throw new BadRequestException('Örneklem büyüklüğü en az 1 olabilir.');
    }
    if (!Number.isInteger(sapma) || sapma < 0) {
        throw new BadRequestException('Sapma sayısı için sıfır ya da daha büyük bir tam sayı girin.');
    }
    if (sapma > orneklem) {
        throw new BadRequestException(`Sapma sayısı (${sapma}) örneklem büyüklüğünden (${orneklem}) fazla olamaz.`);
    }
    if (evren !== undefined && orneklem > evren) {
        throw new BadRequestException(`Örneklem büyüklüğü (${orneklem}) evrendeki kayıt sayısından (${evren}) fazla olamaz.`);
    }
}

/** Beklenen hata tutarı için genişletme katsayısı (parasal birim örneklemesi, güven düzeyine göre). */
function genisletmeKatsayisi(guvenDuzeyi: number): number {
    if (guvenDuzeyi >= 0.99) return 1.9;
    if (guvenDuzeyi >= 0.95) return 1.6;
    return 1.5;
}

/** Parasal birim örneklemesinde örneklem büyüklüğü. */
export function parasalBirimOrneklemBuyuklugu(p: {
    defterDegeri: number;
    tolereEdilebilirTutar: number;
    beklenenTutar: number;
    guvenDuzeyi: number;
}): number {
    guvenKontrol(p.guvenDuzeyi);
    if (!(p.defterDegeri > 0) || !(p.tolereEdilebilirTutar > 0) || !(p.beklenenTutar >= 0)) {
        throw new BadRequestException('Evren tutarı ve tolere edilebilir tutar sıfır olamaz, beklenen hata tutarı eksi olamaz.');
    }
    const payda = p.tolereEdilebilirTutar - p.beklenenTutar * genisletmeKatsayisi(p.guvenDuzeyi);
    if (payda <= 0) {
        throw new BadRequestException('Beklenen hata tutarı tolere edilebilir tutara göre çok yüksek.');
    }
    return Math.ceil((p.defterDegeri * -Math.log(1 - p.guvenDuzeyi)) / payda - EPS);
}

/** Poisson güven katsayısı: sapma sayısı `hata` iken beklenen sapmanın üst sınırı. Güven %95, hata 0 için 3,00; hata 1 için 4,74. */
export function poissonUstSinir(hata: number, guvenDuzeyi: number): number {
    guvenKontrol(guvenDuzeyi);
    const alfa = 1 - guvenDuzeyi;
    const cdf = (lambda: number) => {
        let terim = Math.exp(-lambda), toplam = terim;
        for (let i = 1; i <= hata; i++) toplam += terim *= lambda / i;
        return toplam;
    };
    let alt = 0, ust = 10;
    while (cdf(ust) > alfa) ust *= 2;
    while (ust - alt > 1e-9) {
        const orta = (alt + ust) / 2;
        if (cdf(orta) > alfa) alt = orta; else ust = orta;
    }
    return ust;
}

export interface ParasalSonuc { bulunan: number; tahmin: number; ustSinir: number }

/**
 * Parasal birim örneklemesinin sonucu. Seçim aralığına ulaşan kayıtların tamamı incelendiği için hataları olduğu gibi toplanır.
 * Kalan kayıtlarda her hata, tutarının hatalı kısmı kadar seçim aralığını temsil eder; üst sınıra Poisson payı eklenir (Stringer sınırı).
 */
export function parasalDegerlendir(kayitlar: { tutar: number; hata: number; kesin: boolean }[], aralik: number, guvenDuzeyi: number): ParasalSonuc {
    const hatali = kayitlar.filter(k => k.hata > 0);
    const kesinHata = hatali.filter(k => k.kesin).reduce((t, k) => t + k.hata, 0);
    const paylar = hatali.filter(k => !k.kesin).map(k => Math.min(1, k.hata / k.tutar)).sort((a, b) => b - a);
    const bulunan = hatali.reduce((t, k) => t + k.hata, 0);
    const tahmin = kesinHata + paylar.reduce((t, p) => t + p * aralik, 0);
    if (kayitlar.every(k => k.kesin)) return { bulunan, tahmin, ustSinir: kesinHata };
    const pay = paylar.reduce((t, p, i) => t + p * (poissonUstSinir(i + 1, guvenDuzeyi) - poissonUstSinir(i, guvenDuzeyi)), poissonUstSinir(0, guvenDuzeyi));
    return { bulunan, tahmin, ustSinir: kesinHata + pay * aralik };
}

export type Rng = () => number;

/** Tohumlu üreteç (mulberry32): aynı tohum aynı seçimi üretir. */
export function rngOlustur(tohum: number): Rng {
    let a = tohum >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Fisher-Yates: her kaydın seçilme olasılığı eşittir. Girdi dizisi değişmez. */
export function karistir<T>(dizi: readonly T[], rng: Rng): T[] {
    const kopya = [...dizi];
    for (let i = kopya.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [kopya[i], kopya[j]] = [kopya[j], kopya[i]];
    }
    return kopya;
}
