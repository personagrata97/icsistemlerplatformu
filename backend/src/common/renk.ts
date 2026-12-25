type Uclu = [number, number, number];

export const RENK_DESENI = /^#[0-9a-f]{6}$/i;
const uclu = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Uclu;
const onaltilik = (u: Uclu) => `#${u.map(d => Math.round(d).toString(16).padStart(2, '0')).join('')}`;

/** İki rengi karıştırır; `oran` ikinci rengin payıdır. */
export const karistir = (hex: string, oteki: string, oran: number) => {
    const [a, b] = [uclu(hex), uclu(oteki)];
    return onaltilik(a.map((d, i) => d * (1 - oran) + b[i] * oran) as Uclu);
};
/** CSS değişkeninde saydamlıkla birlikte kullanılabilsin diye "0 156 69" biçiminde */
export const kanallar = (hex: string) => uclu(hex).join(' ');

const parlaklik = (hex: string) => {
    const [r, g, b] = uclu(hex).map(d => d / 255).map(d => (d <= 0.03928 ? d / 12.92 : ((d + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const karsitlik = (a: string, b: string) => {
    const [acik, koyu] = [parlaklik(a), parlaklik(b)].sort((x, y) => y - x);
    return (acik + 0.05) / (koyu + 0.05);
};
/** Rengi koyu zeminde okunana kadar açar. */
export const koyuZeminde = (hex: string, zemin: string, enAz = 4.5) => {
    let [renk, oran] = [hex, 0];
    while (karsitlik(renk, zemin) < enAz && oran < 1) renk = karistir(hex, '#ffffff', (oran += 0.05));
    return renk;
};
