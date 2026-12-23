import * as crypto from 'crypto';
import { anahtarliOzet } from '../common/field-crypto';

/** Karıştırılabilen harf ve rakamlar (I, O, 0, 1) kullanılmaz. */
const KARAKTERLER = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const TAKIP_KODU_BICIMI = /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/;

/** Bildirim sahibine bir kez gösterilen kod: XXXX-XXXX-XXXX-XXXX. */
export function takipKoduUret(): string {
    const harfler = Array.from(crypto.randomBytes(16), b => KARAKTERLER[b % KARAKTERLER.length]).join('');
    return harfler.match(/.{4}/g)!.join('-');
}

/**
 * Veritabanında kodun kendisi değil özeti durur; kurum içinden kimse kodu görüp bildirim sahibi gibi davranamaz.
 * Küçük harfle, boşluklu ya da tiresiz yazılan kod da tanınır.
 */
export const takipKoduOzeti = (kod: string | null | undefined): string =>
    anahtarliOzet('etik-takip-kodu', String(kod ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase());

/** Kurum içinde bildirimi anmak için kullanılan numara. */
export const kayitNo = (yil: number, sira: number) => `ETK-${yil}-${String(sira).padStart(4, '0')}`;
