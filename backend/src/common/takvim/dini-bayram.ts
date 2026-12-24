/**
 * Dini bayram günlerinin hesabı. Diyanet takviminin dayandığı ölçüt uygulanır: kameri ay, ay ile güneş arasındaki
 * açı 8 dereceye ulaştıktan sonraki gün başlar. 2016-2027 arasında ilan edilen bütün bayramlarla aynı sonucu verir.
 * Sınıra yakın aylarda ilan edilen tarih bir gün farklı olabileceğinden sonuç, Ayarlar ekranında onaylanana kadar "Hesaplandı" görünür.
 */
const GUN_MS = 86400000;
const OLCUT_DERECE = 8;
/** Şevval 1447 ayının (20 Mart 2026) kavuşum sırası */
const SEVVAL_1447 = 324;

const sin = (x: number) => Math.sin(x * Math.PI / 180);
const cos = (x: number) => Math.cos(x * Math.PI / 180);

/** Kavuşum (yeni ay) anı; Meeus, Astronomical Algorithms, 49. bölüm */
function kavusum(k: number): number {
    const T = k / 1236.85;
    const E = 1 - 0.002516 * T - 0.0000074 * T * T;
    const M = 2.5534 + 29.1053567 * k;
    const A = 201.5643 + 385.81693528 * k + 0.0107582 * T * T;
    const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T;
    const O = 124.7746 - 1.56375588 * k;
    const jd = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T
        - 0.4072 * sin(A) + 0.17241 * E * sin(M) + 0.01608 * sin(2 * A) + 0.01039 * sin(2 * F) + 0.00739 * E * sin(A - M)
        - 0.00514 * E * sin(A + M) + 0.00208 * E * E * sin(2 * M) - 0.00111 * sin(A - 2 * F) - 0.00057 * sin(A + 2 * F)
        + 0.00056 * E * sin(2 * A + M) - 0.00042 * sin(3 * A) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F)
        - 0.00024 * E * sin(2 * A - M) - 0.00017 * sin(O);
    return (jd - 2440587.5) * GUN_MS;
}

/** Ay ile güneş arasındaki açı (derece) */
function acikUzaklik(ms: number): number {
    const d = ms / GUN_MS - 10957.5;
    const D = 297.8502 + 12.19074912 * d;
    const M = 357.5291 + 0.98560028 * d;
    const A = 134.9634 + 13.06499295 * d;
    const F = 93.2721 + 13.22935024 * d;
    const ayBoylami = 218.3165 + 13.17639648 * d + 6.289 * sin(A) + 1.274 * sin(2 * D - A) + 0.658 * sin(2 * D) + 0.214 * sin(2 * A)
        - 0.186 * sin(M) - 0.114 * sin(2 * F) + 0.059 * sin(2 * D - 2 * A) + 0.057 * sin(2 * D - M - A) + 0.053 * sin(2 * D + A)
        + 0.046 * sin(2 * D - M) - 0.041 * sin(M - A) - 0.035 * sin(D) - 0.031 * sin(M + A);
    const ayEnlemi = 5.128 * sin(F) + 0.281 * sin(A + F) + 0.278 * sin(A - F) + 0.173 * sin(2 * D - F)
        + 0.055 * sin(2 * D + F - A) + 0.046 * sin(2 * D - F - A);
    const gunesBoylami = 280.4665 + 0.98564736 * d + 1.915 * sin(M) + 0.02 * sin(2 * M);
    return Math.acos(cos(ayEnlemi) * cos(ayBoylami - gunesBoylami)) * 180 / Math.PI;
}

/** Şevval 1447'den itibaren sıradaki kameri ayın ilk günü. Hilal en son Amerika kıtasında, 01.00 UTC sularında görülebilir. */
function ayBasi(sira: number): number {
    let gun = (Math.floor(kavusum(SEVVAL_1447 + sira) / GUN_MS) + 1) * GUN_MS;
    while (acikUzaklik(gun + 3600000) < OLCUT_DERECE) gun += GUN_MS;
    return gun;
}

export interface BayramGunu { gun: string; ad: string }

const gunler = (ad: string, ilk: number, sayi: number): BayramGunu[] =>
    Array.from({ length: sayi }, (_, i) => ({ gun: new Date(ilk + i * GUN_MS).toISOString().slice(0, 10), ad: `${ad} ${i + 1}. gün` }));

/** O yıla düşen bayramlar; her bayram bütün günleriyle döner. Bir yılda aynı bayram iki kez olabilir (2033, 2039). */
export function diniBayramlar(yil: number): BayramGunu[][] {
    const yakin = Math.round((yil - 2026) * 365.2425 / 354.367);
    return [-1, 0, 1, 2].flatMap(i => {
        const sevval = (yakin + i) * 12;
        return [gunler('Ramazan Bayramı', ayBasi(sevval), 3), gunler('Kurban Bayramı', ayBasi(sevval + 2) + 9 * GUN_MS, 4)];
    }).filter(bayram => bayram.some(g => g.gun.startsWith(String(yil)))).sort((a, b) => a[0].gun.localeCompare(b[0].gun));
}
