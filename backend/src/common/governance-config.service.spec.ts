import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { GovernanceConfigService } from './governance-config.service';
import { birlestir, DEFAULT_GOVERNANCE_CONFIG, getActiveGovernanceConfig, setActiveGovernanceConfig } from './governance-config.types';
import { kapsamDegerleri, kapsami, parametreFarki } from './parametre-farki';
import { prosedurdekiKurallar } from './prosedur-okuma';

const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur' }), yonetici = rolKullanicisi(ROL.SISTEM_YONETICISI, { id: 'admin' });
const KURAL = { workflow: { coolingOffAssignmentMonths: 36 } }, UNVAN = { identity: { companyFullName: 'Deneme AŞ' } };

function kur({ baskaOnayci = 0, surum = null as any } = {}) {
    const governanceConfigVersion = {
        findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn().mockResolvedValue(surum), findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _max: { versionNumber: 4 } }), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(({ data }: any) => Promise.resolve({ id: 'yeni', ...data })),
    };
    const prisma: any = { governanceConfigVersion, user: { count: jest.fn().mockResolvedValue(baskaOnayci), findMany: jest.fn().mockResolvedValue([{ id: 'onayci' }]) } };
    prisma.$transaction = (f: any) => f(prisma);
    const kayit = { createLog: jest.fn() }, bildirim = { create: jest.fn().mockResolvedValue({}) };
    return { servis: new GovernanceConfigService(prisma, kayit as any, bildirim as any), governanceConfigVersion, kayit, bildirim };
}

