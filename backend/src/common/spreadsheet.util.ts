import { BadRequestException } from '@nestjs/common';
import * as XLSX from 'xlsx';

export type TabloSatiri = Record<string, any>;

function tarihMetni(d: Date): string {
    // SheetJS tarihleri yerel saatle üretir; kayan saniyeler günü değiştirmesin diye yuvarlanır.
    const t = new Date(Math.round(d.getTime() / 60000) * 60000);
    const iki = (n: number) => String(n).padStart(2, '0');
    return `${iki(t.getDate())}.${iki(t.getMonth() + 1)}.${t.getFullYear()}`;
}

/**
 * İlk sayfayı satır dizisine çevirir. Sayılar sayı olarak kalır (biçimlenmiş metne çevrilmez),
 * tarihler GG.AA.YYYY metnine çevrilir. CSV hücreleri metin olarak okunur; böylece "1.234,56"
 * gibi Türkçe yazımlar İngilizce sayı sanılmaz.
 * Başlık ilk satırda olmayabilir: baslikPuani verilirse ilk 20 satırdan puanı en yüksek olan başlık sayılır.
 */
export function tabloSatirlariniOku(buffer: Buffer, dosyaAdi = '', baslikPuani?: (hucreler: string[]) => number): TabloSatiri[] {
    if (!buffer || buffer.length === 0) {
        throw new BadRequestException('Yüklenen dosya boş veya okunamadı.');
    }
    const csv = /\.(csv|txt)$/i.test(dosyaAdi);
    const kitap = csv
        ? XLSX.read(buffer.toString('utf8').replace(/^\uFEFF/, ''), { type: 'string', raw: true })
        : XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const sayfa = kitap.SheetNames[0] ? kitap.Sheets[kitap.SheetNames[0]] : undefined;
    if (!sayfa) throw new BadRequestException('Dosyada sayfa bulunamadı.');

    let baslik = 0;
    if (baslikPuani && sayfa['!ref']) {
        const ilkler = XLSX.utils.sheet_to_json<unknown[]>(sayfa, { header: 1, defval: '', blankrows: true }).slice(0, 20);
        const puanlar = ilkler.map(h => baslikPuani(h.map(x => String(x ?? ''))));
        baslik = XLSX.utils.decode_range(sayfa['!ref']).s.r + Math.max(0, puanlar.indexOf(Math.max(...puanlar)));
    }
    const satirlar = XLSX.utils.sheet_to_json<TabloSatiri>(sayfa, { defval: '', raw: true, ...(baslik ? { range: baslik } : {}) });
    if (satirlar.length === 0) throw new BadRequestException('Dosyada veri satırı bulunamadı.');
    for (const satir of satirlar) {
        for (const k of Object.keys(satir)) {
            if (satir[k] instanceof Date) satir[k] = tarihMetni(satir[k]);
        }
    }
    return satirlar;
}

/**
 * Türkçe ve İngilizce yazılmış sayıları çözer: 1.234.567,89 · 1,234.56 · 1234.5 · 1.234 (binlik).
 * Sayı değilse null döner.
 */
export function sayiCoz(ham: unknown): number | null {
    if (typeof ham === 'number') return Number.isFinite(ham) ? ham : null;
    if (ham === null || ham === undefined) return null;
    let s = String(ham).replace(/[\s\u00A0₺%]|TL|TRY/gi, '');
    if (!/^[+-]?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

    const sonNokta = s.lastIndexOf('.');
    const sonVirgul = s.lastIndexOf(',');
    if (sonNokta >= 0 && sonVirgul >= 0) {
        s = sonVirgul > sonNokta ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (sonVirgul >= 0) {
        // Tek virgül Türkçe ondalık ayracıdır; birden fazlaysa binlik ayracıdır.
        s = s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
    } else if (sonNokta >= 0 && /^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) {
        s = s.replace(/\./g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}

/** Satırın dosyadaki sıra numarası (başlık satırı dahil, 1'den başlar) */
export const satirNo = (satir: TabloSatiri): number => Number((satir as { __rowNum__?: number }).__rowNum__ ?? 0) + 1;

export interface SablonSutunu { ad: string; ornek: string | number; aciklama: string }
/** Doldurulacak Excel şablonu: ilk sayfada başlıklar ve örnek satır, ikinci sayfada sütun açıklamaları */
export function sablonYaz(sayfaAdi: string, sutunlar: SablonSutunu[]): Buffer {
    const kitap = XLSX.utils.book_new();
    const veri = XLSX.utils.aoa_to_sheet([sutunlar.map(s => s.ad), sutunlar.map(s => s.ornek)]);
    veri['!cols'] = sutunlar.map(s => ({ wch: Math.max(s.ad.length, String(s.ornek).length) + 3 }));
    XLSX.utils.book_append_sheet(kitap, veri, sayfaAdi);
    const rehber = XLSX.utils.aoa_to_sheet([['Sütun', 'Açıklama'], ...sutunlar.map(s => [s.ad, s.aciklama])]);
    rehber['!cols'] = [{ wch: 38 }, { wch: 110 }];
    XLSX.utils.book_append_sheet(kitap, rehber, 'Açıklamalar');
    return XLSX.write(kitap, { type: 'buffer', bookType: 'xlsx' });
}

/** GG.AA.YYYY metnini gün başına çevirir; geçersizse null. */
export function tarihCoz(ham: unknown): Date | null {
    const m = String(ham ?? '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!m) return null;
    const [g, a, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const d = new Date(y, a - 1, g);
    return d.getFullYear() === y && d.getMonth() === a - 1 && d.getDate() === g ? d : null;
}
