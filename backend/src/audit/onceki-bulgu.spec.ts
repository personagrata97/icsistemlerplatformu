import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { ROL } from '../auth/permission-catalog';
import { FindingService } from './finding.service';
import { BULGU } from './finding-workflow';

describe('Sorumlu birim ve tekrar eden bulgu', () => {
    let db: any, kapat: () => Promise<void>, bulgular: FindingService;
    const mufettis = rolKullanicisi(ROL.MUFETTIS, { id: 'yeni' });
    const denetim = (id: string, ek = {}) => db.audit.create({ data: { id, title: `Denetim ${id}`, type: 'Süreç Denetimi', status: 'Devam Ediyor', startDate: '2026-01-01', department: 'Operasyon', ...ek } });
    const eski = (id: string, title: string, ek = {}) => db.finding.create({ data: { id, code: `OPR-${id}`, auditId: 'gecen', title, risk: 'Orta', status: BULGU.TAMAMLANDI, department: 'Operasyon', ...ek } });
    const yeni = (ek = {}) => bulgular.createFinding({ auditId: 'bu', title: 'Kasa sayım tutanakları eksik', risk: 'Orta', ...ek }, mufettis);

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('onceki-bulgu'));
        let no = 0;
        bulgular = new FindingService(db, { createLog: jest.fn() } as any, {} as any, {} as any, { sonraki: async () => `OPR-2026-${++no}` } as any);
        await db.user.create({ data: { id: 'yeni', username: 'yeni', displayName: 'Mert', passwordHash: 'x' } });
        await db.orgUnit.createMany({ data: [{ code: 'OPR', name: 'Operasyon', type: 'Müdürlük' }, { code: 'KAD', name: 'Kadıköy', type: 'Şube' }, { code: 'ESK', name: 'Eski Birim', type: 'Müdürlük', isActive: false }] });
        await Promise.all([denetim('bu', { teamMembers: { create: { userId: 'yeni', rol: 'EKIP_UYESI' } } }), denetim('gecen'), denetim('gizli', { isConfidential: true })]);
        await Promise.all([
            eski('1', 'Kasa sayım tutanakları imzasız'), eski('2', 'Personel eğitimi eksik'), eski('3', 'Kasa sayım farkı', { status: BULGU.TASLAK }),
            eski('4', 'Kasa sayım tutanakları yok', { auditId: 'gizli' }), eski('5', 'Kasa sayım tutanakları yok', { department: 'Kadıköy' }),
        ]);
    });
    afterAll(() => kapat());

    it('görevli müfettiş birimin eski bulgularını görür, benzer başlık işaretlenir, taslak ve gizli kayıt çıkmaz', async () => {
        const l = await bulgular.oncekiBulgular({ auditId: 'bu', baslik: 'Kasa sayım tutanakları eksik' }, mufettis);
        expect(l.map(b => [b.id, b.benzer]).sort()).toEqual([['1', true], ['2', false]]);
        expect((await bulgular.oncekiBulgular({ auditId: 'bu', birim: 'Kadıköy' }, mufettis)).map(b => b.id)).toEqual(['5']);
        await expect(bulgular.oncekiBulgular({ auditId: 'gecen' }, mufettis)).rejects.toThrow('görevli değilsiniz');
    });

    it('benzer başlık bulguyu kendiliğinden tekrar eden yapmaz; seçilen önceki bulgu saklanır ve bulguda görünür', async () => {
        expect(await yeni()).toMatchObject({ isRecurring: false, recurringFindingId: null, department: 'Operasyon' });
        const b = await yeni({ isRecurring: true, recurringFindingId: '1' });
        expect(b).toMatchObject({ isRecurring: true, recurringFindingId: '1' });
        await expect(yeni({ isRecurring: true, recurringFindingId: '4' })).rejects.toThrow('önceki bulgu bulunamadı');
        expect(await bulgular.updateFinding(b.id, { isRecurring: false }, mufettis)).toMatchObject({ isRecurring: false, recurringFindingId: null });
    });

    it('sorumlu birim seçilebilir ve değişir, organizasyonda olmayan ya da pasif birim kabul edilmez', async () => {
        const b = await yeni({ department: 'Kadıköy' });
        expect(b.department).toBe('Kadıköy');
        expect(await bulgular.updateFinding(b.id, { department: 'Operasyon' }, mufettis)).toMatchObject({ department: 'Operasyon' });
        for (const birim of ['Eski Birim', 'Olmayan']) await expect(bulgular.updateFinding(b.id, { department: birim }, mufettis)).rejects.toThrow('organizasyon yapısında');
    });

    it('dayanak eklenir, yinelenemez, çıkarılır; başka denetimin bulgusunda ve sonuçlanan bulguda değişmez', async () => {
        const b = await yeni(), d = await db.companyDocument.create({ data: { kod: 'PRS-01', ad: 'Kasa Prosedürü', tur: 'Prosedür', versiyon: '1.0', yururlukTarihi: new Date() } });
        await bulgular.dayanakEkle(b.id, { dokumanId: d.id, aciklama: 'Madde 5' }, mufettis);
        await expect(bulgular.dayanakEkle(b.id, { dokumanId: d.id, aciklama: 'Madde 5' }, mufettis)).rejects.toThrow('zaten var');
        const [kayit] = await bulgular.dayanaklar(b.id, mufettis);
        expect(kayit).toMatchObject({ kod: 'PRS-01', aciklama: 'Madde 5' });
        await expect(bulgular.dayanaklar('1', mufettis)).rejects.toThrow('Bulgu bulunamadı');
        await db.finding.update({ where: { id: b.id }, data: { status: BULGU.TAMAMLANDI } });
        await expect(bulgular.dayanakCikar(b.id, kayit.id, mufettis)).rejects.toThrow('değiştirilemez');
        await db.finding.update({ where: { id: b.id }, data: { status: BULGU.TASLAK } });
        await bulgular.dayanakCikar(b.id, kayit.id, mufettis);
        expect(await bulgular.dayanaklar(b.id, mufettis)).toEqual([]);
    });
});
