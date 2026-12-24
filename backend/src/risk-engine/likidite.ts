import { gunAnahtari } from '../common/is-gunu';

/** Likidite Yeterlilik Oranı (LYO): nakit girişlerinin nakit çıkışlarına oranı. Günlük, haftalık ve yıllık izleme aynı tanımı kullanır. */
export interface Pozisyon {
    tarih: Date;
    nakit: number;
    likitVarlik: number;
    kisaVadeliYukumluluk: number;
    teslimatYukumlulugu: number;
}
export type LyoDurumu = 'UYUMLU' | 'ERKEN_UYARI' | 'BILDIRIM' | 'IHLAL';

/** 28.11.2025 tarihli ve 33091 sayılı Resmî Gazete'de yayımlanan Tebliğ'deki eşikler */
export const LYO = { ASGARI: 100, BILDIRIM: 120, ERKEN_UYARI: 200, ARDISIK_HAFTA: 6, YILLIK_IHLAL: 6 };
export const LYO_DURUMU: Record<LyoDurumu, { ad: string; seviye: 'GREEN' | 'YELLOW' | 'RED'; aciklama: string }> = {
    UYUMLU: { ad: 'Uyumlu', seviye: 'GREEN', aciklama: 'Oran %200 ve üzerinde.' },
    ERKEN_UYARI: { ad: 'Erken Uyarı', seviye: 'YELLOW', aciklama: 'Oran %200’ün altında. Altı hafta üst üste sürerse gerekçesi BDDK’ya bildirilir.' },
    BILDIRIM: { ad: 'BDDK’ya Bildirilecek', seviye: 'YELLOW', aciklama: 'Oran %120’nin altında. Alınacak önlemlerle birlikte gecikmeden BDDK’ya bildirilir.' },
    IHLAL: { ad: 'Asgari Sınırın Altında', seviye: 'RED', aciklama: 'Oran %100’ün altında. İki hafta içinde giderilir; bir yılda en çok altı kez aşılabilir.' },
};

export function lyoDurumu(oran: number): LyoDurumu {
    return oran < LYO.ASGARI ? 'IHLAL' : oran < LYO.BILDIRIM ? 'BILDIRIM' : oran < LYO.ERKEN_UYARI ? 'ERKEN_UYARI' : 'UYUMLU';
}

/** Çıkış yoksa oran tanımsızdır; varsayılan bir değer yazılmaz. */
export function lyoOrani(p: Omit<Pozisyon, 'tarih'>): number | null {
    const cikis = p.kisaVadeliYukumluluk + p.teslimatYukumlulugu;
    return cikis > 0 ? ((p.nakit + p.likitVarlik) / cikis) * 100 : null;
}

export interface GunlukLyo extends Pozisyon { giris: number; cikis: number; oran: number | null; durum: LyoDurumu | null }
export function gunlukLyo(p: Pozisyon): GunlukLyo {
    const oran = lyoOrani(p);
    return { ...p, giris: p.nakit + p.likitVarlik, cikis: p.kisaVadeliYukumluluk + p.teslimatYukumlulugu, oran, durum: oran === null ? null : lyoDurumu(oran) };
}

export interface HaftalikLyo { baslangic: string; bitis: string; gunSayisi: number; ortalama: number | null; durum: LyoDurumu | null }
const GUN = 86400000;
const gunNo = (anahtar: string) => Date.parse(anahtar) / GUN;
const gunden = (no: number) => new Date(no * GUN).toISOString().slice(0, 10);
const ozet = (bas: number, son: number, oranlar: number[]): HaftalikLyo => {
    const ortalama = oranlar.length ? oranlar.reduce((t, o) => t + o, 0) / oranlar.length : null;
    return { baslangic: gunden(bas), bitis: gunden(son), gunSayisi: oranlar.length, ortalama, durum: ortalama === null ? null : lyoDurumu(ortalama) };
};

/** Son pozisyon gününde biten yedi günün basit aritmetik ortalaması */
export function sonHaftaOrtalamasi(pozisyonlar: Pozisyon[]): (HaftalikLyo & { gunler: GunlukLyo[] }) | null {
    if (!pozisyonlar.length) return null;
    const son = Math.max(...pozisyonlar.map(p => gunNo(gunAnahtari(p.tarih))));
    const gunler = pozisyonlar.filter(p => gunNo(gunAnahtari(p.tarih)) > son - 7).map(gunlukLyo).sort((a, b) => a.tarih.getTime() - b.tarih.getTime());
    return { ...ozet(son - 6, son, gunler.flatMap(g => g.oran ?? [])), gunler };
}

export interface LyoIzleme {
    /** Pazartesi–pazar haftaları, yeniden eskiye */
    haftalar: HaftalikLyo[];
    /** Son haftadan geriye doğru kesintisiz %200'ün altında kalan hafta sayısı */
    ardisikErkenUyari: number;
    gerekceBildirimi: boolean;
    /** Takvim yılında ortalaması %100'ün altında kalan hafta sayısı */
    yillikIhlal: number;
    kalanIhlalHakki: number;
}
export function lyoIzleme(pozisyonlar: Pozisyon[], yil: number): LyoIzleme {
    const haftalar = new Map<number, number[]>();
    for (const p of pozisyonlar) {
        const gun = gunNo(gunAnahtari(p.tarih));
        const pazartesi = gun - ((gun + 3) % 7); // 1 Ocak 1970 perşembedir
        const oran = lyoOrani(p);
        if (oran !== null) haftalar.set(pazartesi, [...(haftalar.get(pazartesi) ?? []), oran]);
    }
    const sirali = [...haftalar].sort((a, b) => b[0] - a[0]);
    const ozetler = sirali.map(([pzt, oranlar]) => ozet(pzt, pzt + 6, oranlar));
    let ardisik = 0;
    while (ardisik < ozetler.length && ozetler[ardisik].ortalama! < LYO.ERKEN_UYARI && sirali[ardisik][0] === sirali[0][0] - ardisik * 7) ardisik++;
    // Haftanın yılı, perşembesinin düştüğü yıldır.
    const yillikIhlal = sirali.filter(([pzt], i) => gunden(pzt + 3).startsWith(String(yil)) && ozetler[i].durum === 'IHLAL').length;
    return { haftalar: ozetler, ardisikErkenUyari: ardisik, gerekceBildirimi: ardisik >= LYO.ARDISIK_HAFTA, yillikIhlal, kalanIhlalHakki: Math.max(0, LYO.YILLIK_IHLAL - yillikIhlal) };
}
