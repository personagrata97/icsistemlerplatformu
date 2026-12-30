import { kimlikGecerli } from '../../risk-engine/veri-setleri';
import { ISLEM_TIPLERI, SUPHE_KATEGORILERI } from './masak-kodlari';

/**
 * Şüpheli işlem bildirim formunun tanımı. Ekran, eksik denetimi ve PDF buradan çizilir; bölüm ve alan sırası rehberdeki sıradır.
 * Kurumun türü değişirse (banka, ödeme kuruluşu) yalnızca bu tanım ve masak-kodlari.ts değişir.
 */
export type AlanTuru = 'metin' | 'uzun' | 'secim' | 'tarih' | 'evetHayir' | 'para' | 'tckn' | 'vkn' | 'eposta' | 'telefon';
export interface FormAlani {
    kod: string; ad: string; tur: AlanTuru; secenekler?: string[]; enFazla?: number;
    zorunlu?: boolean;
    /** Boş geçilebilir ama biliniyorsa yazılır; dosya tamamlanırken hatırlatılır */
    beklenen?: boolean;
    /** Yalnızca bu alan bu değerlerden birini taşırken sorulur */
    kosul?: { alan: string; degerler: string[] };
    ipucu?: string;
}
export interface FormBolumu { kod: keyof BildirimDosyasi; harf: string; ad: string; cogul?: { ekle: string; bos: string }; alanlar: FormAlani[] }
export type Satir = Record<string, string | number | boolean | null>;
export interface BildirimDosyasi { genel: Satir; kisiler: Satir[]; kuruluslar: Satir[]; islemler: Satir[]; kategoriler: string[]; aciklama: string }

export const TEROR = 'Terörizmin finansmanı', KIS = 'Kitle imha silahlarının yayılmasının finansmanı', AKLAMA = 'Suç gelirlerinin aklanması';
export const ERTELEME = 'İşlemin Ertelenmesi Talepli', TEK_ISLEM = 'Tek İşlem', COKLU_ISLEM = 'Çoklu İşlem', TESEBBUS = 'Teşebbüs Aşamasında';
export const ACIKLAMA_SINIRI = { enAz: 300, enCok: 50000 }, EN_COK_KATEGORI = 3;
const DOLAYLI = 'Dolaylı Olarak İlgili', TICARET_SICILI = 'Ticaret Siciline Kayıtlı Tüzel Kişi';

