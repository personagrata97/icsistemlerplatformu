import { BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import { tabloSatirlariniOku } from '../common/spreadsheet.util';
import { kimligiSadelestir, ListeAdi } from './ad-eslestirme';

/** Yayımlanan listeden okunan kayıt */
export interface KaynakKaydi {
    /** Kaydın listede değişmeyen numarası */
    kaynakNo: string;
    tur: 'GERCEK' | 'TUZEL' | 'DIGER';
    ad: string;
    digerAdlar: ListeAdi[];
    dogumTarihleri: string[];
    kimlikler: string[];
    uyruk: string | null;
    kararNo: string | null;
    aciklama: string | null;
    listeyeGiris: string | null;
}
export interface OkunanListe { yayinTarihi: string | null; bildirilenSayi: number | null; kayitlar: KaynakKaydi[] }
type Alan = Record<string, unknown>;

export interface YaptirimKaynagi {
    kod: string;
    /** Sunucunun listeyi alacağı resmî adres; kullanıcı değiştiremez */
    adres: string;
    bicim: string;
    oku: (dosya: Buffer, ad: string) => OkunanListe;
}

// ---- XML ---------------------------------------------------------------
const VARLIK: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const coz = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (t, h, d, a) => {
    const kod = h ? parseInt(h, 16) : d ? Number(d) : 0;
    return kod && kod <= 0x10ffff ? String.fromCodePoint(kod) : VARLIK[a] ?? t;
}).replace(/\s+/g, ' ').trim();

interface Dugum { ad: string; ozellik: Record<string, string>; metin: string; alt: Dugum[] }
/** Dışarıdan varlık ve belge türü tanımı okunmaz; yalnızca etiket, özellik ve metin. */
function xmlKaydi(parca: string): Dugum {
    const kok: Dugum = { ad: '', ozellik: {}, metin: '', alt: [] };
    const yigin = [kok];
    const desen = /<!--[\s\S]*?-->|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    for (let m = desen.exec(parca); m; m = desen.exec(parca)) {
        if (m[5] !== undefined) yigin[yigin.length - 1].metin += m[5];
        else if (!m[2]) continue;
        else if (m[1]) { if (yigin.length > 1) yigin.pop(); } else {
            const d: Dugum = { ad: m[2].replace(/^.*:/, ''), ozellik: {}, metin: '', alt: [] };
            for (const o of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) d.ozellik[o[1]] = coz(o[2] ?? o[3]);
            yigin[yigin.length - 1].alt.push(d);
            if (!m[4]) yigin.push(d);
        }
    }
    return kok.alt[0];
}
/** Dosyayı kayıt kayıt gezer; bütün ağaç bellekte tutulmaz. */
function* xmlKayitlari(xml: string, etiket: string) {
    const son = `</${etiket}>`;
    const bas = new RegExp(`<${etiket}[\\s>]`, 'g');
    for (let m = bas.exec(xml); m; m = bas.exec(xml)) {
        const bitis = xml.indexOf(son, m.index);
        if (bitis < 0) throw new BadRequestException('Dosya eksik inmiş. Kaynağından yeniden indirin.');
        yield xmlKaydi(xml.slice(m.index, bitis + son.length));
        bas.lastIndex = bitis;
    }
}
const xmlMetni = (dosya: Buffer, kok: string, bitis = `</${kok}>`) => {
    const xml = dosya.toString('utf8').replace(/^\uFEFF/, '');
    if (!new RegExp(`<${kok}[\\s>]`).test(xml.slice(0, 2000))) throw new BadRequestException('Dosya bu listeye ait değil.');
    if (!xml.trimEnd().endsWith(bitis)) throw new BadRequestException('Dosya eksik inmiş. Kaynağından yeniden indirin.');
    return xml;
};
const altlar = (d: Dugum | undefined, ...yol: string[]): Dugum[] => yol.reduce<Dugum[]>((l, ad) => l.flatMap(x => x.alt.filter(a => a.ad === ad)), d ? [d] : []);
const metin = (d: Dugum | undefined, ...yol: string[]) => coz(altlar(d, ...yol)[0]?.metin ?? '');

