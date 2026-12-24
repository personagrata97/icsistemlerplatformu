const buyut = (k: string) => k.charAt(0).toLocaleUpperCase('tr-TR') + k.slice(1);

/** Veritabanı "KADIKÖY" ile "Kadıköy"ü ayrı saydığı için aranan metnin yaygın yazılışları. */
export function aramaBicimleri(metin: string): string[] {
    const kucuk = metin.toLocaleLowerCase('tr-TR');
    return [...new Set([metin, kucuk, metin.toLocaleUpperCase('tr-TR'), buyut(kucuk), kucuk.split(' ').map(buyut).join(' ')])];
}

/**
 * Listelerdeki arama kutusunun koşulu. İlişkili kaydın alanı noktayla yazılır: 'finding.code', 'ekip.some.user.displayName'.
 * Arama boşsa hiçbir şeyi elemeyen koşul döner.
 */
export function aramaKosulu(metin: string | null | undefined, alanlar: readonly string[]): any {
    const aranan = metin?.trim();
    if (!aranan) return {};
    return { OR: alanlar.flatMap(yol => aramaBicimleri(aranan).map(b => yol.split('.').reduceRight<any>((ic, ad) => ({ [ad]: ic }), { contains: b }))) };
}
