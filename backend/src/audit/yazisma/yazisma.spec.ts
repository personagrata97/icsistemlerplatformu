import * as fs from 'fs';
import * as path from 'path';
import { geciciVeritabani } from '../../../test/gecici-veritabani';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';
import { DEFAULT_GOVERNANCE_CONFIG, setActiveGovernanceConfig } from '../../common/governance-config.types';
import { KANIT_UZANTILARI, KanitService } from '../../common/kanit/kanit.service';
import { klasorAdresi } from '../../common/ortak-klasor';
import type { PrismaService } from '../../common/prisma.service';
import { CommunicationService } from '../communication.service';
import { DENETIM } from '../denetim-durumu';
import { denetimKanitlariniSil } from '../finding-cleanup';
import { FindingService } from '../finding.service';
import { DenetimEpostasiService } from './denetim-epostasi.service';
import { KanitAktarimiService } from './kanit-aktarimi.service';
import { DenetimKlasoruService } from './denetim-klasoru.service';

const kokler = (sharedFolders: string[]) => setActiveGovernanceConfig({ ...DEFAULT_GOVERNANCE_CONFIG, identity: { ...DEFAULT_GOVERNANCE_CONFIG.identity, sharedFolders } });
const eml = (kimlik: string, ekAdi = 'tutanak.pdf', ek = '%PDF-1.4 tutanak') => ({
    originalname: 'Kasa sayımı.eml',
    buffer: Buffer.from(['From: "Burak Şahin" <burak@kurum.com.tr>', 'To: mert@kurum.com.tr', 'Subject: Kasa sayimi', `Message-ID: <${kimlik}>`, 'Date: Mon, 02 Mar 2026 10:00:00 +0300', 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary=s', '',
        '--s', 'Content-Type: text/plain; charset=utf-8', '', 'Tutanak ektedir.', '--s', 'Content-Type: application/octet-stream', `Content-Disposition: attachment; filename="${ekAdi}"`, 'Content-Transfer-Encoding: base64', '', Buffer.from(ek).toString('base64'), '--s--', ''].join('\r\n')),
}) as Express.Multer.File;

