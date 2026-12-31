import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import type { Aksiyon, AksiyonListesi } from './aksiyon';
import type { IslemKaydi } from './logs-api';

/** backend/src/alert-system/uyari-akisi.ts ile aynı tutulur. */
export const UYARI_DURUMU: Record<string, string> = {
    OPEN: 'Yeni', ASSIGNED: 'Birim Yanıtı Bekleniyor', RESPONSE_SUBMITTED: 'Birim Yanıtladı', IN_ACTION: 'Aksiyon Sürüyor', CLOSED: 'Kapandı',
};
export const UYARI_ADIMLARI = Object.keys(UYARI_DURUMU);
export const UYARI_SEVIYESI: Record<string, string> = { RED: 'Limit Aşımı', YELLOW: 'Erken Uyarı' };

export type UyariIslemi = 'BIRIME_ATA' | 'YANITI_IADE_ET' | 'AKSIYON_EKLE' | 'KAPAT' | 'BIRIMDEN_GERI_AL' | 'YENIDEN_AC';
interface Kisi { id: string; displayName: string; title: string | null }

export interface RiskUyarisi {
    uyari_id: string;
    tarih: string;
    mesaj: string | null;
    risk_seviyesi: string;
    durum: string;
    esik_deger: string;
    gerceklesen_deger: string;
    birimId: string | null;
    atanan: Kisi | null;
    kpi: { aciklama: string; birim: string };
    normaleDonme: string | null;
}

export type RiskAksiyonu = Aksiyon & { olusturanId: string };

export interface RiskUyarisiDetayi extends RiskUyarisi {
    sonOlcumTarihi: string;
    atanmaTarihi: string | null;
    birimYaniti: string | null;
    yanitlayan?: string | null;
    yanitGerekcesi: string | null;
    yanitTarihi: string | null;
    iadeGerekcesi: string | null;
    kapatan: Kisi | null;
    kapanisTarihi: string | null;
    kapanisGerekcesi: string | null;
    aksiyonlar: (RiskAksiyonu & { olusturan: Kisi })[];
    islemler: AkisIslemi<UyariIslemi, 'ATA' | 'AKSIYON'>[];
    history: IslemKaydi[];
}

export interface UyariListesi { items: RiskUyarisi[]; total: number; ozet: { yeni: number; yanitBekleyen: number; yanitlanan: number; aksiyonda: number } }
export type RiskAksiyonListesi = AksiyonListesi<RiskAksiyonu & { uyari: Pick<RiskUyarisi, 'uyari_id' | 'birimId' | 'durum' | 'risk_seviyesi' | 'kpi'> }>;

/** Uyarı ya da eksiklik iletilebilecek birim ve yanıt verebilecek kişileri */
export interface YanitBirimi { birim: string; kisiler: { id: string; ad: string; unvan: string | null }[] }

/** Göstergenin değeri, birimiyle: %5,2 · 7.500.000 TL · 3 adet */
export function gostergeDegeri(deger: string | number, birim: string): string {
    const sayi = Number(deger).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    return birim === 'YUZDE' ? `%${sayi}` : birim === 'TUTAR' ? `${sayi} TL` : birim === 'ADET' ? `${sayi} adet` : sayi;
}
