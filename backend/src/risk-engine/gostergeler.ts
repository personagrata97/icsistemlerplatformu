import { ASGARI_GRUP_DOLULUGU, KONUT_AZAMI_VADE, riskGrubuAnahtari, TASIT_AZAMI_VADE, vadeSiniri } from '../common/sozlesme-kurallari';
import { gunAnahtari } from '../common/is-gunu';
import { lyoOrani } from './likidite';
import { GUN, RiskSozlesmesi, RiskVerisi } from './portfoy';
import { Varsayimlar } from './senaryo';

export type Birim = 'YUZDE' | 'TUTAR' | 'ADET';
export interface Kalem { ad: string; deger: number; birim: Birim }
export interface Dagilim { baslik: string; satirlar: { ad: string; adet?: number; tutar?: number; oran?: number }[] }
/** Değer null ise veri yetersizdir ve `not` nedenini söyler; değer varken `not`, hesabın dışında kalan veriyi bildirir. */
export interface Hesap { deger: number | null; not?: string; kalemler?: Kalem[]; dagilimlar?: Dagilim[] }

export interface Gosterge {
    kod: string;
    ad: string;
    birim: Birim;
    alan: 'Likidite' | 'Alacak Kalitesi' | 'Sermaye' | 'Teslimat' | 'Yoğunlaşma' | 'Sözleşme';
    hesaplama: string;
    dayanak: string;
    veri: string;
    onlem: string;
    /** Göstergenin hiç limiti yokken eklenen başlangıç limitleri; sonrası Risk Limitleri ekranından yönetilir. */
    limitler: { karsilastirma: 'GT' | 'LT'; esik_deger: number; seviye: 'YELLOW' | 'RED' }[];
    hesapla(v: RiskVerisi, s: Varsayimlar): Hesap;
}

const PORTFOY_YOK = 'Yürürlükte sözleşme kaydı yok.';
const BILANCO_YOK = 'Bilanço verisi girilmemiş.';
const POZISYON_YOK = 'Günlük likidite pozisyonu girilmemiş.';
const veriYok = (not: string): Hesap => ({ deger: null, not });
const ust = (uyari: number, kritik: number): Gosterge['limitler'] => [{ karsilastirma: 'GT', esik_deger: uyari, seviye: 'YELLOW' }, { karsilastirma: 'GT', esik_deger: kritik, seviye: 'RED' }];
const alt = (uyari: number, kritik: number): Gosterge['limitler'] => [{ karsilastirma: 'LT', esik_deger: uyari, seviye: 'YELLOW' }, { karsilastirma: 'LT', esik_deger: kritik, seviye: 'RED' }];
const topla = (l: RiskSozlesmesi[]) => l.reduce((t, s) => t + s.tutar, 0);
const yuzde = (pay: number, payda: number) => (payda > 0 ? (pay / payda) * 100 : 0);
const tl = (ad: string, deger: number): Kalem => ({ ad, deger, birim: 'TUTAR' });
const adet = (ad: string, deger: number): Kalem => ({ ad, deger, birim: 'ADET' });
const oranla = (deger: number, artis: number) => Math.max(0, deger * (1 + artis));
const notlar = (...n: (string | false | null | undefined)[]) => n.filter(Boolean).join(' ') || undefined;
const tarihYaz = (d: Date) => gunAnahtari(d).split('-').reverse().join('.');

/** En büyük payı alan küme ve dağılım. Anahtarı bilinmeyen sözleşme paydada kalır, küme sayılmaz. */
function yogunlasma(l: RiskSozlesmesi[], anahtar: (s: RiskSozlesmesi) => string | null, baslik: string, ad: (a: string, sira: number) => string = a => a, eksikNotu?: (n: number) => string): Hesap {
    if (!l.length) return veriYok(PORTFOY_YOK);
    const kumeler = new Map<string, { tutar: number; adet: number }>();
    let bilinmeyen = 0;
    for (const s of l) {
        const a = anahtar(s);
        if (a === null) { bilinmeyen++; continue; }
        const k = kumeler.get(a) ?? { tutar: 0, adet: 0 };
        k.tutar += s.tutar; k.adet++;
        kumeler.set(a, k);
    }
    const eksik = bilinmeyen > 0 && eksikNotu ? eksikNotu(bilinmeyen) : undefined;
    if (!kumeler.size) return veriYok(eksik ?? PORTFOY_YOK);
    const toplam = topla(l);
    const sirali = [...kumeler].sort((a, b) => b[1].tutar - a[1].tutar);
    return {
        deger: yuzde(sirali[0][1].tutar, toplam), not: eksik, kalemler: [tl('En yüksek tutar', sirali[0][1].tutar), tl('Yürürlükteki sözleşmelerin toplamı', toplam)],
        dagilimlar: [{ baslik, satirlar: sirali.slice(0, 10).map(([a, k], i) => ({ ad: ad(a, i), ...k, oran: yuzde(k.tutar, toplam) })) }],
    };
}

