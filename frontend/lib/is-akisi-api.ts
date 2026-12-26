import { cagir } from './cagir';
import type { ModulKodu } from './navigation';

/** backend/src/common/akis-ayari/is-akisi.service.ts ile aynı tutulur. */
export const SURUM = { ONAYDA: 'ONAYDA', ONAYLI: 'ONAYLI', GERI_CEVRILDI: 'GERI_CEVRILDI', GERI_CEKILDI: 'GERI_CEKILDI' } as const;

export interface EkOnay { id?: string; islem: string; ad: string; roller: string[] }
/** Modül yöneticisinin akışa eklediği kurallar: ek onay, zorunlu notun uzunluğu, hatırlatma günü */
export interface AkisAyari { ekOnaylar: EkOnay[]; notlar: Record<string, number>; hatirlatmalar: Record<string, number>; /** Akışın kendi kurallarından değeri değiştirilenler */ kurallar: Record<string, number> }
export interface AkisFarki { ad: string; eski: string; yeni: string }
export interface AkisSatiri { kod: string; ad: string; modul: Exclude<ModulKodu, 'settings' | 'portal'>; asamalar: string[]; ekOnay: number; not: number; hatirlatma: number; kural: number; degisme: string | null; yururluk: string | null; onayBekliyor: boolean }
export interface AkisSurumu {
    id: string; surumNo: number; durum: keyof typeof SURUM; gerekce: string; yururluk: string; acikKayitlar: boolean; hazirlayan: string; tarih: string;
    kararVeren: string | null; kararTarihi: string | null; kararNotu: string | null; ayar: AkisAyari; farklar: AkisFarki[]; onaylayabilir: boolean; geriCekebilir: boolean;
}
export interface AkisRolu { kod: string; ad: string; kisiSayisi: number; gizliGorur: boolean }
export interface AkisDurumu { kod: string; ad: string; yolda: boolean; hatirlatilir: boolean }
export interface AkisAdimi {
    islem: string; ad: string; kaynak: string[]; gorunum: string; roller: { ad: string; kisiSayisi: number }[]; gozetimSorumlusu: boolean; ekOnayAlir: boolean;
    /** zorunlu boşsa zorunluluğu Denetim Kuralları'ndaki ayar belirler */
    not?: { etiket: string; zorunlu: boolean | null; enAz: number; ayarlanir: boolean } | null;
}
/** Akışın kendi kuralı. Açılıp kapanan kuralda değer 1 ya da 0'dır. */
export interface AkisKurali { kod: string; ad: string; varsayilan: number; birim?: string; enAz: number; enCok: number; acKapa?: boolean }
export interface AkisDetayi {
    kod: string; ad: string; modul: AkisSatiri['modul']; ayar: AkisAyari; acikKayit: number; dogrudan: boolean; bekleyen: string | null; gelecek: string | null;
    durumlar: AkisDurumu[]; islemler: AkisAdimi[]; roller: AkisRolu[]; kurallar: AkisKurali[]; surumler: AkisSurumu[];
}
export interface AkisKaydi { ayar: AkisAyari; gerekce: string; yururluk: string | null; acikKayitlar: boolean }

const A = 'is-akislari';
export const akisApi = {
    liste: () => cagir<AkisSatiri[]>(A, 'İş akışları okunamadı.'),
    getir: (kod: string) => cagir<AkisDetayi>(`${A}/${kod}`, 'İş akışı okunamadı.'),
    onizle: (kod: string, ayar: AkisAyari) => cagir<{ farklar: AkisFarki[]; dogrudan: boolean }>(`${A}/${kod}/onizle`, 'Değişiklikler okunamadı.', 'POST', { ayar }),
    kaydet: (kod: string, g: AkisKaydi) => cagir<{ dogrudan: boolean }>(`${A}/${kod}`, 'İş akışı kaydedilemedi.', 'POST', g),
    onayla: (id: string) => cagir(`${A}/surumler/${id}/onayla`, 'Değişiklik onaylanamadı.', 'POST'),
    geriCevir: (id: string, gerekce: string) => cagir(`${A}/surumler/${id}/geri-cevir`, 'Değişiklik kapatılamadı.', 'POST', { gerekce }),
};

export interface EkOnayHedefi { akis: string; kayitId: string; islem: string }
export const ekOnayVer = ({ akis, kayitId, islem }: EkOnayHedefi, not?: string) => cagir(`${A}/${akis}/${kayitId}/ek-onay`, 'Onay verilemedi.', 'POST', { islem, not });
