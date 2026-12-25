import { PrismaService } from '../common/prisma.service';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { DENETIM } from './denetim-durumu';
import { SamplingService } from './sampling.service';
import { INCELEME_SONUCU } from './sampling/orneklem-sonucu';

const dosya = (n: number) => ({ originalname: 'evren.csv', buffer: Buffer.from(['Sözleşme No;Şube;Tutar', ...Array.from({ length: n }, (_, i) => `S-${i + 1};${i % 2 ? 'Kadıköy' : 'Beşiktaş'};${(i + 1) * 10}`)].join('\n')) }) as Express.Multer.File;
const mufettis = rolKullanicisi('MUFETTIS', { id: 'm1', displayName: 'Mert Yıldız' });
const baska = rolKullanicisi('MUFETTIS', { id: 'm2', displayName: 'Başka Müfettiş' });
const secim = { kaynak: 'DOSYA' as const, auditId: 'a1', title: 'Cayma kayıtları', method: 'Rastgele' as const, sampleSize: 5 };

describe('Örnekleme', () => {
    let db: PrismaService, kapat: () => Promise<void>, servis: SamplingService;
    const kayitlar = { createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) };
    const evren = { olustur: jest.fn() };
    const bulgular = { createFinding: jest.fn() };
    const isaretle = (id: string, sonuclar: (keyof typeof INCELEME_SONUCU)[]) => servis.incele(id, { kayitlar: sonuclar.map((sonuc, i) => ({ sira: i + 1, sonuc, aciklama: sonuc === 'UYGUN' ? null : 'Belge imzasız' })) }, mufettis);

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('orneklem'));
        for (const id of ['m1', 'm2']) await db.user.create({ data: { id, username: id, displayName: id, email: `${id}@ornek.test`, passwordHash: 'x' } as any });
        await db.audit.create({ data: { id: 'a1', title: 'Kadıköy Şubesi Denetimi', type: 'Şube Denetimi', startDate: '2026-12-01', endDate: '2026-12-31', auditCode: 'ŞUB-1', status: DENETIM.SAHADA, teamMembers: { create: { userId: 'm1', rol: 'MUFETTIS' } } } as any });
        servis = new SamplingService(db, { evreniSakla: jest.fn().mockResolvedValue({ id: null }) } as any, kayitlar as any, evren as any, bulgular as any);
    }, 60_000);
    afterAll(() => kapat());
    beforeEach(() => jest.clearAllMocks());

    it('önizleme filtreden sonra kalan kayıtları ve sütun özetini verir', async () => {
        const o = await servis.onizle({ kaynak: 'DOSYA', rules: [{ type: 'filter', column: 'Şube', operator: '=', degerler: ['Kadıköy'] }] }, dosya(100));
        expect(o).toMatchObject({ toplam: 100, kalan: 50 });
        expect(o.kolonlar.find(k => k.ad === 'Tutar')).toMatchObject({ tur: 'sayi', toplam: 25500, grup: 50 });
    });

    it('görevli olmayan kişi örneklem oluşturamaz ve göremediği denetimin sayısını almaz', async () => {
        await expect(servis.olustur(secim, dosya(50), baska)).rejects.toThrow(/görevli değilsiniz|bulunamadı/);
        await servis.olustur(secim, dosya(50), mufettis);
        const gizli = await db.audit.update({ where: { id: 'a1' }, data: { isConfidential: true } as any }).then(() => servis.listele({}, baska));
        expect(gizli.sayilar.toplam).toBe(gizli.items.length);
        await db.audit.update({ where: { id: 'a1' }, data: { isConfidential: false } as any });
    });

    it('kayıtlar tek tek incelenir, sonuç inceleme bitince kaydedilir, yeniden açma gerekçe ister', async () => {
        const { id } = await servis.olustur(secim, dosya(50), mufettis);
        await expect(servis.sonucKaydet(id, { kanaat: 'Red' }, mufettis)).rejects.toThrow('5 kayıt henüz incelenmedi');
        await expect(servis.incele(id, { kayitlar: [{ sira: 1, sonuc: 'AYKIRI' }] }, mufettis)).rejects.toThrow('neden aykırı');
        await expect(servis.incele(id, { kayitlar: [{ sira: 9, sonuc: 'UYGUN' }] }, mufettis)).rejects.toThrow('9. kayıt yok');
        const ara = await isaretle(id, ['AYKIRI', 'UYGUN']);
        expect(ara).toMatchObject({ incelenen: 2, deviationsFound: 1, sonuc: { oneri: null } });
        expect(kayitlar.createLog.mock.calls.at(-1)[0].details).toMatch(/Sözleşme No S-\d+: Aykırı \(Belge imzasız\)/);
        const son = await isaretle(id, ['AYKIRI', 'UYGUN', 'UYGUN', 'UYGUN', 'UYGUN']);
        expect(son.sonuc.oneri).toBe('Red');
        await expect(servis.sonucKaydet(id, { kanaat: 'Kabul' }, mufettis)).rejects.toThrow('Farklı bir kanaat');
        expect(await servis.sonucKaydet(id, { kanaat: 'Red' }, mufettis)).toMatchObject({ status: 'Tamamlandı', conclusions: 'Red', incelenebilir: false });
        await expect(isaretle(id, ['UYGUN'])).rejects.toThrow('yeniden açın');
        await expect(servis.islem(id, { islem: 'YENIDEN_AC' }, mufettis)).rejects.toThrow('en az 10');
        expect(await servis.islem(id, { islem: 'YENIDEN_AC', not: 'Bir kayıt yanlış işaretlenmiş' }, mufettis)).toMatchObject({ status: 'İnceleniyor', conclusions: null, incelenen: 5 });
        expect((await servis.incele(id, { kayitlar: [{ sira: 1, sonuc: null }] }, mufettis)).incelenen).toBe(4);
    });

    it('bulgu aykırı kayıtları gerekçesiyle taşır; bulguya bağlı örneklem yeniden açılmaz', async () => {
        const { id } = await servis.olustur(secim, dosya(50), mufettis);
        await isaretle(id, ['AYKIRI', 'INCELENEMEDI', 'UYGUN', 'UYGUN', 'UYGUN']);
        await servis.sonucKaydet(id, { kanaat: 'Red' }, mufettis);
        bulgular.createFinding.mockRejectedValueOnce(new Error('olmadı'));
        await expect(servis.islem(id, { islem: 'BULGU_OLUSTUR' }, mufettis)).rejects.toThrow('olmadı');
        expect((await servis.getById(id, mufettis)).status).toBe('Tamamlandı');
        const f = await db.finding.create({ data: { title: 'x', code: 'KAD-1', auditId: 'a1', risk: 'Orta', status: 'Taslak', description: '' } as any });
        bulgular.createFinding.mockResolvedValue(f);
        await servis.islem(id, { islem: 'BULGU_OLUSTUR' }, mufettis);
        const metin = bulgular.createFinding.mock.calls.at(-1)[0].description;
        expect(metin).toMatch(/1\. Sözleşme No S-\d+: Belge imzasız\n2\. Sözleşme No/);
        await expect(servis.islem(id, { islem: 'YENIDEN_AC', not: 'Yeniden bakılacak' }, mufettis)).rejects.toThrow('KAD-1');
    });

    it('parasal birimde hatalı tutar istenir ve kaydın tutarını aşamaz', async () => {
        const { id } = await servis.olustur({ ...secim, method: 'Parasal Birim', tutarKolonu: 'Tutar', tolereTutar: 1000 }, dosya(50), mufettis);
        const o = await servis.getById(id, mufettis);
        expect(o.parametreler).toMatchObject({ evrenTutari: 12750, tolereTutar: 1000 });
        const yaz = (hataliTutar?: number) => servis.incele(id, { kayitlar: [{ sira: 1, sonuc: 'AYKIRI', aciklama: 'Fazla yazılmış', hataliTutar }] }, mufettis);
        await expect(yaz()).rejects.toThrow('Hatalı tutar');
        await expect(yaz(999999)).rejects.toThrow('Hatalı tutar');
        expect((await yaz(5)).kayitlar[0].hataliTutar).toBe(5);
    });

    it('seçim aynı dosyayla doğrulanır, farklı dosyayla doğrulanmaz', async () => {
        const { id } = await servis.olustur({ ...secim, sampleSize: 20 }, dosya(200), mufettis);
        expect((await servis.dogrula(id, dosya(200), mufettis)).verified).toBe(true);
        expect((await servis.dogrula(id, dosya(201), mufettis)).verified).toBe(false);
    });

    it('sistemdeki kayıtlarda tarama sonucu ayrı yazılır, aykırı çıkan kayıt müfettiş bakmadan incelenmiş sayılmaz, yalnız aykırı seçimi evrene genellenmez', async () => {
        const satir = (sonuc: string, i: number) => ({ 'Sözleşme No': `S${i}`, 'Sözleşme Tutarı (TL)': i, 'Kural Kontrol Sonucu': sonuc, 'Tespit Edilen Kural İhlali': sonuc === 'AYKIRI' ? 'Üst sınır aşıldı' : '', 'Eksik Veri': '' });
        evren.olustur.mockResolvedValue({ satirlar: [satir('AYKIRI', 1), satir('VERİ EKSİK', 2), satir('UYGUN', 3)], kapsamDisi: 1 });
        const s = { ...secim, kaynak: 'SISTEM' as const, sourceTable: 'SOZLESME' as const };
        const tum = await servis.getById((await servis.olustur(s, undefined, mufettis)).id, mufettis);
        expect(tum).toMatchObject({ sampleSize: 3, incelenen: 0, deviationsFound: 0 });
        expect(tum.sonuc.tarama).toBe('Sözleşme taramasında 3 kaydın tamamı kurala göre denetlendi: 1 kayıt aykırı, 1 kayıtta karar için gereken bilgi eksik. 1 kayıt kuralın kapsamı dışında kaldı.');
        const { sira } = tum.kayitlar.find(k => k.veri['Kural Kontrol Sonucu'] === 'AYKIRI')!;
        await expect(servis.incele(tum.id, { kayitlar: [{ sira, sonuc: 'UYGUN' }] }, mufettis)).rejects.toThrow('taramada aykırı çıktı');
        expect(await servis.incele(tum.id, { kayitlar: [{ sira, sonuc: 'UYGUN', aciklama: 'Ek protokolle süre uzatılmış' }] }, mufettis)).toMatchObject({ incelenen: 1, deviationsFound: 0 });
        const ozel = await servis.getById((await servis.olustur({ ...s, kapsam: 'AYKIRI_EKSIK' }, undefined, mufettis)).id, mufettis);
        expect(ozel).toMatchObject({ sampleSize: 2, method: 'Yargısal' });
        evren.olustur.mockResolvedValue({ satirlar: [satir('UYGUN', 3)], kapsamDisi: 0 });
        await expect(servis.olustur({ ...s, kapsam: 'AYKIRI' }, undefined, mufettis)).rejects.toThrow('aykırı kayıt çıkmadı');
    });

    it('kontrol sıklığının en az sayısı hesaplanan büyüklüğün altına inmeyi önler', () => {
        expect(servis.buyukluk({ guvenDuzeyi: 80, kabulSiniri: 50, siklik: 'Günlük', evren: 300 })).toMatchObject({ kayit: 25, enAzKayit: 25 });
        expect(servis.buyukluk({ guvenDuzeyi: 95, kabulSiniri: 5, evren: 10 }).kayit).toBe(10);
        expect(() => servis.buyukluk({ guvenDuzeyi: 95, parasal: true })).toThrow('kabul sınırını');
    });

    it('kapalı denetimde örneklem oluşturulamaz', async () => {
        await db.audit.update({ where: { id: 'a1' }, data: { status: DENETIM.TAMAMLANDI } });
        await expect(servis.olustur(secim, dosya(10), mufettis)).rejects.toThrow('Tamamlandı');
    });
});
