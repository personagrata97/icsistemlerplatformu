/** Metin içinde geçen tutar: "15.000 TL" */
export const tl = (n: number) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`;
