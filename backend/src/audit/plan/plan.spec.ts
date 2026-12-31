import { ROL } from '../../auth/permission-catalog';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { PLAN, PLAN_AKISI, PlanBaglami } from './plan-akisi';
import { planaAlmaNedenleri, planFarki, planGerceklesmesi } from './plan-hesap';
import { PlanService } from './plan.service';

const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur' });
const gozetmen = rolKullanicisi(ROL.GOZETIM, { id: 'gozetmen' });
const mufettis = rolKullanicisi(ROL.MUFETTIS, { id: 'mufettis' });
const birim = rolKullanicisi(ROL.BIRIM, { id: 'birim' });

describe('Plan akışı', () => {
    const baglam = (ek: Partial<PlanBaglami> = {}): PlanBaglami => ({
        durum: PLAN.TASLAK, satirSayisi: 3, eksikSatir: 0, gonderenId: null, onaylayanlar: ['mudur'], belgeVar: false, acikSurumVar: false, ...ek,
    });
    const adlar = (b: PlanBaglami, k: any) => PLAN_AKISI.sunulan(b, k, null).map(i => i.islem);
    const engel = (b: PlanBaglami, k: any, islem: string) => PLAN_AKISI.sunulan(b, k, null).find(i => i.islem === islem)?.engel;

    it('planı gözetim sorumlusu ve müdür hazırlar; müfettiş ve birim işlem yapamaz', () => {
        expect(adlar(baglam(), gozetmen)).toEqual(['SIL', 'ONAYA_GONDER']);
        for (const durum of Object.values(PLAN)) {
            expect(adlar(baglam({ durum }), mufettis)).toEqual([]);
            expect(adlar(baglam({ durum }), birim)).toEqual([]);
        }
    });

    it('boş ya da eksik plan onaya gönderilemez', () => {
        expect(engel(baglam({ satirSayisi: 0 }), gozetmen, 'ONAYA_GONDER')).toContain('en az bir denetim');
        expect(engel(baglam({ eksikSatir: 2 }), gozetmen, 'ONAYA_GONDER')).toContain('2 denetimin tarihi');
        expect(engel(baglam({ onaylayanlar: ['mudur'] }), mudur, 'ONAYA_GONDER')).toContain('başka bir yetkili yok');
        expect(engel(baglam(), gozetmen, 'ONAYA_GONDER')).toBeNull();
    });

    it('onaya gönderen kişi planı onaylayamaz ve iade edemez; yalnızca geri çekebilir', () => {
        const b = baglam({ durum: PLAN.ONAYDA, gonderenId: 'mudur', belgeVar: true });
        expect(adlar(b, mudur)).toEqual(['GERI_CEK', 'ONAYLA']);
        expect(engel(b, mudur, 'ONAYLA')).toContain('başka bir yetkili');
        expect(() => PLAN_AKISI.denetle('ONAYLA', b, mudur, null, undefined, 'Planın')).toThrow('başka bir yetkili');
    });

    it('imzalı belge yüklenmeden onay verilemez; gözetim sorumlusu hiç onaylayamaz', () => {
        const b = baglam({ durum: PLAN.ONAYDA, gonderenId: 'gozetmen' });
        expect(engel(b, mudur, 'ONAYLA')).toContain('imzalı plan belgesini');
        expect(engel({ ...b, belgeVar: true }, mudur, 'ONAYLA')).toBeNull();
        expect(() => PLAN_AKISI.denetle('ONAYLA', { ...b, gonderenId: 'mudur', belgeVar: true }, gozetmen, null, undefined, 'Planın')).toThrow('yapamazsınız');
    });

    it('onaylı planda yalnızca gerekçeli revizyon açılır; aynı anda ikinci revizyon açılmaz', () => {
        const b = baglam({ durum: PLAN.ONAYLANDI });
        expect(adlar(b, gozetmen)).toEqual(['REVIZYON']);
        expect(() => PLAN_AKISI.denetle('REVIZYON', b, gozetmen, null, 'kısa', 'Planın')).toThrow('en az 10 karakter');
        expect(engel({ ...b, acikSurumVar: true }, gozetmen, 'REVIZYON')).toContain('başka bir sürüm');
        expect(adlar(baglam({ durum: PLAN.KALKTI }), mudur)).toEqual([]);
    });
});

