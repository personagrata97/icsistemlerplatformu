import { dosyaAdi, dosyaIndir } from './dosya-indir';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
    applyPdfTemplate, drawPdfCoverPage, drawPdfSectionHeader, getCorporateAutoTableTheme, PDF_COLORS, PDF_CONTENT_START_Y, PDF_SAFE_BOTTOM,
    registerCorporateArialFont, sanitizePdfText,
} from './pdf-theme';

/**
 * Tablolu bütün PDF belgelerinin tek motoru. Hiza, sütun genişliği, yazı boyutu ve sayfa geçişi burada belirlenir;
 * belgeyi hazırlayan dosya yalnızca içeriği verir.
 *
 * Hiza: tutar sağa, uzun metin sola, kalan her şey (kod, tarih, durum, sayı) ortaya yaslanır; başlık sütununa uyar.
 * Sayfaya sığmayan geniş tablo kesilmez, sabit sütunları yineleyerek ikinci tabloda sürer.
 */
type Hucre = string | number | null | undefined;
type Hiza = 'left' | 'center' | 'right';
export interface PdfKolonu { ad: string; hiza?: Hiza }
export interface PdfTablosu {
    kolonlar: (string | PdfKolonu)[];
    satirlar: Hucre[][];
    /** Tablo bölünürse her parçada yinelenen baştaki sütun sayısı */
    sabit?: number;
    /** İmza alanı gibi elle doldurulacak satırların yüksekliği */
    satirYuksekligi?: number;
    /** Kayıt yoksa tablonun yerine yazılan cümle */
    bos?: string;
}
export interface PdfAyari {
    ad: string;
    yatay?: boolean;
    kapak?: { baslik: string; altBaslik?: string; no?: string | null; bilgiler: [string, string][] };
    birim?: string;
    altBirim?: string;
}

const KENAR = 36;
const UZUN_METIN = 24;
const EN_DAR = 34;
const EN_GENIS = 190;
const YATAY_PAY = 5;

const metin = (h: Hucre) => (h === null || h === undefined || h === '' ? '-' : sanitizePdfText(String(h)));
const bosHucre = (s: string) => s === '-' || s.trim() === '';

/** Sütunun hizası içeriğinden bulunur. */
export function sutunHizasi(degerler: string[]): Hiza {
    const dolu = degerler.filter(d => !bosHucre(d));
    if (!dolu.length) return 'center';
    if (dolu.every(d => /^-?₺?\s?-?[\d.]+,\d{2}(\s?(₺|TL|USD|EUR|\$|€))?$/.test(d))) return 'right';
    return dolu.some(d => d.length > UZUN_METIN) ? 'left' : 'center';
}