const metin = (kod: string, ad: string, o: Partial<FormAlani> = {}): FormAlani => ({ kod, ad, tur: 'metin', enFazla: 300, ...o });
const zorunlu = true, beklenen = true;
export const FORM: FormBolumu[] = [
    {
        kod: 'genel', harf: 'B', ad: 'Bildirime İlişkin Bilgiler', alanlar: [
            metin('kategori', 'Bildirim Kategorisi', { tur: 'secim', zorunlu, secenekler: [AKLAMA, TEROR, KIS] }),
            metin('orgut', 'Terör Örgütü', { tur: 'secim', zorunlu, secenekler: ['Bölücü Terör Örgütleri', 'Dini İstismar Eden Terör Örgütleri', 'Aşırı Sol Terör Örgütleri'], kosul: { alan: 'kategori', degerler: [TEROR] } }),
            metin('aciliyet', 'Bildirimin Aciliyeti', { tur: 'secim', zorunlu, secenekler: ['Normal', 'İvedi', 'Çok İvedi', ERTELEME] }),
            metin('ertelemeGerekcesi', 'Erteleme Gerekçesi', { tur: 'uzun', zorunlu, enFazla: 4000, kosul: { alan: 'aciliyet', degerler: [ERTELEME] }, ipucu: 'Şüpheyi destekleyen belgeyi vakanın belgelerine ekleyin.' }),
        ],
    },
    {
        kod: 'kisiler', harf: 'C', ad: 'Gerçek Kişiler', cogul: { ekle: 'Kişi Ekle', bos: 'Gerçek kişi eklenmedi.' }, alanlar: [
            metin('baglanti', 'İşlem ile Olan Bağlantısı', { tur: 'secim', zorunlu, secenekler: ['Kendisi Adına İşlem Yapan', 'Başkası Adına İşlem Yapan', 'Adına İşlem Yapılan', 'Gerçek Faydalanıcı', DOLAYLI] }),
            metin('iliski', 'İlişkinin Mahiyeti', { zorunlu, enFazla: 1000, kosul: { alan: 'baglanti', degerler: [DOLAYLI] } }),
            metin('ad', 'Adı', { zorunlu }), metin('soyad', 'Soyadı', { zorunlu }),
            metin('sahte', 'Kimliği Sahte mi?', { tur: 'evetHayir' }),
            metin('uyruk', 'Uyruğu', { zorunlu }),
            metin('tckn', 'T.C. Kimlik No', { tur: 'tckn', enFazla: 11 }), metin('vkn', 'Vergi Kimlik No', { tur: 'vkn', enFazla: 10 }),
            metin('yabanciKimlikNo', 'Yabancı Kimlik No / Pasaport No'),
            metin('kimlikBelgesi', 'Kimlik Belgeleri', { tur: 'uzun', enFazla: 1000, ipucu: 'Belgenin türü, seri numarası ve geçerlilik tarihi. Birden çoksa her birini ayrı satıra yazın.' }),
            metin('anneAdi', 'Anne Adı'), metin('babaAdi', 'Baba Adı'),
            metin('dogumTarihi', 'Doğum Tarihi', { tur: 'tarih', beklenen }), metin('dogumYeri', 'Doğum Yeri', { beklenen }),
            metin('telefon', 'Telefon Numarası', { tur: 'telefon', beklenen, ipucu: 'Ülke koduyla: +90 532 000 00 00' }), metin('eposta', 'E-posta Adresi', { tur: 'eposta' }),
            metin('meslek', 'İş ve Meslek', { beklenen }),
            metin('adres', 'Adres', { tur: 'uzun', enFazla: 1000, beklenen, ipucu: 'İlçe, il ve posta kodu dahil.' }),
            metin('ekBilgi', 'Varsa Ek Bilgi', { tur: 'uzun', enFazla: 4000 }),
        ],
    },
    {
        kod: 'kuruluslar', harf: 'D', ad: 'Tüzel ve Diğer Kişiler', cogul: { ekle: 'Kuruluş Ekle', bos: 'Kuruluş eklenmedi.' }, alanlar: [
            metin('baglanti', 'İşlem ile Olan Bağlantısı', { tur: 'secim', zorunlu, secenekler: ['Adına İşlem Yapılan', DOLAYLI] }),
            metin('nevi', 'Kuruluş Nev’i', {
                tur: 'secim', zorunlu, secenekler: [TICARET_SICILI, 'Yurt Dışında Yerleşik Tüzel Kişi', 'Tüzel Kişiliği Olmayan Teşekkül', 'Yurt Dışında Kurulmuş Güven Sözleşmesi', 'Dernek', 'Vakıf', 'Siyasi Parti', 'Sendika, Federasyon, Konfederasyon'],
            }),
            metin('unvan', 'Ünvan', { zorunlu }), metin('isletmeAdi', 'İşletme Adı'),
            metin('sahte', 'Kimliğe Esas Belge Sahte mi?', { tur: 'evetHayir' }),
            metin('vkn', 'Vergi Kimlik No', { tur: 'vkn', enFazla: 10, beklenen }), metin('sicilNo', 'Sicil Numarası', { beklenen, ipucu: 'MERSİS numarası biliniyorsa o yazılır.' }),
            metin('ulke', 'Kurulduğu Ülke', { zorunlu }), metin('yer', 'Kurulduğu Yer', { ipucu: 'İl ve ilçe' }),
            metin('kurulusTarihi', 'Kuruluş Tarihi', { tur: 'tarih' }), metin('faaliyet', 'Faaliyet Konusu', { beklenen, enFazla: 1000 }),
            metin('telefon', 'Telefon Numarası', { tur: 'telefon', beklenen, ipucu: 'Ülke koduyla: +90 212 000 00 00' }), metin('eposta', 'E-posta Adresi', { tur: 'eposta' }),
            metin('web', 'Web Sitesi'),
            metin('adres', 'Adresi', { tur: 'uzun', enFazla: 1000, beklenen }), metin('ekBilgi', 'Varsa Ek Bilgi', { tur: 'uzun', enFazla: 4000 }),
        ],
    },
    {
        kod: 'islemler', harf: 'E', ad: 'Şüpheli İşlemler', cogul: { ekle: 'İşlem Ekle', bos: 'İşlem eklenmedi. Parasal değeri olmayan şüphede bu bölüm boş kalır.' }, alanlar: [
            metin('durum', 'İşlem Durumu', { tur: 'secim', zorunlu, secenekler: ['Gerçekleşmiş', TESEBBUS] }),
            metin('cesit', 'İşlem Çeşidi', { tur: 'secim', zorunlu, secenekler: [TEK_ISLEM, COKLU_ISLEM] }),
            metin('tarih', 'İşlem Tarihi', { tur: 'tarih', zorunlu, ipucu: 'Çoklu işlemde ilk işlemin tarihi' }),
            metin('bitis', 'Son İşlem Tarihi', { tur: 'tarih', zorunlu, kosul: { alan: 'cesit', degerler: [COKLU_ISLEM] } }),
            metin('paraBirimi', 'Para Birimi', { tur: 'secim', zorunlu, secenekler: ['TRY', 'USD', 'EUR', 'GBP', 'CHF', 'Diğer'] }),
            metin('tutar', 'İşlem Tutarı', { tur: 'para', zorunlu }),
            metin('tutarTl', 'İşlem Tutarı (TL)', { tur: 'para', zorunlu, ipucu: 'Döviz işleminde, bildirimin düzenlendiği günün TCMB gişe alış kuruyla.' }),
            metin('ulke', 'İşlemin Yapıldığı Ülke', { zorunlu }), metin('il', 'İl', { beklenen }), metin('ilce', 'İlçe', { beklenen, ipucu: 'Şube adı değil, işlemin yapıldığı yer' }),
            metin('aciklama', 'İşlem Açıklaması', { tur: 'uzun', enFazla: 2000, ipucu: 'İşlemi yapanın beyan ettiği açıklama' }),
        ],
    },
];

