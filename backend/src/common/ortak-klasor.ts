import { BadRequestException } from '@nestjs/common';
import { getActiveGovernanceConfig } from './governance-config.types';

const YASAK = /[/:*?"<>|\u0000-\u001f]/;

/** Kişinin yapıştırdığı adresin tek biçimi: \\sunucu\paylaşım\klasör ya da https adresi. Başka biçim kabul edilmez. */
export function klasorAdresi(ham: string): string {
    // Windows'un "Yol olarak kopyala" seçeneği adresi tırnak içinde verir.
    const metin = ham.trim().replace(/^"(.*)"$/, '$1').trim();
    if (/^[a-z]:/i.test(metin)) throw new BadRequestException('Sürücü harfi her bilgisayarda aynı klasörü göstermez. Adresi \\\\sunucu\\klasör biçiminde yazın.');
    if (/^https:\/\//i.test(metin)) {
        let u: URL;
        try { u = new URL(metin); } catch { throw new BadRequestException(`"${metin}" açılabilecek bir adres değil.`); }
        if (u.username || u.password) throw new BadRequestException('Adresin içinde kullanıcı adı ya da şifre olamaz.');
        return u.href.replace(/\/+$/, '');
    }
    if (!metin.startsWith('\\\\')) throw new BadRequestException('Adres \\\\sunucu\\klasör ya da https:// ile başlar.');
    const parcalar = metin.slice(2).replace(/\\+$/, '').split('\\');
    if (parcalar.length < 2 || parcalar.some(p => !p.trim() || p === '.' || p === '..' || YASAK.test(p))) throw new BadRequestException(`"${metin}" geçerli bir klasör adresi değil. Örnek: \\\\sunucu\\Teftis\\2027`);
    return `\\\\${parcalar.join('\\')}`;
}

export const ortakKlasorler = (): string[] => getActiveGovernanceConfig().identity.sharedFolders ?? [];

/** Adresi düzeltir ve kurumun tanımladığı ortak klasörlerden birinin içinde olduğunu denetler. */
export function ortakKlasorAdresi(ham: string): string {
    const kokler = ortakKlasorler();
    if (!kokler.length) throw new BadRequestException('Kurumun ortak klasörü tanımlı değil. Sistem yöneticisi Kurum Bilgileri ekranından ekler.');
    const adres = klasorAdresi(ham), kucuk = (x: string) => x.toLowerCase(), k = kucuk(adres);
    // Kökten sonra ayraç aranır: \\sunucu\Teftis kökü \\sunucu\TeftisEski klasörünü açmaz.
    const icinde = kokler.map(x => kucuk(klasorAdresi(x))).some(kok => k === kok || k.startsWith(kok + (kok.startsWith('\\') ? '\\' : '/')));
    if (!icinde) throw new BadRequestException(`Bu adres kurumun ortak klasörlerinde değil. Kullanılabilecek adresler: ${kokler.join(', ')}`);
    return adres;
}