describe('Denetime eklenen e-postalar ve klasör bağlantıları', () => {
    let db: PrismaService, kapat: () => Promise<void>, epostalar: DenetimEpostasiService, klasorler: DenetimKlasoruService;
    const kayitlar = { createLog: jest.fn(), getHistoryOf: async () => new Map() } as any, dosyalar = path.resolve('uploads/evidence');
    const mufettis = rolKullanicisi(ROL.MUFETTIS, { id: 'mufettis', displayName: 'Mert' }), baska = rolKullanicisi(ROL.MUFETTIS, { id: 'baska', displayName: 'Baska' }), mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur', displayName: 'Ayşe' });
    const var_ = async (id: string) => fs.existsSync(path.join(dosyalar, (await db.denetimEpostasi.findUniqueOrThrow({ where: { id } })).dosya));

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('yazisma'));
        for (const id of ['mufettis', 'baska', 'mudur']) await db.user.create({ data: { id, username: id, displayName: id } });
        for (const id of ['d', 'd2']) await db.audit.create({ data: { id, title: id, type: 'SUREC', status: DENETIM.SAHADA, startDate: '2026-01-01', teamMembers: { create: { userId: 'mufettis', rol: 'EKIP_UYESI' } } } });
        await db.finding.create({ data: { id: 'b', auditId: 'd', title: 'Kasa farkı', risk: 'Orta', status: 'Taslak' } });
        await db.finding.create({ data: { id: 'b2', auditId: 'd2', title: 'Başka', risk: 'Orta', status: 'Taslak' } });
        const kanitlar = new KanitService(db, kayitlar, { create: jest.fn() } as any);
        kanitlar.kaynakTanimla('BULGU', { gorur: async () => true, kararYetkisi: 'AUDIT:FINDING_SUPERVISE', kayit: async () => null });
        const yazismalar = new CommunicationService(db, kayitlar), bulgular = new FindingService(db, kayitlar, {} as any, kanitlar, {} as any);
        epostalar = new DenetimEpostasiService(db, yazismalar, new KanitAktarimiService(db, bulgular, {} as any), kayitlar);
        klasorler = new DenetimKlasoruService(db, yazismalar, kayitlar);
    });
    afterAll(async () => {
        for (const e of [...await db.denetimEpostasi.findMany({ select: { dosya: true } }), ...(await db.evidence.findMany()).map(k => ({ dosya: k.dosyaId! }))]) fs.rmSync(path.join(dosyalar, e.dosya), { force: true });
        setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG);
        await kapat();
    });

    it('gönderen, tarih, metin ve ekler dosyadan okunur, özgün dosya aynen iner', async () => {
        const { id } = await epostalar.ekle('d', eml('m1@k'), mufettis);
        expect(await epostalar.liste('d', mufettis)).toEqual([expect.objectContaining({ konu: 'Kasa sayimi', gonderen: 'Burak Şahin (burak@kurum.com.tr)', alicilar: 'mert@kurum.com.tr', ekSayisi: 1 })]);
        expect(await epostalar.ayrinti('d', id, mufettis)).toMatchObject({ metin: 'Tutanak ektedir.', ekler: [{ ad: 'tutanak.pdf', boyut: 16 }], bulgular: [{ id: 'b' }], adimlar: [], silinebilir: true });
        expect((await epostalar.dosya('d', id, mufettis)).icerik).toEqual(eml('m1@k').buffer);
        expect((await epostalar.ek('d', id, 0, mufettis)).icerik.toString()).toBe('%PDF-1.4 tutanak');
        await expect(epostalar.ek('d', id, 5, mufettis)).rejects.toThrow('eki bulunamadı');
    });

    it('aynı e-posta bir denetime iki kez eklenmez, başka denetime eklenir', async () => {
        await expect(epostalar.ekle('d', eml('m1@k'), mufettis)).rejects.toThrow('daha önce eklenmiş');
        const sonuc = await Promise.allSettled([epostalar.ekle('d2', eml('m1@k'), mufettis), epostalar.ekle('d2', eml('m1@k'), mufettis)]);
        expect(sonuc.map(s => s.status).sort()).toEqual(['fulfilled', 'rejected']);
    });

    it('denetimde görevli olmayan ekleyemez ve silemez, başka denetimin adresinden de açamaz', async () => {
        const { id } = await db.denetimEpostasi.findFirstOrThrow({ where: { auditId: 'd' } });
        await expect(epostalar.ekle('d', eml('m9@k'), baska)).rejects.toThrow();
        await expect(epostalar.sil('d', id, 'Yanlış eklendi.', baska)).rejects.toThrow();
        await expect(epostalar.ayrinti('d2', id, mufettis)).rejects.toThrow('E-posta bulunamadı');
        await expect(epostalar.dosya('d2', id, mufettis)).rejects.toThrow('E-posta bulunamadı');
    });

    it('program dosyası olan ek inmez ve kanıt olmaz', async () => {
        const { id } = await epostalar.ekle('d', eml('m2@k', 'fatura.exe', 'MZ'), mufettis);
        await expect(epostalar.ek('d', id, 0, mufettis)).rejects.toThrow();
        await expect(epostalar.kanitYap('d', id, { bulguId: 'b', ek: 0 }, mufettis)).rejects.toThrow();
        await expect(epostalar.ekle('d', { originalname: 'a.msg', buffer: Buffer.from('MZ') } as any, mufettis)).rejects.toThrow('bir e-posta değil');
    });

    it('e-posta ya da eki bulguya kanıt olur, e-posta silinince kanıt kalır', async () => {
        const { id } = await epostalar.ekle('d', eml('m3@k'), mufettis);
        await epostalar.kanitYap('d', id, { bulguId: 'b' }, mufettis);
        await epostalar.kanitYap('d', id, { bulguId: 'b', ek: 0 }, mufettis);
        await expect(epostalar.kanitYap('d', id, { bulguId: 'b2' }, mufettis)).rejects.toThrow('bu denetimde yok');
        const { dosya } = await db.denetimEpostasi.findUniqueOrThrow({ where: { id } });
        await epostalar.sil('d', id, 'Yanlış denetime eklendi.', mufettis);
        expect(fs.existsSync(path.join(dosyalar, dosya))).toBe(false);
        const kanitlar = await db.evidence.findMany({ where: { kaynakId: 'b' }, orderBy: { createdAt: 'asc' } });
        expect(kanitlar.map(k => [k.ad, k.kaynagi])).toEqual([['Kasa sayımı.eml', 'Burak Şahin (burak@kurum.com.tr)'], ['tutanak.pdf', 'Burak Şahin (burak@kurum.com.tr)']]);
        expect(kanitlar.every(k => fs.existsSync(path.join(dosyalar, k.dosyaId!)))).toBe(true);
        expect(kayitlar.createLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'E-posta silindi', details: expect.stringContaining('Yanlış denetime eklendi.') }));
    });

    it('tamamlanan denetimden e-posta silinmez, klasör değişmez', async () => {
        const { id } = await db.denetimEpostasi.findFirstOrThrow({ where: { auditId: 'd' } });
        await db.audit.update({ where: { id: 'd' }, data: { status: DENETIM.TAMAMLANDI } });
        await expect(epostalar.sil('d', id, 'Artık gerekmiyor.', mudur)).rejects.toThrow('silinemez');
        expect((await epostalar.ayrinti('d', id, mufettis)).silinebilir).toBe(false);
        kokler(['\\\\sunucu\\Teftis']);
        await expect(klasorler.ekle('d', { ad: 'A', adres: '\\\\sunucu\\Teftis\\a' }, mufettis)).rejects.toThrow('değiştirilemez');
        await db.audit.update({ where: { id: 'd' }, data: { status: DENETIM.SAHADA } });
        expect(await var_(id)).toBe(true);
    });

    it('denetim kalıcı silinirken e-postaların dosyaları da silinecekler arasındadır', async () => {
        const beklenen = (await db.denetimEpostasi.findMany({ where: { auditId: 'd2' } })).map(e => e.dosya);
        expect(beklenen).toHaveLength(1);
        expect(await denetimKanitlariniSil(db as any, ['d2'])).toEqual(expect.arrayContaining(beklenen));
    });

    it('bağlantı yalnızca kurumun ortak klasörlerine verilir', async () => {
        kokler([]);
        await expect(klasorler.ekle('d', { ad: 'A', adres: '\\\\sunucu\\Teftis' }, mufettis)).rejects.toThrow('tanımlı değil');
        kokler(['\\\\sunucu\\Teftis', 'https://kurum.sharepoint.com/sites/teftis']);
        const ekle = (adres: string, kim: any = mufettis) => klasorler.ekle('d', { ad: 'Kasa', adres }, kim);
        expect((await ekle('"\\\\SUNUCU\\teftis\\2027\\Kadıköy Şubesi\\"')).adres).toBe('\\\\SUNUCU\\teftis\\2027\\Kadıköy Şubesi');
        expect((await ekle('https://kurum.sharepoint.com/sites/teftis/Belgeler?id=1')).adres).toContain('id=1');
        for (const adres of ['\\\\sunucu\\TeftisEski\\a', '\\\\baska\\Teftis', 'https://kurum.sharepoint.com.kotu.com/sites/teftis/a', 'https://kurum.sharepoint.com/sites/teftis/../ozel']) await expect(ekle(adres)).rejects.toThrow('ortak klasörlerinde değil');
        for (const adres of ['K:\\Teftis', 'http://kurum.sharepoint.com/sites/teftis', 'javascript:alert(1)', 'file://sunucu/Teftis', '\\\\sunucu\\Teftis\\..\\Ozel', 'https://a:b@kurum.sharepoint.com/sites/teftis']) await expect(ekle(adres)).rejects.toThrow();
        await expect(ekle('\\\\sunucu\\teftis\\2027\\kadıköy şubesi')).rejects.toThrow('adıyla ekli');
        await expect(ekle('\\\\sunucu\\Teftis\\b', baska)).rejects.toThrow();
        expect(await klasorler.liste('d', mufettis)).toMatchObject({ duzenlenebilir: true, items: [{ ad: 'Kasa' }, { ad: 'Kasa' }] });
    });

    it('klasör adresi tek biçime getirilir', () => {
        expect(klasorAdresi(' \\\\s\\p\\ ')).toBe('\\\\s\\p');
        expect(() => klasorAdresi('\\\\s')).toThrow('geçerli bir klasör adresi değil');
    });

    it('ekrandaki kanıt dosyası türleri sunucuyla aynıdır', () => {
        const ekran = fs.readFileSync(path.resolve('../frontend/lib/kanit-api.ts'), 'utf8').match(/KANIT_DOSYALARI = '([^']+)'/)![1].split(',');
        expect(ekran).toEqual(KANIT_UZANTILARI);
    });
});
