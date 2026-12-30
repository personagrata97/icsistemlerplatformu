import * as fs from 'fs';
import * as path from 'path';
import { BadRequestException } from '@nestjs/common';
import { gorselBoyutu } from '../gorsel';
import { getActiveGovernanceConfig, type GovernanceIdentityConfig } from '../governance-config.types';
import { kanallar, karistir, karsitlik, koyuZeminde, RENK_DESENI } from '../renk';
import { klasorAdresi } from '../ortak-klasor';
import { saklananDosya } from '../yuklenen-dosya';

export const KURUM_KLASORU = 'kurum';
const KOYU_ZEMIN = '#111827';
const kimlik = () => getActiveGovernanceConfig().identity;
const varlik = (ad: string) => path.join(process.cwd(), 'assets', ad);

/** Yüklenen logo; yoksa kurulumla gelen */
export const logoYolu = (varsayilan = false): string => (!varsayilan && saklananDosya(KURUM_KLASORU, kimlik().logoFile)) || varlik('logo.png');

/** "Örnek Tasarruf Finansman AŞ" için "ÖT" */
const basHarfler = (unvan: string) => (unvan.match(/[\p{L}\d]+/gu) ?? []).filter(k => k !== 'AŞ').slice(0, 2).map(k => k[0].toLocaleUpperCase('tr-TR')).join('') || 'P';

/** Sekme simgesi. Kurum kendi logosunu yükleyip simge yüklemediyse baş harfleri kurum renginde yazılır; eski simge kalmaz. */
export function kurumSimgesi(varsayilan = false): { tur: 'image/png' | 'image/jpeg' | 'image/svg+xml'; icerik: Buffer } {
    const k = kimlik(), yuklenen = varsayilan ? null : saklananDosya(KURUM_KLASORU, k.iconFile);
    if (!yuklenen && k.logoFile) {
        return {
            tur: 'image/svg+xml',
            icerik: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${k.primaryColor}"/><text x="32" y="33" fill="#fff" font-family="Arial,sans-serif" font-size="30" font-weight="700" text-anchor="middle" dominant-baseline="central">${basHarfler(k.companyFullName)}</text></svg>`),
        };
    }
    const icerik = fs.readFileSync(yuklenen ?? varlik('simge.png'));
    return { tur: icerik[0] === 0x89 ? 'image/png' : 'image/jpeg', icerik };
}

/** Kurum renginin ekrandaki tonları. Koyu temada yazı okunana, dolu alanlar zeminden ayrılana kadar açılır. */
export function kurumTemasi(renk = kimlik().primaryColor): string {
    return `html:root{--kurum:${kanallar(renk)};--kurum-koyu:${kanallar(karistir(renk, '#000000', 0.22))};--kurum-yazi:${kanallar(renk)}}`
        + `@media screen{html:root.dark{--kurum:${kanallar(koyuZeminde(renk, KOYU_ZEMIN, 2))};--kurum-yazi:${kanallar(koyuZeminde(renk, KOYU_ZEMIN))}}}`;
}

export type GorselTuru = 'logo' | 'simge';
/** Görselin ekranda ve belgede düzgün duracağından emin olunur. */
export function gorseliDenetle(tur: GorselTuru, icerik: Buffer) {
    const b = gorselBoyutu(icerik);
    if (!b?.en || !b.boy) throw new BadRequestException('Görsel okunamadı. Dosyayı PNG olarak yeniden kaydedip deneyin.');
    const oran = b.en / b.boy;
    if (Math.max(b.en, b.boy) > 6000) throw new BadRequestException('Görsel çok büyük. Kenarları en fazla 6000 piksel olabilir.');
    if (tur === 'simge') {
        if (oran < 0.9 || oran > 1.1) throw new BadRequestException(`Simge kare olur. Yüklediğiniz görsel ${b.en} x ${b.boy} piksel.`);
        if (b.en < 48) throw new BadRequestException(`Simge en az 48 x 48 piksel olur. Yüklediğiniz görsel ${b.en} x ${b.boy} piksel.`);
        return;
    }
    if (b.boy < 60 || b.en < 60) throw new BadRequestException(`Logo bu boyutta bulanık görünür. Kenarları en az 60 piksel olur; yüklediğiniz görsel ${b.en} x ${b.boy} piksel.`);
    if (oran < 0.5 || oran > 10) throw new BadRequestException('Logo menüye ve belge kapağına sığmayacak kadar uzun. Yatay ya da kare bir logo yükleyin.');
}

const UZANTI_DESENI = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
/** Kurum kimliğindeki değerlerin birbiriyle ve dosyalarla tutarlılığı */
export function kimligiDenetle(k: GovernanceIdentityConfig) {
    if (!RENK_DESENI.test(k.primaryColor)) throw new BadRequestException('Kurum rengini #009c45 biçiminde girin.');
    if (karsitlik(k.primaryColor, '#ffffff') < 3) throw new BadRequestException('Bu renk çok açık; düğmelerdeki beyaz yazı okunmaz. Daha koyu bir ton seçin.');
    for (const [ad, dosya] of [['logo', k.logoFile], ['simge', k.iconFile]] as const) {
        if (dosya && !saklananDosya(KURUM_KLASORU, dosya)) throw new BadRequestException(`Seçilen ${ad} dosyası sunucuda yok. Yeniden yükleyin.`);
    }
    const yanlis = k.emailDomains.find(u => !UZANTI_DESENI.test(u));
    if (yanlis !== undefined) throw new BadRequestException(`"${yanlis}" geçerli bir e-posta uzantısı değil. Örnek: kurum.com.tr`);
    if (new Set(k.emailDomains).size !== k.emailDomains.length) throw new BadRequestException('Aynı e-posta uzantısı iki kez yazılmış.');
    ortakKlasorleriDenetle(k.sharedFolders);
}

/** Ortak klasör adresleri: tanımlı kökün dışına bağlantı verilmez. */
const ortakKlasorleriDenetle = (adresler: string[]) => {
    const duz = adresler.map(a => klasorAdresi(a).toLocaleLowerCase('tr-TR'));
    if (new Set(duz).size !== duz.length) throw new BadRequestException('Aynı ortak klasör iki kez yazılmış.');
};

/** Adres kurumun e-posta uzantılarından birinde mi? Uzantı tanımlı değilse hiçbir adres kurum içi sayılmaz. */
export const kurumIciAdres = (adres: string | null | undefined) =>
    kimlik().emailDomains.includes((adres ?? '').trim().toLowerCase().split('@')[1] ?? '');
