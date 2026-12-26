import * as fs from 'fs';
import {
    AlignmentType, Bookmark, BorderStyle, Document, Footer, Header, ImageRun, InternalHyperlink, Packer, PageBreak, PageNumber, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow,
    TextRun, VerticalAlign, WidthType,
} from 'docx';
import { BRAND_COLORS } from '../brand-colors';
import { gorselBoyutu, pngMi } from '../gorsel';
import { logoYolu } from '../kurum/kurum-kimligi';
import { ORG } from '../org-config';
import { ETIKET, imzaMetni, kurumBicimi, sutunHizasi, type Belge, type BelgeAyari, type Hucre, type Kolon, type Renk, type Tablo } from './belge';

/** Belgeyi hazırlayan servis yalnızca bunları kullanır; aynı içerik PDF ya da Word olarak yazılır. */
export type BelgeYazici = Pick<Belge, 'belgeBasligi' | 'baslik' | 'altBaslik' | 'paragraf' | 'alanlar' | 'bulgu' | 'maddeler' | 'bilgi' | 'sayilar' | 'dagilim' | 'kutu' | 'tablo' | 'imza' | 'bitir'>;

const YOK = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;
const INCE = { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } as const;
const KENARSIZ = { top: YOK, bottom: YOK, left: YOK, right: YOK, insideHorizontal: YOK, insideVertical: YOK };
const HIZA = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT } as const;
const onaltilik = (r: string) => r.replace('#', '').toUpperCase();
const metin = (h: Hucre) => (h === null || h === undefined || h === '' ? '-' : String(h).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));

/** PNG ya da JPEG logonun en boy oranı */
const logoOrani = (b: Buffer) => { const g = gorselBoyutu(b); return g ? g.en / g.boy : 4; };

