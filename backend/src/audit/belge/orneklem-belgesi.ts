import type { Belge, Hucre } from '../../common/belge/belge';
import { durumRengi } from '../../common/belge/belge';
import { tarihYaz } from '../../common/tarih';

/** Örneklem ekranındaki adlar; frontend/lib/sampling.ts ile aynı tutulur. */
const YONTEM: Record<string, [ad: string, istatistiksel: boolean]> = {
    Rastgele: ['Basit Rastgele', true], Sistematik: ['Sistematik', true], Tabakalı: ['Tabakalı', true], Katmanlı: ['Tabakalı', true], Küme: ['Küme', false], 'Parasal Birim': ['Parasal Birim', false], MUS: ['Parasal Birim', false], Yargısal: ['Yargısal', false],
};
const KANAAT: Record<string, string> = { Kabul: 'Kontrole güvenilebilir', 'Şartlı Kabul': 'Koşullu güvenilebilir', Red: 'Kontrole güvenilemez' };
const adet = (d: unknown) => (d === null || d === undefined ? null : Number(d).toLocaleString('tr-TR'));
const yuzde = (d: unknown) => (d === null || d === undefined ? null : `%${Number(d).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`);
const oku = <T>(m: string | null | undefined, yok: T): T => { try { return m ? JSON.parse(m) : yok; } catch { return yok; } };
/** Dosyadan seçilen örneklemde sonuç girilene kadar sapma sayısı bilinmez. */
export const sapma = (o: any) => (o.status !== 'Seçildi' || oku<any>(o.secimParametreleri, {}).kaynak === 'VERITABANI' ? adet(o.deviationsFound ?? 0) : 'Girilmedi');
const hucre = (d: unknown, kolon: string): Hucre => (typeof d === 'number'
    ? d.toLocaleString('tr-TR', /tutar|bedel|ücret|bakiye|\(tl\)/i.test(kolon.toLocaleLowerCase('tr-TR')) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 4, useGrouping: false })
    : (d === null || d === undefined ? null : String(d)));

export const yontemAdi = (yontem: string) => YONTEM[yontem]?.[0] ?? yontem;

export function orneklemBelgesi(b: Belge, o: any, kolonlar: string[]) {
    const [yontem, istatistiksel] = YONTEM[o.method] ?? [o.method, false];
    b.belgeBasligi(o.title, [o.audit?.auditCode, o.audit?.title].filter(Boolean).join(' · '));
    b.sayilar([{ ad: 'Evrendeki kayıt', deger: adet(o.populationSize), renk: 'gri' }, { ad: 'Örneklem büyüklüğü', deger: adet(o.sampleSize), renk: 'mavi' }, { ad: 'Bulunan sapma', deger: sapma(o), renk: 'kirmizi' }]);
    b.baslik('Örneklem Seçimi');
    b.bilgi([
        ['Seçim Yöntemi', yontem], ...(istatistiksel ? [['Güven Düzeyi', yuzde(o.confidenceLevel)], ['Tolere Edilebilir Sapma', yuzde(o.errorRate)], ['Beklenen Sapma', yuzde(o.expectedErrorRate)]] as [string, Hucre][] : []),
        ['Seçim Açıklaması', o.notes], ['Oluşturan', o.creatorName], ['Oluşturma Tarihi', tarihYaz(new Date(o.created_at))],
    ], { sutun: 3 });
    b.baslik('Test Sonucu');
    b.bilgi([
        ['Durum', o.status, durumRengi(o.status)], ['Gözlenen Sapma Oranı', yuzde(o.observedDeviationRate)], ['Üst Sapma Sınırı', yuzde(o.upperDeviationRate)], ['Evrende En Çok Beklenen Sapma', adet(o.projectedPopulationErrors)],
        ['Örneklem Yeterliliği', o.sampleAdequacy], ['Kanaat', KANAAT[o.conclusions] ?? null], ['Değerlendirme', o.testResult],
    ], { sutun: 3 });
    const kayitlar = oku<any[]>(o.selectedItems, []).filter(k => k && typeof k === 'object');
    if (!kayitlar.length) return;
    const tumu = Object.keys(kayitlar[0]), secili = tumu.filter(k => kolonlar.includes(k)), disarida = tumu.filter(k => !kolonlar.includes(k));
    b.baslik(`Seçilen Kayıtlar (${adet(kayitlar.length)})`);
    b.tablo({ kolonlar: ['Sıra', ...secili], satirlar: kayitlar.map((k, i) => [i + 1, ...secili.map(a => hucre(k[a], a))]), sabit: secili.length ? 2 : 1 });
    if (disarida.length) b.paragraf(`Belgeye alınmayan kolonlar: ${disarida.join(', ')}. Bu kolonlar Excel çıktısında yer alır.`);
}

export function orneklemListesi(b: Belge, liste: any[]) {
    b.belgeBasligi('Örneklem Listesi', `${tarihYaz(new Date())} · ${adet(liste.length)} örneklem`);
    b.tablo({
        kolonlar: ['Denetim No', { ad: 'Evren', hiza: 'left' }, 'Yöntem', 'Kayıt', 'Örneklem', { ad: 'Durum', etiket: durumRengi }, 'Sapma', 'Kanaat'],
        satirlar: liste.map(o => [o.audit?.auditCode, [o.title, o.audit?.title], YONTEM[o.method]?.[0] ?? o.method, adet(o.populationSize), adet(o.sampleSize), o.status, sapma(o), KANAAT[o.conclusions] ?? null]), bos: 'Örneklem yok.',
    });
}
