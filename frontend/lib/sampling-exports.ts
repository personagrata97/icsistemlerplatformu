import { dosyaAdi } from '@/lib/dosya-indir';
import { kitabiIndir } from '@/lib/export-utils';
import { formatDateTime } from '@/lib/format-utils';
import type { OrneklemDetayi } from '@/lib/orneklem-api';
import { adet, INCELEME_SONUCU, kanaatAdi, tutarDegeri, yontemAdi, yuzde } from '@/lib/sampling';
import { YONTEMLER, type OrneklemeYontemi } from '@/lib/sampling-yontemleri';

/** Sonuç, seçim ve bütün kayıtların inceleme sonuçları. PDF aynı bilgileri aynı adlarla yazar (backend/src/audit/belge/orneklem-belgesi.ts). */
export async function orneklemExcel(o: OrneklemDetayi) {
    const XLSX = await import('xlsx');
    const kitap = XLSX.utils.book_new();
    const y = YONTEMLER[o.method as OrneklemeYontemi], parasal = o.method === 'Parasal Birim';
    const ozet = XLSX.utils.aoa_to_sheet([
        ['Örneklem', o.title], ['Denetim', [o.audit.auditCode, o.audit.title].filter(Boolean).join(' · ')], ['Durum', o.status], [],
        ['Sonuç'], ...(o.sonuc.tarama ? [['Tarama', o.sonuc.tarama]] : []), ['Sonuç', o.sonuc.cumle], ...o.sonuc.satirlar.map(s => [s.ad, s.deger, s.aciklama]),
        ['Müfettişin Kanaati', kanaatAdi(o.conclusions)], ['Değerlendirme', o.testResult ?? '-'], [],
        ['Seçim'], ['Evrendeki Kayıt', o.populationSize], ['Seçilen Kayıt', o.sampleSize], ['Yöntem', yontemAdi(o.method), y ? `${y.nasil} ${y.sonuc}` : ''], ['Seçimin Yapılışı', o.notes ?? '-'],
        ...(o.kural ? [['Mevzuat Kuralı', `${o.kural.code} ${o.kural.title}`]] : []),
        ...(y?.genellenir ? [['Güven Düzeyi', yuzde(o.confidenceLevel)], ['Kabul Sınırı', parasal ? `${adet(o.parametreler.tolereTutar)} TL` : yuzde(o.errorRate)]] : []),
        ['Oluşturan', [o.creatorName, formatDateTime(o.created_at)].filter(Boolean).join(', ')],
    ]);
    ozet['!cols'] = [{ wch: 28 }, { wch: 80 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(kitap, ozet, 'Özet');

    if (o.kayitlar.length) {
        const satirlar = o.kayitlar.map(k => ({
            Sıra: k.sira, ...Object.fromEntries(Object.entries(k.veri).map(([ad, d]) => [ad, tutarDegeri(d, ad) ?? d])), 'İnceleme Sonucu': k.sonuc ? INCELEME_SONUCU[k.sonuc] : 'İncelenmedi', Açıklama: k.aciklama ?? '', ...(parasal && { 'Hatalı Tutar (TL)': k.hataliTutar ?? '' }),
            İnceleyen: k.inceleyen ?? '', 'İnceleme Zamanı': k.incelemeAni ? formatDateTime(k.incelemeAni) : '',
        }) as Record<string, unknown>);
        const sayfa = XLSX.utils.json_to_sheet(satirlar);
        sayfa['!cols'] = Object.keys(satirlar[0]).map(k => ({ wch: Math.min(60, Math.max(k.length, ...satirlar.slice(0, 200).map(s => String(s[k] ?? '').length)) + 2) }));
        XLSX.utils.book_append_sheet(kitap, sayfa, 'Seçilen Kayıtlar');
    }
    kitabiIndir(kitap, `Örneklem - ${dosyaAdi(o.title)}`, o.kayitlar.length);
}
