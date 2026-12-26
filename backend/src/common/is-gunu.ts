/**
 * İş günü hesabının tek yeri. Hafta sonları ve Ayarlar > Resmî Tatiller ekranındaki günler sayılmaz.
 * Yarım gün tatiller (arife, 28 Ekim) iş günüdür. Bütün günler Türkiye takvimine göredir.
 */
import { BayramGunu } from './takvim/dini-bayram';

const GUN_MS = 86400000;

/** Verilen gün (YYYY-AA-GG) tatil mi? */
export interface Tatiller { has(gun: string): boolean }

export function gunAnahtari(d: Date): string {
    return new Date(d.getTime() + 3 * 3600000).toISOString().slice(0, 10);
}

const gunBasi = (d: Date) => Date.parse(gunAnahtari(d));

/**
 * Her yıl aynı güne gelen tatiller başlangıç yılından sonraki bütün yıllarda geçerlidir.
 * Dini bayramlar hesaplanır; o bayram için kayıt girilmişse hesap değil kayıt geçerli olur.
 */
export function tatilTakvimi(kayitlar: { date: Date; isRecurring: boolean; type?: string }[], hesapla: (yil: number) => BayramGunu[][] = () => []) {
    const tekil = new Set<string>();
    const yillik = new Map<string, number>();
    const dini = kayitlar.filter(k => k.type === 'Dini').map(k => gunBasi(k.date));
    for (const k of kayitlar) {
        const gun = gunAnahtari(k.date);
        if (k.isRecurring) yillik.set(gun.slice(5), Number(gun.slice(0, 4)));
        else tekil.add(gun);
    }
    const girilmis = (bayram: BayramGunu[]) => {
        const [ilk, son] = [Date.parse(bayram[0].gun) - 3 * GUN_MS, Date.parse(bayram[bayram.length - 1].gun) + 3 * GUN_MS];
        return dini.some(t => t >= ilk && t <= son);
    };
    const yillar = new Map<number, Set<string>>();
    /** Kaydı girilmemiş, hesaplanan bayramlar; yılbaşına denk gelen bayram bütün günleriyle döner */
    const hesaplanan = (yil: number) => hesapla(yil).filter(b => !girilmis(b)).flat();
    const hesaplananMi = (gun: string) => {
        const yil = Number(gun.slice(0, 4));
        if (!yillar.has(yil)) yillar.set(yil, new Set(hesaplanan(yil).map(g => g.gun)));
        return yillar.get(yil)!.has(gun);
    };
    return { has: (gun: string) => tekil.has(gun) || Number(gun.slice(0, 4)) >= (yillik.get(gun.slice(5)) ?? Infinity) || hesaplananMi(gun), hesaplanan };
}

let aktif: Tatiller = tatilTakvimi([]);
/** Tatil listesi açılışta ve her değişiklikte TakvimService tarafından yüklenir. */
export const aktifTatilleriAyarla = (t: Tatiller) => { aktif = t; };
export const aktifTatiller = () => aktif;

const isGunuMu = (t: number, tatiller: Tatiller) => {
    const d = new Date(t);
    return d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !tatiller.has(d.toISOString().slice(0, 10));
};
/** İlk ve son gün dahil iş günü sayısı (izin, denetim ve eğitim süreleri). */
export function isGunuSayisi(ilk: Date, son: Date, tatiller: Tatiller = aktif): number {
    return isGunleri(ilk, son, tatiller).length;
}

/** İlk ve son gün dahil iş günleri (YYYY-AA-GG). */
export function isGunleri(ilk: Date, son: Date, tatiller: Tatiller = aktif): string[] {
    const gunler: string[] = [];
    for (let t = gunBasi(ilk); t <= gunBasi(son); t += GUN_MS) if (isGunuMu(t, tatiller)) gunler.push(new Date(t).toISOString().slice(0, 10));
    return gunler;
}

/** Başlangıç gününü izleyen ilk iş gününden sayar; bitiş önceyse eksi döner (kalan ve geçen süreler). */
export function isGunuFarki(baslangic: Date, bitis: Date, tatiller: Tatiller = aktif): number {
    if (gunBasi(bitis) < gunBasi(baslangic)) return -isGunuFarki(bitis, baslangic, tatiller);
    let sayi = 0;
    for (let t = gunBasi(baslangic) + GUN_MS; t <= gunBasi(bitis); t += GUN_MS) if (isGunuMu(t, tatiller)) sayi++;
    return sayi;
}

/** Başlangıç gününden sonraki n. iş günü (YYYY-AA-GG). */
export function isGunuEkle(baslangic: Date, gun: number, tatiller: Tatiller = aktif): string {
    let t = gunBasi(baslangic);
    for (let kalan = gun; kalan > 0;) if (isGunuMu(t += GUN_MS, tatiller)) kalan--;
    return new Date(t).toISOString().slice(0, 10);
}

/** Bugünden termine kalan takvim günü; geçmişse eksi */
export const kalanGun = (termin: Date, bugun = new Date()) => (Date.parse(gunAnahtari(termin)) - Date.parse(gunAnahtari(bugun))) / 86400000;