describe('Plan hesapları', () => {
    const satir = (lineKey: string, ek: object = {}) => ({
        lineKey, title: `Denetim ${lineKey}`, unitName: 'Birim', auditType: 'Birim Denetimi', year: 2027, startDate: new Date('2027-03-01'), endDate: new Date('2027-03-31'), plannedDays: 20, ...ek,
    });

    it('sürüm farkı: eklenen, çıkarılan ve hangi alanı değişen', () => {
        const fark = planFarki([satir('a'), satir('b'), satir('c')], [satir('a'), satir('b', { startDate: new Date('2027-05-01'), plannedDays: 25 }), satir('d')]);
        expect(fark.eklenen.map(s => s.lineKey)).toEqual(['d']);
        expect(fark.cikarilan.map(s => s.lineKey)).toEqual(['c']);
        expect(fark.degisen.map(d => [d.yeni.lineKey, d.alanlar])).toEqual([['b', ['startDate', 'plannedDays']]]);
    });

    it('gerçekleşme: iptal edilen sayılmaz; hesaplanacak denetim yoksa oran boştur', () => {
        const d = (status: string | null) => ({ audit: status ? { status } : null });
        expect(planGerceklesmesi([d('Tamamlandı'), d('Devam Ediyor'), d(null), d('İptal Edildi')])).toEqual({ planlanan: 3, tamamlanan: 1, acilan: 2, oran: 33 });
        expect(planGerceklesmesi([d('İptal Edildi')]).oran).toBeNull();
        expect(planGerceklesmesi([]).oran).toBeNull();
    });

    it('plana alma nedenleri birimin kayıtlarından çıkarılır', () => {
        const b = { seviye: 'Düşük' as const, zorunluDenetim: false, acikBulguSayisi: 0, siradakiDenetim: new Date('2028-06-01'), sonDenetim: { id: null, no: null, sonuc: null, tarih: new Date('2025-06-01') }, sinyaller: { etkinOlmayanKontrol: 0, riskUyarisi: 0 } };
        expect(planaAlmaNedenleri(b, 2027, false)).toEqual([]);
        expect(planaAlmaNedenleri(b, 2028, false)).toEqual(['Denetim sırası 2028 yılında']);
        expect(planaAlmaNedenleri({ ...b, seviye: 'Yüksek', zorunluDenetim: true, acikBulguSayisi: 2 }, 2027, false)).toEqual(['Zorunlu denetim', 'Risk seviyesi yüksek', '2 açık bulgu']);
        expect(planaAlmaNedenleri({ ...b, sonDenetim: null, siradakiDenetim: null }, 2027, true)).toEqual(['Çok yıllık planda bu yıla alınmış', 'Daha önce denetlenmemiş']);
    });
});

