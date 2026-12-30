import type { PrismaClient } from '@prisma/client';
import { geciciVeritabani } from '../../../test/gecici-veritabani';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { DEFAULT_GOVERNANCE_CONFIG, setActiveGovernanceConfig } from '../../common/governance-config.types';
import { NumaraService } from '../../common/numara/numara.service';
import { ayEkle } from '../../control/kontrol';
import * as ekran from '../../../../frontend/lib/evren-sabitleri';
import * as hesap from './evren-hesabi';
import { DUZEYLER, ETKINLIKLER, evreniHesapla, haritaSeviyesi, puanla, type Sinyaller } from './evren-hesabi';
import { EvrenService } from './evren.service';

const K = DEFAULT_GOVERNANCE_CONFIG.evrenRiski;
const orta = { maliEtki: 'Orta', suistimal: 'Orta', islemHacmi: 'Orta', karmasiklik: 'Orta', kritiklik: 'Orta', calisanSayisi: 30, degisim: null, kontrolEtkinligi: 'Orta' };
const bos: Sinyaller = { acikBulgu: {}, kapananBulgu: {}, etkinOlmayanKontrol: 0, riskUyarisi: 0 };
const toplam = (p: ReturnType<typeof puanla>) => p!.dokum.reduce((t, s) => t + s.puan, 0);

describe('Birimin risk puanı', () => {
    it('doğal risk etkenlerin ağırlıklı ortalaması, kalan risk kontrol etkinliği kadarıdır', () => {
        const p = puanla(orta, bos, K)!;
        expect([p.dogal, p.dogalDuzey, p.puan, p.seviye]).toEqual([67, 'Orta', 47, 'Orta']);
        expect(p.dokum.at(-1)).toEqual({ ad: 'Kontrol Etkinliği', deger: 'Orta', puan: -20 });
    });

    it('bulgu, kontrol ve uyarı puana kendi sınırına kadar eklenir; puan 100 olur, aşmaz', () => {
        const s: Sinyaller = { acikBulgu: { Kritik: 1, Orta: 4 }, kapananBulgu: { Kritik: 1, 'Düşük': 7 }, etkinOlmayanKontrol: 1, riskUyarisi: 0 };
        const p = puanla(orta, s, K)!;
        expect(p.dokum.slice(-3)).toEqual([
            { ad: 'Açık Bulgular', deger: '1 kritik, 4 orta (en çok 20 puan)', puan: 20 }, { ad: 'Son 3 Yılda Kapanan Bulgular', deger: '1 kritik', puan: 3 }, { ad: 'Etkin Olmayan Kontroller', deger: '1 kontrol', puan: 5 },
        ]);
        expect([p.puan, p.seviye]).toEqual([75, 'Yüksek']);
        const yuksek = puanla({ ...orta, maliEtki: 'Yüksek', suistimal: 'Yüksek', islemHacmi: 'Yüksek', karmasiklik: 'Yüksek', kritiklik: 'Yüksek', kontrolEtkinligi: 'Zayıf', degisim: 'Yönetici' }, { ...s, etkinOlmayanKontrol: 9, riskUyarisi: 9 }, K)!;
        expect([yuksek.puan, yuksek.seviye, yuksek.dokum.at(-1)!.ad]).toEqual([100, 'Kritik', '100 Puan Sınırı']);
    });

    it('dökümün toplamı her durumda puana eşittir', () => {
        for (const maliEtki of DUZEYLER) for (const islemHacmi of DUZEYLER) for (const karmasiklik of DUZEYLER) for (const kontrolEtkinligi of ETKINLIKLER) for (const degisim of ['Program', null]) for (const calisanSayisi of [null, 5, 500]) {
            const p = puanla({ maliEtki, suistimal: 'Orta', islemHacmi, karmasiklik, kritiklik: 'Yüksek', calisanSayisi, degisim, kontrolEtkinligi }, { ...bos, acikBulgu: { 'Yüksek': 2 }, riskUyarisi: 2 }, K)!;
            expect(toplam(p)).toBe(p.puan);
            expect(p.puan).toBeGreaterThanOrEqual(0); expect(p.puan).toBeLessThanOrEqual(100);
        }
    });

    it('eksik değerlendirmede puan yoktur; yazılmayan çalışan sayısı ortalamayı düşürmez', () => {
        expect(puanla({ ...orta, maliEtki: null }, bos, K)).toBeNull();
        expect(puanla({ ...orta, kontrolEtkinligi: null }, bos, K)).toBeNull();
        expect(puanla({ ...orta, calisanSayisi: null }, bos, K)!.dogal).toBe(67);
        expect(puanla({ ...orta, calisanSayisi: 0 }, bos, K)!.dogal).toBeLessThan(67);
    });

    it('ağırlık ve sınır değişikliği puanı ve seviyeyi değiştirir', () => {
        const d = { ...orta, maliEtki: 'Yüksek' };
        expect(puanla(d, bos, { ...K, agirliklar: { ...K.agirliklar, maliEtki: 10 } })!.puan).toBeGreaterThan(puanla(d, bos, K)!.puan);
        expect(puanla(orta, bos, { ...K, seviyeEsikleri: { ...K.seviyeEsikleri, Orta: 50 } })!.seviye).toBe('Düşük');
        expect(haritaSeviyesi('Yüksek', 'Zayıf', K)).toBe('Kritik');
        expect(haritaSeviyesi('Düşük', 'Güçlü', K)).toBe('Düşük');
    });
});