export function wordKur({ ad, kayit, birim = ORG.departmentName, yatay, kapak, hazirlayan, bicim = kurumBicimi() }: BelgeAyari): BelgeYazici {
    const marka = onaltilik(BRAND_COLORS.primary);
    const boy = (punto: number) => Math.round(punto * 2 * (punto > 12 ? 1 : bicim.punto / 10));
    const yazi = (s: Hucre, { punto = 10, kalin = false, renk = '1E293B', zemin = '' } = {}) =>
        metin(s).split('\n').map((p, i) => new TextRun({ text: p, break: i ? 1 : 0, size: boy(punto), bold: kalin, color: renk, font: bicim.yazi, ...(zemin && { shading: { type: ShadingType.CLEAR, color: 'auto', fill: zemin } }) }));
    const p = (icerik: (TextRun | Bookmark | InternalHyperlink)[], { hiza = 'left' as keyof typeof HIZA, once = 0, sonra = 0, bagli = false, stil = undefined as string | undefined } = {}) =>
        new Paragraph({ children: icerik, alignment: HIZA[hiza], spacing: { before: once, after: sonra }, keepNext: bagli, style: stil });
    const hucre = (children: Paragraph[], { zemin = '', kenar = KENARSIZ as object, dikey = 80, ustte = false, sutun = 1 } = {}) => new TableCell({
        children, columnSpan: sutun, verticalAlign: ustte ? VerticalAlign.TOP : VerticalAlign.CENTER, borders: kenar, margins: { top: dikey, bottom: dikey, left: 110, right: 110 },
        ...(zemin && { shading: { type: ShadingType.CLEAR, color: 'auto', fill: zemin } }),
    });
    const genislik = (yatay ? 16838 : 11906) - 2 * 960;
    /** Paylar sütunların birbirine oranıdır. */
    const tamEn = (rows: TableRow[], paylar: number[], borders: object = KENARSIZ) => {
        const toplam = paylar.reduce((t, n) => t + n, 0);
        return new Table({ rows, borders, layout: TableLayoutType.FIXED, width: { size: genislik, type: WidthType.DXA }, columnWidths: paylar.map(n => Math.round((n / toplam) * genislik)) });
    };
    const etiket = (s: Hucre, renk: Renk, punto = 8.5) => yazi(` ${metin(s)} `, { punto, kalin: true, renk: onaltilik(ETIKET[renk].yazi), zemin: onaltilik(ETIKET[renk].zemin) });
    const logoVerisi = fs.readFileSync(logoYolu());
    /** Yatay logoda en, kareye yakın logoda boy sınırı belirler. */
    const logo = (enCok: number) => { const en = Math.min(enCok, Math.round(enCok * 0.28 * logoOrani(logoVerisi))); return new ImageRun({ type: pngMi(logoVerisi) ? 'png' : 'jpg', data: logoVerisi, transformation: { width: en, height: Math.round(en / logoOrani(logoVerisi)) } }); };

    const alanSatirlari = (ham: Parameters<Belge['alanlar']>[0]) => {
        const dolu = ham.filter(([, d]) => d !== null && d !== undefined && d !== '');
        const kenar = (i: number) => (i ? { ...KENARSIZ, top: INCE } : KENARSIZ);
        return dolu.map(([a, d, renk], i) => new TableRow({ cantSplit: metin(d).length < 600, children: [
            hucre([p(yazi(a, { punto: 9, kalin: true, renk: '64748B' }), { bagli: i < 2 && dolu.length > 2 })], { kenar: kenar(i), ustte: true }),
            hucre([p(renk ? etiket(d, renk) : yazi(d, { punto: 9.5 }))], { kenar: kenar(i), ustte: true }),
        ] }));
    };
    const govde: (Paragraph | Table)[] = [];
    let bolum = 0;
    if (kapak) {
        govde.push(new Paragraph({ children: [logo(190)], spacing: { after: 2600 } }), p(yazi(birim, { punto: 12, kalin: true, renk: marka }), { sonra: 120 }));
        if (kapak.konu) govde.push(p(yazi(kapak.konu, { punto: 28, kalin: true }), { sonra: 60 }));
        govde.push(p(yazi(kapak.baslik, { punto: kapak.konu ? 20 : 28, kalin: !kapak.konu, renk: kapak.konu ? '475569' : '1E293B' }), { sonra: 120 }));
        if (kapak.altBaslik) govde.push(p(yazi(kapak.altBaslik, { punto: 12, renk: '64748B' })));
        const satirlar = [...(kapak.no ? [[kapak.noAdi ?? 'Rapor No', kapak.no] as [string, Hucre]] : []), ...(kapak.bilgiler ?? [])].filter(([, d]) => d);
        govde.push(p([], { sonra: 2400 }), tamEn(satirlar.map(([a, d]) => new TableRow({ children: [
            hucre([p(yazi(a, { punto: 9, renk: '64748B' }))], { kenar: { top: INCE, bottom: INCE, left: YOK, right: YOK } }), hucre([p(yazi(d, { kalin: true }))], { kenar: { top: INCE, bottom: INCE, left: YOK, right: YOK } }),
        ] })), [3, 7]), new Paragraph({ children: [new PageBreak()] }));
    }

    return {
        /** Word kendi içindekiler tablosunu başlıklardan üretir; ayrıca sayfa açılmaz. */
        belgeBasligi(baslik, alt, foto) {
            if (foto) govde.push(p([new ImageRun({ type: pngMi(foto) ? 'png' : 'jpg', data: foto, transformation: { height: 86, width: Math.round(86 * logoOrani(foto)) } })] as any, { sonra: 120 }));
            govde.push(p(yazi(baslik, { punto: 17, kalin: true }), { sonra: 40 }));
            if (alt) govde.push(p(yazi(alt, { renk: '64748B' }), { sonra: 200 }));
        },
        baslik(s, { numara = true } = {}) {
            govde.push(new Paragraph({
                children: yazi(`${numara ? `${++bolum}. ` : ''}${s}`, { punto: 13, kalin: true }), heading: 'Heading1', keepNext: true, spacing: { before: 320, after: 140 },
                border: { left: { style: BorderStyle.SINGLE, size: 24, color: marka, space: 8 } },
            }));
        },
        altBaslik(s) { govde.push(p(yazi(s, { punto: 10.5, kalin: true }), { once: 160, sonra: 80, bagli: true })); },
        paragraf(s) {
            for (const parca of metin(s).split(/\n{2,}/)) govde.push(new Paragraph({ children: yazi(parca), spacing: { after: 160, line: 300 }, alignment: bicim.ikiYana ? AlignmentType.JUSTIFIED : AlignmentType.LEFT }));
        },
        alanlar(ham) { const satirlar = alanSatirlari(ham); if (satirlar.length) govde.push(tamEn(satirlar, [19, 81]), p([], { sonra: 60 })); },
        bulgu({ anahtar, baslik, etiketler, kunye, alanlar }) {
            const k = kunye.filter(([, d]) => d).map(([a, d]) => `${a}: ${d}`).join('   ·   ');
            // Başlık tablonun başlık satırıdır: metninden ayrılmaz, bulgu bölünürse yeni sayfada yinelenir.
            const serit = new TableRow({ cantSplit: true, tableHeader: true, children: [hucre([
                p([...(anahtar ? [new Bookmark({ id: `kayit_${anahtar}`, children: yazi(baslik, { punto: 10.5, kalin: true }) })] : yazi(baslik, { punto: 10.5, kalin: true })), ...etiketler.flatMap(([s, r]) => [...yazi('   '), ...etiket(s, r, 8)])], { bagli: true }),
                ...(k ? [p(yazi(k, { punto: 8.5, renk: '64748B' }), { bagli: true })] : []),
            ], { zemin: 'F8FAFC', dikey: 110, sutun: 2 })] });
            govde.push(tamEn([serit, ...alanSatirlari(alanlar)], [19, 81]), p([], { sonra: 60 }));
        },
        maddeler(liste) { for (const m of liste) govde.push(new Paragraph({ children: yazi(m), bullet: { level: 0 }, spacing: { after: 60, line: 290 } })); },
        bilgi(ham, { bosYaz = false } = {}) {
            const alanlar = ham.filter(([, d]) => bosYaz || (d !== null && d !== undefined && d !== ''));
            if (!alanlar.length) return;
            govde.push(tamEn(alanlar.map(([a, d, renk], i) => new TableRow({ cantSplit: metin(d).length < 600, children: [
                // Kısa kutu sayfa sonunda bölünmez, başlığından ayrılmaz.
                hucre([p(yazi(a, { punto: 9, renk: '475569' }), { bagli: alanlar.length <= 6 && i < alanlar.length - 1 })], { zemin: 'F8FAFC' }), hucre([p(renk ? etiket(d, renk) : yazi(d))]),
            ] })), [22, 78], { top: INCE, bottom: INCE, left: INCE, right: INCE, insideHorizontal: INCE, insideVertical: YOK }), p([], { sonra: 120 }));
        },
        sayilar(kartlar) {
            govde.push(tamEn([new TableRow({ children: kartlar.map(k => hucre([p(yazi(k.deger, { punto: 17, kalin: true })), p(yazi(k.ad, { punto: 8.5, renk: '475569' }))], {
                kenar: { top: INCE, bottom: INCE, right: INCE, left: { style: BorderStyle.SINGLE, size: 18, color: onaltilik(ETIKET[k.renk ?? 'gri'].dolu) } },
            })) })], kartlar.map(() => 1)), p([], { sonra: 120 }));
        },
        dagilim(satirlar, baslik) {
            const toplam = satirlar.reduce((t, s) => t + s.sayi, 0);
            if (!toplam) return;
            if (baslik) this.altBaslik(baslik);
            this.tablo({ kolonlar: [{ ad: 'Dağılım', hiza: 'left' }, 'Sayı', 'Pay'], satirlar: satirlar.map(s => [s.ad, s.sayi, `%${((s.sayi / toplam) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`]) });
        },
        kutu(baslik, s, renk = 'mavi') {
            govde.push(tamEn([new TableRow({ children: [hucre([...(baslik ? [p(yazi(baslik, { kalin: true }), { sonra: 40 })] : []), p(yazi(s))], {
                zemin: onaltilik(ETIKET[renk].zemin), dikey: 120, kenar: { top: YOK, bottom: YOK, right: YOK, left: { style: BorderStyle.SINGLE, size: 24, color: onaltilik(ETIKET[renk].dolu) } },
            })] })], [1]), p([], { sonra: 120 }));
        },
        tablo({ kolonlar, satirlar, baglar, satirYuksekligi, bos }: Tablo) {
            if (!satirlar.length) { this.paragraf(bos ?? 'Kayıt yok.'); return; }
            const tanim: Kolon[] = kolonlar.map(k => (typeof k === 'string' ? { ad: k } : k));
            const ana = (h: Tablo['satirlar'][number][number]) => (Array.isArray(h) ? h[0] : h);
            const hizalar = tanim.map((k, i) => k.hiza ?? (k.etiket ? 'center' : sutunHizasi(satirlar.map(s => metin(ana(s[i]))))));
            const punto = tanim.length > 7 ? 8 : 9;
            const enUzun = (s: string) => Math.max(...s.split('\n').map(x => x.length));
            const hucreler = tanim.map((k, i) => [k.ad, ...satirlar.map(s => metin(ana(s[i])) + (k.etiket ? '  ' : ''))]);
            // Hiçbir sözcük (tarih, kayıt no, etiket) bölünmez; kalan yer içeriğin uzunluğuna göre dağıtılır.
            const harfPayi = (n: number) => 13 * Math.min(n, 10) + 10 * Math.max(0, n - 10);
            const enAz = hucreler.map((h, i) => 280 + punto * harfPayi(Math.max(...h.map(x => (tanim[i].etiket ? x.length : Math.max(...x.split(/\s+/).map(k => k.length)))))));
            const ister = hucreler.map((h, i) => Math.max(0, 280 + punto * 12 * Math.min(60, Math.max(...h.map(enUzun))) - enAz[i]));
            const kalan = Math.max(0, genislik - enAz.reduce((t, n) => t + n, 0)), istek = ister.reduce((t, n) => t + n, 0);
            const paylar = enAz.map((n, i) => n + (istek ? (kalan * ister[i]) / istek : kalan / enAz.length));
            govde.push(tamEn([
                new TableRow({ tableHeader: true, children: tanim.map((k, i) => hucre([p(yazi(k.ad, { punto, kalin: true, renk: '475569' }), { hiza: hizalar[i] })], { zemin: 'F1F5F9' })) }),
                ...satirlar.map((s, n) => new TableRow({
                    cantSplit: true, ...(satirYuksekligi && { height: { value: satirYuksekligi * 20, rule: 'atLeast' as const } }),
                    children: tanim.map((k, i) => {
                        const h = s[i], d = ana(h), alt = Array.isArray(h) ? h[1] : null;
                        const bag = i < 2 && baglar?.[n];
                        return hucre([p(bag ? [new InternalHyperlink({ anchor: `kayit_${bag}`, children: yazi(d, { punto, renk: i ? undefined : '1D4ED8' }) })] : k.etiket && d ? etiket(d, k.etiket(String(d)), punto - 0.5) : yazi(satirYuksekligi && d === '' ? ' ' : d, { punto }), { hiza: hizalar[i] }), ...(alt ? [p(yazi(alt, { punto: punto - 1, renk: '64748B' }), { hiza: hizalar[i] })] : [])], { kenar: { top: YOK, left: YOK, right: YOK, bottom: INCE } });
                    }),
                })),
            ], paylar), p([], { sonra: 120 }));
        },
        imza(kisiler) {
            if (!kisiler.length) return;
            this.altBaslik(kisiler.length > 1 ? 'İmzalar' : 'İmza');
            for (let i = 0; i < kisiler.length; i += 3) {
                const l = kisiler.slice(i, i + 3);
                govde.push(tamEn([new TableRow({ cantSplit: true, children: l.map(k => hucre([
                    ...(k.imza === undefined ? [p([], { sonra: 700 })] : []),
                    p(yazi(k.ad || k.unvan, { kalin: true })), ...[k.ad && k.unvan, k.makam].filter((x): x is string => !!x).map(x => p(yazi(x, { punto: 8.5, renk: '64748B' }))),
                    ...(k.imza === undefined ? [] : [p(yazi(imzaMetni(k.imza), { punto: 8, renk: '64748B' }))]),
                    ...(k.aciklama ? [p(yazi(k.aciklama, { punto: 8.5 }))] : []),
                ])) })], l.map(() => 1)));
            }
        },
        async bitir() {
            const soluk = { punto: 8, renk: '64748B' };
            const sayi = (c: string) => new TextRun({ children: [c], size: boy(8), color: '64748B', font: bicim.yazi });
            return Packer.toBuffer(new Document({
                title: ad, creator: hazirlayan || birim, description: `${ORG.companyFullName} ${birim}`,
                styles: { default: { document: { run: { font: bicim.yazi, size: boy(10) } } }, paragraphStyles: [{ id: 'SayfaNo', name: 'Sayfa No', basedOn: 'Normal', run: { size: boy(8), color: '64748B', font: bicim.yazi } }] },
                sections: [{
                    properties: { titlePage: !!kapak, page: { size: { orientation: yatay ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT, width: 11906, height: 16838 }, margin: { top: 1500, bottom: 1100, left: 960, right: 960, header: 500, footer: 420 } } },
                    headers: { first: new Header({ children: [p([])] }), default: new Header({ children: [tamEn([new TableRow({ children: [
                        hucre([new Paragraph({ children: [logo(118)] })], { kenar: { bottom: INCE } }),
                        hucre([p(yazi(ad, { punto: 9, kalin: true }), { hiza: 'right' }), ...(kayit ? [p(yazi(kayit, soluk), { hiza: 'right' })] : [])], { kenar: { bottom: INCE } }),
                    ] })], [34, 66])] }) },
                    footers: { first: new Footer({ children: [p(yazi(`${ORG.companyFullName}  ·  ${ORG.confidentiality}`, soluk))] }), default: new Footer({ children: [tamEn([new TableRow({ children: [
                        hucre([p(yazi(ORG.confidentiality, soluk))], { kenar: { top: INCE } }), hucre([p(yazi(birim, soluk), { hiza: 'center' })], { kenar: { top: INCE } }),
                        hucre([p([sayi('Sayfa '), sayi(PageNumber.CURRENT), sayi(' / '), sayi(PageNumber.TOTAL_PAGES)], { hiza: 'right', stil: 'SayfaNo' })], { kenar: { top: INCE } }),
                    ] })], [33, 34, 33])] }) },
                    children: govde,
                }],
            }));
        },
    };
}
