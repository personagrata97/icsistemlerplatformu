import type { YetkiKodu } from '../../auth/permission-catalog';
import type { OturumKullanicisi } from '../../auth/session-user';
import type { AkisIslemi, SunulanAkisIslemi } from '../akis';

export type AkisModulu = 'audit' | 'control' | 'risk' | 'sanction';
export const AKIS_KODLARI = [
    'EVREN', 'BULGU', 'DENETIM', 'DENETIM_PLANI', 'CALISMA_PROGRAMI', 'TEST_ADIMI', 'CALISMA_KAGIDI', 'ORNEKLEM', 'ETIK_BILDIRIM',
    'KONTROL', 'KONTROL_TESTI', 'KONTROL_EKSIKLIGI', 'OZ_DEGERLENDIRME', 'RISK_UYARISI', 'RISK_KABULU', 'SUPHELI_ISLEM', 'YAPTIRIM_ESLESMESI', 'MUSTERI_INCELEMESI',
] as const;
export type AkisKodu = typeof AKIS_KODLARI[number];

/** Akışın kendi kuralı. Değeri tam sayı saklanır, açılıp kapanan kuralda 1 ya da 0'dır. */
export interface AkisKurali { kod: string; ad: string; varsayilan: number; birim?: string; enAz: number; enCok: number; acKapa?: boolean }

export interface AkisTanimi {
    kod: AkisKodu;
    ad: string;
    modul: AkisModulu;
    /** Kaydın baştan sona geçtiği aşamalar; öteki durumlar bu yoldan sapmalardır */
    yol: string[];
    /** Kaydı açabilmek için bunlardan biri gerekir; ek onay yalnızca bu yetkiyi taşıyan role verilir */
    gorur: YetkiKodu[];
    kurallar?: AkisKurali[];
}

export interface EkOnayAdimi {
    id: string;
    /** Önüne eklendiği işlem */
    islem: string;
    ad: string;
    roller: string[];
}

/** Modül yöneticisinin iş akışına ekrandan eklediği kurallar */
export interface AkisAyari {
    ekOnaylar: EkOnayAdimi[];
    /** Notu zorunlu olan işlemler ve notun en az uzunluğu */
    notlar: Record<string, number>;
    /** Kayıt bu durumda kaç iş günü bekleyince ilgililere hatırlatılacağı */
    hatirlatmalar: Record<string, number>;
    /** Akışın kendi kurallarından değeri değiştirilenler */
    kurallar: Record<string, number>;
}
export const BOS_AYAR: AkisAyari = { ekOnaylar: [], notlar: {}, hatirlatmalar: {}, kurallar: {} };
/** Kural eklenmeden önce kaydedilmiş sürümde o alan bulunmaz. */
export const ayariOku = (metin: string): AkisAyari => ({ ...BOS_AYAR, ...JSON.parse(metin) });

/** Bir kaydın bağlı olduğu iş akışı sürümü ve o ana kadar verilmiş ek onaylar */
export interface EkDurum {
    kayitId: string;
    ayar: AkisAyari;
    verilen: { adim: string; islem: string; durum: string; onaylayanId: string }[];
    /** Kaydı açabilen etkin kullanıcılar; akışta ek onay yoksa boştur */
    adaylar: OturumKullanicisi[];
}

/** Sunulan işlemler arasında ek onayın kodu: önek ve adımın kimliği */
export const EK_ONAY = 'EK_ONAY_';

export interface KayitliAkis {
    tanim: AkisTanimi;
    tablo: Record<string, AkisIslemi<any, any>>;
    durumAdlari: Record<string, string>;
    sunulan: (b: any, kullanici: any, ayar: any) => SunulanAkisIslemi<string>[];
    ekOnayDenetle: (islem: string, b: any, kullanici: any, ayar: any) => EkOnayAdimi;
    beklenenEkOnaylar: (b: any) => EkOnayAdimi[];
}
const AKISLAR = new Map<string, KayitliAkis>();
export const akisTanit = (a: KayitliAkis) => { AKISLAR.set(a.tanim.kod, a); };
export const akisBul = (kod: string) => AKISLAR.get(kod);
export const akislar = () => AKIS_KODLARI.flatMap(k => AKISLAR.get(k) ?? []);
/** Birinin işlem yapmasını bekleyen durumlar; hatırlatma yalnızca bunlara konur. */
export const isBekleyenDurumlar = ({ tablo }: KayitliAkis) => [...new Set(Object.values(tablo).filter(t => t.gorunum === 'birincil').flatMap(t => t.kaynak))];
/** Notu ayarlanabilen işlemler: notu olan ve kendi penceresi olmayanlar */
export const notuAyarlanir = (t: AkisIslemi<any, any>) => !!t.not && !t.pencere;