describe('Denetim evreni', () => {
    let db: PrismaClient, kapat: () => Promise<void>, servis: EvrenService, sube: string, orgSube: string;
    const kayit = { createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) } as any;
    const MUDUR = rolKullanicisi('TEFTIS_KURULU_MUDURU', { id: 'mudur' }), MUFETTIS = rolKullanicisi('MUFETTIS', { id: 'mufettis' });
    const deger = { ...orta, degisim: [] as string[], degerlendirmeNotu: null, elleSeviye: null, elleGerekce: null };
    const denetim = (id: string, ek: object = {}) => db.audit.create({ data: { id, auditCode: id.toUpperCase(), title: id, type: 'Şube Denetimi', status: 'Tamamlandı', startDate: '2025-01-01', auditableUnitId: sube, actualEndDate: new Date('2025-03-01'), ...ek } });
    const oku = async () => (await evreniHesapla(db, { id: sube }))[0];

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('evren'));
        servis = new EvrenService(db as any, kayit, new NumaraService(db as any, kayit));
        servis.onModuleInit();
        await db.user.createMany({ data: ['mudur', 'mufettis'].map(id => ({ id, username: id, displayName: id })) });
        orgSube = (await db.orgUnit.create({ data: { name: 'Kadıköy Şubesi', code: 'KADIKÖY-ŞB', type: 'Şube' } })).id;
        const diger = await db.orgUnit.create({ data: { name: 'Kadıköy Bölge Müdürlüğü', code: 'KDB', type: 'Müdürlük' } });
        await servis.birimleriEkle({ birimler: [orgSube, diger.id] });
        sube = (await db.auditableUnit.findFirstOrThrow({ where: { orgUnitId: orgSube } })).id;
    }, 60_000);
    afterAll(() => kapat());
    afterEach(async () => { await db.audit.deleteMany(); await db.finding.deleteMany(); await db.uyari.deleteMany(); setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG); });

    it('birimler organizasyondan eklenir, kısaltmaları çakışmaz, ikinci kez eklenmez', async () => {
        expect((await db.auditableUnit.findMany({ orderBy: { name: 'asc' } })).map(b => [b.name, b.code])).toEqual([['Kadıköy Bölge Müdürlüğü', 'KDB'], ['Kadıköy Şubesi', 'KAD']]);
        await expect(servis.birimleriEkle({ birimler: [orgSube] })).rejects.toThrow('zaten var');
        const { id } = await servis.konuEkle({ name: 'Kadro ve Ücret Yönetimi' });
        expect((await db.auditableUnit.findUniqueOrThrow({ where: { id } })).code).toBe('KVÜY');
        await expect(servis.konuEkle({ name: 'kadıköy şubesi' })).rejects.toThrow('adında bir birim');
        await servis.islem(id, { islem: 'SIL', not: 'Yanlış açılmış kayıt' }, MUDUR);
    });

    it('değerlendirme puanı ve seviyeyi verir; elle seçilen seviye gerekçe ister', async () => {
        expect(await oku()).toMatchObject({ seviye: null, degerlendirmeBekliyor: true, aralik: null });
        await expect(servis.degerlendir(sube, { ...deger, elleSeviye: 'Kritik', elleGerekce: 'kısa' }, MUDUR)).rejects.toThrow('en az 10 karakter');
        await servis.degerlendir(sube, deger, MUDUR);
        expect(await oku()).toMatchObject({ seviye: 'Orta', degerlendirmeBekliyor: false, degerlendiren: 'mudur', aralik: 3 });
        await servis.degerlendir(sube, { ...deger, elleSeviye: 'Kritik', elleGerekce: 'Şube müdürü iki kez değişti' }, MUDUR);
        expect(await oku()).toMatchObject({ seviye: 'Kritik', aralik: DEFAULT_GOVERNANCE_CONFIG.samplingAndRisk.auditFrequencyYears['Yüksek'].branch });
        await expect(servis.degerlendir(sube, deger, MUFETTIS)).rejects.toMatchObject({ status: 403 });
        await servis.degerlendir(sube, deger, MUDUR);
    });

    it('son denetim güvence veren denetimlerden gelir; danışmanlık, takip ve soruşturma sayılmaz', async () => {
        await denetim('d1'); await denetim('d2', { type: 'Soruşturma', actualEndDate: new Date('2026-01-01') }); await denetim('d3', { type: 'Danışmanlık Denetimi', actualEndDate: new Date('2026-02-01') });
        const b = await oku();
        expect([b.sonDenetim!.no, b.siradakiDenetim]).toEqual(['D1', ayEkle(new Date('2025-03-01'), 36)]);
        await db.auditableUnit.update({ where: { id: sube }, data: { oncekiDenetim: new Date('2025-09-01'), denetimAraligi: 1 } });
        expect(await oku()).toMatchObject({ sonDenetim: { no: null, tarih: new Date('2025-09-01') }, siradakiDenetim: ayEkle(new Date('2025-09-01'), 12) });
        await db.auditableUnit.update({ where: { id: sube }, data: { oncekiDenetim: null, denetimAraligi: null } });
    });

    it('gizli bulgu ve gizli denetim puana girmez; açık bulgu girer', async () => {
        const once = (await oku()).hesap!.puan;
        await denetim('g', { status: 'Devam Ediyor', isConfidential: true }); await denetim('a', { status: 'Devam Ediyor' });
        await db.finding.create({ data: { title: 'Gizli denetimde', risk: 'Kritik', status: 'Takipte', auditId: 'g', department: 'Kadıköy Şubesi' } });
        await db.finding.create({ data: { title: 'Gizli', risk: 'Kritik', status: 'Takipte', auditId: 'a', isConfidential: true } });
        await db.finding.create({ data: { title: 'Taslak', risk: 'Kritik', status: 'Taslak', auditId: 'a' } });
        expect((await oku()).hesap!.puan).toBe(once);
        await db.finding.create({ data: { title: 'Açık', risk: 'Yüksek', status: 'Takipte', auditId: 'a' } });
        expect((await oku()).hesap!.puan).toBe(once + 6);
    });

    it('envanterden alınan kontrol bağlanır; etkin değilse puanı artırır; tekrar alınmaz', async () => {
        const once = (await oku()).hesap!.puan;
        const k = await db.controlItem.create({ data: { code: 'KNT-1', title: 'Yetki kontrolü', department: 'Kadıköy Şubesi', processName: 'Tahsisat', riskTitle: 'Yetkisiz onay', likelihood: 4, impact: 5, sonTestSonucu: 'ETKIN_DEGIL' } });
        expect((await oku()).hesap!.puan).toBe(once + 5);
        expect(await servis.kontrolleriAl(sube, { kaynak: 'ENVANTER', secilenler: [k.id] })).toEqual({ eklenen: 1 });
        expect((await oku()).hesap!.puan).toBe(once + 5);
        await expect(servis.kontrolleriAl(sube, { kaynak: 'ENVANTER', secilenler: [k.id] })).rejects.toThrow('zaten var');
        expect((await servis.alinabilir(sube)).envanter).toMatchObject([{ kod: 'KNT-1', ekli: true }]);
        const [satir] = await servis.kontroller(sube);
        expect(satir).toMatchObject({ code: 'K-01', name: 'Yetki kontrolü', surec: 'Tahsisat', risk: { code: 'R-01', olasilik: 4, etki: 5 }, controlItem: { code: 'KNT-1' } });
    });

    it('kullanılmış kontrol listeden kalkar ve geri alınır, kullanılmamış olan silinir', async () => {
        const { id: surec } = await servis.surecKaydet(null, sube, { name: 'Teslimat' });
        const { id: risk } = await servis.riskKaydet(null, surec, { name: 'Geç teslim', olasilik: 3, etki: 4 });
        const a = await servis.kontrolKaydet(null, risk, { name: 'A' }), b = await servis.kontrolKaydet(null, risk, { name: 'B' });
        await denetim('t', { status: 'Devam Ediyor' });
        await db.finding.create({ data: { title: 'F', risk: 'Orta', status: 'Taslak', auditId: 't', controlId: a.id } });
        expect(await servis.ogeKaldir('kontrol', b.id)).toEqual({ silindi: true });
        expect(await servis.ogeKaldir('surec', surec)).toEqual({ silindi: false });
        expect((await servis.surecler(sube)).some(s => s.id === surec)).toBe(false);
        await servis.ogeGeriAl('surec', surec);
        expect((await servis.surecler(sube)).find(s => s.id === surec)!.risks[0].controls.map(c => c.id)).toEqual([a.id]);
    });

    it('denetimi olan birim silinmez; açık denetim varken pasife alınmaz; organizasyonda pasifse etkinleşmez', async () => {
        await denetim('x', { status: 'Devam Ediyor' });
        await expect(servis.islem(sube, { islem: 'SIL', not: 'Gerekçe yeterince uzun' }, MUDUR)).rejects.toThrow();
        await expect(servis.islem(sube, { islem: 'PASIFE_AL', not: 'Şube kapatılıyor' }, MUDUR)).rejects.toThrow('1 açık denetimi var');
        await db.audit.update({ where: { id: 'x' }, data: { status: 'Tamamlandı' } });
        await servis.islem(sube, { islem: 'PASIFE_AL', not: 'Şube kapatılıyor' }, MUDUR);
        await expect(servis.surecKaydet(null, sube, { name: 'Yeni' })).rejects.toThrow('pasif');
        await db.orgUnit.update({ where: { id: orgSube }, data: { isActive: false } });
        await expect(servis.islem(sube, { islem: 'ETKINLESTIR' }, MUDUR)).rejects.toThrow('organizasyon yapısında pasif');
        await db.orgUnit.update({ where: { id: orgSube }, data: { isActive: true } });
        await servis.islem(sube, { islem: 'ETKINLESTIR' }, MUDUR);
        expect((await oku()).status).toBe('Aktif');
    });
});

it.each(['DUZEYLER', 'ETKINLIKLER', 'SEVIYELER', 'DEGISIMLER', 'KONU'] as const)('%s ekranda ve sunucuda aynıdır', ad => expect(ekran[ad]).toEqual(hesap[ad]));
