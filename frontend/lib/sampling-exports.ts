import { dosyaAdi } from '@/lib/dosya-indir';
import { kitabiIndir } from '@/lib/export-utils';
import { formatDateTime } from '@/lib/format-utils';
import { adet, kanaatAdi, Orneklem, sapmaBelli, secilenKayitlar, yontemBul, yuzde } from '@/lib/sampling';

const denetimAdi = (o: Orneklem) => [o.audit?.auditCode, o.audit?.title].filter(Boolean).join(' - ') || '-';

/** Excel'in özet sayfası; PDF aynı bilgileri aynı adlarla yazar (backend/src/audit/belge/orneklem-belgesi.ts). */
function bilgiler(o: Orneklem): { secim: [string, string][]; sonuc: [string, string][] } {
    const yontem = yontemBul(o.method);
    return {
        secim: [
            ['Denetim', denetimAdi(o)],
            ['Evren', o.title],
            ['Evrendeki Kayıt Sayısı', adet(o.populationSize)],
            ['Örneklem Büyüklüğü', adet(o.sampleSize)],
            ['Seçim Yöntemi', yontem?.label ?? o.method],
            ...(yontem?.istatistiksel ? [
                ['Güven Düzeyi', yuzde(o.confidenceLevel)],
                ['Tolere Edilebilir Sapma', yuzde(o.errorRate)],
                ['Beklenen Sapma', yuzde(o.expectedErrorRate)],
            ] as [string, string][] : []),
            ['Seçim Açıklaması', o.notes || '-'],
            ['Oluşturan', `${o.creatorName || 'Sistem'}, ${formatDateTime(o.created_at)}`],
        ],
        sonuc: [
            ['Durum', o.status],
            ['Bulunan Sapma', sapmaBelli(o) ? adet(o.deviationsFound) : 'Girilmedi'],
            ['Gözlenen Sapma Oranı', yuzde(o.observedDeviationRate)],
            ['Üst Sapma Sınırı', yuzde(o.upperDeviationRate)],
            ['Evrende En Çok Beklenen Sapma', adet(o.projectedPopulationErrors)],
            ['Örneklem Yeterliliği', o.sampleAdequacy || '-'],
            ['Kanaat', kanaatAdi(o.conclusions)],
            ['Değerlendirme', o.testResult || '-'],
        ],
    };
}

export async function orneklemExcel(o: Orneklem) {
    const XLSX = await import('xlsx');
    const kitap = XLSX.utils.book_new();
    const { secim, sonuc } = bilgiler(o);
    const ozet = XLSX.utils.aoa_to_sheet([['Örneklem Seçimi'], ...secim, [], ['Test Sonucu'], ...sonuc]);
    ozet['!cols'] = [{ wch: 32 }, { wch: 90 }];
    XLSX.utils.book_append_sheet(kitap, ozet, 'Özet');

    const kayitlar = secilenKayitlar(o);
    if (kayitlar.length > 0) {
        const sayfa = XLSX.utils.json_to_sheet(kayitlar);
        sayfa['!cols'] = Object.keys(kayitlar[0]).map(k => ({ wch: Math.min(60, Math.max(k.length, ...kayitlar.slice(0, 200).map(s => String(s[k] ?? '').length)) + 2) }));
        XLSX.utils.book_append_sheet(kitap, sayfa, 'Seçilen Kayıtlar');
    }
    kitabiIndir(kitap, `Örneklem - ${dosyaAdi(o.title)}`, kayitlar.length);
}
