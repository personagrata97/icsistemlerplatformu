import type { Belge, Hucre } from '../../common/belge/belge';
import { durumRengi } from '../../common/belge/belge';
import { sayiCoz } from '../../common/spreadsheet.util';
import { tarihSaatYaz, tarihYaz } from '../../common/tarih';
import type { SamplingService } from '../sampling.service';
import { INCELEME_SONUCU, IncelemeSonucu, Kanaat, KANAAT_ADI } from '../sampling/orneklem-sonucu';
import { OrneklemeYontemi, YONTEMLER } from '../sampling/yontemler';

type Orneklem = Awaited<ReturnType<SamplingService['getById']>>;
type Satir = Awaited<ReturnType<SamplingService['listele']>>['items'][number];

const adet = (d: number) => d.toLocaleString('tr-TR');
const yuzde = (d: unknown) => (d === null || d === undefined ? null : `%${Number(d).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`);
const tl = (d: number | undefined) => (d === undefined ? null : `${d.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`);
const TUTAR = /tutar|bedel|ücret|bakiye|\(tl\)/i;
/** Tutar sütunları iki ondalıkla yazılır; dosyadan metin olarak gelen tutarlar da. */
const hucre = (d: unknown, sutun: string): Hucre => {
    if (d === null || d === undefined) return null;
    const tutar = TUTAR.test(sutun.toLocaleLowerCase('tr-TR')) ? sayiCoz(d) : null;
    if (tutar !== null) return tutar.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return typeof d === 'number' ? d.toLocaleString('tr-TR', { maximumFractionDigits: 4, useGrouping: false }) : String(d);
};

export const yontemAdi = (yontem: string) => YONTEMLER[yontem as OrneklemeYontemi]?.ad ?? yontem;
export const kanaatAdi = (k: string | null) => (k ? KANAAT_ADI[k as Kanaat] ?? k : null);
/** İncelemesi bitmemiş örneklemde aykırı sayısı kesin değildir. */
export const aykiri = (o: { incelenen: number; sampleSize: number; deviationsFound: number }) => (o.incelenen < o.sampleSize ? `${adet(o.deviationsFound)} (${adet(o.incelenen)}/${adet(o.sampleSize)} incelendi)` : adet(o.deviationsFound));

export function orneklemBelgesi(b: Belge, o: Orneklem, sutunlar: string[]) {
    const y = YONTEMLER[o.method as OrneklemeYontemi], p = o.parametreler, parasal = o.method === 'Parasal Birim';
    b.belgeBasligi(o.title, [o.audit.auditCode, o.audit.title].filter(Boolean).join(' · '));
    b.sayilar([{ ad: 'Evrendeki kayıt', deger: adet(o.populationSize), renk: 'gri' }, { ad: 'Seçilen kayıt', deger: adet(o.sampleSize), renk: 'mavi' }, { ad: 'İncelenen kayıt', deger: adet(o.incelenen), renk: 'mavi' }, { ad: 'Aykırı kayıt', deger: adet(o.deviationsFound), renk: 'kirmizi' }]);
    b.baslik('Sonuç');
    if (o.sonuc.tarama) b.paragraf(o.sonuc.tarama);
    b.paragraf(o.sonuc.cumle);
    if (o.sonuc.satirlar.length) b.tablo({ kolonlar: [{ ad: 'Hesap', hiza: 'left' }, 'Değer', { ad: 'Açıklama', hiza: 'left' }], satirlar: o.sonuc.satirlar.map(s => [s.ad, s.deger, s.aciklama]) });
    b.bilgi([['Durum', o.status, durumRengi(o.status)], ['Müfettişin Kanaati', kanaatAdi(o.conclusions)], ['Değerlendirme', o.testResult]], { sutun: 3 });
    b.baslik('Seçim');
    if (y) b.paragraf(`${y.ad}: ${y.nasil} ${y.sonuc}`);
    b.bilgi([
        ['Seçimin Yapılışı', o.notes], ['Mevzuat Kuralı', o.kural && `${o.kural.code} ${o.kural.title}`],
        ...(y?.genellenir ? [['Güven Düzeyi', yuzde(o.confidenceLevel)], ['Kabul Sınırı', parasal ? tl(p.tolereTutar) : yuzde(o.errorRate)], ['Beklenen', parasal ? tl(p.beklenenTutar) : yuzde(o.expectedErrorRate)]] as [string, Hucre][] : []),
        ['Kontrol Sıklığı', p.siklik && `${p.siklik}, en az ${p.enAzKayit} kayıt`], ['Oluşturan', [o.creatorName, tarihSaatYaz(o.created_at)].filter(Boolean).join(', ')],
    ], { sutun: 3 });
    if (!o.kayitlar.length) return;
    const tumu = Object.keys(o.kayitlar[0].veri), secili = tumu.filter(k => sutunlar.includes(k)), disarida = tumu.filter(k => !sutunlar.includes(k));
    // Okuyan önce aykırı ve incelenemeyen kayıtları görür; sıra numarası seçim sırasıdır.
    const ONCELIK: Record<string, number> = { AYKIRI: 0, INCELENEMEDI: 1 };
    const siralanan = [...o.kayitlar].sort((a, c) => (ONCELIK[a.sonuc ?? ''] ?? 2) - (ONCELIK[c.sonuc ?? ''] ?? 2) || a.sira - c.sira);
    b.baslik(`Seçilen Kayıtlar (${adet(o.kayitlar.length)})`);
    b.tablo({
        kolonlar: ['Sıra', ...secili, { ad: 'İnceleme Sonucu', etiket: durumRengi }, { ad: 'Açıklama', hiza: 'left' }, ...(parasal ? ['Hatalı Tutar (TL)'] : [])],
        satirlar: siralanan.map(k => [k.sira, ...secili.map(a => hucre(k.veri[a], a)), k.sonuc ? INCELEME_SONUCU[k.sonuc as IncelemeSonucu] : 'İncelenmedi', k.aciklama, ...(parasal ? [hucre(k.hataliTutar, 'tutar')] : [])]),
        sabit: secili.length ? 2 : 1,
    });
    if (disarida.length) b.paragraf(`Belgeye alınmayan sütunlar: ${disarida.join(', ')}. Tamamı Excel dosyasındadır.`);
}

export function orneklemListesi(b: Belge, liste: Satir[]) {
    b.belgeBasligi('Örneklem Listesi', `${tarihYaz(new Date())} · ${adet(liste.length)} örneklem`);
    b.tablo({
        kolonlar: ['Denetim No', { ad: 'Örneklem', hiza: 'left' }, 'Yöntem', 'Evren', 'Seçilen', { ad: 'Durum', etiket: durumRengi }, 'Aykırı', 'Kanaat'],
        satirlar: liste.map(o => [o.audit.auditCode, [o.title, o.audit.title], yontemAdi(o.method), adet(o.populationSize), adet(o.sampleSize), o.status, aykiri(o), kanaatAdi(o.conclusions)]), bos: 'Örneklem yok.',
    });
}
