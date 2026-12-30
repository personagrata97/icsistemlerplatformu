import type { AyarModulu } from '../common/ayar-sahibi';

/** Metne satır satır yerleşen kayıt listesi; şablonda kendi satırında `{Kayıtlar}` olarak durur. */
export interface Tablo { basliklar: string[]; satirlar: string[][] }
export type Deger = string | number | null | undefined | Tablo;
export type Alanlar = Record<string, Deger>;

export interface MetinTanimi {
    ad: string; modul: AyarModulu;
    /** Ne zaman, kime gittiği */
    aciklama: string;
    /** Metinde kullanılabilen alanlar ve önizlemede yazan örnekleri */
    alanlar: Record<string, string | Tablo>;
    konu: string; metin: string;
    /** E-postadaki düğme */
    dugme?: string;
    /** YAZI, penceresi açılınca hazır gelen yazı metnidir; kendiliğinden gönderilmez. */
    tur?: 'YAZI';
    /** İşin yürümesi için gereken e-posta kapatılamaz. */
    kapanmaz?: true;
}

const ornekTablo: Tablo = { basliklar: ['No', 'Konu', 'Termin', 'Durum'], satirlar: [['OPR-2026-004', 'Yetki devri yazılı yapılmamış', '15.03.2026', '7 gün geçti'], ['OPR-2026-009', 'Sözleşme eki eksik', '20.03.2026', '2 gün geçti']] };
const ornekBelge: Tablo = { basliklar: ['Belge', 'Açıklama'], satirlar: [['İmza sirküleri', '2026 yılında yürürlükte olan bütün sirküler'], ['Kasa sayım tutanakları', 'Ocak ve şubat ayları']] };
const bulgu = { 'Bulgu No': 'OPR-2026-004', 'Bulgu Başlığı': 'Yetki devri yazılı yapılmamış', 'Risk Seviyesi': 'Yüksek', Birim: 'Operasyon Müdürlüğü', Denetim: 'Operasyon Müdürlüğü Denetimi' };
const toplanti = { Toplantı: 'Açılış Toplantısı', Denetim: 'Operasyon Müdürlüğü Denetimi', Birim: 'Operasyon Müdürlüğü', Tarih: '12.03.2026 14:30', Yer: 'Toplantı Salonu 2', Gündem: 'Denetimin kapsamı ve takvimi', Düzenleyen: 'Mert Yıldız' };
const yazi = {
    'Denetim No': 'BİR-2026-07', 'Denetim Adı': 'Operasyon Müdürlüğü Denetimi', 'Denetim Türü': 'Birim Denetimi', 'Denetim Dönemi': '01.01.2026 - 31.12.2026', Birim: 'Operasyon Müdürlüğü',
    'Birime Hitap': 'Operasyon Müdürlüğüne', Biriminiz: 'Müdürlüğünüz', 'Başlangıç Tarihi': '12.03.2026', 'Bitiş Tarihi': '30.04.2026', Müfettişler: 'Mert Yıldız (Müfettiş)', 'Müfettişlere Hitap': 'Sayın Mert Yıldız',
    Amaç: 'Operasyon işlemlerinin iç düzenlemelere uygunluğunu ve kontrollerin etkinliğini değerlendirmek.', Kapsam: '• Sözleşme işlemleri\n• Tahsisat işlemleri', 'Rapor Adı': 'Birim Denetim Raporu', 'Teftiş Birimi': 'Teftiş Kurulu Müdürlüğü',
};
const yaziBilgileri = 'Denetim Adı: {Denetim Adı}\nDenetim Türü: {Denetim Türü}\nDenetim Dönemi: {Denetim Dönemi}\nDenetlenen Birim: {Birim}\nBaşlangıç Tarihi: {Başlangıç Tarihi}\nPlanlanan Bitiş Tarihi: {Bitiş Tarihi}\nGörevli Müfettişler: {Müfettişler}\n\nAMAÇ\n{Amaç}\n\nKAPSAM\n{Kapsam}';