// ---- Ortak -------------------------------------------------------------
const AYLAR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iki = (n: number | string) => String(n).padStart(2, '0');
const tekiller = (l: (string | null | undefined)[]) => [...new Set(l.map(x => (x ?? '').trim()).filter(Boolean))];
const gun = (y: number, a: number, g: number) => {
    const t = new Date(Date.UTC(y, a - 1, g));
    return y > 1800 && t.getUTCMonth() === a - 1 && t.getUTCDate() === g ? `${y}-${iki(a)}-${iki(g)}` : null;
};
/** 28.04.1937, 4/28/1937, 28 Apr 1937, circa 1937, 1935 to 1940. Gün ve ay karışabiliyorsa iki olasılık da saklanır. */
export function dogumTarihiCoz(ham: string): string[] {
    const s = ham.trim().toLowerCase();
    const yillar = [...s.matchAll(/\b(1[89]\d\d|20\d\d)\b/g)].map(m => m[1]);
    if (yillar.length === 2 && /\bto\b|between|and|ile|-/.test(s) && !/\d[./]\d/.test(s)) return [`${yillar[0]}/${yillar[1]}`];
    const sonuc: (string | null)[] = [];
    for (const m of s.matchAll(/(\d{4})-(\d{1,2})-(\d{1,2})/g)) sonuc.push(gun(+m[1], +m[2], +m[3]));
    for (const m of s.matchAll(/(\d{1,2})([./])(\d{1,2})[./](\d{4})/g)) {
        sonuc.push(gun(+m[4], +m[3], +m[1]));
        if (m[2] === '/') sonuc.push(gun(+m[4], +m[1], +m[3]));
    }
    for (const m of s.matchAll(/(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})/g)) sonuc.push(gun(+m[3], AYLAR.indexOf(m[2]) + 1, +m[1]));
    const gunler = tekiller(sonuc);
    return gunler.length ? gunler : [...new Set(yillar)];
}
const kimlikleriAyir = (ham: string) => tekiller(ham.split(/[,;/\n]| - |(?<=\d{10,11})-/).map(p => p.replace(/^[^\d]*:\s*/, '')).map(kimligiSadelestir)).filter(k => k.length >= 5 && /\d{3}/.test(k));
const kes = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s) || null;

