import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { buildContentDisposition } from './file-disposition.util';
import { donemYaz, tarihSaatYaz, tarihYaz } from './tarih';

describe('Tarih yazımı', () => {
    it('sunucunun saat diliminden bağımsız, Türkiye saatine göre yazar', () => {
        expect(tarihYaz(new Date('2026-12-25T21:30:00Z'))).toBe('26.12.2026');
        expect(tarihSaatYaz(new Date('2026-12-25T21:30:00Z'))).toBe('26.12.2026 00:30');
        expect(tarihYaz('2026-03-05')).toBe('05.03.2026');
    });

    it('boş ve geçersiz tarihte yazı üretmez', () => {
        expect(tarihYaz(null)).toBeNull();
        expect(tarihSaatYaz('bozuk')).toBeNull();
        expect(donemYaz(null, null)).toBeNull();
        expect(donemYaz('2026-01-01', null)).toBe('01.01.2026');
    });
});

it('indirilen dosyanın yalın harfli adında alt çizgi olmaz', () => {
    const baslik = buildContentDisposition('ŞUB-2026-03 - Çalışma Kâğıdı.pdf');
    expect(baslik).toContain('filename="SUB-2026-03 - Calisma Kagidi.pdf"');
    expect(decodeURIComponent(baslik.split("UTF-8''")[1])).toBe('ŞUB-2026-03 - Çalışma Kâğıdı.pdf');
});

it('sunucuda tarih yalnızca bu dosyadan yazılır', () => {
    const kok = join(__dirname, '..');
    const elle = readdirSync(kok, { recursive: true }).map(String)
        .filter(y => y.endsWith('.ts') && !y.endsWith('.spec.ts') && y !== join('common', 'tarih.ts'))
        .filter(y => /toLocaleDateString\('tr|dateStyle|timeStyle/.test(readFileSync(join(kok, y), 'utf8')));
    expect(elle).toEqual([]);
});