const tanimla = <K extends string>(t: Record<K, MetinTanimi>) => t;
export const METINLER = tanimla({
    BULGU_TEBLIG: {
        ad: 'Bulgu Tebliği', modul: 'audit', aciklama: 'Bulgu tebliğ edilince birimin adresine ve sorumlusuna gider.', alanlar: { ...bulgu, 'Yanıt Son Tarihi': '23.03.2026' }, dugme: 'Bulguyu Aç', kapanmaz: true,
        konu: 'Biriminize bulgu tebliğ edildi: {Bulgu Başlığı}',
        metin: 'Aşağıdaki denetim bulgusu biriminize tebliğ edildi. Yanıtınızı ve aksiyon planınızı {Yanıt Son Tarihi} tarihine kadar sisteme girmenizi rica ederiz.\n\nBulgu No: {Bulgu No}\nBulgu: {Bulgu Başlığı}\nRisk Seviyesi: {Risk Seviyesi}\nDenetim: {Denetim}\nBirim: {Birim}',
    },
    BULGU_HATIRLATMA: {
        ad: 'Bulgu Hatırlatması', modul: 'audit', aciklama: 'Bulgunun yanıt ya da termin tarihi yaklaşınca ve geçince birime gider. Aynı günün bulguları tek e-postada toplanır.', alanlar: { Birim: 'Operasyon Müdürlüğü', Kayıtlar: ornekTablo }, dugme: 'Bulguları Aç',
        konu: 'Denetim bulguları hatırlatması: {Birim}',
        metin: 'Biriminizin yanıt ya da termin tarihi yaklaşan veya geçen bulguları aşağıdadır. Bulguları yanıtlamanızı ve tamamladığınız aksiyonların belgelerini sisteme eklemenizi rica ederiz.\n\n{Kayıtlar}',
    },
    BULGU_GECIKME: {
        ad: 'Geciken Bulguların Üst Kademeye Bildirilmesi', modul: 'audit', aciklama: 'Denetim Kuralları ekranındaki gün dolunca orada seçilen birime gider.', alanlar: { Birim: 'Operasyon Müdürlüğü', Kayıtlar: ornekTablo },
        konu: 'Geciken denetim bulguları: {Birim}',
        metin: '{Birim} için yanıt ya da termin tarihi geçen ve henüz sonuçlanmayan bulgular aşağıdadır.\n\n{Kayıtlar}\n\nBilginize sunarız.',
    },
    BELGE_TALEBI: {
        ad: 'Belge Talebi', modul: 'audit', aciklama: 'Müfettiş birimden belge isteyince birimin adresine ve sorumlusuna gider. Gizli denetimde yalnızca belgenin istendiği kişiye gider ve denetimin adı yazmaz.', dugme: 'Belge Taleplerini Aç',
        alanlar: { Birim: 'Operasyon Müdürlüğü', Denetim: 'Operasyon Müdürlüğü Denetimi', 'Son Gün': '20.03.2026', İsteyen: 'Mert Yıldız', Kayıtlar: ornekBelge },
        konu: 'Biriminizden belge isteniyor: {Birim}',
        metin: 'Aşağıdaki belgeleri {Son Gün} tarihine kadar sisteme yüklemenizi rica ederiz. Veremeyeceğiniz bir belge varsa nedenini yine sistemden yazabilirsiniz.\n\n{Kayıtlar}\n\nDenetim: {Denetim}\nİsteyen: {İsteyen}',
    },
    BELGE_HATIRLATMA: {
        ad: 'Belge Talebi Hatırlatması', modul: 'audit', aciklama: 'İstenen belgenin son günü yaklaşınca ve geçince birime gider. Aynı günün belgeleri tek e-postada toplanır.', alanlar: { Birim: 'Operasyon Müdürlüğü', Kayıtlar: { basliklar: ['Belge', 'Son Gün', 'Durum'], satirlar: [['İmza sirküleri', '20.03.2026', '1 gün geçti']] } }, dugme: 'Belge Taleplerini Aç',
        konu: 'Belge talebi hatırlatması: {Birim}',
        metin: 'Biriminizden istenen ve henüz gelmeyen belgeler aşağıdadır. Belgeleri sisteme yüklemenizi rica ederiz.\n\n{Kayıtlar}',
    },
    TOPLANTI_DAVETI: {
        ad: 'Toplantı Daveti', modul: 'audit', aciklama: 'Açılış, ara ve kapanış toplantılarında katılımcılara takvim davetiyle gider. Tarih ya da yer değişince yeniden gönderilir.', alanlar: toplanti, kapanmaz: true,
        konu: '{Toplantı}: {Denetim}',
        metin: '{Denetim} kapsamında yapılacak toplantıya katılımınızı rica ederiz.\n\nToplantı: {Toplantı}\nTarih: {Tarih}\nYer: {Yer}\nGündem: {Gündem}\nDüzenleyen: {Düzenleyen}',
    },
    TOPLANTI_IPTALI: {
        ad: 'Toplantı İptali', modul: 'audit', aciklama: 'Daveti gönderilmiş toplantı iptal edilince katılımcılara gider ve takvimlerinden kaldırır.', alanlar: toplanti, kapanmaz: true,
        konu: 'İptal edildi: {Toplantı}, {Denetim}', metin: '{Denetim} kapsamında {Tarih} için planlanan toplantı iptal edildi.\n\nToplantı: {Toplantı}\nYer: {Yer}\nDüzenleyen: {Düzenleyen}',
    },
    YAZI_GOREVLENDIRME: {
        ad: 'Denetim Görevlendirme Yazısı', modul: 'audit', aciklama: 'Denetimde görevlendirilen müfettişlere yazılır.', alanlar: yazi, tur: 'YAZI', dugme: 'Denetimi Aç',
        konu: 'Denetim Görevlendirme Yazısı: {Denetim Adı}',
        metin: `{Müfettişlere Hitap},\n\nAşağıda bilgileri yer alan denetimi yapmak üzere görevlendirildiniz.\n\nDenetim No: {Denetim No}\n${yaziBilgileri}\n\nDenetimi yürürlükteki denetim prosedürlerine uygun olarak yapmanızı ve sonuçlarını {Rapor Adı} ile sunmanızı rica ederiz.\n\n{Teftiş Birimi}`,
    },
    YAZI_BASLANGIC: {
        ad: 'Denetim Başlangıç Yazısı', modul: 'audit', aciklama: 'Denetlenen birime denetimin başladığını, kapsamını ve ekibini bildirir.', alanlar: yazi, tur: 'YAZI', dugme: 'Denetimi Aç',
        konu: 'Denetim Başlangıç Yazısı: {Denetim Adı}',
        metin: `{Birime Hitap}\n\n{Biriminiz}, {Teftiş Birimi} tarafından denetlenecektir. Denetimin bilgileri aşağıdadır.\n\n${yaziBilgileri}\n\nDenetim süresince müfettişlerimizin isteyeceği bilgi ve belgelerin zamanında iletilmesini, gerekli sistem erişimlerinin sağlanmasını rica ederiz. Bulgular, rapor kesinleşmeden önce görüşünüz alınmak üzere size iletilecektir.\n\n{Teftiş Birimi}`,
    },
    YAZI_TASLAK_RAPOR: {
        ad: 'Taslak Rapor Yazısı', modul: 'audit', aciklama: 'Taslak denetim raporuyla birlikte denetlenen birime yazılır.', alanlar: yazi, tur: 'YAZI', dugme: 'Denetimi Aç',
        konu: 'Taslak Rapor: {Denetim Adı}',
        metin: '{Birime Hitap}\n\n"{Denetim Adı}" sonucunda hazırlanan taslak raporu görüşünüze sunarız.\n\nBulgularla ilgili görüşünüzü ve aksiyon planlarınızı sisteme girmenizi rica ederiz.\n\n{Teftiş Birimi}',
    },
    YAZI_KESIN_RAPOR: {
        ad: 'Kesin Rapor Yazısı', modul: 'audit', aciklama: 'Kesinleşen denetim raporuyla birlikte denetlenen birime yazılır.', alanlar: yazi, tur: 'YAZI', dugme: 'Denetimi Aç',
        konu: 'Kesin Rapor: {Denetim Adı}',
        metin: '{Birime Hitap}\n\n"{Denetim Adı}" raporu kesinleşti, bilginize sunarız.\n\nRaporda yer alan aksiyonların termin tarihlerine kadar tamamlanmasını rica ederiz.\n\n{Teftiş Birimi}',
    },
    YAZI_DIGER: {
        ad: 'Diğer Yazı', modul: 'audit', aciklama: 'Diğer yazı türlerine uymayan yazılar için boş taslaktır, denetlenen birime yazılır.', alanlar: yazi, tur: 'YAZI', dugme: 'Denetimi Aç',
        konu: '{Denetim Adı}', metin: '{Birime Hitap}\n\n\n\nBilginize sunarız.\n{Teftiş Birimi}',
    },
    EKSIKLIK_BIRIME: {
        ad: 'Kontrol Eksikliği Bildirimi', modul: 'control', aciklama: 'Kontrol eksikliği birime gönderilince ve yanıtı iade edilince birimin adresine ve sorumlusuna gider.', alanlar: { Konu: 'Yanıtınız bekleniyor: kontrol eksikliği', Açıklama: 'EKS-2026-003 Mutabakat onayı eksik', Birim: 'Operasyon Müdürlüğü' }, dugme: 'Kaydı Aç', kapanmaz: true,
        konu: '{Konu}', metin: 'Aşağıdaki kontrol eksikliği için biriminizin yanıtı ya da aksiyonu bekleniyor.\n\nBirim: {Birim}\nAçıklama: {Açıklama}',
    },
    DEGERLENDIRME_BIRIME: {
        ad: 'Öz Değerlendirme İsteği', modul: 'control', aciklama: 'Öz değerlendirme birime gönderilince ve iade edilince birimin adresine ve sorumlusuna gider.', alanlar: { Konu: 'Öz değerlendirme bekleniyor', Açıklama: '2026 1. çeyrek, son tarih 30.04.2026', Birim: 'Operasyon Müdürlüğü' }, dugme: 'Değerlendirmeyi Aç', kapanmaz: true,
        konu: '{Konu}: {Birim}', metin: 'Biriminizin kontrolleri için öz değerlendirme yapmanızı rica ederiz.\n\nBirim: {Birim}\nAçıklama: {Açıklama}',
    },
    KONTROL_HATIRLATMA: {
        ad: 'İç Kontrol Süre Hatırlatması', modul: 'control', aciklama: 'Yanıt, aksiyon ya da öz değerlendirme süresi yaklaşınca ve geçince birime gider.', alanlar: { Konu: 'Aksiyon süresi geçti', Açıklama: 'EKS-2026-003: Mutabakat listesi hazırlanacak. 1 gün geçti.', Birim: 'Operasyon Müdürlüğü' }, dugme: 'Kaydı Aç',
        konu: '{Konu}: {Birim}', metin: 'Aşağıdaki kayıt için biriminizden işlem bekleniyor.\n\nBirim: {Birim}\nAçıklama: {Açıklama}',
    },
    UYARI_BIRIME: {
        ad: 'Risk Uyarısı Bildirimi', modul: 'risk', aciklama: 'Limit aşımı ya da erken uyarı için birimden açıklama istenince birimin adresine ve sorumlusuna gider.', alanlar: { Konu: 'Risk uyarısı için açıklamanız bekleniyor', Açıklama: 'Likidite yeterlilik oranı %104 oldu, alt sınır %110.', Birim: 'Hazine Müdürlüğü' }, dugme: 'Uyarıyı Aç', kapanmaz: true,
        konu: '{Konu}', metin: 'Aşağıdaki risk uyarısı için biriminizin açıklaması bekleniyor.\n\nBirim: {Birim}\nAçıklama: {Açıklama}',
    },
    ETIK_ALINDI: {
        ad: 'Etik Bildirim Alındı Yazısı', modul: 'ethics', aciklama: 'Adresini yazan ya da e-postayla bildirimde bulunan kişiye gider. İçinde bildirimin konusu yazmaz.', alanlar: { 'Takip Kodu': 'K7P2-9XQM-4TRA' }, dugme: 'Bildirimi İzle', kapanmaz: true,
        konu: 'Bildiriminiz alındı', metin: 'Bildiriminiz bize ulaştı. Yalnızca etik bildirimlere bakan yetkililer inceler.\n\nTakip Kodu: {Takip Kodu}\n\nBu kodla bildiriminizin durumunu görebilir ve bize yazabilirsiniz. Kodu kaybederseniz yenisini veremiyoruz, bir yere not edin.',
    },
    ETIK_YANIT: {
        ad: 'Etik Bildirim Sahibine Yanıt', modul: 'ethics', aciklama: 'İnceleyen kişi bildirim sahibine yazınca gider.', alanlar: { Yanıt: 'Olayın hangi tarihte yaşandığını yazabilir misiniz?' }, dugme: 'Yanıtla', kapanmaz: true,
        konu: 'Bildiriminiz hakkında', metin: '{Yanıt}\n\nTakip kodunuzla Etik Hat sayfasından ya da bu e-postayı yanıtlayarak bize yazabilirsiniz.',
    },
    BILDIRIM: {
        ad: 'Kişisel Bildirim', modul: 'settings', aciklama: 'Kişiden iş bekleyen ve okunmamış bildirimler için gider. İsteyen kişi Bilgilerim sayfasından kapatır.', alanlar: { 'Ad Soyad': 'Ayşe Demirel', Sayı: '2', Kayıtlar: { basliklar: ['Konu', 'Açıklama'], satirlar: [['Müdür onayı bekleyen bulgu', 'OPR-2026-004'], ['İzin talebi', 'Mert Yıldız, 12.03.2026 - 14.03.2026']] } }, dugme: 'Bildirimleri Aç',
        konu: 'İşlem bekleyen {Sayı} bildiriminiz var', metin: 'Merhaba {Ad Soyad},\n\nSizden işlem bekleyen bildirimler:\n\n{Kayıtlar}',
    },
});
export type MetinKodu = keyof typeof METINLER;
export const METIN_KODLARI = Object.keys(METINLER) as MetinKodu[];
export const metinTanimi = (kod: MetinKodu): MetinTanimi => METINLER[kod];

