import { extractDownloadFileName } from './export-utils';

/** Dosya sistemlerinin kabul etmediği işaretleri ayıklar; Türkçe harfler olduğu gibi kalır. */
export const dosyaAdi = (ad: string) => ad.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Belge';

/** Sunucudan gelen ya da tarayıcıda oluşturulan dosyayı bilgisayara indirir. */
export function dosyaIndir(icerik: Blob, ad: string) {
    const adres = URL.createObjectURL(icerik);
    const bag = document.createElement('a');
    bag.href = adres;
    bag.download = ad;
    document.body.appendChild(bag);
    bag.click();
    bag.remove();
    setTimeout(() => URL.revokeObjectURL(adres), 60_000);
}

/** Yanıttaki dosyayı sunucunun verdiği adla indirir. */
export async function yanitiIndir(yanit: Response, yedekAd: string) {
    dosyaIndir(await yanit.blob(), extractDownloadFileName(yanit.headers.get('content-disposition'), yedekAd));
}

/** Dosyayı yeni sekmede açar. */
export function dosyaAc(icerik: Blob) {
    const adres = URL.createObjectURL(icerik);
    window.open(adres, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(adres), 60_000);
}