describe('Plan kaydı', () => {
    const plan = (ek: object = {}) => ({ id: 'p', kind: 'Yıllık', startYear: 2027, endYear: 2027, versionNo: 1, status: PLAN.TASLAK, title: '2027 Yılı Denetim Planı', submittedById: null, ...ek });
    const kur = (kayit: any, satirlar: any[] = []) => {
        const prisma: any = {
            auditPlan: { findFirst: jest.fn().mockResolvedValue(kayit), findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn().mockResolvedValue({ count: 1 }), count: jest.fn().mockResolvedValue(0) },
            auditPlanItem: { findMany: jest.fn().mockResolvedValue(satirlar), findFirst: jest.fn().mockResolvedValue(satirlar[0]), createMany: jest.fn(), update: jest.fn(), delete: jest.fn() },
            auditableUnit: { findMany: jest.fn(({ where }: any) => [{ id: where.id, name: 'Kadıköy Şubesi', status: 'Aktif', orgUnit: { type: 'Şube' }, elleSeviye: 'Yüksek', tahminiGun: 15, oncekiDenetim: null, denetimAraligi: null }]) },
            finding: { findMany: jest.fn().mockResolvedValue([]) }, control: { findMany: jest.fn().mockResolvedValue([]) }, controlItem: { findMany: jest.fn().mockResolvedValue([]) }, uyari: { findMany: jest.fn().mockResolvedValue([]) },
            audit: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) }, user: { findMany: jest.fn().mockResolvedValue([{ id: 'mudur' }]) }, notification: { createMany: jest.fn() },
        };
        prisma.$transaction = (is: any) => is(prisma);
        return { prisma, servis: new PlanService(prisma, { createLog: jest.fn() } as any) };
    };

    it.each([PLAN.ONAYDA, PLAN.ONAYLANDI, PLAN.KALKTI])('"%s" durumundaki plana dokunulamaz', async status => {
        const { servis, prisma } = kur(plan({ status }), [{ id: 's' }]);
        // Hepsi birlikte beklenir; sırası gelmeden reddedilen söz test sürecini çökertir.
        await Promise.all([
            servis.guncelle('p', { description: 'x' }, mudur), servis.satirEkle('p', [{ auditableUnitId: 'b' }], mudur),
            servis.satirGuncelle('p', 's', { title: 'x' }, mudur), servis.satirCikar('p', 's', mudur),
        ].map(is => expect(is).rejects.toThrow(status === PLAN.ONAYDA ? 'Plan onayda' : 'değiştirilemez')));
        expect(prisma.auditPlanItem.createMany).not.toHaveBeenCalled();
        expect(prisma.auditPlanItem.delete).not.toHaveBeenCalled();
    });

    it('birim adı ve risk seviyesi evrenden, tür ve süre birimden gelir', async () => {
        const { servis, prisma } = kur(plan());
        await servis.satirEkle('p', [{ auditableUnitId: 'b' }], gozetmen);
        expect(prisma.auditPlanItem.createMany.mock.calls[0][0].data[0]).toMatchObject({
            unitName: 'Kadıköy Şubesi', riskLevel: 'Yüksek', title: 'Kadıköy Şubesi 2027 Yılı Denetimi', auditType: 'Şube Denetimi', plannedDays: 15, year: 2027,
        });
    });

    it('plan yılı dışındaki tarih ve aynı birimin aynı türde tekrarı reddedilir', async () => {
        const { servis } = kur(plan());
        await expect(servis.satirEkle('p', [{ auditableUnitId: 'b', startDate: '2028-01-05' }], gozetmen)).rejects.toThrow('2027 yılı dışında');
        await expect(servis.satirEkle('p', [{ auditableUnitId: 'b', startDate: '2027-05-05', endDate: '2027-04-01' }], gozetmen)).rejects.toThrow('Bitiş tarihi');
        await expect(servis.satirEkle('p', [{ auditableUnitId: 'b' }, { auditableUnitId: 'b' }], gozetmen)).rejects.toThrow('planda zaten var');
    });

    it('sahaya çıkılmış denetim plandan çıkarılamaz', async () => {
        const { servis, prisma } = kur(plan({ versionNo: 2 }), [{ id: 's', auditId: 'a', title: 'D' }]);
        prisma.audit.findUnique.mockResolvedValue({ status: 'Devam Ediyor', isDeleted: false });
        await expect(servis.satirCikar('p', 's', gozetmen)).rejects.toThrow('çıkarılamaz');
        prisma.audit.findUnique.mockResolvedValue({ status: 'Planlandı', isDeleted: false });
        await expect(servis.satirCikar('p', 's', gozetmen)).resolves.toEqual({ success: true });
    });

    it('onaylanan sürüm yürürlüğe girer, önceki yürürlükten kalkar', async () => {
        const { servis, prisma } = kur(plan({ status: PLAN.ONAYDA, versionNo: 2, submittedById: 'gozetmen', signedDocumentPath: 'x.pdf' }), [{ plannedDays: 5, startDate: new Date(), endDate: new Date() }]);
        await expect(servis.islem('p', { islem: 'ONAYLA', kararNo: '1', kararTarihi: '2999-01-01' }, mudur)).rejects.toThrow('ileri bir tarih');
        await servis.islem('p', { islem: 'ONAYLA', kararNo: ' 2026/14 ', kararTarihi: '2026-12-01' }, mudur);
        const [onceki, yeni] = prisma.auditPlan.updateMany.mock.calls.map((c: any) => c[0]);
        expect(onceki).toEqual({ where: { kind: 'Yıllık', startYear: 2027, endYear: 2027, status: PLAN.ONAYLANDI }, data: { status: PLAN.KALKTI } });
        expect(yeni.data).toMatchObject({ status: PLAN.ONAYLANDI, approvedById: 'mudur', decisionNo: '2026/14' });
    });

    it('taslağı yalnızca hazırlayan ve onaylayanlar görür; birim hiçbir planı göremez', async () => {
        const { servis, prisma } = kur(null);
        await expect(servis.getir('p', mufettis)).rejects.toThrow('bulunamadı');
        expect(prisma.auditPlan.findFirst.mock.calls[0][0].where.AND[1]).toEqual({ status: { notIn: [PLAN.TASLAK, PLAN.ONAYDA] } });
        await expect(servis.getir('p', birim)).rejects.toThrow('görme yetkiniz yok');
    });

    it('denetim yalnızca yürürlükteki planın açılmamış satırına bağlanır', async () => {
        const { servis, prisma } = kur(null, [{ id: 's', auditableUnitId: 'b' }]);
        const secim = { birimId: 'b', tur: 'Şube Denetimi', baslangic: new Date('2027-03-01') };
        await expect(servis.denetiminSatiri({ ...secim, satirId: 's', birimId: 'x' })).rejects.toThrow('birimden farklı');
        await expect(servis.denetiminSatiri(secim)).resolves.toMatchObject({ id: 's' });
        prisma.auditPlanItem.findMany.mockResolvedValue([{ id: 's' }, { id: 't' }]);
        await expect(servis.denetiminSatiri(secim)).resolves.toBeNull();
        prisma.auditPlanItem.findFirst.mockResolvedValue(null);
        await expect(servis.denetiminSatiri({ ...secim, satirId: 's' })).rejects.toThrow('açılamaz');
    });
});