// ---- BM ----------------------------------------------------------------
function bmOku(dosya: Buffer): OkunanListe {
    const xml = xmlMetni(dosya, 'CONSOLIDATED_LIST');
    const kayitlar: KaynakKaydi[] = [];
    for (const [etiket, tur] of [['INDIVIDUAL', 'GERCEK'], ['ENTITY', 'TUZEL']] as const) {
        for (const k of xmlKayitlari(xml, etiket)) {
            kayitlar.push({
                kaynakNo: metin(k, 'REFERENCE_NUMBER') || metin(k, 'DATAID'), tur,
                ad: tekiller(['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME'].map(a => metin(k, a))).join(' '),
                digerAdlar: altlar(k, `${etiket}_ALIAS`).map(a => ({ ad: metin(a, 'ALIAS_NAME'), ...(metin(a, 'QUALITY') === 'Low' ? { zayif: true } : {}) })).filter(a => a.ad),
                dogumTarihleri: tekiller(altlar(k, 'INDIVIDUAL_DATE_OF_BIRTH').flatMap(d => {
                    const [bas, son] = [metin(d, 'FROM_YEAR'), metin(d, 'TO_YEAR')];
                    return bas && son ? [`${bas}/${son}`] : dogumTarihiCoz(metin(d, 'DATE') || metin(d, 'YEAR'));
                })),
                kimlikler: tekiller(altlar(k, 'INDIVIDUAL_DOCUMENT').map(d => kimligiSadelestir(metin(d, 'NUMBER')))).filter(n => n.length >= 5),
                uyruk: tekiller(altlar(k, 'NATIONALITY', 'VALUE').map(v => coz(v.metin))).join(', ') || null,
                kararNo: metin(k, 'REFERENCE_NUMBER') || null, aciklama: kes(metin(k, 'COMMENTS1'), 1000), listeyeGiris: metin(k, 'LISTED_ON').slice(0, 10) || null,
            });
        }
    }
    return { yayinTarihi: /dateGenerated="([\d-]{10})/.exec(xml.slice(0, 2000))?.[1] ?? null, bildirilenSayi: null, kayitlar };
}

// ---- OFAC --------------------------------------------------------------
const OFAC_TURU: Record<string, KaynakKaydi['tur']> = { Individual: 'GERCEK', Entity: 'TUZEL', Vessel: 'DIGER', Aircraft: 'DIGER' };
const OFAC_KIMLIK = /passport|national|tax id|identification|cedula|registration (number|id)|company number|ssn|imo/i;
function ofacOku(dosya: Buffer): OkunanListe {
    const xml = xmlMetni(dosya, 'sdnList');
    const adi = (d: Dugum) => tekiller([metin(d, 'firstName'), metin(d, 'lastName')]).join(' ');
    const [ay, g, y] = (/<Publish_Date>([\d/]+)</.exec(xml)?.[1] ?? '').split('/').map(Number);
    return {
        yayinTarihi: y ? gun(y, ay, g) : null, bildirilenSayi: Number(/<Record_Count>(\d+)</.exec(xml)?.[1]) || null,
        kayitlar: [...xmlKayitlari(xml, 'sdnEntry')].map(k => ({
            kaynakNo: metin(k, 'uid'), tur: OFAC_TURU[metin(k, 'sdnType')] ?? 'DIGER', ad: adi(k),
            digerAdlar: altlar(k, 'akaList', 'aka').map(a => ({ ad: adi(a), ...(metin(a, 'category') === 'weak' ? { zayif: true } : {}) })).filter(a => a.ad),
            dogumTarihleri: tekiller(altlar(k, 'dateOfBirthList', 'dateOfBirthItem').flatMap(d => dogumTarihiCoz(metin(d, 'dateOfBirth')))),
            kimlikler: tekiller(altlar(k, 'idList', 'id').filter(d => OFAC_KIMLIK.test(metin(d, 'idType'))).map(d => kimligiSadelestir(metin(d, 'idNumber')))).filter(n => n.length >= 5),
            uyruk: tekiller([...altlar(k, 'nationalityList', 'nationality'), ...altlar(k, 'citizenshipList', 'citizenship')].map(d => metin(d, 'country'))).join(', ') || null,
            kararNo: metin(k, 'uid'), aciklama: kes(tekiller([altlar(k, 'programList', 'program').map(p => coz(p.metin)).join(', '), metin(k, 'title'), metin(k, 'remarks')]).join('. '), 1000), listeyeGiris: null,
        })),
    };
}

// ---- AB ----------------------------------------------------------------
function abOku(dosya: Buffer): OkunanListe {
    const xml = xmlMetni(dosya, 'export');
    return {
        yayinTarihi: /generationDate="([\d-]{10})/.exec(xml.slice(0, 2000))?.[1] ?? null, bildirilenSayi: null,
        kayitlar: [...xmlKayitlari(xml, 'sanctionEntity')].map(k => {
            const adlar = altlar(k, 'nameAlias').map(a => ({ ad: a.ozellik.wholeName || tekiller([a.ozellik.firstName, a.ozellik.middleName, a.ozellik.lastName]).join(' '), dil: a.ozellik.nameLanguage, zayif: a.ozellik.strong === 'false' })).filter(a => a.ad);
            // Asıl ad: güçlü, Latin harfli ve en uzun olan
            const [asil, ...kalan] = [...adlar].sort((a, b) => Number(a.zayif) - Number(b.zayif) || Number(/\p{Script=Latin}/u.test(b.ad)) - Number(/\p{Script=Latin}/u.test(a.ad)) || Number(b.dil === 'EN') - Number(a.dil === 'EN'));
            const karar = altlar(k, 'regulation')[0]?.ozellik ?? {};
            return {
                kaynakNo: k.ozellik.euReferenceNumber || k.ozellik.logicalId, tur: altlar(k, 'subjectType')[0]?.ozellik.code === 'person' ? 'GERCEK' as const : 'TUZEL' as const,
                ad: asil?.ad ?? '', digerAdlar: kalan.map(a => ({ ad: a.ad, ...(a.zayif ? { zayif: true } : {}) })),
                dogumTarihleri: tekiller(altlar(k, 'birthdate').map(d => d.ozellik.birthdate || d.ozellik.year || (d.ozellik.yearRangeFrom && d.ozellik.yearRangeTo && `${d.ozellik.yearRangeFrom}/${d.ozellik.yearRangeTo}`))),
                kimlikler: tekiller(altlar(k, 'identification').map(d => kimligiSadelestir(d.ozellik.latinNumber || d.ozellik.number))).filter(n => n.length >= 5 && /\d{3}/.test(n)),
                uyruk: tekiller(altlar(k, 'citizenship').map(c => c.ozellik.countryDescription).filter(c => c !== 'UNKNOWN')).join(', ') || null,
                kararNo: k.ozellik.euReferenceNumber || null, aciklama: kes(tekiller([karar.programme, karar.numberTitle, ...altlar(k, 'remark').map(r => coz(r.metin))]).join('. '), 1000), listeyeGiris: karar.publicationDate || null,
            };
        }),
    };
}

// ---- MASAK -------------------------------------------------------------
/** Sorgu sonucunun ya da Excel dosyasının sütun başlıkları */
const MASAK_SUTUN: Record<string, RegExp> = {
    ad: /^ad.{0,2}soyad|^ünvan/, kimlik: /tckn|vkn/, tur: /yapt/, anne: /anne|ana.ad/, baba: /baba/, dogum: /do.um.tarih/, orgut: /örgüt|orgut/, karar: /karar|resm. gazete/, diger: /di.er.ad|kullan/, uyruk: /^uyru/, digerUyruk: /di.er.uyruk/,
};
export const MASAK_YAPTIRIMLARI = ['7262 Sayılı Kanun Kapsamında', 'BMGK Yaptırımları Kapsamında (6415 sayılı kanun 5. Maddesine istinaden)', 'Yabancı ülke talebi (6415 sayılı kanun 6. Maddesine istinaden)', 'İç Dondurma (6415 sayılı kanun 7. Maddesine istinaden)'];
function masakOku(dosya: Buffer, dosyaAdi: string): OkunanListe {
    const json = /\.json$/i.test(dosyaAdi);
    let satirlar: Alan[];
    try {
        const ham = json ? JSON.parse(dosya.toString('utf8')) : null;
        satirlar = json ? (Array.isArray(ham) ? ham : [ham]).flatMap((c: any) => c.data ?? []) : tabloSatirlariniOku(dosya, dosyaAdi, b => Object.values(MASAK_SUTUN).filter(d => b.some(x => d.test(x.toLocaleLowerCase('tr-TR')))).length);
    } catch (e) {
        if (e instanceof BadRequestException) throw e;
        throw new BadRequestException('Dosya okunamadı.');
    }
    const basliklar = Object.keys(satirlar[0] ?? {});
    const sutun = Object.fromEntries(Object.entries(MASAK_SUTUN).map(([a, d]) => [a, basliklar.find(b => d.test(b.trim().toLocaleLowerCase('tr-TR')))]));
    if (!sutun.ad || !sutun.karar || !sutun.tur) throw new BadRequestException('Dosyada ad, yaptırım türü ve karar sütunları bulunamadı.');
    const oku = (s: Alan, a: string) => (sutun[a] ? String(s[sutun[a]!] ?? '').replace(/\s+/g, ' ').trim() : '');
    const kayitlar = satirlar.filter(s => oku(s, 'ad')).map(s => {
        const ad = oku(s, 'ad'), kimlikHam = sutun.kimlik ? String(s[sutun.kimlik] ?? '') : '', karar = oku(s, 'karar'), orgut = oku(s, 'orgut');
        const kisi = !!(oku(s, 'anne') || oku(s, 'baba') || oku(s, 'dogum')) || /gerçek kişi/i.test(orgut) || kimlikleriAyir(kimlikHam).some(k => /^\d{11}$/.test(k));
        return {
            // Sıra numarası her yayında değişebildiğinden kayıt; adı, kimliği ve kararıyla tanınır.
            kaynakNo: createHash('sha256').update([ad.toLocaleUpperCase('tr-TR'), kimligiSadelestir(kimlikHam), karar].join('|')).digest('hex').slice(0, 24),
            tur: kisi ? 'GERCEK' as const : 'TUZEL' as const, ad,
            digerAdlar: tekiller((sutun.diger ? String(s[sutun.diger] ?? '') : '').split(/[,;\n]| - /)).map(a => ({ ad: a })),
            dogumTarihleri: dogumTarihiCoz(oku(s, 'dogum')), kimlikler: kimlikleriAyir(kimlikHam), uyruk: oku(s, 'uyruk') || null,
            kararNo: /\/\s*([\d-]+)/.exec(karar)?.[1] ?? (karar || null), aciklama: tekiller([orgut, oku(s, 'tur')]).join('. ') || null,
            listeyeGiris: /\d{4}-\d{2}-\d{2}/.exec(karar)?.[0] ?? null,
        };
    });
    return { yayinTarihi: null, bildirilenSayi: null, kayitlar };
}

export const YAPTIRIM_KAYNAKLARI: YaptirimKaynagi[] = [
    { kod: 'MASAK_6415_7262', adres: 'https://masak.hmb.gov.tr/portal/v2/masak/mvd/malvarligi-dondurulanlar', bicim: 'Excel ya da JSON', oku: masakOku },
    { kod: 'UN_SECURITY_COUNCIL', adres: 'https://scsanctions.un.org/resources/xml/en/consolidated.xml', bicim: 'XML', oku: bmOku },
    { kod: 'EU_CONSOLIDATED', adres: 'https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw', bicim: 'XML', oku: abOku },
    { kod: 'OFAC_SDN', adres: 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.XML', bicim: 'XML', oku: ofacOku },
];

/** Dosyanın hangi listeye ait olduğunu içeriğinden bulur. */
export function kaynagiBul(dosya: Buffer): YaptirimKaynagi {
    const bas = dosya.subarray(0, 4000).toString('utf8');
    const kod = !/^\uFEFF?\s*</.test(bas) ? 'MASAK_6415_7262' : /<CONSOLIDATED_LIST[\s>]/.test(bas) ? 'UN_SECURITY_COUNCIL' : /<sdnList[\s>]/.test(bas) ? 'OFAC_SDN' : /<export[\s>]/.test(bas) ? 'EU_CONSOLIDATED' : null;
    const kaynak = YAPTIRIM_KAYNAKLARI.find(k => k.kod === kod);
    if (!kaynak) throw new BadRequestException('Dosya MASAK, BM, AB ya da OFAC listesi değil.');
    return kaynak;
}

/** Aynı numarayla iki kez gelen kaydın sonuncusu alınır; adı olmayan kayıt listede işe yaramaz. */
export function listeyiOku(kaynak: YaptirimKaynagi, dosya: Buffer, ad: string): OkunanListe {
    const l = kaynak.oku(dosya, ad);
    const kayitlar = [...new Map(l.kayitlar.filter(k => k.kaynakNo && k.ad.trim()).map(k => [k.kaynakNo, k])).values()];
    if (!kayitlar.length) throw new BadRequestException('Dosyada kayıt yok.');
    if (l.bildirilenSayi && l.bildirilenSayi !== l.kayitlar.length) throw new BadRequestException(`Dosyada ${l.kayitlar.length} kayıt var, kaynağın bildirdiği sayı ${l.bildirilenSayi}. Dosyayı yeniden indirin.`);
    return { ...l, kayitlar };
}
export const kayitOzeti = (k: KaynakKaydi) => createHash('sha256').update(JSON.stringify([k.tur, k.ad, k.digerAdlar, k.dogumTarihleri, k.kimlikler, k.uyruk, k.kararNo, k.aciklama, k.listeyeGiris])).digest('hex').slice(0, 32);