export const BOS_DOSYA: BildirimDosyasi = { genel: {}, kisiler: [], kuruluslar: [], islemler: [], kategoriler: [], aciklama: '' };
export const gorunen = (a: FormAlani, s: Satir) => !a.kosul || a.kosul.degerler.includes(String(s[a.kosul.alan] ?? ''));
export const satirAdi = (bolum: FormBolumu, s: Satir, sira: number) => (bolum.kod === 'kisiler' ? [s.ad, s.soyad].filter(Boolean).join(' ') : bolum.kod === 'kuruluslar' ? String(s.unvan ?? '') : '') || `${sira + 1}. ${bolum.kod === 'islemler' ? 'işlem' : bolum.kod === 'kisiler' ? 'kişi' : 'kuruluş'}`;

/** İstekten gelen dosyayı tanıma göre temizler: tanımsız alan atılır, tür uymuyorsa boş sayılır, gizlenen alan silinir. */
export function dosyayiTemizle(ham: any): BildirimDosyasi {
    const nesne = (x: any): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
    const satir = (bolum: FormBolumu, x: any): Satir => {
        const kaynak = nesne(x), s: Satir = {};
        for (const a of bolum.alanlar) {
            const v = Object.prototype.hasOwnProperty.call(kaynak, a.kod) ? kaynak[a.kod] : null;
            if (a.tur === 'evetHayir') s[a.kod] = v === true;
            else if (a.tur === 'para') s[a.kod] = typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e15 ? v : null;
            else {
                const m = typeof v === 'string' ? v.trim().slice(0, a.enFazla ?? 300) : '';
                s[a.kod] = (a.tur === 'secim' && !a.secenekler!.includes(m)) || (a.tur === 'tarih' && !/^\d{4}-\d{2}-\d{2}$/.test(m)) ? null : m || null;
            }
        }
        for (const a of bolum.alanlar) if (!gorunen(a, s)) s[a.kod] = null;
        return s;
    };
    const h = nesne(ham), d: any = { ...BOS_DOSYA };
    for (const b of FORM) d[b.kod] = b.cogul ? (Array.isArray(h[b.kod]) ? (h[b.kod] as any[]) : []).slice(0, 50).map(x => satir(b, x)) : satir(b, h[b.kod]);
    d.kategoriler = [...new Set((Array.isArray(h.kategoriler) ? h.kategoriler : []).filter((k: unknown) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(SUPHE_KATEGORILERI, k)))].slice(0, EN_COK_KATEGORI);
    d.aciklama = typeof h.aciklama === 'string' ? h.aciklama.trim().slice(0, ACIKLAMA_SINIRI.enCok) : '';
    return d;
}

export interface FormSorunu { bolum: string; ileti: string; /** Doğruysa dosya tamamlanamaz; değilse yalnızca hatırlatılır */ engel: boolean }

const TUR_DENETIMI: Partial<Record<AlanTuru, [(s: string) => boolean, string]>> = {
    tckn: [s => /^\d{11}$/.test(s) && kimlikGecerli(s), '11 haneli geçerli bir numara değil'], vkn: [s => /^\d{10}$/.test(s) && kimlikGecerli(s), '10 haneli geçerli bir numara değil'],
    eposta: [s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), 'geçerli bir adres değil'], telefon: [s => /^\+\d[\d\s()-]{6,}/.test(s), 'ülke koduyla yazılmamış (+90 gibi)'],
};

