import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { YetkiKodu } from '../auth/permission-catalog';
import { etkinYetkili } from '../auth/permission.util';
import { birimAlicilari, epostaEkle } from '../eposta/kuyruk';
import type { MetinKodu } from '../eposta/sablonlar';
import { bildir, NotificationPayload } from './notification/bildir';
import { PrismaService } from './prisma.service';

/** Birimde çalışanlar, birimin sorumlusu ve vekili */
export const birimden = (birim: string | null | undefined): Prisma.UserWhereInput => {
    const ad = birim || '\u0000', kart = { some: { name: ad, isActive: true } };
    return { OR: [{ department: ad }, { sorumluBirimler: kart }, { vekilBirimler: kart }] };
};
/** Birim adına yanıt verebilecekler: yanıt yetkisi olan ve birimde çalışan, birimin sorumlusu ya da vekili olan etkin kullanıcılar */
export const birimiYanitlayan = (yetki: YetkiKodu, birim: string | null | undefined): Prisma.UserWhereInput => {
    return { AND: [etkinYetkili(yetki), birimden(birim)] };
};
export const birimiYanitlayanlar = async (db: Pick<PrismaService, 'user'>, yetki: YetkiKodu, birim: string | null | undefined) =>
    (await db.user.findMany({ where: birimiYanitlayan(yetki, birim), select: { id: true } })).map(k => k.id);

export interface YanitBirimi { birim: string; kisiler: { id: string; ad: string; unvan: string | null }[] }

/** Kayıt iletilebilecek birimler ve Birim Portalı'nda yanıt verebilecek kişileri. Yanıt verecek kişisi olmayan birim boş listeyle döner. */
export async function yanitVerenBirimler(prisma: PrismaService, yetki: YetkiKodu): Promise<YanitBirimi[]> {
    const ad = { where: { isActive: true }, select: { name: true } } as const;
    const [kisiler, birimler] = await Promise.all([
        prisma.user.findMany({ where: etkinYetkili(yetki), select: { id: true, displayName: true, title: true, department: true, sorumluBirimler: ad, vekilBirimler: ad }, orderBy: { displayName: 'asc' } }),
        prisma.orgUnit.findMany({ where: { isActive: true }, select: { name: true } }),
    ]);
    const adlar = new Set([...birimler.map(b => b.name), ...kisiler.flatMap(k => k.department?.trim() || [])]);
    return [...adlar].sort((a, b) => a.localeCompare(b, 'tr')).map(birim => ({
        birim, kisiler: kisiler.filter(k => k.department?.trim() === birim || [...k.sorumluBirimler, ...k.vekilBirimler].some(b => b.name === birim)).map(k => ({ id: k.id, ad: k.displayName, unvan: k.title })),
    }));
}

/** Kaydın iletileceği birimi ve kişiyi denetler: birim adına yanıt verebilecek biri olmalı, seçilen kişi de onlardan biri olmalıdır. */
export async function yanitBirimiDenetle(prisma: PrismaService, yetki: YetkiKodu, birim: string, kisiId?: string | null): Promise<void> {
    const kisiler = await birimiYanitlayanlar(prisma, yetki, birim);
    if (!kisiler.length) throw new BadRequestException(`${birim} adına yanıt verebilecek kullanıcı yok. Sistem yöneticisi önce birim sorumlusuna ya da birimden bir çalışana Birim Kullanıcısı rolü versin.`);
    if (kisiId && !kisiler.includes(kisiId)) throw new BadRequestException('Seçilen kişi bu birim adına yanıt veremez.');
}

/**
 * Seçilen kişiye, kişi seçilmemişse birimin yanıt verebilecek bütün kullanıcılarına bildirim gönderir.
 * `eposta` verilirse birimin organizasyon kartındaki adreslere de o metinle e-posta gider.
 */
export async function birimeBildir(prisma: PrismaService, yetki: YetkiKodu, birim: string, kisiId: string | null, veri: NotificationPayload, eposta?: MetinKodu) {
    const yanitlayanlar = await birimiYanitlayanlar(prisma, yetki, birim);
    // Seçilen kişi görevden ayrıldıysa bildirim boşa gitmez, birimin yanıt verebilecek herkesine gider.
    const secilen = yanitlayanlar.filter(k => k === kisiId), kisiler = secilen.length ? secilen : yanitlayanlar;
    const alicilar = eposta && await birimAlicilari(prisma, birim, kisiId);
    const gitti = eposta && alicilar && await epostaEkle(prisma, eposta, { ...alicilar, yol: veri.link, alanlar: { Konu: veri.title, Açıklama: veri.description, Birim: birim } });
    await bildir(prisma, kisiler, { ...veri, epostasiz: !!gitti || veri.epostasiz });
}
