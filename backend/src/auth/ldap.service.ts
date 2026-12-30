import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readFileSync } from 'fs';
import { AndFilter, Client, EqualityFilter } from 'ldapts';

/** Şirket hesabıyla girişin sonucu. KAPALI, KILITLI ve şifre süresiyle ilgili olanlarda kişiye ne yapacağı söylenir. */
export type SirketGirisi = 'DOGRU' | 'HATALI' | 'KAPALI' | 'KILITLI' | 'SIFRE_SURESI' | 'KISITLI' | 'ERISILEMEDI';

/** Active Directory'nin reddettiği girişte verdiği alt kodlar */
const NEDENLER: Record<string, SirketGirisi> = {
    '530': 'KISITLI', '531': 'KISITLI', // izin verilen saat ya da bilgisayar dışında
    '532': 'SIFRE_SURESI', '773': 'SIFRE_SURESI',
    '533': 'KAPALI', '701': 'KAPALI', // hesap kapatılmış ya da süresi dolmuş
    '775': 'KILITLI',
};
const KAPALI_BAYRAGI = 2;
const AYAR_HATASI: Record<string, string> = { 32: 'LDAP_BASE_DN dizinde bulunamadı.', 49: 'LDAP_BIND_DN ya da LDAP_BIND_PASSWORD kabul edilmedi.' };
/** Dizin tarihleri 1601'den bu yana 100 nanosaniyelik adımlarla tutulur. */
const dizinTarihi = (t: Date) => (BigInt(t.getTime()) + 11644473600000n) * 10000n;

export interface DizinAyari { adresler: string[]; alan: string; kok: string; sertifika?: Buffer; okuma?: { ad: string; sifre: string } }

/** Eksik ya da güvensiz ayarla uygulama başlamaz. */
export function dizinAyari(env: NodeJS.ProcessEnv = process.env): DizinAyari | null {
    if (env.LDAP_ENABLED !== 'true') return null;
    const adresler = (env.LDAP_URL ?? '').split(',').map(a => a.trim()).filter(Boolean), alan = env.LDAP_DOMAIN?.trim();
    if (!adresler.length || !alan) throw new Error('LDAP etkin ama LDAP_URL veya LDAP_DOMAIN tanımlı değil.');
    if (adresler.some(a => !a.toLowerCase().startsWith('ldaps://'))) throw new Error('Active Directory bağlantısı yalnızca ldaps:// ile yapılabilir.');
    const ad = env.LDAP_BIND_DN?.trim(), sifre = env.LDAP_BIND_PASSWORD;
    if (Boolean(ad) !== Boolean(sifre)) throw new Error('LDAP_BIND_DN ve LDAP_BIND_PASSWORD birlikte tanımlanır.');
    let sertifika: Buffer | undefined;
    if (env.LDAP_CA_CERT_PATH) {
        try { sertifika = readFileSync(env.LDAP_CA_CERT_PATH); } catch { throw new Error(`LDAP_CA_CERT_PATH okunamadı: ${env.LDAP_CA_CERT_PATH}`); }
    }
    return { adresler, alan, kok: env.LDAP_BASE_DN?.trim() || alan.split('.').map(p => `DC=${p}`).join(','), sertifika, ...(ad && sifre && { okuma: { ad, sifre } }) };
}

/**
 * Şirket hesabı (Active Directory). Kişi bilgisayarını açtığı kullanıcı adı ve şifreyle girer, şifre platformda saklanmaz.
 * Okuma hesabı tanımlıysa yeni kullanıcı adının dizinde olup olmadığına bakılır ve kapatılan hesaplar izlenir.
 */
@Injectable()
export class LdapService implements OnModuleInit {
    private readonly logger = new Logger(LdapService.name);
    private ayar: DizinAyari | null = null;

    onModuleInit() {
        this.ayar = dizinAyari();
        if (this.ayar && !this.ayar.okuma) this.logger.warn('LDAP_BIND_DN tanımlı değil. Dizinde kapatılan hesaplar kendiliğinden pasife alınmaz.');
        // Yanlış yazılmış ayar kurulumda, daha kimse giriş yapmadan sunucu kaydında görünsün.
        if (this.ayar?.okuma) void this.kapaliHesaplar().then(() => this.logger.log('Şirket dizinine bağlanıldı.'), () => undefined);
    }

