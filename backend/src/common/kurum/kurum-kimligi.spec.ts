import * as fs from 'fs';
import * as path from 'path';
import { beyazlaKarsitlik } from '../../../../frontend/lib/renk';
import { birlestir, DEFAULT_GOVERNANCE_CONFIG, setActiveGovernanceConfig } from '../governance-config.types';
import { karistir, karsitlik, koyuZeminde } from '../renk';
import { gorseliDenetle, kimligiDenetle, kurumIciAdres, kurumSimgesi, kurumTemasi } from './kurum-kimligi';

const KOK = path.join(__dirname, '../../../..');
const png = (en: number, boy: number) => { const b = Buffer.alloc(24); b[0] = 0x89; b.writeUInt32BE(en, 16); b.writeUInt32BE(boy, 20); return b; };
const kimlik = (alanlar: object) => birlestir(DEFAULT_GOVERNANCE_CONFIG, { identity: alanlar }).identity;
const kur = (alanlar: object) => setActiveGovernanceConfig(birlestir(DEFAULT_GOVERNANCE_CONFIG, { identity: alanlar }));

describe('Kurum kimliği', () => {
    afterEach(() => setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG));

    it('rengin tonları kendisinden hesaplanır, koyu temada yazı okunur kalır', () => {
        expect(karistir('#009c45', '#000000', 0.22)).toBe('#007a36');
        expect(koyuZeminde('#009c45', '#111827')).toBe('#009c45');
        expect(karsitlik('#0b2a5b', '#111827')).toBeLessThan(2);
        expect(karsitlik(koyuZeminde('#0b2a5b', '#111827'), '#111827')).toBeGreaterThanOrEqual(4.5);
        expect(kurumTemasi('#0b2a5b')).toContain('--kurum:11 42 91;');
    });

    it('ekran ile sunucu renk okunurluğunu aynı hesaplar', () => {
        for (const r of ['#009c45', '#0b2a5b', '#ffcc00', '#ffffff']) expect(beyazlaKarsitlik(r)).toBeCloseTo(karsitlik(r, '#ffffff'), 6);
    });

    it('beyaz yazının okunmadığı renk, bozuk kod, yanlış uzantı ve sunucuda olmayan dosya kabul edilmez', () => {
        expect(() => kimligiDenetle(kimlik({}))).not.toThrow();
        expect(() => kimligiDenetle(kimlik({ primaryColor: '#ffcc00' }))).toThrow('çok açık');
        expect(() => kimligiDenetle(kimlik({ primaryColor: 'red;}' }))).toThrow('#009c45');
        expect(() => kimligiDenetle(kimlik({ emailDomains: ['kurum'] }))).toThrow('kurum.com.tr');
        expect(() => kimligiDenetle(kimlik({ emailDomains: ['a.com', 'a.com'] }))).toThrow('iki kez');
        expect(() => kimligiDenetle(kimlik({ logoFile: '../../.env' }))).toThrow('sunucuda yok');
    });

    it('bulanık, kare olmayan ya da okunamayan görsel yüklenmez', () => {
        expect(() => gorseliDenetle('logo', png(428, 103))).not.toThrow();
        expect(() => gorseliDenetle('simge', png(256, 256))).not.toThrow();
        expect(() => gorseliDenetle('logo', png(80, 20))).toThrow('bulanık');
        expect(() => gorseliDenetle('simge', png(428, 103))).toThrow('kare');
        expect(() => gorseliDenetle('logo', Buffer.from('metin'))).toThrow('okunamadı');
    });

    it('logosu değişen kurumda eski simge kalmaz, baş harfler yazılır', () => {
        expect(kurumSimgesi().tur).toBe('image/png');
        kur({ logoFile: 'yeni.png', companyFullName: 'İpek <b> Tasarruf Finansman AŞ', primaryColor: '#0b2a5b' });
        const { tur, icerik } = kurumSimgesi();
        expect(tur).toBe('image/svg+xml');
        expect(icerik.toString()).toContain('>İB<');
        expect(icerik.toString()).toContain('#0b2a5b');
    });

    it('kurum içi adres uzantının tamamıyla eşleşir', () => {
        kur({ emailDomains: ['kurum.com.tr'] });
        expect(kurumIciAdres(' Ali@KURUM.com.tr ')).toBe(true);
        for (const a of ['ali@sahtekurum.com.tr', 'ali@kurum.com.tr.kotu.com', 'ali@x@kurum.com.tr', 'kurum.com.tr', null]) expect(kurumIciAdres(a)).toBe(false);
        kur({ emailDomains: [] });
        expect(kurumIciAdres('ali@kurum.com.tr')).toBe(false);
    });

    it('kurumun adı, logosu ve rengi ekranlara elle yazılmaz', () => {
        const gez = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? gez(path.join(d, e.name)) : /\.(tsx?|css)$/.test(e.name) ? [path.join(d, e.name)] : []));
        const bulunan = ['app', 'components', 'lib', 'hooks', 'context'].flatMap(d => gez(path.join(KOK, 'frontend', d)))
            .filter(f => /Emlak ?Katılım|EMLAK KATILIM|#009c45|#007a36|["'/]logo\.png/i.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(KOK, f));
        expect(bulunan).toEqual([]);
    });
});
