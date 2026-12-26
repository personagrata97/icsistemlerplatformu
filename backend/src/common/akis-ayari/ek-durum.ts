import type { PrismaClient } from '@prisma/client';
import { etkinYetkili } from '../../auth/permission.util';
import { oturumKullanicisi, ROLLERIYLE } from '../../auth/session-user';
import { type AkisAyari, akisBul, type AkisKodu, ayariOku, type EkDurum } from './tanim';

type Db = Pick<PrismaClient, 'isAkisiSurumu' | 'ekOnay' | 'user'>;
export interface YururluktekiSurum { surumNo: number; yururluk: Date; acikKayitlar: boolean; ayar: AkisAyari }

/** Onaylanmış sürümler, yenisi önce. Her istekte okunmaması için bellekte durur; açılışta ve her değişiklikte yenilenir. */
let SURUMLER: Record<string, YururluktekiSurum[]> = {};

export async function akisAyarlariniOku(db: Db) {
    const satirlar = await db.isAkisiSurumu.findMany({ where: { durum: 'ONAYLI' }, orderBy: { surumNo: 'desc' } });
    const yeni: typeof SURUMLER = {};
    for (const { akis, surumNo, yururluk, acikKayitlar, ayar } of satirlar) (yeni[akis] ??= []).push({ surumNo, yururluk, acikKayitlar, ayar: ayariOku(ayar) });
    SURUMLER = yeni;
}
/** Kayıt, açıldığı gün yürürlükte olan kurallarla ilerler. "Açık kayıtlara da uygula" denen sürüm eskileri de kapsar. */
export function gecerliSurum(surumler: YururluktekiSurum[], acilis: Date | null, simdi = new Date()): YururluktekiSurum | null {
    return surumler.find(s => s.yururluk <= simdi && (s.acikKayitlar || (acilis !== null && s.yururluk <= acilis))) ?? null;
}
/** İşlemden önce ek onay isteniyorsa asıl onaylayana haber, ek onaylar bitince gider (EkOnayService). */
export const ekOnayIster = (kod: AkisKodu, islem: string, acilis: Date) => !!gecerliSurum(surumleri(kod), acilis)?.ayar.ekOnaylar.some(a => a.islem === islem);
export const surumleri = (kod: AkisKodu) => SURUMLER[kod] ?? [];

/** Akışın kendi kuralının, kaydın açıldığı günkü değeri. Yeni açılacak kayıtta bugünkü değer geçerlidir. */
export function akisKurali(kod: AkisKodu, kural: string, acilis: Date = new Date()): number {
    const deger = gecerliSurum(surumleri(kod), acilis)?.ayar.kurallar[kural] ?? akisBul(kod)?.tanim.kurallar?.find(k => k.kod === kural)?.varsayilan;
    if (deger === undefined) throw new Error(`${kod} akışında ${kural} kuralı tanımlı değil.`);
    return deger;
}

/** Akış denetiminde kullanılacak ek kurallar. Ekrandan kural eklenmemişse veritabanına gidilmez. */
export async function ekDurumlari(db: Db, kod: AkisKodu, kayitlar: { id: string; created_at: Date | null }[]): Promise<(id: string) => EkDurum | undefined> {
    const surumler = surumleri(kod);
    if (!surumler.length) return () => undefined;
    const ayarlar = new Map(kayitlar.flatMap(k => { const s = gecerliSurum(surumler, k.created_at); return s ? [[k.id, s.ayar] as const] : []; }));
    const ekOnayli = [...ayarlar.values()].some(a => a.ekOnaylar.length);
    const [verilen, adaylar] = await Promise.all([
        ekOnayli ? db.ekOnay.findMany({ where: { akis: kod, acik: true, kayitId: { in: [...ayarlar.keys()] } }, select: { kayitId: true, adim: true, islem: true, durum: true, onaylayanId: true } }) : [],
        ekOnayli ? db.user.findMany({ where: etkinYetkili(...akisBul(kod)!.tanim.gorur), include: ROLLERIYLE }).then(k => k.map(oturumKullanicisi)) : [],
    ]);
    return id => { const ayar = ayarlar.get(id); return ayar && { kayitId: id, ayar, verilen: verilen.filter(v => v.kayitId === id), adaylar }; };
}
export const ekDurumu = async (db: Db, kod: AkisKodu, kayit: { id: string; created_at: Date | null }) => (await ekDurumlari(db, kod, [kayit]))(kayit.id);

/** Rolün ek onay verdiği akışlar: her akışın son sürümüne ve onay bekleyen değişikliğine bakılır. */
export async function rolunAkislari(db: Pick<PrismaClient, 'isAkisiSurumu'>, rol: string): Promise<string[]> {
    const surumler = await db.isAkisiSurumu.findMany({ where: { durum: { in: ['ONAYLI', 'ONAYDA'] } }, orderBy: { surumNo: 'desc' }, select: { akis: true, durum: true, ayar: true } });
    const gecerli = surumler.filter((s, i) => s.durum === 'ONAYDA' || surumler.findIndex(x => x.akis === s.akis && x.durum === 'ONAYLI') === i);
    return [...new Set(gecerli.filter(s => (JSON.parse(s.ayar) as AkisAyari).ekOnaylar.some(o => o.roller.includes(rol))).map(s => akisBul(s.akis)?.tanim.ad ?? s.akis))];
}
