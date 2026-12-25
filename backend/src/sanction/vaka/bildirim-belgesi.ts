import { belgeKur } from '../../common/belge/belge';
import { ORG } from '../../common/org-config';
import { tarihYaz } from '../../common/tarih';
import { BildirimDosyasi, FORM, FormAlani, FormBolumu, gorunen, Satir, satirAdi } from './bildirim-formu';
import { SUPHE_KATEGORILERI } from './masak-kodlari';

export interface BildirimBelgesiVerisi {
    no: string; dosya: BildirimDosyasi; ilk: { no: string; bildirimNo: string | null } | null; kurulusKodu: string | null; bildirimTarihi: Date | null; bildirimNo: string | null;
    taslak: boolean; hazirlayan: string | null; kararVeren: string | null; belgeler: string[];
}

export function alanMetni(a: FormAlani, s: Satir): string | null {
    const v = s[a.kod];
    if (v === null || v === undefined || v === '') return null;
    if (a.tur === 'evetHayir') return v ? 'Evet' : 'Hayır';
    if (a.tur === 'tarih') return String(v).split('-').reverse().join('.');
    if (a.tur === 'para') return Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return String(v);
}

/** Bildirim dosyasının PDF'i. Bölümler MASAK.Online formundaki sıradadır; kurum dışına bu belge değil, elektronik form gider. */
export async function bildirimBelgesi(v: BildirimBelgesiVerisi): Promise<{ icerik: Buffer }> {
    const ad = 'Şüpheli İşlem Bildirimi';
    const b = belgeKur({ ad, kayit: v.no, birim: 'MASAK Uyum', filigran: v.taslak ? 'TASLAK' : undefined, hazirlayan: v.hazirlayan ?? undefined });
    b.belgeBasligi(ad, v.no);
    const baslik = (harf: string, metin: string) => b.baslik(`${harf}. ${metin}`, { numara: false });
    const satirYaz = (bolum: FormBolumu, s: Satir) => b.bilgi(bolum.alanlar.filter(a => gorunen(a, s)).map(a => [a.ad, alanMetni(a, s)]));
    baslik('A', 'Yükümlüye İlişkin Bilgiler');
    b.bilgi([['Yükümlü Ünvanı', ORG.companyFullName], ['Kuruluş Kodu', v.kurulusKodu]], { bosYaz: true });
    for (const bolum of FORM) {
        baslik(bolum.harf, bolum.ad);
        if (!bolum.cogul) {
            b.bilgi([
                ['Yükümlü Referans No', v.no], ['Bildirimin Niteliği', v.ilk ? 'Ek Bildirim' : 'Yeni Bildirim'], ['Önceki Bildirim Referans No', v.ilk?.no], ['Önceki Bildirimin MASAK Kayıt No', v.ilk?.bildirimNo],
                ...bolum.alanlar.filter(a => gorunen(a, v.dosya.genel)).map((a): [string, string | null] => [a.ad, alanMetni(a, v.dosya.genel)]),
                ['Bildirim Tarihi', tarihYaz(v.bildirimTarihi)], ['MASAK Kayıt No', v.bildirimNo],
            ]);
            continue;
        }
        const satirlar = v.dosya[bolum.kod] as Satir[];
        if (!satirlar.length) b.paragraf(bolum.kod === 'islemler' ? 'Parasal değeri olan işlem yok.' : 'Kayıt yok.');
        satirlar.forEach((s, i) => {
            if (satirlar.length > 1 || bolum.kod !== 'islemler') b.altBaslik(satirAdi(bolum, s, i));
            satirYaz(bolum, s);
        });
    }
    baslik('F', 'Şüphe Kategorileri');
    if (v.dosya.kategoriler.length) b.maddeler(v.dosya.kategoriler.map(k => `${k}: ${SUPHE_KATEGORILERI[k]}`));
    else b.paragraf('Seçilmedi.');
    baslik('G', 'Şüpheli İşlem Açıklaması');
    b.paragraf(v.dosya.aciklama || '-');
    if (v.belgeler.length) {
        baslik('H', 'Ekler');
        b.maddeler(v.belgeler);
    }
    return { icerik: await b.bitir() };
}
