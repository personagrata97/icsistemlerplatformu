import { SamplingService } from './sampling.service';

const user = { id: 'u1', displayName: 'Müfettiş', username: 'mufettis' };
const csv = (n: number) => ({ originalname: 'evren.csv', buffer: Buffer.from(['No;Tutar', ...Array.from({ length: n }, (_, i) => `${i + 1};${(i + 1) * 10}`)].join('\n')) }) as any;

function kur(satirlar: any[] = []) {
    let kayit: any;
    const prisma: any = {
        audit: { findUnique: jest.fn().mockResolvedValue({ status: 'Devam Ediyor', isDeleted: false }) },
        auditSample: {
            create: jest.fn(async ({ data }) => (kayit = { id: 's1', findingId: null, audit: { status: 'Devam Ediyor' }, ...data })),
            findFirst: jest.fn(async () => kayit),
            update: jest.fn(async ({ data }) => (kayit = { ...kayit, ...data })),
        },
    };
    const log = { createLog: jest.fn() };
    const servis = new SamplingService(
        prisma, { evreniSakla: jest.fn().mockResolvedValue({ id: 'w1' }) } as any, log as any,
        { olustur: jest.fn().mockResolvedValue({ satirlar, kapsamDisi: 0 }) } as any,
    );
    return { servis, prisma, log };
}
const ayar = { auditId: 'a1', title: 'Evren', method: 'Rastgele', sampleSize: 20 } as any;

describe('SamplingService', () => {
    it('dosyadan seçer, seçim aynı dosyayla doğrulanır, farklı dosyayla doğrulanmaz', async () => {
        const { servis } = kur();
        const s = await servis.createFromFile(ayar, csv(200), user);
        expect(s.populationSize).toBe(200);
        expect(JSON.parse(s.selectedItems as string)).toHaveLength(20);
        expect((await servis.verifySelection('s1', csv(200), user)).verified).toBe(true);
        expect((await servis.verifySelection('s1', csv(201), user)).verified).toBe(false);
    });

    it('verisi eksik kayıt varken sapma oranı üretmez', async () => {
        const satir = (sonuc: string, i: number) => ({ 'Sözleşme No': `S${i}`, 'Sözleşme Tutarı (TL)': i, 'Kural Kontrol Sonucu': sonuc });
        const { servis } = kur([satir('AYKIRI', 1), satir('VERİ EKSİK', 2), satir('UYGUN', 3)]);
        const s = await servis.createFromDatabase({ ...ayar, sourceTable: 'SOZLESME' }, user);
        expect(s.deviationsFound).toBe(1);
        expect(s.upperDeviationRate).toBeUndefined();
        expect(s.testResult).toContain('1 kayıtta karar için gereken veri eksik');
    });

    it('yalnızca aykırılar istenip bulunamazsa evrenden seçmek yerine bildirir', async () => {
        const { servis } = kur([{ 'Sözleşme No': 'S1', 'Kural Kontrol Sonucu': 'UYGUN' }]);
        await expect(servis.createFromDatabase({ ...ayar, sourceTable: 'SOZLESME', onlyViolations: true }, user)).rejects.toThrow('aykırı kayıt bulunamadı');
    });

    it('üst sapma sınırı tolere edilebilir oranı aşarsa kabul etmez', () => {
        const { servis } = kur();
        const ornek = { populationSize: 10000, sampleSize: 59, method: 'Rastgele', confidenceLevel: 95, errorRate: 5 };
        expect(servis.degerlendir(ornek, 0)).toMatchObject({ kabul: true, sampleAdequacy: 'Yeterli' });
        expect(servis.degerlendir(ornek, 1).kabul).toBe(false);
        expect(servis.degerlendir({ ...ornek, method: 'Yargısal' }, 0)).toMatchObject({ kabul: null, upperDeviationRate: null });
    });

    it('istatistiksel sonuca aykırı kanaat gerekçe ister ve gerçek kullanıcıyla kaydedilir', async () => {
        const { servis, log } = kur();
        await servis.createFromFile(ayar, csv(200), user);
        await expect(servis.recordResults('s1', { deviationsFound: 5, conclusions: 'Kabul' }, user)).rejects.toThrow('gerekçenizi');
        const s = await servis.recordResults('s1', { deviationsFound: 5 }, user);
        expect(s.conclusions).toBe('Red');
        expect(log.createLog).toHaveBeenLastCalledWith(expect.objectContaining({ user: 'Müfettiş' }));
    });

    it('kaydedilmiş sonuç yalnızca gerekçeyle değişir, önceki sonuç kayda yazılır', async () => {
        const { servis, prisma, log } = kur();
        await servis.createFromFile(ayar, csv(200), user);
        await servis.recordResults('s1', { deviationsFound: 5 }, user);
        await expect(servis.recordResults('s1', { deviationsFound: 4 }, user)).rejects.toThrow('en az 10 karakterlik gerekçe');
        await servis.recordResults('s1', { deviationsFound: 4, gerekce: 'Bir kayıt iki kez sayılmış.' }, user);
        expect(log.createLog.mock.calls.at(-1)[0].details).toContain('Önceki: 5 sapma');
        expect(prisma).toBeTruthy();
    });

    it('kapalı denetimde örneklem oluşturulamaz', async () => {
        const { servis, prisma } = kur();
        prisma.audit.findUnique.mockResolvedValue({ status: 'Tamamlandı', isDeleted: false });
        await expect(servis.createFromFile(ayar, csv(10), user)).rejects.toThrow('Tamamlandı');
    });
});
