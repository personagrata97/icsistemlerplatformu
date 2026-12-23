/**
 * Uygulamanın gizli anahtarları. Hepsi sunucunun ortam değişkenlerinden gelir, kodda varsayılanları yoktur.
 * Eksik, kısa ya da kurulum şablonundan kopyalanmış anahtarla uygulama başlamaz.
 */
const ANAHTARLAR = {
    ENCRYPTION_KEY: { enAz: 32, is: 'Etik ve yaptırım kayıtlarının gizli alanlarını şifreler.' },
    LOG_SIGNING_KEY: { enAz: 32, is: 'İşlem kayıtlarını imzalar.' },
} as const;
export type AnahtarAdi = keyof typeof ANAHTARLAR;

/** Şablonlardaki örnek değerler ve "aaaa…" gibi tekrardan oluşan anahtarlar */
const tahminEdilebilir = (deger: string) => /DEG[Iİ]S|URETIM|DEVELOPMENT|gelistirme|secure-key/i.test(deger) || new Set(deger).size < 10;

export function anahtarHatalari(ortam: NodeJS.ProcessEnv = process.env): string[] {
    const hatalar = Object.entries(ANAHTARLAR).flatMap(([ad, kural]) => {
        const deger = ortam[ad]?.trim() ?? '';
        if (!deger) return [`${ad} tanımlı değil. ${kural.is}`];
        // Anahtar değişirse önceki veriler okunamaz; deneme kurulumundaki veriler örnek anahtarla da açılabilsin.
        if (ortam.NODE_ENV === 'development') return [];
        if (deger.length < kural.enAz) return [`${ad} ${kural.enAz} karakterden kısa.`];
        return tahminEdilebilir(deger) ? [`${ad} kurulum şablonundaki örnek değerle bırakılmış ya da tahmin edilebilir.`] : [];
    });
    const dolu = Object.keys(ANAHTARLAR).map(ad => ortam[ad]?.trim()).filter(Boolean);
    if (new Set(dolu).size < dolu.length) hatalar.push('İki anahtar birbirinden farklı olmalıdır.');
    return hatalar;
}

/** Uygulama açılışında çağrılır. */
export function anahtarlariDogrula(): void {
    const hatalar = anahtarHatalari();
    if (hatalar.length === 0) return;
    console.error([
        '\nUygulama başlatılmadı. backend/.env dosyasındaki gizli anahtarları düzeltin:',
        ...hatalar.map(h => `  - ${h}`),
        'Eksik anahtarları üretmek için backend klasöründe: node scripts/anahtar-uret.js\n',
    ].join('\n'));
    process.exit(1);
}

export function gizliAnahtar(ad: AnahtarAdi): string {
    const deger = process.env[ad]?.trim();
    if (deger) return deger;
    if (process.env.NODE_ENV === 'test') return `test-${ad}`;
    throw new Error(`${ad} ortam değişkeni tanımlı değil.`);
}
