import { belgeKur, durumRengi, riskRengi } from '../common/belge/belge';
import { tarihSaatYaz, tarihYaz } from '../common/tarih';
import { RISK_KABULU_ADI, TALEP_SURUYOR } from './risk-kabulu-akisi';

interface FormKisisi { displayName: string; title: string | null }
export interface FormKaydi {
    kaynak: string; kayitNo: string | null; konu: string; seviye: string; birim: string; durum: string; gerekce: string; onlem: string; bitisTarihi: Date; created_at: Date;
    isteyen: FormKisisi; gorus: string | null; gorusMetni: string | null; gorusVeren: FormKisisi | null; gorusTarihi: Date | null; sonucNotu: string | null; sonucTarihi: Date | null; sonucVeren: string | null; sonucVerenUnvan: string | null;
    onaylar: { birim: string; ad: string; unvan: string | null; tarih: string; not: string }[];
}

export const FORM_ADI = 'Risk Kabul Formu';

/** Talebi, Risk Yönetiminin görüşünü ve yönetici onaylarını tek sayfada toplar. Sonucu beklenen talebin formunda "Taslak" yazar. */
export function riskKabulFormu(k: FormKaydi, tespit: string | undefined, birim: string): Promise<Buffer> {
    const b = belgeKur({ ad: FORM_ADI, kayit: [k.kayitNo, k.birim].filter(Boolean).join(' · '), birim, filigran: TALEP_SURUYOR.includes(k.durum) && 'TASLAK' });
    const durum = RISK_KABULU_ADI[k.durum];
    b.belgeBasligi(k.konu, FORM_ADI);
    b.bilgi([
        [k.kaynak === 'TEFTIS' ? 'Bulgu No' : 'Eksiklik No', k.kayitNo], ['Birim', k.birim], ['Kabulün Bitiş Tarihi', tarihYaz(k.bitisTarihi)],
        ['Risk Seviyesi', k.seviye, riskRengi(k.seviye)], ['Durum', durum, durumRengi(durum)], ['Talep Tarihi', tarihSaatYaz(k.created_at)],
    ], { sutun: 3 });
    b.baslik('Birimin Talebi');
    b.alanlar([['Tespit', tespit], ['Kabul Gerekçesi', k.gerekce], ['Alınacak Önlem', k.onlem]]);
    if (k.gorus) { b.baslik('Risk Yönetiminin Görüşü'); b.alanlar([['Görüş', k.gorus === 'OLUMLU' ? 'Olumlu' : 'Olumsuz'], ['Gerekçe', k.gorusMetni]]); }
    if (k.onaylar.length) { b.baslik('Yönetici Onayı'); for (const o of k.onaylar) b.alanlar([['Makam', o.birim], ['Gerekçe', o.not]]); }
    // Olumsuz görüş talebi de bitirir, aynı gerekçe iki kez yazılmaz.
    const sonuc = k.sonucNotu && k.sonucTarihi && k.gorus !== 'OLUMSUZ' ? k.sonucTarihi : null;
    if (sonuc) { b.baslik('Sonuç'); b.alanlar([['Durum', durum], ['Gerekçe', k.sonucNotu]]); }
    b.baslik('İşlemi Yapanlar');
    b.tablo({
        kolonlar: [{ ad: 'İşlem', hiza: 'left' }, { ad: 'Ad Soyad', hiza: 'left' }, { ad: 'Ünvan', hiza: 'left' }, 'Tarih'],
        satirlar: [
            ['Talep', k.isteyen.displayName, k.isteyen.title, tarihSaatYaz(k.created_at)],
            ...(k.gorusVeren ? [[k.gorus === 'OLUMLU' ? 'Olumlu görüş' : 'Olumsuz görüş', k.gorusVeren.displayName, k.gorusVeren.title, tarihSaatYaz(k.gorusTarihi!)]] : []),
            ...k.onaylar.map(o => ['Onay', o.ad, o.unvan, tarihSaatYaz(new Date(o.tarih))]),
            ...(sonuc && k.sonucVeren ? [[durum, k.sonucVeren, k.sonucVerenUnvan, tarihSaatYaz(sonuc)]] : []),
        ],
    });
    b.paragraf('Bu işlemler sistemde, kişilerin kendi hesaplarıyla yapıldı.');
    return b.bitir();
}
