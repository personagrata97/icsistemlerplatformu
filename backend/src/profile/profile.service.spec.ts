import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { IslerimService } from './islerim.service';
import { ProfileService } from './profile.service';

const KISI = { id: 'u1', displayName: 'Ayşe Yılmaz', department: 'Teftiş Kurulu Müdürlüğü', skills: 'Kredi, Veri Analizi', jobStartDate: null, departureDate: null, experiences: [], roles: [{ role: { name: 'Müfettiş' } }] };

describe('ProfileService', () => {
    const islerim = { oku: jest.fn().mockResolvedValue({ isler: {}, kayitlar: [] }) };
    let prisma: any, servis: ProfileService;
    beforeEach(() => {
        jest.clearAllMocks();
        prisma = {
            user: { findUnique: jest.fn().mockResolvedValue(KISI), findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
            userLeave: { findMany: jest.fn().mockResolvedValue([]) }, independenceDeclaration: { findMany: jest.fn().mockResolvedValue([]) },
        };
        servis = new ProfileService(prisma, { create: jest.fn() } as any, islerim as any);
    });

    it('modülü görmeyen kişiye o modülün iş listesi verilmez', async () => {
        for (const [rol, modul] of [[ROL.MUFETTIS, 'sanction'], [ROL.MUFETTIS, 'risk'], [ROL.RISK_YONETICISI, 'audit'], [ROL.BIRIM, 'audit'], [ROL.MUFETTIS, 'portal'], [ROL.MUFETTIS, 'constructor']]) {
            await expect(servis.calismaAlani(rolKullanicisi(rol, { id: 'u1' }), modul as any)).rejects.toThrow('görme yetkiniz yok');
        }
        expect(islerim.oku).not.toHaveBeenCalled();
    });

    it('beyanı yalnızca beyan verilen modüllerde okur', async () => {
        await servis.calismaAlani(rolKullanicisi(ROL.RISK_YONETICISI, { id: 'u1' }), 'risk');
        expect(prisma.independenceDeclaration.findMany).not.toHaveBeenCalled();
        const alan = await servis.calismaAlani(rolKullanicisi(ROL.MUFETTIS, { id: 'u1' }), 'audit');
        expect(prisma.independenceDeclaration.findMany).toHaveBeenCalled();
        expect(alan.profil.skills).toEqual(['Kredi', 'Veri Analizi']);
    });

    it('vekilliği gösterirken iznin türünü okumaz', async () => {
        await servis.calismaAlani(rolKullanicisi(ROL.MUFETTIS, { id: 'u1' }), 'audit');
        const vekalet = prisma.userLeave.findMany.mock.calls.map((c: any) => c[0]).find((s: any) => s.where.proxyUserId);
        expect(vekalet.select).not.toHaveProperty('type');
        expect(vekalet.select).not.toHaveProperty('description');
    });
});

describe('IslerimService', () => {
    const ekip = { onayBekleyenler: jest.fn().mockResolvedValue([]) } as any;
    const bos = () => new Proxy({}, { get: (_t, ad) => ({ findMany: jest.fn().mockResolvedValue([]), ad }) }) as any;

    it('MASAK uzmanına yöneticinin onayında bekleyen dosyayı onay işi olarak göstermez', async () => {
        const dosya = { id: 'd1', no: 'MİN-2026-001', neden: 'OLUMSUZ_HABER', durum: 'ONAYDA', sorumluId: 'u1', onerenId: 'u1', kararVerenId: null, created_at: new Date() };
        const edd = { findMany: jest.fn().mockResolvedValue([dosya]) };
        const vaka = (id: string, durum: string, sorumluId: string | null = null) => ({ id, no: id, konu: 'Ali Can', durum, sorumluId, onerenId: null, kararVerenId: null, created_at: new Date(), uyarilar: [] });
        const vakalar = [vaka('v1', 'INCELEMEDE'), vaka('v2', 'INCELEMEDE', 'baskasi'), vaka('v3', 'HAZIRLIK', 'u1'), vaka('v4', 'KARARDA')];
        const prisma = { sanctionMatch: { findMany: jest.fn().mockResolvedValue([]) }, musteriIncelemesi: edd, masakVaka: { findMany: jest.fn().mockResolvedValue(vakalar) } } as any;
        const { isler, kayitlar } = await new IslerimService(prisma, {} as any, {} as any, ekip).oku('sanction', { ...rolKullanicisi(ROL.UYUM_UZMANI, { id: 'u1' }), displayName: 'Ali', username: 'ali' });
        expect(isler.onay.toplam).toBe(0);
        expect(isler.gorev.kayitlar).toMatchObject([{ id: 'd1', durum: 'Onay Bekliyor' }]);
        expect(isler.calisma.kayitlar.map(i => i.id)).toEqual(['v1', 'v3']);
        expect(kayitlar.map(k => [k.id, k.bitti])).toEqual([['v3', false], ['d1', false]]);
    });

    it('denetimin iş listesi panelle aynı kaynaktan gelir', async () => {
        const isler = { onay: { toplam: 3, kayitlar: [] } }, panel = { islerim: jest.fn().mockResolvedValue(isler) };
        const sonuc = await new IslerimService(bos(), panel as any, {} as any, ekip).oku('audit', rolKullanicisi(ROL.MUFETTIS, { id: 'u1' }));
        expect(sonuc.isler).toBe(isler);
    });

    it('en uzun bekleyen iş en üsttedir ve sekmede en çok sekiz iş gösterilir', async () => {
        const uyari = (n: number) => ({ uyari_id: `r${n}`, kpi: { aciklama: `Gösterge ${n}` }, mesaj: null, birimId: 'Finans', durum: 'OPEN', tarih: new Date(2026, 0, 20 - n) });
        const prisma = bos(); const asil = { findMany: jest.fn().mockResolvedValueOnce(Array.from({ length: 10 }, (_, n) => uyari(n))).mockResolvedValue([]) };
        const servis = new IslerimService(new Proxy(prisma, { get: (t, ad) => (ad === 'uyari' ? asil : t[ad]) }), {} as any, {} as any, ekip);
        const { isler } = await servis.oku('risk', rolKullanicisi(ROL.RISK_YONETICISI, { id: 'u1' }));
        expect(isler.calisma.toplam).toBe(10);
        expect(isler.calisma.kayitlar).toHaveLength(8);
        expect(isler.calisma.kayitlar[0].id).toBe('r9');
    });
});