    get etkin(): boolean { return process.env.LDAP_ENABLED === 'true'; }
    get izlenir(): boolean { return Boolean(this.ayar?.okuma); }

    async authenticate(username: string, password: string): Promise<SirketGirisi> {
        const ayar = this.ayar;
        // Boş şifreyle bağlanmak dizinde adsız bağlantı sayılır ve başarılı görünür.
        if (!ayar || !username?.trim() || !password?.trim() || /[\\/*()@\0]/.test(username)) return 'HATALI';
        try {
            return await this.baglan(ayar, async istemci => {
                try {
                    await istemci.bind(`${username}@${ayar.alan}`, password);
                    return 'DOGRU' as SirketGirisi;
                } catch (e: any) {
                    // 49: kimlik bilgileri geçersiz. Bunun dışındakiler bağlantı sorunudur.
                    if (e?.code !== 49) throw e;
                    return NEDENLER[/data ([0-9a-f]+)/i.exec(String(e.message))?.[1]?.toLowerCase() ?? ''] ?? 'HATALI';
                }
            });
        } catch {
            return 'ERISILEMEDI';
        }
    }

    /** Okuma hesabı yoksa ya da dizine ulaşılamıyorsa denetlenmez, kayıt engellenmez. */
    async hesapAcikOlmali(username: string): Promise<void> {
        if (!this.ayar?.okuma) return;
        const kayit = await this.ara(new AndFilter({ filters: [kisi(), new EqualityFilter({ attribute: 'sAMAccountName', value: username })] }), ['userAccountControl'])
            .catch(() => null);
        if (!kayit) return;
        if (!kayit.length) throw new BadRequestException(`Şirket dizininde "${username}" adlı bir hesap yok. Kullanıcı adını kontrol edin.`);
        if (Number(kayit[0].userAccountControl) & KAPALI_BAYRAGI) throw new BadRequestException(`"${username}" hesabı şirket dizininde kapalı.`);
    }

    /** Dizinde kapatılmış ya da süresi dolmuş hesapların küçük harfle kullanıcı adları */
    async kapaliHesaplar(simdi = new Date()): Promise<Set<string>> {
        const kayitlar = await this.ara(
            `(&(objectCategory=person)(objectClass=user)(|(userAccountControl:1.2.840.113556.1.4.803:=${KAPALI_BAYRAGI})(&(accountExpires>=1)(accountExpires<=${dizinTarihi(simdi)}))))`,
            ['sAMAccountName']);
        return new Set(kayitlar.map(k => String(k.sAMAccountName).toLowerCase()));
    }

    private ara(filter: any, attributes: string[]) {
        const ayar = this.ayar;
        if (!ayar?.okuma) return Promise.resolve([]);
        const { ad, sifre } = ayar.okuma;
        return this.baglan(ayar, async istemci => {
            await istemci.bind(ad, sifre);
            return (await istemci.search(ayar.kok, { scope: 'sub', filter, attributes, paged: { pageSize: 500 } })).searchEntries;
        });
    }

    /** Sunuculardan ilk yanıt verenle çalışır. Hiçbirine ulaşılamazsa son hatayı verir. */
    private async baglan<T>(ayar: DizinAyari, is: (istemci: Client) => Promise<T>): Promise<T> {
        let sonHata: unknown;
        for (const url of ayar.adresler) {
            const istemci = new Client({ url, connectTimeout: 5000, timeout: 8000, tlsOptions: { ca: ayar.sertifika && [ayar.sertifika], rejectUnauthorized: true, minVersion: 'TLSv1.2' } });
            try {
                return await is(istemci);
            } catch (e: any) {
                sonHata = e;
                this.logger.error(`Şirket dizini (${url}): ${AYAR_HATASI[e?.code] ?? e?.message ?? e}`);
            } finally {
                await istemci.unbind().catch(() => undefined);
            }
        }
        throw sonHata;
    }
}

const kisi = () => new EqualityFilter({ attribute: 'objectClass', value: 'user' });
