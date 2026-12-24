import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

/**
 * Ekranlar ortak bileşenlerden kurulur. Her satır, henüz çevrilmemiş elle yazılmış parçaların sayısıdır.
 * Sayı büyüyemez; azaldığında buradaki sınır da aynı değere indirilir.
 */
const SINIRLAR: Record<string, [RegExp, number]> = {
    'arama metni': [/searchPlaceholder=|<SearchInput\b/g, 57],
    'filtre alanı': [/\bid: '[^']+', label: '[^']+', accessor|^\s*accessor:/gm, 93],
    'renk kodu': [/#[0-9a-fA-F]{6}\b/g, 125],
    'başlık etiketi': [/<h[1-3]\b/g, 61],
    'renkli etiket': [/rounded-full[^"`']*\b(?:bg|text)-(?:red|amber|emerald|blue|green|indigo|purple|orange|rose|sky|teal|violet|yellow)-\d+/g, 13],
    'tarih biçimi': [/toLocaleDateString\(|toLocaleString\('tr-TR', *\{/g, 11],
    'renk geçişi': [/bg-gradient-to/g, 8],
    'ham düğme': [/<button\b/g, 24],
    'ham giriş, seçim ve metin kutusu': [/<(?:input|select|textarea)\b/g, 1],
    'ham tablo': [/<table\b/g, 4],
    'tarayıcı ipucu': [/<(?:div|span|button|a|td|th|p|svg|li)\b[^>]*\stitle=/g, 8],
    'elle pencere': [/fixed inset-0/g, 0],
    'tarayıcı uyarısı': [/\b(?:window\.)?(?:confirm|alert)\(["'`]/g, 0],
    'punto': [/text-\[\d+px\]/g, 1],
    'eş aralıklı yazı': [/font-mono/g, 0],
};

const KOK = join(__dirname, '../../../frontend');
const dosyalar = ['app', 'components'].flatMap(k => readdirSync(join(KOK, k), { recursive: true, withFileTypes: true }))
    .filter(d => d.isFile() && d.name.endsWith('.tsx'))
    .map(d => join((d as any).parentPath ?? (d as any).path, d.name))
    .filter(y => !relative(KOK, y).startsWith(join('components', 'ui')));
const icerikler = dosyalar.map(y => readFileSync(y, 'utf8'));

describe('Ortak bileşenler', () => {
    it.each(Object.entries(SINIRLAR))('elle yazılmış %s artmaz', (_ad, [desen, sinir]) => {
        expect(icerikler.reduce((t, i) => t + (i.match(desen)?.length ?? 0), 0)).toBe(sinir);
    });
});
