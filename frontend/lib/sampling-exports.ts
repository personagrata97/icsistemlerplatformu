import { formatDateTime } from '@/lib/audit-utils';
import { adet, hucre, kanaatAdi, Orneklem, sapmaBelli, secilenKayitlar, yontemBul, yuzde } from '@/lib/sampling';

const dosyaAdi = (ad: string) => ad.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Örneklem';
const denetimAdi = (o: Orneklem) => [o.audit?.auditCode, o.audit?.title].filter(Boolean).join(' - ') || '-';

/** PDF ve Excel aynı bilgileri aynı adlarla gösterir. */
function bilgiler(o: Orneklem) {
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
            ] : []),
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

async function pdfBaslat() {
    const [{ jsPDF }, { default: autoTable }, tema] = await Promise.all([import('jspdf'), import('jspdf-autotable'), import('./pdf-theme')]);
    const doc = new jsPDF({ orientation: 'landscape' });
    await tema.registerCorporateArialFont(doc);
    const ust = tema.getPdfContentStartY(doc);
    const ortak = tema.getCorporateAutoTableTheme(doc);
    const altSinir = doc.internal.pageSize.height - tema.getPdfSafeBottom(doc);
    return { doc, autoTable, tema, ust, ortak, altSinir };
}

export async function orneklemPdf(o: Orneklem) {
    const { doc, autoTable, tema, ust, ortak, altSinir } = await pdfBaslat();
    const { secim, sonuc } = bilgiler(o);
    let y = ust;
    const bolum = (baslik: string) => {
        if (y > altSinir - 35) { doc.addPage(); y = ust; }
        y = tema.drawPdfSectionHeader(doc, baslik, y);
    };
    const bilgiTablosu = (satirlar: string[][]) => {
        autoTable(doc, { ...ortak, startY: y, body: satirlar, styles: { ...ortak.styles, cellPadding: 1.6 }, columnStyles: { 0: { cellWidth: 65, fontStyle: 'bold' } } });
        y = (doc as any).lastAutoTable.finalY + 10;
    };

    bolum('Örneklem Seçimi');
    bilgiTablosu(secim);
    bolum('Test Sonucu');
    bilgiTablosu(sonuc);

    const kayitlar = secilenKayitlar(o);
    if (kayitlar.length > 0) {
        const kolonlar = Object.keys(kayitlar[0]);
        // Sayfaya sığmayan geniş veri setinde ilk kolonlar basılır; tamamı Excel çıktısındadır.
        const basilan = kolonlar.length > 12 ? kolonlar.slice(0, 12) : kolonlar;
        bolum(`Seçilen Kayıtlar (${adet(kayitlar.length)})`);
        autoTable(doc, {
            ...ortak,
            startY: y,
            head: [['Sıra', ...basilan]],
            body: kayitlar.map((k, i) => [String(i + 1), ...basilan.map(b => hucre(k[b], b))]),
            styles: { ...ortak.styles, fontSize: basilan.length > 8 ? 6.5 : 8, cellPadding: 1.8 },
            columnStyles: { 0: { cellWidth: 11 } },
        });
        y = (doc as any).lastAutoTable.finalY + 6;
        if (basilan.length < kolonlar.length) {
            if (y > altSinir) { doc.addPage(); y = ust; }
            doc.setFontSize(8);
            doc.setTextColor(...tema.PDF_COLORS.textSecondary);
            doc.text(`Veri setindeki ${kolonlar.length} kolonun ilk ${basilan.length} tanesi gösterilmiştir. Tamamı Excel çıktısındadır.`, ortak.margin.left, y);
        }
    }
    tema.applyPdfTemplate(doc, 'Örnekleme Raporu');
    doc.save(`Örnekleme Raporu - ${dosyaAdi(o.title)}.pdf`);
}

export async function orneklemListesiPdf(liste: Orneklem[]) {
    const { doc, autoTable, tema, ust, ortak } = await pdfBaslat();
    autoTable(doc, {
        ...ortak,
        startY: tema.drawPdfSectionHeader(doc, 'Örneklemler', ust),
        head: [['Denetim', 'Evren', 'Yöntem', 'Kayıt', 'Örneklem', 'Durum', 'Sapma', 'Kanaat']],
        body: liste.map(o => [
            denetimAdi(o), o.title, yontemBul(o.method)?.label ?? o.method, adet(o.populationSize), adet(o.sampleSize), o.status,
            sapmaBelli(o) ? adet(o.deviationsFound ?? 0) : '-', kanaatAdi(o.conclusions),
        ]),
    });
    tema.applyPdfTemplate(doc, 'Örneklem Listesi');
    doc.save('Örneklem Listesi.pdf');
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
