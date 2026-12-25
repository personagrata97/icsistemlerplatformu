/** backend/src/common/renk.ts ile aynı hesap; renk kaydedilmeden önce uyarmak için */
export function renkKanallari(hex: string): number[] | null {
    return /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : null;
}

/** Rengin üzerindeki beyaz yazının okunurluğu: 1 (görünmez) ile 21 arası */
export function beyazlaKarsitlik(hex: string): number {
    const [r, g, b] = (renkKanallari(hex) ?? [255, 255, 255]).map(d => d / 255).map(d => (d <= 0.03928 ? d / 12.92 : ((d + 0.055) / 1.055) ** 2.4));
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