/** Teslimatı bekleyen sözleşmeler: günü geçenler de yükümlülüktür. */
function bekleyenTeslimat(v: RiskVerisi, gun: number) {
    const sinir = v.bugun.getTime() + gun * GUN;
    const bekleyen = v.sozlesmeler.filter(s => !s.teslimEdildi);
    const icinde = bekleyen.filter(s => s.planlananTeslim && s.planlananTeslim.getTime() <= sinir);
    const tarihsiz = bekleyen.filter(s => !s.planlananTeslim).length;
    return { tutar: topla(icinde), sayi: icinde.length, not: tarihsiz ? `${tarihsiz} sözleşme, planlanan teslim tarihi girilmediği için hesaba katılmadı.` : undefined };
}

/** Önümüzdeki dönemde kalan taksit sayısı */
const kalanAy = (s: RiskSozlesmesi, bugun: Date, enCok: number) => {
    const gecen = (bugun.getFullYear() - s.baslangic.getFullYear()) * 12 + bugun.getMonth() - s.baslangic.getMonth();
    return Math.max(0, Math.min(enCok, s.vade - Math.max(0, gecen)));
};

const GECIKME_GRUPLARI = [
    { ad: '1. grup: 0–30 gün', enCok: 30, karsilik: 0.01 },
    { ad: '2. grup: 31–90 gün', enCok: 90, karsilik: 0.02 },
    { ad: '3. grup: 91–180 gün', enCok: 180, karsilik: 0.2 },
    { ad: '4. grup: 181–365 gün', enCok: 365, karsilik: 0.5 },
    { ad: '5. grup: 365 günden fazla', enCok: Infinity, karsilik: 1 },
];

function takip(v: RiskVerisi, s: Varsayimlar): Hesap {
    if (!v.sozlesmeler.length) return veriYok(PORTFOY_YOK);
    const bilinen = v.sozlesmeler.filter(x => x.gecikme !== null);
    if (!bilinen.length) return veriYok('Sözleşmelerin gecikme günü girilmemiş.');
    const gruplar = GECIKME_GRUPLARI.map(g => ({ ...g, tutar: 0, adet: 0 }));
    for (const x of v.sozlesmeler) {
        const g = gruplar.find(y => (x.gecikme ?? 0) <= y.enCok)!;
        g.tutar += x.tutar; g.adet++;
    }
    // Gecikme artışında her grubun belirtilen payı bir sonraki gruba, azalışında bir öncekine geçer.
    const pay = Math.max(-1, Math.min(1, s.gecikmeArtisi));
    const kayan = gruplar.map(g => g.tutar * Math.abs(pay));
    gruplar.forEach((g, i) => {
        const [onceki, sonraki] = pay > 0 ? [kayan[i - 1], i < 4 ? kayan[i] : 0] : [kayan[i + 1], i > 0 ? kayan[i] : 0];
        if (pay) g.tutar += (onceki ?? 0) - sonraki;
    });
    const toplam = gruplar.reduce((t, g) => t + g.tutar, 0);
    const takipteki = gruplar.slice(2).reduce((t, g) => t + g.tutar, 0);
    const eksik = v.sozlesmeler.length - bilinen.length;
    return {
        deger: yuzde(takipteki, toplam), not: notlar(eksik > 0 && `${eksik} sözleşmede gecikme bilgisi olmadığı için gecikme yok sayıldı.`),
        kalemler: [
            tl('90 günü aşan alacak', takipteki), tl('Yürürlükteki sözleşmelerin toplamı', toplam),
            tl('Genel karşılık (1. ve 2. grup)', gruplar.slice(0, 2).reduce((t, g) => t + g.tutar * g.karsilik, 0)),
            tl('Özel karşılık (3., 4. ve 5. grup)', gruplar.slice(2).reduce((t, g) => t + g.tutar * g.karsilik, 0)),
        ],
        dagilimlar: [{ baslik: 'Gecikme grubu', satirlar: gruplar.map(g => ({ ad: g.ad, adet: g.adet, tutar: g.tutar, oran: yuzde(g.tutar, toplam) })) }],
    };
}

