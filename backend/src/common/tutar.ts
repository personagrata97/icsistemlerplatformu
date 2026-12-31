/** Metin içinde geçen tutar: "15.000 TL", kuruş varsa "18.500,50 TL" */
export const tl = (n: number) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} TL`;
