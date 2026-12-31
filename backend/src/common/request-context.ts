import { AsyncLocalStorage } from 'async_hooks';
import { Cron } from '@nestjs/schedule';
import type { BekleyenKayitlar } from './logs/bekleyen-kayitlar';

/** O anda işlemi kimin, nereden yaptığı. İşlem kayıtları kullanıcıyı ve IP adresini buradan alır. */
export interface IstekBaglami {
    userId?: string;
    userName?: string;
    ip?: string;
    istekId?: string;
    cihaz?: string | null;
    /** İsteğin henüz yazılmamış işlem kayıtları */
    kayitlar?: BekleyenKayitlar;
}

const depo = new AsyncLocalStorage<IstekBaglami>();

export const istekBaglami = (): IstekBaglami | undefined => depo.getStore();

export const baglamla = <T>(baglam: IstekBaglami, is: () => T): T => depo.run(baglam, is);

/** Oturum doğrulandıktan sonra istek bağlamına kullanıcıyı ekler. */
export function baglamaKullaniciEkle(user: { id?: string; displayName?: string; username?: string }) {
    const baglam = depo.getStore();
    if (!baglam || !user?.id) return;
    baglam.userId = user.id;
    baglam.userName = user.displayName || user.username;
}

/** @Cron gibi çalışır; görevin yazdığı işlem kayıtlarında kullanıcı yerine görevin adı görünür. */
export function ZamanlanmisGorev(zaman: string, ad: string): MethodDecorator {
    return (hedef, anahtar, tanim: PropertyDescriptor) => {
        const asil = tanim.value;
        tanim.value = function (this: any, ...girdiler: any[]) {
            // Aynı yöntem ekrandan da çalıştırılabilir; o durumda kullanıcı korunur.
            if (depo.getStore()?.userId) return asil.apply(this, girdiler);
            return depo.run({ userName: `Zamanlanmış görev: ${ad}` }, async () => await asil.apply(this, girdiler));
        };
        // Sunucunun saat dilimi ne olursa olsun görevler Türkiye saatiyle çalışır.
        Cron(zaman, { timeZone: 'Europe/Istanbul' })(hedef, anahtar, tanim);
    };
}
