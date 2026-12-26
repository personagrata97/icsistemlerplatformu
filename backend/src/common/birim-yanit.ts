import { BadRequestException } from '@nestjs/common';
import type { YetkiKodu } from '../auth/permission-catalog';
import { etkinYetkili } from '../auth/permission.util';
import { birimAlicilari, epostaEkle } from '../eposta/kuyruk';
import type { MetinKodu } from '../eposta/sablonlar';
import { bildir, NotificationPayload } from './notification/bildir';
import { PrismaService } from './prisma.service';

export interface YanitBirimi { birim: string; kisiler: { id: string; ad: string; unvan: string | null }[] }

/** Kayıt iletilebilecek birimler ve Birim Portalı'nda yanıt verebilecek kişileri. Yanıt verecek kişisi olmayan birim boş listeyle döner. */
export async function yanitVerenBirimler(prisma: PrismaService, yetki: YetkiKodu): Promise<YanitBirimi[]> {
    const [kisiler, birimler] = await Promise.all([
        prisma.user.findMany({ where: { ...etkinYetkili(yetki), isDeleted: false }, select: { id: true, displayName: true, title: true, department: true }, orderBy: { displayName: 'asc' } }),
        prisma.orgUnit.findMany({ where: { isActive: true }, select: { name: true } }),
    ]);
    const adlar = new Set([...birimler.map(b => b.name), ...kisiler.flatMap(k => k.department?.trim() || [])]);
    return [...adlar].sort((a, b) => a.localeCompare(b, 'tr')).map(birim => ({
        birim, kisiler: kisiler.filter(k => k.department?.trim() === birim).map(k => ({ id: k.id, ad: k.displayName, unvan: k.title })),
    }));
}

/** Kaydın iletileceği birimi ve kişiyi denetler: birimde yanıt verebilecek biri olmalı, seçilen kişi o birimde çalışmalıdır. */
export async function yanitBirimiDenetle(prisma: PrismaService, yetki: YetkiKodu, birim: string, kisiId?: string | null): Promise<void> {
    const kisiler = await prisma.user.findMany({ where: { ...etkinYetkili(yetki), isDeleted: false, department: birim }, select: { id: true } });
    if (!kisiler.length) throw new BadRequestException(`${birim} biriminde yanıt verebilecek kullanıcı yok. Sistem yöneticisi önce birimden birine yanıt yetkisi versin.`);
    if (kisiId && !kisiler.some(k => k.id === kisiId)) throw new BadRequestException('Seçilen kişi bu birimde değil ya da yanıt verme yetkisi yok.');
}

/**
 * Seçilen kişiye, kişi seçilmemişse birimin yanıt verebilecek bütün kullanıcılarına bildirim gönderir.
 * `eposta` verilirse birimin organizasyon kartındaki adreslere de o metinle e-posta gider.
 */
export async function birimeBildir(prisma: PrismaService, yetki: YetkiKodu, birim: string, kisiId: string | null, veri: NotificationPayload, eposta?: MetinKodu) {
    const yanitlayanlar = await prisma.user.findMany({ where: { ...etkinYetkili(yetki), isDeleted: false, department: birim }, select: { id: true } });
    // Seçilen kişi görevden ayrıldıysa bildirim boşa gitmez, birimin yanıt verebilecek herkesine gider.
    const secilen = yanitlayanlar.filter(k => k.id === kisiId), kisiler = secilen.length ? secilen : yanitlayanlar;
    const alicilar = eposta && await birimAlicilari(prisma, birim, kisiId);
    const gitti = eposta && alicilar && await epostaEkle(prisma, eposta, { ...alicilar, yol: veri.link, alanlar: { Konu: veri.title, Açıklama: veri.description, Birim: birim } });
    await bildir(prisma, kisiler.map(k => k.id), { ...veri, epostasiz: !!gitti || veri.epostasiz });
}