const FAALIYET_YONETMELIGI = 'Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik';
const KURUM_ICI = 'Kurum içi izleme limiti';

export const GOSTERGELER: Gosterge[] = [
    {
        kod: 'LCR', ad: 'Likidite Yeterlilik Oranı', birim: 'YUZDE', alan: 'Likidite',
        hesaplama: 'Nakit ve likit varlıkların, 30 günlük teslimat yükümlülüğü ile kısa vadeli yükümlülüklerin toplamına oranı. Son günlük pozisyon esas alınır.',
        dayanak: '28.11.2025 tarihli ve 33091 sayılı Resmî Gazete, likidite yeterlilik oranı tebliği, madde 4',
        veri: 'Günlük likidite pozisyonu',
        onlem: 'Oran %120’nin altına inerse BDDK bildirimi hazırlanır. Teslimat takvimi nakit akışına göre yeniden düzenlenir.',
        // İkinci erken uyarı eşiği: altı hafta üst üste altında kalınırsa gerekçe bildirimi gerekir.
        limitler: [...alt(120, 100), { karsilastirma: 'LT', esik_deger: 200, seviye: 'YELLOW' }],
        hesapla(v, s) {
            if (!v.pozisyon) return veriYok(POZISYON_YOK);
            const p = v.pozisyon;
            const portfoy = bekleyenTeslimat(v, 30);
            const giris = oranla(oranla(p.nakit + p.likitVarlik, -s.likiditeDususu), -s.iptalArtisi);
            const teslimat = oranla(p.teslimatYukumlulugu || portfoy.tutar, s.teslimatArtisi);
            const deger = lyoOrani({ nakit: giris, likitVarlik: 0, kisaVadeliYukumluluk: p.kisaVadeliYukumluluk, teslimatYukumlulugu: teslimat });
            if (deger === null) return veriYok('Son likidite pozisyonunda yükümlülük girilmemiş.');
            return {
                deger, not: notlar(v.bugun.getTime() - p.tarih.getTime() > 7 * GUN && `Son pozisyon ${tarihYaz(p.tarih)} tarihli.`, !p.teslimatYukumlulugu && 'Teslimat yükümlülüğü sözleşmelerden hesaplandı.'),
                kalemler: [tl('Nakit ve likit varlıklar', giris), tl('30 günlük teslimat yükümlülüğü', teslimat), tl('Kısa vadeli yükümlülükler', p.kisaVadeliYukumluluk)],
            };
        },
    },
    {
        kod: 'TESLIMAT_YUKUMLULUGU', ad: '30 Günlük Teslimat Yükümlülüğü', birim: 'TUTAR', alan: 'Teslimat',
        hesaplama: 'Planlanan teslim tarihi geçmiş ya da önümüzdeki 30 gün içinde olan, henüz teslim edilmemiş sözleşmelerin toplam tutarı.',
        dayanak: KURUM_ICI, veri: 'Sözleşme tutarı, planlanan ve gerçekleşen teslim tarihi',
        onlem: 'Teslimat tutarı kadar nakit ve likit varlık önceden ayrılır.',
        limitler: ust(5_000_000, 7_500_000),
        hesapla(v, s) {
            if (!v.sozlesmeler.length) return veriYok(PORTFOY_YOK);
            const b = bekleyenTeslimat(v, 30);
            return { deger: oranla(b.tutar, s.teslimatArtisi), not: b.not, kalemler: [adet('Teslimatı bekleyen sözleşme', b.sayi)] };
        },
    },
    {
        kod: 'TESLIMAT_BASKI', ad: '12 Aylık Teslimat Baskısı', birim: 'YUZDE', alan: 'Teslimat',
        hesaplama: 'Günü geçmiş ve önümüzdeki 12 ay içindeki teslimat tutarının, eldeki nakit ve likit varlıklar ile 12 aylık taksit tahsilatının toplamına oranı. Takipteki sözleşmelerin taksitleri tahsilata katılmaz.',
        dayanak: `${FAALIYET_YONETMELIGI}, madde 20`, veri: 'Sözleşme tutarı, taksit tutarı, planlanan teslim tarihi, günlük likidite pozisyonu',
        onlem: 'Yeni grupların açılışı ve teslimat ayları, nakit girişine göre dönemlere yayılır.',
        limitler: ust(60, 80),
        hesapla(v, s) {
            if (!v.sozlesmeler.length) return veriYok(PORTFOY_YOK);
            if (!v.pozisyon) return veriYok(POZISYON_YOK);
            const b = bekleyenTeslimat(v, 365);
            const teslimat = oranla(b.tutar, s.teslimatArtisi);
            const nakit = oranla(v.pozisyon.nakit + v.pozisyon.likitVarlik, -s.likiditeDususu);
            const taksit = oranla(v.sozlesmeler.filter(x => (x.gecikme ?? 0) <= 90).reduce((t, x) => t + x.taksit * kalanAy(x, v.bugun, 12), 0), -s.iptalArtisi);
            if (nakit + taksit <= 0) return veriYok('Nakit ve taksit tahsilatı bilgisi yok.');
            return {
                deger: yuzde(teslimat, nakit + taksit), not: b.not,
                kalemler: [tl('12 aylık teslimat tutarı', teslimat), adet('Teslimatı bekleyen sözleşme', b.sayi), tl('Nakit ve likit varlıklar', nakit), tl('12 aylık taksit tahsilatı', taksit)],
            };
        },
    },
    {
        kod: 'NPL', ad: 'Takipteki Alacak Oranı', birim: 'YUZDE', alan: 'Alacak Kalitesi',
        hesaplama: 'Gecikmesi 90 günü aşan sözleşmelerin tutarının, yürürlükteki sözleşmelerin toplam tutarına oranı.',
        dayanak: 'Finansal Kiralama, Faktoring, Finansman ve Tasarruf Finansman Şirketlerinin Muhasebe Uygulamaları ile Finansal Tabloları Hakkında Yönetmelik',
        veri: 'Sözleşme tutarı ve gecikme günü',
        onlem: 'Gecikmesi 30 günü aşan müşteriler idari takibe alınır, ödeme planı gözden geçirilir ve teminatlar yeniden değerlenir.',
        limitler: ust(3, 5), hesapla: takip,
    },
    {
        kod: 'IPTAL_ORANI', ad: 'Aylık İptal Oranı', birim: 'YUZDE', alan: 'Sözleşme',
        hesaplama: 'Son 30 günde cayma ya da fesihle sona eren sözleşme sayısının, aynı dönemde yürürlükte olan sözleşme sayısına oranı.',
        dayanak: '6361 sayılı Kanun, madde 39/A', veri: 'Sözleşme durumu ve iptal tarihi',
        onlem: 'Cayma ve fesih nedenleri incelenir. Satış öncesi bilgilendirme gözden geçirilir.',
        limitler: ust(8, 10),
        hesapla(v, s) {
            const n = v.iptal.son30Gun;
            const payda = v.sozlesmeler.length + n;
            const eksik = v.iptal.tarihsiz ? `${v.iptal.tarihsiz} iptal kaydı, tarihi girilmediği için hesaba katılmadı.` : undefined;
            if (!payda) return veriYok(notlar(PORTFOY_YOK, eksik)!);
            return { deger: Math.min(100, oranla(yuzde(n, payda), s.iptalArtisi)), not: eksik, kalemler: [adet('Son 30 günde sona eren sözleşme', n), adet('Dönemde yürürlükte olan sözleşme', payda)] };
        },
    },
    {
        kod: 'OZKAYNAK_YETERLILIK', ad: 'Öz Kaynak Yeterlilik Oranı', birim: 'YUZDE', alan: 'Sermaye',
        hesaplama: 'Son bilançodaki öz kaynağın, iptal edilenler dışındaki sözleşmelerin toplam tutarına oranı.',
        dayanak: `${FAALIYET_YONETMELIGI}, asgari %3 sınırı`, veri: 'Bilanço ve sözleşme tutarları',
        onlem: 'Yeni sözleşme artışı öz kaynak artışına göre sınırlandırılır. Sınırın altında sermaye artırımı planlanır.',
        limitler: alt(4, 3),
        hesapla(v) {
            if (!v.bilanco) return veriYok(BILANCO_YOK);
            const toplam = topla(v.sozlesmeler) + v.tamamlanan.tutar;
            if (!toplam) return veriYok(PORTFOY_YOK);
            return { deger: (v.bilanco.ozKaynak / toplam) * 100, kalemler: [tl('Öz kaynak', v.bilanco.ozKaynak), tl('Toplam sözleşme tutarı', toplam)], not: `Bilanço dönemi ${tarihYaz(v.bilanco.donemTarihi)}.` };
        },
    },
    {
        kod: 'FINANSMAN_LIMITI', ad: 'Toplam Finansman Oranı', birim: 'YUZDE', alan: 'Sermaye',
        hesaplama: 'Teslim edilen sözleşmelerin toplam tutarının, tasarruf fon havuzu ile öz kaynağın toplamına oranı.',
        dayanak: `${FAALIYET_YONETMELIGI}, madde 22, azami %200 sınırı`, veri: 'Bilanço, tasarruf fon havuzu ve teslim edilen sözleşmeler',
        onlem: 'Teslimat hızı tasarruf girişine göre dengelenir.',
        limitler: ust(180, 200),
        hesapla(v) {
            if (!v.bilanco) return veriYok(BILANCO_YOK);
            if (v.bilanco.fonHavuzu === null) return veriYok('Bilançoda tasarruf fon havuzu girilmemiş.');
            const saglanan = topla(v.sozlesmeler.filter(s => s.teslimEdildi)) + v.tamamlanan.teslimEdilenTutar;
            const taban = v.bilanco.fonHavuzu + v.bilanco.ozKaynak;
            if (taban <= 0) return veriYok('Fon havuzu ile öz kaynağın toplamı sıfırın altında olduğu için oran hesaplanamaz.');
            return { deger: (saglanan / taban) * 100, kalemler: [tl('Sağlanan finansman', saglanan), tl('Tasarruf fon havuzu', v.bilanco.fonHavuzu), tl('Öz kaynak', v.bilanco.ozKaynak)], not: `Bilanço dönemi ${tarihYaz(v.bilanco.donemTarihi)}.` };
        },
    },
    {
        kod: 'MALI_YUKUMLULUK_OZKAYNAK', ad: 'Mali Yükümlülüklerin Öz Kaynağa Oranı', birim: 'YUZDE', alan: 'Sermaye',
        hesaplama: 'Bankalardan ve dış kaynaklardan sağlanan finansmanın öz kaynağa oranı.',
        dayanak: `${FAALIYET_YONETMELIGI}, madde 6, azami %30 sınırı`, veri: 'Bilanço',
        onlem: 'Dış kaynak kullanımı durdurulur. İhtiyaç likit varlıklardan karşılanır.',
        limitler: ust(25, 30),
        hesapla(v) {
            if (!v.bilanco) return veriYok(BILANCO_YOK);
            if (v.bilanco.disMaliYukumluluk === null) return veriYok('Bilançoda banka ve dış mali yükümlülükler girilmemiş.');
            if (v.bilanco.ozKaynak <= 0) return veriYok('Öz kaynak sıfırın altında olduğu için oran hesaplanamaz.');
            return { deger: (v.bilanco.disMaliYukumluluk / v.bilanco.ozKaynak) * 100, kalemler: [tl('Banka ve dış mali yükümlülükler', v.bilanco.disMaliYukumluluk), tl('Öz kaynak', v.bilanco.ozKaynak)], not: `Bilanço dönemi ${tarihYaz(v.bilanco.donemTarihi)}.` };
        },
    },
    {
        kod: 'KONSANTRASYON_BOLGE', ad: 'Bölge Yoğunlaşması', birim: 'YUZDE', alan: 'Yoğunlaşma',
        hesaplama: 'Payı en yüksek bölgedeki sözleşmelerin, yürürlükteki sözleşmelerin toplam tutarına oranı.',
        dayanak: KURUM_ICI, veri: 'Müşteri bölgesi ve sözleşme tutarı', onlem: 'Şube hedefleri, bölgelerin payını dengeleyecek biçimde gözden geçirilir.',
        limitler: ust(25, 30),
        hesapla: v => yogunlasma(v.sozlesmeler, s => s.bolge, 'Bölge', undefined, n => `${n} sözleşmenin müşteri bölgesi girilmemiş.`),
    },
    {
        kod: 'KONSANTRASYON_VADE', ad: 'Vade Yoğunlaşması', birim: 'YUZDE', alan: 'Yoğunlaşma',
        hesaplama: 'Payı en yüksek vade dilimindeki sözleşmelerin, yürürlükteki sözleşmelerin toplam tutarına oranı.',
        dayanak: KURUM_ICI, veri: 'Sözleşme vadesi ve tutarı', onlem: 'Kısa, orta ve uzun vadeli sözleşmelerin dağılımı dengelenir.',
        limitler: ust(35, 40),
        hesapla: v => yogunlasma(v.sozlesmeler, s => (s.vade <= 12 ? '12 aya kadar' : s.vade <= 24 ? '13–24 ay' : s.vade <= 36 ? '25–36 ay' : '36 aydan uzun'), 'Vade dilimi'),
    },
    {
        kod: 'KONSANTRASYON_TUZEL', ad: 'Tüzel Kişi Payı', birim: 'YUZDE', alan: 'Yoğunlaşma',
        hesaplama: 'Tüzel kişilerle yapılan sözleşmelerin, yürürlükteki sözleşmelerin toplam tutarına oranı.',
        dayanak: `${FAALIYET_YONETMELIGI}, madde 15, azami %5 sınırı`, veri: 'Müşteri türü ve sözleşme tutarı', onlem: 'Sınıra yaklaşıldığında tüzel kişilerle yeni sözleşme yapılmaz.',
        limitler: ust(4, 5),
        hesapla(v) {
            if (!v.sozlesmeler.length) return veriYok(PORTFOY_YOK);
            const tuzel = v.sozlesmeler.filter(s => s.tuzel);
            const toplam = topla(v.sozlesmeler);
            return { deger: yuzde(topla(tuzel), toplam), kalemler: [adet('Tüzel kişi sözleşmesi', tuzel.length), tl('Tüzel kişi sözleşmelerinin tutarı', topla(tuzel)), tl('Yürürlükteki sözleşmelerin toplamı', toplam)] };
        },
    },
    {
        kod: 'KONSANTRASYON_TEKIL_MUSTERI', ad: 'Tek Müşteri Yoğunlaşması', birim: 'YUZDE', alan: 'Yoğunlaşma',
        hesaplama: 'Sözleşme tutarı en yüksek müşterinin, yürürlükteki sözleşmelerin toplam tutarı içindeki payı.',
        dayanak: `${FAALIYET_YONETMELIGI}, müşteri sınırları`, veri: 'Müşteri ve sözleşme tutarı', onlem: 'Payı yüksek müşteriyle yeni sözleşme yapılması üst onaya bağlanır.',
        limitler: ust(10, 15),
        // Müşteri adı gösterilmez; kim olduğu, kişisel veri yetkisi olanlarca sözleşme listesinden görülür.
        hesapla: v => yogunlasma(v.sozlesmeler, s => s.musteriId, 'Müşteri', (_, i) => `${i + 1}. müşteri`),
    },
    {
        kod: 'KONSANTRASYON_RISK_GRUBU', ad: 'Risk Grubu Yoğunlaşması', birim: 'YUZDE', alan: 'Yoğunlaşma',
        hesaplama: 'Sözleşme tutarı en yüksek risk grubunun, yürürlükteki sözleşmelerin toplam tutarı içindeki payı. Grup, müşterinin risk grubu kodundan belirlenir.',
        dayanak: `${FAALIYET_YONETMELIGI}, risk grubu sınırları`, veri: 'Risk grubu kodu ve sözleşme tutarı', onlem: 'Yeni sözleşmede risk grubu sorgulanır. Grubun toplam tutarı sınırlandırılır.',
        limitler: ust(20, 25),
        hesapla(v) {
            if (!v.sozlesmeler.length) return veriYok(PORTFOY_YOK);
            const kodsuz = new Set(v.sozlesmeler.filter(s => !s.riskGrubuKodu).map(s => s.musteriId)).size;
            if (v.sozlesmeler.every(s => !s.riskGrubuKodu)) return veriYok('Müşterilerin risk grubu kodu girilmemiş.');
            const sonuc = yogunlasma(v.sozlesmeler, riskGrubuAnahtari, 'Risk grubu', a => (a.startsWith('G:') ? a.slice(2) : 'Grubu bilinmeyen müşteri'));
            return { ...sonuc, not: kodsuz ? `${kodsuz} müşterinin risk grubu kodu yok, her biri tek başına değerlendirildi.` : undefined };
        },
    },
    {
        kod: 'VADE_SINIRI_MEVZUAT_UYUM', ad: 'Azami Vadeyi Aşan Sözleşmeler', birim: 'ADET', alan: 'Sözleşme',
        hesaplama: `Finansman dönemi vadesi konut ve çatılı iş yerinde ${KONUT_AZAMI_VADE} ayı, taşıtta ${TASIT_AZAMI_VADE} ayı aşan yürürlükteki sözleşme sayısı.`,
        dayanak: `${FAALIYET_YONETMELIGI}, azami vade sınırları`, veri: 'Finansman konusu ve finansman vadesi', onlem: 'Aşan sözleşmeler tek tek incelenir. Yeni sözleşmede vade sınırı sistemde denetlenir.',
        limitler: [{ karsilastirma: 'GT', esik_deger: 0, seviye: 'RED' }],
        hesapla(v) {
            if (!v.sozlesmeler.length) return veriYok(PORTFOY_YOK);
            const asan = { konut: 0, tasit: 0 };
            let eksik = 0;
            for (const s of v.sozlesmeler) {
                const durum = vadeSiniri(s);
                if (durum === 'ASIYOR') asan[s.finansmanKonusu === 'TASIT' ? 'tasit' : 'konut']++;
                else if (durum !== 'UYGUN') eksik++;
            }
            const not = eksik ? `${eksik} sözleşme, finansman konusu ya da vadesi girilmediği için değerlendirilemedi.` : undefined;
            if (eksik === v.sozlesmeler.length) return veriYok(not!);
            return { deger: asan.konut + asan.tasit, not, kalemler: [adet(`Konut ve iş yerinde ${KONUT_AZAMI_VADE} ayı aşan`, asan.konut), adet(`Taşıtta ${TASIT_AZAMI_VADE} ayı aşan`, asan.tasit)] };
        },
    },
    {
        kod: 'CEKILISLI_GRUP_DOLULUK_ORANI', ad: 'En Düşük Çekiliş Grubu Doluluğu', birim: 'YUZDE', alan: 'Sözleşme',
        hesaplama: 'Çekilişli gruplardaki yürürlükteki sözleşme sayısının grubun tasarruf ay sayısına oranı. Gösterge, doluluğu en düşük grubun oranıdır.',
        dayanak: `${FAALIYET_YONETMELIGI}, madde 21, asgari %${ASGARI_GRUP_DOLULUGU} sınırı`, veri: 'Plan türü, grup numarası ve grubun tasarruf ay sayısı',
        onlem: 'Doluluğu düşük gruplara üye alımı öne çekilir ya da gruplar birleştirilir.',
        limitler: alt(50, 40),
        hesapla(v) {
            if (!v.sozlesmeler.length) return veriYok(PORTFOY_YOK);
            const cekilisli = v.sozlesmeler.filter(s => s.planTuru === 'CEKILISLI');
            if (!cekilisli.length) return veriYok(v.sozlesmeler.some(s => !s.planTuru) ? 'Sözleşmelerin plan türü girilmemiş.' : 'Yürürlükte çekilişli grup yok.');
            const gruplar = new Map<string, { uye: number; ay: number | null }>();
            let eksik = 0;
            for (const s of cekilisli) {
                if (!s.grupNo) { eksik++; continue; }
                const g = gruplar.get(s.grupNo) ?? { uye: 0, ay: null };
                g.uye++; g.ay ??= s.grupTasarrufAySayisi || null;
                gruplar.set(s.grupNo, g);
            }
            const olculen = [...gruplar].flatMap(([no, g]) => (g.ay ? [{ ad: no, adet: g.uye, oran: Math.min(100, (g.uye / g.ay) * 100) }] : [])).sort((a, b) => a.oran - b.oran);
            const ayliksiz = gruplar.size - olculen.length;
            const not = notlar(eksik > 0 && `${eksik} çekilişli sözleşmenin grup numarası girilmemiş.`, ayliksiz > 0 && `${ayliksiz} grubun tasarruf ay sayısı girilmemiş.`);
            if (!olculen.length) return veriYok(not!);
            return {
                deger: olculen[0].oran, not, kalemler: [adet('Çekilişli grup', gruplar.size), adet(`Doluluğu %${ASGARI_GRUP_DOLULUGU} altında olan grup`, olculen.filter(g => g.oran < ASGARI_GRUP_DOLULUGU).length)],
                dagilimlar: [{ baslik: 'Çekiliş grubu', satirlar: olculen.slice(0, 10) }],
            };
        },
    },
];

export const GOSTERGE = new Map(GOSTERGELER.map(g => [g.kod, g]));
