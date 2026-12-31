import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

/**
 * Ekranlar ortak bileşenlerden kurulur. Her satır, henüz çevrilmemiş elle yazılmış parçaların sayısıdır.
 * Sayı büyüyemez; azaldığında buradaki sınır da aynı değere indirilir.
 */
const SINIRLAR: Record<string, [RegExp, number]> = {
    'arama metni': [/searchPlaceholder=|<SearchInput\b/g, 1],
    'filtre alanı': [/\bid: '[^']+', label: '[^']+', accessor|^\s*accessor:/gm, 6],
    'renk kodu': [/#[0-9a-fA-F]{6}\b/g, 2],
    'başlık etiketi': [/<h[1-3]\b/g, 12],
    'renkli etiket': [/rounded-full[^"`']*\b(?:bg|text)-(?:red|amber|emerald|blue|green|indigo|purple|orange|rose|sky|teal|violet|yellow)-\d+/g, 1],
    'tarih biçimi': [/toLocaleDateString\(|toLocaleString\('tr-TR', *\{/g, 6],
    'renk geçişi': [/bg-gradient-to/g, 0],
    'ham düğme': [/<button\b/g, 11],
    'ham giriş, seçim ve metin kutusu': [/<(?:input|select|textarea)\b/g, 1],
    'ham tablo': [/<table\b/g, 0],
    'elle pencere': [/fixed inset-0/g, 0],
    'tarayıcı uyarısı': [/\b(?:window\.)?(?:confirm|alert)\(["'`]/g, 0],
    'punto': [/text-\[\d+px\]/g, 0],
    'eş aralıklı yazı': [/font-mono/g, 0],
    // Panoya kopyalama yalnızca KopyalaDugmesi ile yapılır.
    'kopyalama': [/panoyaKopyala|navigator\.clipboard/g, 0],
};

const KOK = join(__dirname, '../../../frontend');
const tumDosyalar = ['app', 'components'].flatMap(k => readdirSync(join(KOK, k), { recursive: true, withFileTypes: true }))
    .filter(d => d.isFile() && d.name.endsWith('.tsx'))
    .map(d => join((d as any).parentPath ?? (d as any).path, d.name));
const dosyalar = tumDosyalar.filter(y => !relative(KOK, y).startsWith(join('components', 'ui')));
const icerikler = dosyalar.map(y => readFileSync(y, 'utf8'));

describe('Ortak bileşenler', () => {
    it.each(Object.entries(SINIRLAR))('elle yazılmış %s artmaz', (_ad, [desen, sinir]) => {
        expect(icerikler.reduce((t, i) => t + (i.match(desen)?.length ?? 0), 0)).toBe(sinir);
    });

    it('sayı kartının rengi neyi saydığını gösterir, sayıya göre değişmez', () => {
        const desen = /\b(?:tone=\{|anlam: )[^}\n]*(?:length|[cC]ount|[sS]ayi|> 0)[^}\n]*\?/;
        expect(tumDosyalar.filter(y => desen.test(readFileSync(y, 'utf8'))).map(y => relative(KOK, y))).toEqual([]);
    });

    it('sayı kartları telefonda da yan yana durur', () => {
        const desen = /grid-cols-1[^"\n]*"[^\n]*\n(?:[^\n]*\n)?[^\n]*<StatCard/;
        expect(tumDosyalar.filter(y => desen.test(readFileSync(y, 'utf8'))).map(y => relative(KOK, y))).toEqual([]);
    });

    it('tarayıcı ipucu kullanılmaz; ipucu Tooltip ile verilir', () => {
        const desen = /<(?!iframe)[a-z][a-z0-9]*\b(?:[^>{]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*?\stitle=/;
        const bulunan = tumDosyalar.filter(y => desen.test(readFileSync(y, 'utf8'))).map(y => relative(KOK, y));
        expect(bulunan).toEqual([]);
    });

    it('belge yalnızca sunucudaki ortak belge motoruyla çizilir', () => {
        const lib = readdirSync(join(KOK, 'lib')).filter(d => d.endsWith('.ts')).map(d => join(KOK, 'lib', d));
        expect([...tumDosyalar, ...lib].filter(y => /(from |import\(|require\()['"](jspdf|jspdf-autotable|docx|pdfmake)['"]/.test(readFileSync(y, 'utf8'))).map(y => relative(KOK, y))).toEqual([]);
    });

    it('kapanabilen her ortak bileşen nedenini ister', () => {
        const desen = /disabled\?: boolean/;
        const izinli = [join('components', 'ui', 'Tooltip.tsx')];
        expect(tumDosyalar.filter(y => desen.test(readFileSync(y, 'utf8'))).map(y => relative(KOK, y)).filter(y => !izinli.includes(y))).toEqual([]);
    });
});
