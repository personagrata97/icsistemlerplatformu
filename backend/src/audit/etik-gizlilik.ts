import { Prisma, PrismaClient } from '@prisma/client';
import { yetkisiOlan } from '../auth/permission.util';

/**
 * Bildirimi göremeyen yetkililer: adı geçtiği için kendiliğinden (OTOMATIK) ya da bir yetkilinin seçimiyle (ELLE).
 * ACILDI, adı geçtiği hâlde görmesine izin verilendir; yeni mesajda adı yeniden geçse de gizlenmez.
 */
export const GIZLI = { OTOMATIK: 'OTOMATIK', ELLE: 'ELLE', ACILDI: 'ACILDI' } as const;
export const gorebilir = (userId: string): Prisma.EthicsReportWhereInput => ({ gizlenenler: { none: { userId, kaynak: { not: GIZLI.ACILDI } } } });

/** Kişinin göremediği bildirimlere ait bütün kayıtların kimlikleri; işlem kayıtları ekranından da çıkarılır. */
export async function gizliKayitlar(db: PrismaClient, userId: string): Promise<string[]> {
    const raporlar = await db.ethicsReport.findMany({ where: { gizlenenler: { some: { userId, kaynak: { not: GIZLI.ACILDI } } } }, select: { id: true, messages: { select: { id: true } }, evidences: { select: { id: true } }, investigationNotes: { select: { id: true } } } });
    return raporlar.flatMap(r => [r.id, ...[r.messages, r.evidences, r.investigationNotes].flat().map(x => x.id)]);
}

/** Türkçe harfsiz yazılan ad da tanınsın diye harfler sadeleştirilir. */
const sade = (x: string) => x.toLocaleLowerCase('tr-TR').replace(/[ıîİ]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/[üû]/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/[^\S\n]+/g, ' ');
const EK = "(?:['’]?(?:y?[iu]|n?[iu]n|[yn]?[ae]|n?d[ae]n?|t[ae]n?|y?l[ae]))?(?![a-z])";
const HITAP = /^(?:sayin|sn\b|merhaba|selam|kime|kimden|bilgi|alici|konu|to|cc|from|subject)\b/;

/** Hitap ve e-posta başlığı satırları sayılmaz; "Sayın …" diye başlayan bildirim o kişi hakkında değildir. */
const hitapsiz = (metin: string) => sade(metin).split('\n').map(s => s.trim()).filter(s => !HITAP.test(s) && !(s.endsWith(',') && s.split(' ').length <= 6)).join('\n');

export function adiGecenler(metin: string, kisiler: { id: string; displayName: string; title: string | null }[]): string[] {
    const m = hitapsiz(metin), gecer = (x: string) => new RegExp(`(?<![a-z])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${EK}`).test(m);
    const unvanlar = kisiler.map(k => sade(k.title ?? '').trim());
    return kisiler.filter((k, i) => {
        const ad = sade(k.displayName).trim(), soyad = ad.split(' ').at(-1)!, u = unvanlar[i];
        // Ünvan ancak tek kişiyi gösteriyorsa kişinin kendisi sayılır (Teftiş Kurulu Müdürü gibi).
        return gecer(ad) || (ad.includes(' ') && [`${soyad} bey`, `${soyad} hanim`].some(gecer)) || (u.split(' ').length > 1 && unvanlar.filter(x => x === u).length === 1 && gecer(u));
    }).map(k => k.id);
}

/** Etik bildirimlerle iş yapabilen, bu yüzden adı aranacak kişiler */
export const etikYetkilileri = (db: PrismaClient) => db.user.findMany({
    where: { isActive: true, isDeleted: false, ...yetkisiOlan('ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED', 'ETHICS:ASSIGN', 'ETHICS:INVESTIGATE', 'ETHICS:CLOSE') }, select: { id: true, displayName: true, title: true, email: true },
});
