import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import * as ts from 'typescript';

/** Kullanıcının gördüğü metinlerde yanlış yazımlar. Kod adları (unvan, setUnvan) sayılmaz. */
const YANLISLAR: [string, RegExp][] = [
    ['ünvan', /(?<!\w)Unvan(?!\w*[:=(])|(?<![\w.])unvan(?=ı|lar(ı|dan|a)\b)/],
    ['AŞ', /A\.\s?Ş\./],
    ['teşkilat', /teşkilat/i],
    ['devam eden', /yürüyen (denetim|bulgu|iş|görev)/i],
    ['sonuç kısa yazılır: "Kaydedildi."', /başarıyla/i],
    ['Denetim Başlangıç Yazısı', /[Kk]apsam [Mm]ektub/],
    ['Yazı (türü zaten yazıyor)', /[Rr]esm[iî] [Yy]az[ıi](?!lar|şma)/],
    ['Belge ya da Düzenleme', /(?<![\w.])[Dd]oküman/],
    ['Sürüm', /(?<![\w.])Versiyon(?!u?\()/],
    ['Sıklık', /['">]Frekans/],
    ['Yöntem', /['">]Metod/],
    ['Silinenler', /[Çç]öp kutusu|[Gg]eri dönüşüm kutusu/i],
    ['Açık/Koyu Görünüm', /Karanlık Mod|Aydınlık Mod|Koyu Mod/],
    ['zorunlu olmayan alan yalnızca yıldızsızdır', /\((Opsiyonel|opsiyonel|İsteğe Bağlı|isteğe bağlı)\)/],
    ['Gösterge', /(?<![\w.])Metri[kğ]/],
    ['yabancı kısaltma ve terim', /['"> (]SLA['"<) ]|Heat Matrix|CPE Saat|\(KPI\)/],
    ['Ekip Lideri', /ekip başkanı/i],
    ['karar verilir', /karara bağla/i],
    ['Birim Raporu', /[Nn]üsha/],
    ['belgeler sistemde imzalanır, "İmza ve Tarih" yeri açılmaz', /İmza (ve|\/) ?Tarih/i],
];
/** Yanlış yazımı bilerek tanıyan yerler: eski dosyaların sütun adları, dış listelerdeki ünvan kısaltmaları */
const IZINLI = /esAdlar|yazim\.spec|governance-config\.service\.spec|sanction\.service\.spec|setVersiyon/;
const KOK = join(__dirname, '../../..');
const DIZINLER = ['backend/src', 'frontend/app', 'frontend/components', 'frontend/lib', 'frontend/hooks', 'frontend/context'];

const dosyalar = (dizin: string): string[] => readdirSync(dizin).flatMap(ad => {
    const yol = join(dizin, ad);
    return statSync(yol).isDirectory() ? dosyalar(yol) : /\.tsx?$/.test(ad) ? [yol] : [];
});

describe('Metin yazımı', () => {
    /** Ekran dilinde kullanılmayan kalıplar. Resmî yazı, imzalı beyan ve rapor metinleri `lib` altındadır; buradaki dosyalar yeniden yazılana kadar bekliyor. */

    it('ekran metinlerinde resmî yazı kalıpları kullanılmaz', () => {
        const kalip = /\w+(malıdır|melidir|maktadır|mektedir)(?![\wçğıöşü])/;
        const hatalar = ['frontend/app', 'frontend/components'].flatMap(d => dosyalar(join(KOK, d)))
            .flatMap(yol => readFileSync(yol, 'utf8').split('\n').flatMap((satir, i) => (kalip.test(satir) && !/^\s*(\/\/|\*|\/\*)/.test(satir) ? [`${relative(KOK, yol)}:${i + 1}`] : [])));
        expect(hatalar).toEqual([]);
    });

    it('ünvan, AŞ ve organizasyon sözcükleri sistemin her yerinde aynı yazılır', () => {
        const hatalar = DIZINLER.flatMap(d => dosyalar(join(KOK, d))).flatMap(yol => readFileSync(yol, 'utf8').split('\n').flatMap((satir, i) => {
            const yer = `${relative(KOK, yol)}:${i + 1}`;
            return /^\s*(\/\/|\*|\/\*)/.test(satir) || IZINLI.test(yol) || IZINLI.test(satir) ? [] : YANLISLAR.filter(([, desen]) => desen.test(satir)).map(([dogru]) => `${yer} → ${dogru}`);
        }));
        expect(hatalar).toEqual([]);
    });

    /** Şüpheli işlem kodlarının açıklamaları MASAK rehberindeki halleriyle durur. */
    it('cümleler noktalı virgülle uzatılmaz, "makam" ve "portal" denmez', () => {
        const PARCA = [ts.SyntaxKind.TemplateHead, ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail];
        const hatalar = [...DIZINLER, 'backend/prisma'].flatMap(d => dosyalar(join(KOK, d))).filter(yol => !/\.spec\.ts$|\.d\.ts$|masak-kodlari|file-disposition|eposta\/tasarim/.test(yol)).flatMap(yol => {
            const metin = readFileSync(yol, 'utf8'), bulunan: string[] = [];
            if (!/[^\s]; ?[^\s]|portal/i.test(metin)) return bulunan;
            const kaynak = ts.createSourceFile(yol, metin, ts.ScriptTarget.Latest, true);
            const gez = (n: ts.Node) => {
                if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || PARCA.includes(n.kind)) {
                    const yazi = metin.slice(ts.isJsxText(n) ? n.pos : n.getStart(), n.end).replace(/&#?\w+;/g, '');
                    if (/(?<![\w./-])makam|(?<![\w./*(|-])portal(?![-/|'"`)]|: )/i.test(yazi) || /; [\wçğıöşüÇĞİÖŞÜ]|; ?['"`]$|^[}`]; [^`]/.test(yazi) && !/\\\\;|[a-z-]+: ?[^;çğıöşü ]{1,40};/.test(yazi)) bulunan.push(`${relative(KOK, yol)}:${kaynak.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${yazi.slice(0, 90)}`);
                }
                ts.forEachChild(n, gez);
            };
            gez(kaynak);
            return bulunan;
        });
        expect(hatalar).toEqual([]);
    });
});
