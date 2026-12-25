import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { bozukAdiDuzelt, onekiyleBul, yuklenenDosyaAdi } from './yuklenen-dosya';

const bozuk = (ad: string) => Buffer.from(ad, 'utf8').toString('latin1');

describe('Yüklenen dosya adları', () => {
    it('bozulmuş Türkçe adı düzeltir, sağlam ada dokunmaz', () => {
        expect(bozukAdiDuzelt(bozuk('Şube Tahsisat Prosedürü.pdf'))).toBe('Şube Tahsisat Prosedürü.pdf');
        for (const ad of ['Şube Tahsisat Prosedürü.pdf', 'Rapor 2026.docx', 'Änderung.pdf']) expect(bozukAdiDuzelt(ad)).toBe(ad);
    });

    it('klasör yolunu ve yasak karakterleri addan atar', () => {
        expect(yuklenenDosyaAdi({ originalname: '..\\..\\gizli/rapor:1.pdf' })).toBe('rapor-1.pdf');
        expect(yuklenenDosyaAdi({})).toBe('dosya');
    });

    it('eski dosyayı yalnız kendi önekiyle bulur', () => {
        const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'pharos-'));
        const cwd = jest.spyOn(process, 'cwd').mockReturnValue(kok);
        fs.mkdirSync(path.join(kok, 'uploads', 'documents'), { recursive: true });
        fs.writeFileSync(path.join(kok, 'uploads', 'documents', '17981-72-Prosedür.pdf'), '');
        expect(onekiyleBul('documents', `17981-72-${bozuk('Prosedür.pdf')}`)).toBe('17981-72-Prosedür.pdf');
        expect(onekiyleBul('documents', '17981-73-Prosedür.pdf')).toBeNull();
        expect(onekiyleBul('documents', 'Prosedür.pdf')).toBeNull();
        cwd.mockRestore();
        fs.rmSync(kok, { recursive: true });
    });
});
