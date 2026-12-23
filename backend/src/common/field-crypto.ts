import * as crypto from 'crypto';

/**
 * Veritabanında şifreli tutulan alanların tek şifreleme yeri.
 * Yeni değerler AES-256-GCM ile `gcm:iv:etiket:veri` biçiminde yazılır; eski AES-256-CBC değerler de okunur.
 */
const GCM_BICIMI = /^gcm:([0-9a-f]{24}):([0-9a-f]{32}):((?:[0-9a-f]{2})*)$/;
const ESKI_BICIM = /^([0-9a-f]{32}):((?:[0-9a-f]{32})+)$/;
export const SIFRE_COZULEMEDI = 'Şifreli veri okunamadı';

const anahtarlar = new Map<string, Buffer>();

function anahtar(tuz: string): Buffer {
    const ana = process.env.ENCRYPTION_KEY;
    if (!ana && process.env.NODE_ENV === 'production') throw new Error('ENCRYPTION_KEY ortam değişkeni tanımlı değil.');
    const kaynak = ana || 'icsistemler-platformu-secure-key-1234567890';
    const ad = `${tuz}|${kaynak}`;
    if (!anahtarlar.has(ad)) anahtarlar.set(ad, crypto.scryptSync(kaynak, tuz, 32));
    return anahtarlar.get(ad)!;
}
const gcmAnahtari = () => anahtar(process.env.ENCRYPTION_SALT || 'icsistemler-platformu-kdf-salt-v2');

export function sifrele(metin: string | null | undefined): string | null {
    if (!metin) return null;
    const iv = crypto.randomBytes(12);
    const sifreleyici = crypto.createCipheriv('aes-256-gcm', gcmAnahtari(), iv);
    const veri = Buffer.concat([sifreleyici.update(metin, 'utf8'), sifreleyici.final()]);
    return `gcm:${iv.toString('hex')}:${sifreleyici.getAuthTag().toString('hex')}:${veri.toString('hex')}`;
}

export const sifreliMi = (metin: string) => GCM_BICIMI.test(metin) || ESKI_BICIM.test(metin);

/** Şifrelenmeden yazılmış eski değer olduğu gibi döner. Anahtar uymuyorsa ya da veri bozulmuşsa SIFRE_COZULEMEDI döner. */
export function sifreCoz(metin: string | null | undefined): string | null {
    if (!metin) return null;
    try {
        const gcm = GCM_BICIMI.exec(metin);
        if (gcm) {
            const cozucu = crypto.createDecipheriv('aes-256-gcm', gcmAnahtari(), Buffer.from(gcm[1], 'hex'), { authTagLength: 16 });
            cozucu.setAuthTag(Buffer.from(gcm[2], 'hex'));
            return Buffer.concat([cozucu.update(Buffer.from(gcm[3], 'hex')), cozucu.final()]).toString('utf8');
        }
        const eski = ESKI_BICIM.exec(metin);
        if (eski) {
            const cozucu = crypto.createDecipheriv('aes-256-cbc', anahtar('salt'), Buffer.from(eski[1], 'hex'));
            return Buffer.concat([cozucu.update(Buffer.from(eski[2], 'hex')), cozucu.final()]).toString('utf8');
        }
    } catch {
        return SIFRE_COZULEMEDI;
    }
    return metin;
}

/** Aranması gereken ama okunması gerekmeyen değerlerin (takip kodu gibi) geri döndürülemeyen özeti. */
export function anahtarliOzet(amac: string, deger: string): string {
    return crypto.createHmac('sha256', gcmAnahtari()).update(`${amac}:${deger}`).digest('hex');
}
