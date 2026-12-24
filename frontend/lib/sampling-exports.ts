import { dosyaAdi } from '@/lib/dosya-indir';
import { formatDateTime } from '@/lib/audit-utils';
import { adet, hucre, kanaatAdi, Orneklem, sapmaBelli, secilenKayitlar, yontemBul, yuzde } from '@/lib/sampling';

const denetimAdi = (o: Orneklem) => [o.audit?.auditCode, o.audit?.title].filter(Boolean).join(' - ') || '-';

/** PDF ve Excel aynı bilgileri aynı adlarla gösterir. */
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

/** @param kolonlar Seçilen Kayıtlar tablosunda yer alacak kolonlar */
export async function orneklemPdf(o: Orneklem, kolonlar: string[]) {
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({ ad: 'Örnekleme Raporu', yatay: true });
    const { secim, sonuc } = bilgiler(o);
    b.baslik('Örneklem Seçimi');
    b.bilgi(secim);
    b.baslik('Test Sonucu');
    b.bilgi(sonuc);

    const kayitlar = secilenKayitlar(o);
    if (kayitlar.length) {
        const anahtar = kolonlar[0];
        const disarida = Object.keys(kayitlar[0]).filter(k => !kolonlar.includes(k));
        b.baslik(`Seçilen Kayıtlar (${adet(kayitlar.length)})`);
        b.tablo({ kolonlar: ['Sıra', ...kolonlar], satirlar: kayitlar.map((k, i) => [i + 1, ...kolonlar.map(ad => hucre(k[ad], ad))]), sabit: anahtar ? 2 : 1 });
        if (disarida.length) b.paragraf(`Belgeye alınmayan kolonlar: ${disarida.join(', ')}. Bu kolonlar Excel çıktısında yer alır.`);
    }
    b.kaydet(`Örnekleme Raporu - ${o.title}`);
}

export async function orneklemListesiPdf(liste: Orneklem[]) {
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({ ad: 'Örneklem Listesi', yatay: true });
    b.baslik('Örneklemler');
    b.tablo({
        kolonlar: ['Denetim', 'Evren', 'Yöntem', 'Kayıt', 'Örneklem', 'Durum', 'Sapma', 'Kanaat'],
        satirlar: liste.map(o => [
            denetimAdi(o), o.title, yontemBul(o.method)?.label ?? o.method, adet(o.populationSize), adet(o.sampleSize), o.status,
            sapmaBelli(o) ? adet(o.deviationsFound ?? 0) : 'Girilmedi', kanaatAdi(o.conclusions),
        ]),
    });
    b.kaydet('Örneklem Listesi');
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
    XLSX.writeFile(kitap, `Örneklem - ${dosyaAdi(o.title)}.xlsx`);
}
