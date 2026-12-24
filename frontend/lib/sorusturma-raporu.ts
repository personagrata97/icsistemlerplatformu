import { formatDate, formatMoney } from './format-utils';

export const KISI_ROLLERI = ['İncelenen', 'Bilgisine Başvurulan'] as const;
export interface DosyaKisisi { name: string; title: string; role: string }

export interface SorusturmaRaporu {
    no: string; baslik: string; tur: string; gorevliler: string; gozetim: string;
    olayTuru: string; zarar: number | null; paraBirimi: string; disiplin: string;
    kisiler: DosyaKisisi[]; olay: string; inceleme: string; kanaat: string;
}

/** Soruşturma ya da inceleme raporu. Bildirimde bulunan kişi rapora yazılmaz. */
export async function sorusturmaRaporuIndir(r: SorusturmaRaporu) {
    const ad = `${r.tur} Raporu`;
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({
        ad,
        kapak: { baslik: r.baslik, altBaslik: ad, bilgiler: [['Rapor No', r.no], ['Tarih', formatDate(new Date())], ['Müfettiş', r.gorevliler], ['Gözetim Sorumlusu', r.gozetim]] },
    });
    b.baslik('Olay Bilgileri');
    b.bilgi([['Olay Türü', r.olayTuru], ['Zarar Tutarı', r.zarar == null ? '' : formatMoney(r.zarar, r.paraBirimi)], ['Disiplin Önerisi', r.disiplin]]);
    const kisiler = r.kisiler.filter(k => (KISI_ROLLERI as readonly string[]).includes(k.role));
    if (kisiler.length) {
        b.baslik('Dosyadaki Kişiler');
        b.tablo({ kolonlar: ['Adı Soyadı', 'Ünvanı', 'Rolü'], satirlar: kisiler.map(k => [k.name, k.title, k.role]) });
    }
    for (const [bolum, yazi] of [['Olay ve İddialar', r.olay], ['İnceleme ve Tespitler', r.inceleme], ['Sonuç ve Kanaat', r.kanaat]]) {
        b.baslik(bolum);
        b.paragraf(yazi);
    }
    b.baslik('İmza');
    b.tablo({ kolonlar: ['Adı Soyadı', 'Görevi', 'İmza'], satirlar: [[r.gorevliler, 'Müfettiş', ''], [r.gozetim, 'Gözetim Sorumlusu', '']], satirYuksekligi: 34 });
    b.kaydet(`${ad} ${r.no}`);
}
