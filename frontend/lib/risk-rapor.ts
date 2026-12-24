import * as XLSX from 'xlsx';
import { autoSizeWorksheetColumns, kitabiIndir, sanitizeExcelSheetName } from './export-utils';
import { formatDate } from './format-utils';
import type { Dagilim, GostergeDetayi, HaftalikLyo, LikiditeVerisi, Pozisyon } from './risk-gosterge';

type LyoGunu = Omit<Pozisyon, 'id'> & { durumAdi: string | null };
export interface LyoRaporu extends HaftalikLyo { kurumKodu: string; raporKodu: string; asgari: number; durumAdi: string | null; gunler: LyoGunu[]; izleme: LikiditeVerisi['izleme'] }
export interface TakipRaporu {
    kurumKodu: string; raporKodu: string; donem: string; deger: number; not: string | null; limitler: { ad: string; deger: string }[]; kalemler: GostergeDetayi['kalemler']; gruplar: Dagilim['satirlar'];
    sozlesmeler: { no: string; bolge: string | null; sube: string | null; tutar: number; vade: number; gecikme: number | null }[];
}

const iki = (n: number | null | undefined) => (n == null ? '' : Math.round(n * 100) / 100);

function yaz(ad: string, sayfalar: [string, Record<string, unknown>[]][]) {
    const kitap = XLSX.utils.book_new();
    for (const [baslik, satirlar] of sayfalar) {
        const sayfa = XLSX.utils.json_to_sheet(satirlar);
        autoSizeWorksheetColumns(sayfa, satirlar);
        XLSX.utils.book_append_sheet(kitap, sayfa, sanitizeExcelSheetName(baslik));
    }
    kitabiIndir(kitap, ad, sayfalar.reduce((n, [, s]) => n + s.length, 0));
}
const bilgi = (satirlar: [string, unknown][]) => satirlar.map(([Bilgi, Değer]) => ({ Bilgi, Değer: Değer ?? '' }));

/** Haftalık likidite yeterlilik oranı raporu */
export function lyoRaporuIndir(r: LyoRaporu) {
    yaz(`Haftalık Likidite Yeterlilik Oranı ${r.bitis}`, [
        ['Özet', bilgi([
            ['Kurum kodu', r.kurumKodu], ['Rapor kodu', r.raporKodu], ['Dönem', `${formatDate(r.baslangic)} - ${formatDate(r.bitis)}`], ['Pozisyon girilen gün', r.gunSayisi],
            ['Haftalık ortalama oran (%)', iki(r.ortalama)], ['Asgari oran (%)', r.asgari], ['Durum', r.durumAdi],
            ['Üst üste %200 altında kalan hafta', r.izleme.ardisikErkenUyari], ['Yıl içinde %100 altında kalan hafta', r.izleme.yillikIhlal],
        ])],
        ['Günlük Oranlar', r.gunler.map(g => ({
            Tarih: formatDate(g.tarih), 'Nakit (TL)': g.nakit, 'Likit Varlık (TL)': g.likitVarlik, 'Toplam Giriş (TL)': g.giris, 'Kısa Vadeli Yükümlülük (TL)': g.kisaVadeliYukumluluk,
            '30 Günlük Teslimat (TL)': g.teslimatYukumlulugu, 'Toplam Çıkış (TL)': g.cikis, 'Oran (%)': iki(g.oran), Durum: g.durumAdi ?? '',
        }))],
    ]);
}

/** Aylık takipteki alacak raporu; müşteri adı içermez */
export function takipRaporuIndir(r: TakipRaporu) {
    yaz(`Takipteki Alacak Raporu ${r.donem}`, [
        ['Özet', bilgi([
            ['Kurum kodu', r.kurumKodu], ['Rapor kodu', r.raporKodu], ['Dönem', r.donem], ['Takipteki alacak oranı (%)', iki(r.deger)],
            ...r.limitler.map(l => [l.ad, l.deger] as [string, unknown]), ...r.kalemler.map(k => [`${k.ad} (TL)`, iki(k.deger)] as [string, unknown]), ...(r.not ? [['Not', r.not] as [string, unknown]] : []),
        ])],
        ['Gecikme Grupları', r.gruplar.map(g => ({ Grup: g.ad, 'Sözleşme Sayısı': g.adet, 'Tutar (TL)': g.tutar, 'Pay (%)': iki(g.oran) }))],
        ['Sözleşmeler', r.sozlesmeler.map(s => ({ 'Sözleşme No': s.no, Bölge: s.bolge ?? '', Şube: s.sube ?? '', 'Sözleşme Tutarı (TL)': s.tutar, 'Vade (Ay)': s.vade, 'Gecikme Günü': s.gecikme ?? '' }))],
    ]);
}