const ALAN = /\{([^{}]+)\}/g;
const tabloMu = (d: Deger): d is Tablo => !!d && typeof d === 'object';
const degerMetni = (d: Deger) => (d === null || d === undefined || tabloMu(d) ? '' : String(d).trim());

export const kullanilanAlanlar = (metin: string) => [...new Set([...metin.matchAll(ALAN)].map(e => e[1]))];
export const doldur = (metin: string, alanlar: Alanlar) => metin.replace(ALAN, (_, ad) => degerMetni(alanlar[ad]));

export type Blok = { tur: 'metin'; satirlar: string[] } | { tur: 'bilgi'; satirlar: [string, string][] } | ({ tur: 'tablo' } & Tablo);

const BILGI_SATIRI = /^([^:{}]{2,40}): (.*\{[^{}]+\}.*)$/;
/** Şablonu bölümlere ayırır. Değeri boş olan bilgi satırı yazılmaz; değerin içindeki metin biçimi değiştiremez. */
export function bloklar(metin: string, alanlar: Alanlar): Blok[] {
    const sonuc: Blok[] = [];
    for (const paragraf of metin.replace(/\r/g, '').split(/\n{2,}/)) {
        let onceki: Blok | null = null;
        for (const satir of paragraf.split('\n')) {
            const tablo = alanlar[satir.trim().replace(/^\{(.+)\}$/, '$1')], bilgi = BILGI_SATIRI.exec(satir.trim());
            if (tabloMu(tablo)) { sonuc.push({ tur: 'tablo', ...tablo }); onceki = null; continue; }
            if (bilgi) {
                const deger = doldur(bilgi[2], alanlar).trim();
                if (!deger) continue;
                if (onceki?.tur !== 'bilgi') sonuc.push(onceki = { tur: 'bilgi', satirlar: [] });
                onceki.satirlar.push([bilgi[1], deger]);
                continue;
            }
            const dolu = doldur(satir, alanlar);
            if (!dolu.trim() && satir.trim()) continue;
            if (onceki?.tur !== 'metin') sonuc.push(onceki = { tur: 'metin', satirlar: [] });
            onceki.satirlar.push(...dolu.split('\n'));
        }
    }
    return sonuc.filter(b => b.satirlar.length);
}