describe('Kurum bilgileri ve denetim kuralları', () => {
    beforeEach(() => setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG));
    afterAll(() => setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG));

    it('Teftiş Kurulu müdürü kurum bilgilerini, sistem yöneticisi denetim kurallarını değiştiremez', async () => {
        const { servis } = kur();
        for (const degisiklik of [UNVAN, { identity: { fontFamily: 'Verdana' } }, { workflow: { signatureMethod: 'DISARIDA' } }]) {
            await expect(servis.kaydet({ config: degisiklik, gerekce: 'Deneme' }, mudur)).rejects.toThrow('sistem yöneticisi değiştirir');
        }
        await expect(servis.kaydet({ config: KURAL, gerekce: 'Deneme' }, yonetici)).rejects.toThrow('Teftiş Kurulu yönetimi değiştirir');
        await expect(servis.surumler('KURUM', mudur)).rejects.toThrow('sistem yöneticisi');
        await expect(servis.surumler('DENETIM', yonetici)).rejects.toThrow('Teftiş Kurulu');
        expect(getActiveGovernanceConfig()).toEqual(DEFAULT_GOVERNANCE_CONFIG);
    });

    it('her değerin bir adı ve tek bir sahibi vardır', () => {
        const bos = { identity: {}, workflow: {}, findingPolicy: { solutionCategories: [], maxDaysMatrix: {} }, samplingAndRisk: {} } as any;
        const adlar = parametreFarki(bos, DEFAULT_GOVERNANCE_CONFIG);
        const say = (v: any): number => (v && typeof v === 'object' && !Array.isArray(v) ? Object.values(v).reduce<number>((t, x) => t + say(x), 0) : 1);
        expect(adlar.length).toBe(say(DEFAULT_GOVERNANCE_CONFIG) - 1); // schemaVersion ekranda yoktur
        for (const kapsam of ['KURUM', 'DENETIM'] as const) {
            expect(adlar.filter(f => kapsami(f.yol) === kapsam).length).toBe(say(kapsamDegerleri(DEFAULT_GOVERNANCE_CONFIG, kapsam)));
        }
    });

    it('başka onaylayan yoksa değişiklik hemen, varsa onaydan sonra yürürlüğe girer', async () => {
        const tek = kur();
        await expect(tek.servis.kaydet({ config: KURAL, gerekce: 'Prosedür değişti' }, mudur)).resolves.toEqual({ versionNumber: 5, dogrudan: true });
        expect(getActiveGovernanceConfig().workflow.coolingOffAssignmentMonths).toBe(36);

        setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG);
        const cift = kur({ baskaOnayci: 1 });
        await expect(cift.servis.kaydet({ config: KURAL, gerekce: 'Prosedür değişti' }, mudur)).resolves.toEqual({ versionNumber: 5, dogrudan: false });
        expect(getActiveGovernanceConfig().workflow.coolingOffAssignmentMonths).toBe(24);
        expect(cift.bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'onayci' }));
    });

    const taslak = (ek: object = {}) => ({ id: 't', kapsam: 'DENETIM', versionNumber: 5, status: 'DRAFT', createdById: 'mudur', createdAt: new Date('2026-01-01'), configJson: JSON.stringify(birlestir(DEFAULT_GOVERNANCE_CONFIG, { ...KURAL, ...UNVAN })), ...ek });

    it('hazırlayan kendi değişikliğini onaylayamaz; onay öteki kapsamın değerlerine dokunmaz', async () => {
        await expect(kur({ baskaOnayci: 1, surum: taslak() }).servis.onayla('t', mudur)).rejects.toThrow('başka bir yetkili onaylar');
        await kur({ baskaOnayci: 1, surum: taslak({ createdById: 'baska' }) }).servis.onayla('t', mudur);
        expect(getActiveGovernanceConfig().workflow.coolingOffAssignmentMonths).toBe(36);
        expect(getActiveGovernanceConfig().identity.companyFullName).toBe(DEFAULT_GOVERNANCE_CONFIG.identity.companyFullName);
    });

    it('arada başka sürüm yürürlüğe girdiyse eski taslak onaylanmaz', async () => {
        const { servis, governanceConfigVersion } = kur({ surum: taslak({ createdById: 'baska' }) });
        governanceConfigVersion.findFirst.mockResolvedValue({ versionNumber: 6, publishedAt: new Date('2026-02-01') });
        await expect(servis.onayla('t', mudur)).rejects.toThrow('6. sürüm yürürlüğe girdi');
    });

    it('çözüm kategorisi süresiz ya da yinelenen adla kaydedilemez, çıkarılan kategori tablodan da gider', async () => {
        const { servis } = kur(), f = DEFAULT_GOVERNANCE_CONFIG.findingPolicy;
        await expect(servis.onizle({ findingPolicy: { solutionCategories: [...f.solutionCategories, 'Eğitim'] } }, mudur)).rejects.toThrow('süresini girin');
        await expect(servis.onizle({ findingPolicy: { solutionCategories: [...f.solutionCategories, f.solutionCategories[3].toLocaleUpperCase('tr-TR')] } }, mudur)).rejects.toThrow('iki kez');
        const { farklar } = await servis.onizle({ findingPolicy: { solutionCategories: f.solutionCategories.slice(1) } }, mudur);
        expect(farklar).toHaveLength(5);
        await expect(servis.onizle({ findingPolicy: { yearEndBlackoutEndMonth: 2, yearEndBlackoutEndDay: 30 } }, mudur)).rejects.toThrow('bu gün yok');
    });

    it('prosedür metnindeki farklı süreyi önerir, aynısını önermez', () => {
        const [oneri] = prosedurdekiKurallar('Müfettişler, son dönemde görev yaptığı birimi 3 yıl süreyle denetleyemez. Danışmanlık verilen birim 1 yıl denetlenemez.');
        expect(oneri).toMatchObject({ currentValue: '24 ay', proposedValue: '36 ay', degisiklik: KURAL });
        expect(prosedurdekiKurallar('Danışmanlık verilen birim 1 yıl denetlenemez.')).toEqual([]);
    });

    it('yıl olarak saklanan yasak süreleri ay olur, tek beyan kuralı ikisine de geçer', () => {
        setActiveGovernanceConfig({ workflow: { coolingOffAssignmentYears: 3, coolingOffConsultingYears: 1, requireIndependenceDeclaration: false } } as any);
        const wf: any = getActiveGovernanceConfig().workflow;
        expect(wf).toMatchObject({ coolingOffAssignmentMonths: 36, coolingOffConsultingMonths: 12, requireIndependenceDeclaration: false, requireAuditDeclaration: false });
        expect(wf.coolingOffAssignmentYears).toBeUndefined();
        setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG);
    });
});
