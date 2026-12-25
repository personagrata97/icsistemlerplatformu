import { AyarDegerleri, ulkeKodlari } from '../tarama-ayarlari';

export const RISK = { YUKSEK: 'YUKSEK', ORTA: 'ORTA', DUSUK: 'DUSUK' } as const;
export type RiskSeviyesi = keyof typeof RISK;

export interface RiskGirdisi {
    musteriTuru: string; uyruk: string | null;
    /** Yürürlükteki sözleşmelerin toplamı */
    tutar: number;
    dogrulananEslesme: boolean; acikEslesme: boolean;
    /** Devredilen ya da fesih istenen sözleşme sayısı */
    devirFesih: number;
    /** Son bir yılda sözleşmenin tarafı olmayan kişiye yapılan ödeme sayısı */
    ucuncuKisiOdemesi: number;
    /** Son incelemede sıkılaştırılmış tedbir ya da ilişkiyi sonlandırma kararı verilmiş */
    tedbirli: boolean;
}
export interface RiskNedeni { ad: string; puan: number | null }

/**
 * Müşterinin risk puanı: etkenlerin puanları toplanır, en çok 100 olur. Puanlar Uyum Kuralları'ndan gelir.
 * Doğrulanmış eşleşme ve sıkılaştırılmış tedbir kararı müşteriyi puanı ne olursa olsun yüksek riskli yapar.
 * Şüpheli işlem vakaları puana girmez; puanı gören kişi vakanın varlığını buradan anlamamalıdır.
 */
export function riskPuani(g: RiskGirdisi, ayar: AyarDegerleri): { puan: number; seviye: RiskSeviyesi; nedenler: RiskNedeni[] } {
    const nedenler: RiskNedeni[] = [], ekle = (kosul: boolean, ad: string, kod: string) => { if (kosul && ayar.sayi(kod) > 0) nedenler.push({ ad, puan: ayar.sayi(kod) }); };
    const uyruk = (g.uyruk ?? '').trim().toLocaleUpperCase('en-US'), tuzel = g.musteriTuru === 'TUZEL' && g.tutar >= ayar.sayi('riskTuzelTutarEsigi');
    ekle(g.dogrulananEslesme, 'Doğrulanmış yaptırım eşleşmesi', 'riskDogrulananEslesme');
    ekle(!g.dogrulananEslesme && g.acikEslesme, 'Sonuçlanmamış yaptırım eşleşmesi', 'riskAcikEslesme');
    ekle(ulkeKodlari(ayar.metin('riskliUlkeler')).has(uyruk), `Riskli ülke uyruğu (${uyruk})`, 'riskUlke');
    ekle(tuzel, 'Yüksek tutarlı tüzel kişi', 'riskTuzelTutar');
    ekle(!tuzel && g.tutar >= ayar.sayi('riskTutarEsigi'), 'Yüksek sözleşme tutarı', 'riskTutar');
    ekle(g.devirFesih > 0, 'Sözleşme devri ya da fesih talebi', 'riskDevirFesih');
    ekle(g.ucuncuKisiOdemesi > 0, 'Son bir yılda üçüncü kişiye ödeme', 'riskUcuncuKisi');

    const [orta, yuksek] = [ayar.sayi('riskOrtaEsigi'), ayar.sayi('riskYuksekEsigi')];
    let puan = Math.min(100, nedenler.reduce((t, n) => t + (n.puan ?? 0), 0));
    if (g.tedbirli) nedenler.push({ ad: 'Sıkılaştırılmış tedbir kararı', puan: null });
    if ((g.tedbirli || g.dogrulananEslesme) && puan < yuksek) {
        puan = yuksek;
        // Eşiğe çeken etkenin yanında kendi puanı yazılmaz; toplam tutmuyor görünür.
        if (g.dogrulananEslesme && nedenler.length) nedenler[0].puan = null;
    }
    return { puan, seviye: puan >= yuksek ? RISK.YUKSEK : puan >= orta ? RISK.ORTA : RISK.DUSUK, nedenler };
}