export async function pdfBelgesi({ ad, yatay, kapak, birim, altBirim }: PdfAyari) {
    const doc = new jsPDF(yatay ? 'l' : 'p', 'pt', 'a4');
    const font = await registerCorporateArialFont(doc);
    const [genislik, yukseklik] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()];
    const alan = genislik - 2 * KENAR;
    const tema = getCorporateAutoTableTheme(doc);
    let y = PDF_CONTENT_START_Y;
    let bolum = 0;

    if (kapak) {
        drawPdfCoverPage(doc, { reportTitle: kapak.baslik, subtitle: kapak.altBaslik, reportCode: kapak.no, metaItems: kapak.bilgiler, departmentName: birim });
        doc.addPage();
    }

    const sigmazsa = (pay: number) => {
        if (y > yukseklik - PDF_SAFE_BOTTOM - pay) { doc.addPage(); y = PDF_CONTENT_START_Y; }
    };
    const olc = (s: string, punto: number, kalin: boolean) => {
        doc.setFont(font, kalin ? 'bold' : 'normal');
        doc.setFontSize(punto);
        return doc.getTextWidth(s);
    };
    const enUzunKelime = (s: string, punto: number, kalin: boolean) => Math.max(0, ...s.split(/\s+/).map(k => olc(k, punto, kalin)));

    const belge = {
        baslik(baslik: string) {
            sigmazsa(100);
            y = drawPdfSectionHeader(doc, `${++bolum}. ${baslik}`, y);
        },
        paragraf(yazi: string) {
            doc.setFont(font, 'normal');
            doc.setFontSize(10);
            doc.setTextColor(...PDF_COLORS.text);
            for (const satir of doc.splitTextToSize(metin(yazi), alan)) {
                sigmazsa(14);
                doc.text(satir, KENAR, y + 4);
                y += 14;
            }
            y += 16;
        },
        /** Alan adı ve değerinden oluşan iki sütunlu tablo */
        bilgi(satirlar: [string, Hucre][]) {
            autoTable(doc, {
                ...tema, startY: y, body: satirlar.map(([a, d]) => [metin(a), metin(d)]),
                styles: { ...tema.styles, valign: 'middle' }, alternateRowStyles: {},
                columnStyles: { 0: { cellWidth: 150, fontStyle: 'bold', fillColor: PDF_COLORS.bgLight, textColor: PDF_COLORS.textSecondary }, 1: { halign: 'left' } },
            });
            y = (doc as any).lastAutoTable.finalY + 24;
        },
        tablo({ kolonlar, satirlar, sabit = 1, satirYuksekligi, bos }: PdfTablosu) {
            if (!satirlar.length) return belge.paragraf(bos ?? 'Kayıt yok.');
            const basliklar = kolonlar.map(k => metin(typeof k === 'string' ? k : k.ad));
            const govde = satirlar.map(s => basliklar.map((_, i) => (satirYuksekligi && s[i] === '' ? '' : metin(s[i]))));
            const hizalar = basliklar.map((_, i) => {
                const k = kolonlar[i];
                return (typeof k !== 'string' && k.hiza) || sutunHizasi(govde.map(s => s[i]));
            });
            const punto = basliklar.length > 10 ? 7 : basliklar.length > 7 ? 8 : 9;
            // Sütun, en uzun kelimesi bölünmeyecek kadar geniş olur; tek satıra sığan içerik için genişler.
            const enAz = basliklar.map((b, i) => Math.min(EN_GENIS, Math.max(EN_DAR, enUzunKelime(b, punto, true), ...govde.map(s => (hizalar[i] === 'left' ? enUzunKelime(s[i], punto, false) : olc(s[i], punto, false)))) + 2 * YATAY_PAY + 1));
            const istenen = basliklar.map((b, i) => Math.max(enAz[i], Math.min(EN_GENIS, Math.max(olc(b, punto, true), ...govde.map(s => olc(s[i], punto, false))) + 2 * YATAY_PAY + 1)));

            const parcalar: number[][] = [];
            const sabitler = basliklar.map((_, i) => i).slice(0, sabit);
            const toplam = (l: number[], g: number[]) => l.reduce((t, i) => t + g[i], 0);
            let parca = [...sabitler];
            for (let i = sabit; i < basliklar.length; i++) {
                if (parca.length > sabit && toplam([...parca, i], enAz) > alan) { parcalar.push(parca); parca = [...sabitler]; }
                parca.push(i);
            }
            parcalar.push(parca);

            parcalar.forEach((sutunlar, no) => {
                if (no > 0) { sigmazsa(90); y -= 8; }
                // Boş kalan ya da eksik gelen genişlik, daralabilen sütunlara payı oranında dağıtılır.
                const [dar, genis] = [toplam(sutunlar, enAz), toplam(sutunlar, istenen)];
                const oran = genis > dar ? Math.min(1, (alan - dar) / (genis - dar)) : 0;
                let olculer = sutunlar.map(i => enAz[i] + (istenen[i] - enAz[i]) * Math.max(0, oran));
                const kalan = alan - olculer.reduce((t, g) => t + g, 0);
                const esnek = sutunlar.filter(i => hizalar[i] === 'left');
                const alici = esnek.length ? esnek : sutunlar;
                const aliciToplam = sutunlar.reduce((t, i, s) => t + (alici.includes(i) ? olculer[s] : 0), 0);
                olculer = olculer.map((g, s) => (alici.includes(sutunlar[s]) ? g + kalan * (g / aliciToplam) : g));
                autoTable(doc, {
                    ...tema,
                    startY: y,
                    head: [sutunlar.map(i => basliklar[i])],
                    body: govde.map(s => sutunlar.map(i => s[i])),
                    rowPageBreak: 'avoid',
                    styles: { ...tema.styles, fontSize: punto, cellPadding: { vertical: punto < 9 ? 4 : 6, horizontal: YATAY_PAY }, valign: 'middle', ...(satirYuksekligi && { minCellHeight: satirYuksekligi }) },
                    headStyles: { ...tema.headStyles, minCellHeight: 0, valign: 'middle' },
                    columnStyles: Object.fromEntries(sutunlar.map((i, s) => [s, { cellWidth: olculer[s], halign: hizalar[i] }])),
                    didParseCell: v => { if (v.section === 'head') v.cell.styles.halign = hizalar[sutunlar[v.column.index]]; },
                });
                y = (doc as any).lastAutoTable.finalY + 24;
            });
        },
        kaydet(dosya: string) {
            applyPdfTemplate(doc, ad, Boolean(kapak), birim, altBirim);
            dosyaIndir(doc.output('blob'), `${dosyaAdi(dosya)}.pdf`);
        },
    };
    return belge;
}