/** Hazırlanmış yazı: art arda gelen "Ad: değer" satırları bilgi tablosu olur. Metin şablon değildir, içindeki ayraçlar olduğu gibi kalır. */
export function yaziBloklari(metin: string): Blok[] {
    const sonuc: Blok[] = [];
    for (const paragraf of metin.replace(/\r/g, '').split(/\n{2,}/).filter(p => p.trim())) {
        const satirlar = paragraf.split('\n').filter(s => s.trim()), ciftler = satirlar.map(s => /^([^:•]{2,40}): (.+)$/.exec(s.trim()));
        if (satirlar.length > 1 && ciftler.every(Boolean)) sonuc.push({ tur: 'bilgi', satirlar: ciftler.map(c => [c![1], c![2]]) });
        else sonuc.push({ tur: 'metin', satirlar });
    }
    return sonuc;
}

/** Yazı metni: boş kalan bilgi satırları çıkarılır. */
export const duzMetin = (metin: string, alanlar: Alanlar) =>
    metin.split('\n').filter(s => !BILGI_SATIRI.test(s) || kullanilanAlanlar(s).some(a => degerMetni(alanlar[a]))).map(s => doldur(s, alanlar)).join('\n');

/** Ekrandan yazılan metin yalnızca tanımlı alanları kullanabilir. */
export function metniDenetle(kod: MetinKodu, konu: string, metin: string): string | null {
    const { alanlar } = metinTanimi(kod), bilinmeyen = kullanilanAlanlar(`${konu}\n${metin}`).find(a => !(a in alanlar));
    if (bilinmeyen) return `{${bilinmeyen}} bu metinde kullanılamaz. Alanları listeden ekleyin.`;
    if (kullanilanAlanlar(konu).some(a => tabloMu(alanlar[a]))) return 'Kayıt listesi konu satırına yazılamaz.';
    const icinde = metin.split('\n').some(s => !/^\{[^{}]+\}$/.test(s.trim()) && kullanilanAlanlar(s).some(a => tabloMu(alanlar[a])));
    if (icinde) return 'Kayıt listesini ayrı bir satıra yazın.';
    // Bu değerler olmadan e-posta işe yaramaz.
    const gerekli = ({ ETIK_ALINDI: 'Takip Kodu', ETIK_YANIT: 'Yanıt', BILDIRIM: 'Kayıtlar', BULGU_HATIRLATMA: 'Kayıtlar', BULGU_GECIKME: 'Kayıtlar', BELGE_TALEBI: 'Kayıtlar', BELGE_HATIRLATMA: 'Kayıtlar', TOPLANTI_DAVETI: 'Tarih' } as Partial<Record<MetinKodu, string>>)[kod];
    return gerekli && !kullanilanAlanlar(metin).includes(gerekli) ? `Metinde {${gerekli}} alanı kalmalı.` : null;
}
