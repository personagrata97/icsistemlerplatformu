import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { BOLUM_KODLARI, bolumuGorur, bolumuYonetir } from './bilgi-bankasi';
import { DocumentsService } from './documents.service';

const kisi = (rol: string) => ({ ...rolKullanicisi(rol), displayName: 'Mert Yıldız' });
const pdf = { originalname: 'Yönetmelik.pdf', buffer: Buffer.from('%PDF-1.7 deneme'), size: 15, mimetype: 'text/html' } as any;

describe('Bilgi bankası', () => {
    let dizin: string, cwd: string;
    beforeEach(() => { cwd = process.cwd(); dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'belge-')); process.chdir(dizin); });
    afterEach(() => { process.chdir(cwd); fs.rmSync(dizin, { recursive: true, force: true }); });

    const kur = () => {
        const belgeler: any[] = [], gecmis: any[] = [];
        const prisma: any = {
            aiDocument: {
                findMany: async ({ where }: any) => belgeler.filter(b => b.category === where.category), findUnique: async ({ where }: any) => belgeler.find(b => b.id === where.id) ?? null,
                create: async ({ data }: any) => { const b = { id: `b${belgeler.length + 1}`, version: 1, uploadedAt: new Date(), ...data }; belgeler.push(b); return b; },
                update: async ({ where, data }: any) => Object.assign(belgeler.find(b => b.id === where.id), data),
                delete: async ({ where }: any) => belgeler.splice(belgeler.findIndex(b => b.id === where.id), 1),
            },
            documentHistory: {
                create: async ({ data }: any) => { gecmis.unshift(data); return data; }, findMany: async () => gecmis,
                findFirst: async ({ where }: any) => gecmis.find(g => g.version === where.version) ?? null,
            },
            $transaction: async (isler: Promise<any>[]) => Promise.all(isler),
        };
        const kayitlar = { createLog: jest.fn(async (_: any) => undefined) };
        return { belgeler, kayitlar, servis: new DocumentsService(prisma, { hazirla: jest.fn(async () => undefined) } as any, kayitlar as any) };
    };

    it('her modül yalnız kendi bölümünü ve ortak bölümleri görür, başkasının belgesini yönetemez', () => {
        const gorulen = (rol: string) => BOLUM_KODLARI.filter(b => bolumuGorur(b, kisi(rol)));
        expect(gorulen(ROL.MUFETTIS)).toEqual(['MEVZUAT', 'DIGER_BIRIMLER', 'TEFTIS_KURULU', 'TEMPLATES', 'IC_KONTROL', 'RISK_YONETIMI', 'MASAK_UYUM']);
        expect(gorulen(ROL.RISK_UZMANI)).toEqual(['MEVZUAT', 'DIGER_BIRIMLER', 'RISK_YONETIMI', 'RISK_SABLON']);
        expect(gorulen(ROL.UYUM_UZMANI)).toEqual(['MEVZUAT', 'DIGER_BIRIMLER', 'MASAK_UYUM', 'MASAK_SABLON']);
        expect(bolumuYonetir('MASAK_UYUM', kisi(ROL.MUFETTIS))).toBe(false);
        expect(bolumuYonetir('RISK_YONETIMI', kisi(ROL.MUFETTIS))).toBe(false);
        // İç Kontrol raporu bilgi bankasının bölümü değildir.
        expect(bolumuGorur('IC_KONTROL_RAPOR', kisi(ROL.MUFETTIS))).toBe(false);
        expect(bolumuGorur('constructor', kisi(ROL.MUFETTIS))).toBe(false);
    });

    it('göremeyeceği belge "bulunamadı" döner; listesi, dosyası, sürümleri ve silinmesi kapalıdır', async () => {
        const { servis } = kur(), mudur = kisi(ROL.TEFTIS_MUDURU), risk = kisi(ROL.RISK_UZMANI);
        const { id } = await servis.ekle(pdf, { bolum: 'TEFTIS_KURULU' }, mudur);
        await expect(servis.liste('TEFTIS_KURULU', risk)).rejects.toThrow('görme yetkiniz yok');
        await Promise.all([servis.dosya(id, undefined, false, risk), servis.surumler(id, risk), servis.sil(id, 'Gerekçe yeterli', risk)].map(is => expect(is).rejects.toThrow('Belge bulunamadı.')));
        await expect(servis.ekle(pdf, { bolum: 'TEFTIS_KURULU' }, risk)).rejects.toThrow('ilgili birim yönetir');
    });

    it('dosya türü tarayıcının bildirdiğinden değil uzantıdan yazılır, uydurma uzantı reddedilir', async () => {
        const { servis, belgeler } = kur(), u = kisi(ROL.TEFTIS_MUDURU);
        await servis.ekle(pdf, { bolum: 'MEVZUAT', ad: ' Tasarruf Finansman Yönetmeliği ' }, u);
        expect(belgeler[0]).toMatchObject({ title: 'Tasarruf Finansman Yönetmeliği', mimeType: 'application/pdf', fileName: 'Yönetmelik.pdf' });
        await expect(servis.ekle({ ...pdf, buffer: Buffer.from('MZ') }, { bolum: 'MEVZUAT' }, u)).rejects.toThrow();
        await expect(servis.ekle({ ...pdf, originalname: 'x.html' }, { bolum: 'MEVZUAT' }, u)).rejects.toThrow();
        await expect(servis.ekle(undefined, { bolum: 'MEVZUAT' }, u)).rejects.toThrow('Dolu bir dosya seçin.');
    });

    it('yeni sürüm eskisini saklar; eski sürüm indirilir, silinince bütün dosyalar gider', async () => {
        const { servis, kayitlar } = kur(), u = kisi(ROL.TEFTIS_MUDURU);
        const { id } = await servis.ekle(pdf, { bolum: 'MEVZUAT' }, u);
        const ilk = (await servis.dosya(id, undefined, false, u)).yol;
        expect(await servis.yeniSurum(id, { ...pdf, originalname: 'Yönetmelik 2.pdf' }, 'Madde 5 değişti', u)).toMatchObject({ surum: 2, dosyaAdi: 'Yönetmelik 2.pdf' });
        expect((await servis.surumler(id, u)).map(s => [s.surum, s.not])).toEqual([[2, 'Madde 5 değişti'], [1, null]]);
        expect((await servis.dosya(id, 1, false, u)).yol).toBe(ilk);
        await expect(servis.dosya(id, 9, false, u)).rejects.toThrow('dosyası bulunamadı');
        await servis.sil(id, 'Yürürlükten kalktı', u);
        expect(fs.readdirSync(path.join(dizin, 'uploads', 'documents'))).toEqual([]);
        expect(kayitlar.createLog).toHaveBeenLastCalledWith(expect.objectContaining({ details: 'Yönetmelik. Gerekçe: Yürürlükten kalktı' }));
    });
});