export function dosyaSorunlari(d: BildirimDosyasi, { ayniMetin, belgeVar, bugun }: { ayniMetin: string | null; belgeVar: boolean; bugun: string }): FormSorunu[] {
    const s: FormSorunu[] = [];
    const yaz = (bolum: string, ileti: string, engel = true) => s.push({ bolum, ileti, engel });
    for (const b of FORM) {
        const satirlar = (b.cogul ? d[b.kod] : [d[b.kod]]) as Satir[];
        satirlar.forEach((satir, i) => {
            const on = b.cogul ? `${satirAdi(b, satir, i)}: ` : '', bos: string[] = [];
            for (const a of b.alanlar.filter(x => gorunen(x, satir) && x.tur !== 'evetHayir')) {
                const v = satir[a.kod];
                if (v === null || v === '' || v === undefined) { if (a.zorunlu) yaz(b.kod, `${on}${a.ad} boş.`); else if (a.beklenen) bos.push(a.ad); continue; }
                const [gecerli, neden] = TUR_DENETIMI[a.tur] ?? [];
                if (gecerli && !gecerli(String(v))) yaz(b.kod, `${on}${a.ad} ${neden}.`);
                if (a.tur === 'tarih' && String(v) > bugun) yaz(b.kod, `${on}${a.ad} ileri bir gün.`);
            }
            if (b.kod === 'kisiler' && !satir.tckn && !satir.vkn && !satir.yabanciKimlikNo) yaz(b.kod, `${on}Kimlik numaralarından biri girilmemiş.`);
            if (b.kod === 'islemler') {
                if (satir.durum === TESEBBUS && satir.cesit === COKLU_ISLEM) yaz(b.kod, `${on}Teşebbüs aşamasında kalan işlem tek işlem olarak bildirilir.`);
                if (satir.tarih && satir.bitis && satir.bitis < satir.tarih) yaz(b.kod, `${on}Son işlem tarihi ilk işlemden önce.`);
                if (satir.paraBirimi === 'TRY' && satir.tutar !== null && satir.tutarTl !== null && satir.tutar !== satir.tutarTl) yaz(b.kod, `${on}Türk lirası işlemde iki tutar aynı değil.`);
            }
            if (bos.length) yaz(b.kod, `${on}Boş bırakılan bilgiler: ${bos.join(', ')}.`, false);
        });
    }
    if (!d.kisiler.length && !d.kuruluslar.length) yaz('kisiler', 'En az bir gerçek kişi ya da kuruluş eklenir.');
    if (d.genel.aciliyet === ERTELEME && !belgeVar) yaz('genel', 'Erteleme talebini destekleyen belge vakaya eklenmemiş.');
    const [kategori, secilen] = [d.genel.kategori, d.kategoriler];
    if (!secilen.length) yaz('kategoriler', 'Şüphe kategorisi seçilmemiş.');
    else if (kategori === TEROR && !secilen.some(k => ['SK-23', 'SK-35'].includes(k))) yaz('kategoriler', 'Terörizmin finansmanı bildiriminde SK-23 ya da SK-35 seçilir.');
    else if (kategori === KIS && !secilen.includes('SK-36')) yaz('kategoriler', 'Kitle imha silahları bildiriminde SK-36 seçilir.');
    if (d.aciklama.length < ACIKLAMA_SINIRI.enAz) yaz('aciklama', `Açıklama en az ${ACIKLAMA_SINIRI.enAz} karakter olur, şu an ${d.aciklama.length}.`);
    if (ayniMetin) yaz('aciklama', `Açıklama ${ayniMetin} numaralı bildirimle aynı. Her bildirimin açıklaması kendi olayını anlatır.`);
    if (!d.islemler.length) yaz('islemler', 'İşlem eklenmedi. Şüphe parasal bir işlemle ilgiliyse ekleyin.', false);
    return s;
}

/** Ekranın formu çizmesi için gereken bütün tanım */
export const FORM_TANIMI = {
    bolumler: FORM, kategoriler: Object.entries(SUPHE_KATEGORILERI).map(([kod, ad]) => ({ kod, ad })), tipler: ISLEM_TIPLERI, enCokKategori: EN_COK_KATEGORI, aciklama: ACIKLAMA_SINIRI,
};
