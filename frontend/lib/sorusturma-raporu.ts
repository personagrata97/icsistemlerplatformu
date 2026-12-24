import jsPDF from 'jspdf';
import { formatDate } from './format-utils';
import { applyPdfTemplate, drawPdfCoverPage, pdfAkisi, registerCorporateArialFont } from './pdf-theme';

export const KISI_ROLLERI = ['İncelenen', 'Bilgisine Başvurulan'] as const;
export interface DosyaKisisi { name: string; title: string; role: string }

export interface SorusturmaRaporu {
    no: string; baslik: string; tur: string; gorevliler: string; gozetim: string;
    olayTuru: string; zarar: number | null; paraBirimi: string; disiplin: string;
    kisiler: DosyaKisisi[]; olay: string; inceleme: string; kanaat: string;
}

/** Soruşturma ya da inceleme raporu. Bildirimde bulunan kişi rapora yazılmaz. */
export async function sorusturmaRaporuIndir(r: SorusturmaRaporu) {
    const doc = new jsPDF('p', 'pt', 'a4');
    const font = await registerCorporateArialFont(doc);
    const ad = `${r.tur} Raporu`;
    drawPdfCoverPage(doc, {
        reportTitle: r.baslik,
        subtitle: ad,
        metaItems: [['Rapor No', r.no], ['Tarih', formatDate(new Date())], ['Müfettiş', r.gorevliler], ['Gözetim Sorumlusu', r.gozetim]],
    });
    doc.addPage();
    const { baslik, paragraf, tablo } = pdfAkisi(doc, font);
    baslik('Olay Bilgileri');
    tablo({ body: [['Olay Türü', r.olayTuru || '-'], ['Zarar Tutarı', r.zarar == null ? '-' : new Intl.NumberFormat('tr-TR', { style: 'currency', currency: r.paraBirimi }).format(r.zarar)], ['Disiplin Önerisi', r.disiplin || '-']], columnStyles: { 0: { cellWidth: 150, fontStyle: 'bold' } } });
    const kisiler = r.kisiler.filter(k => (KISI_ROLLERI as readonly string[]).includes(k.role));
    if (kisiler.length) {
        baslik('Dosyadaki Kişiler');
        tablo({ head: [['Adı Soyadı', 'Ünvanı', 'Rolü']], body: kisiler.map(k => [k.name, k.title || '-', k.role]) });
    }
    for (const [bolum, metin] of [['Olay ve İddialar', r.olay], ['İnceleme ve Tespitler', r.inceleme], ['Sonuç ve Kanaat', r.kanaat]]) {
        baslik(bolum);
        paragraf(metin || '-');
    }
    baslik('İmza');
    tablo({ head: [['Adı Soyadı', 'Görevi', 'İmza']], body: [[r.gorevliler, 'Müfettiş', ''], [r.gozetim, 'Gözetim Sorumlusu', '']], styles: { font, minCellHeight: 34 } });
    applyPdfTemplate(doc, ad, true);
    doc.save(`${ad} ${r.no}.pdf`);
}
