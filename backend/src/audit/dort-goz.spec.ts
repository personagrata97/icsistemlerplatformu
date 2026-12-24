import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { ConciliationService } from './conciliation-new.service';
import { FindingWorkflowService } from './finding-workflow.service';

const MUDUR = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur', displayName: 'Müdür' });
const MUFETTIS = rolKullanicisi(ROL.MUFETTIS, { id: 'mufettis', displayName: 'Müfettiş' });
const GOZETIM = rolKullanicisi(ROL.GOZETIM, { id: 'gozetim', displayName: 'Gözetim' });
const gunluk = { createLog: jest.fn() };

describe('bulgu iş akışı servisi', () => {
    let prisma: any; let servis: FindingWorkflowService;
    const bulgu = (ek = {}) => ({
        id: 'f1', auditId: 'a1', code: 'F-1', title: 'T', status: 'Müdür Onayında', risk: 'Orta', department: 'Operasyon', dueDate: new Date(), description: 'd',
        rootCause: 'k', recommendation: 'ö', createdById: 'mufettis', audit: { supervisorId: null }, notificationDate: null, supervisorDecision: null, resolvedDuringAudit: false, ...ek,
    });
    beforeEach(() => {
        jest.clearAllMocks();
        const sifir = () => ({ count: jest.fn().mockResolvedValue(0), updateMany: jest.fn() });
        prisma = {
            finding: { findFirst: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
            auditTeamMember: { findMany: jest.fn().mockResolvedValue([]) },
            user: { findMany: jest.fn().mockResolvedValue([{ id: 'mudur' }]) },
            findingAction: { ...sifir(), findMany: jest.fn().mockResolvedValue([]) }, evidence: { updateMany: jest.fn() }, findingObjection: sifir(), extensionRequest: sifir(),
            notification: { createMany: jest.fn() }, reviewNote: { create: jest.fn() },
        };
        servis = new FindingWorkflowService(prisma, gunluk as any, { updateOpenFindingsCount: jest.fn() } as any);
    });

    it('onay yalnızca okunan durum hâlâ geçerliyse yazılır', async () => {
        prisma.finding.findFirst.mockResolvedValue(bulgu());
        await expect(servis.uygula('f1', 'MUDUR_ONAY', undefined, MUDUR)).resolves.toMatchObject({ durum: 'Tebliğe Hazır' });
        expect(prisma.finding.updateMany.mock.calls[0][0].where).toMatchObject({ id: 'f1', status: 'Müdür Onayında' });
        prisma.finding.updateMany.mockResolvedValue({ count: 0 });
        await expect(servis.uygula('f1', 'MUDUR_ONAY', undefined, MUDUR)).rejects.toThrow('bu sırada güncellendi');
    });

    it('denetim esnasında giderilen bulgu onaydan sonra tebliğ edilmeden sonuçlanır', async () => {
        prisma.finding.findFirst.mockResolvedValue(bulgu({ resolvedDuringAudit: true }));
        await expect(servis.uygula('f1', 'MUDUR_ONAY', undefined, MUDUR)).resolves.toMatchObject({ durum: 'Denetim Esnasında Giderildi' });
    });

    it('bulguyu son düzenleyen müdür onay veremez', async () => {
        prisma.finding.findFirst.mockResolvedValue(bulgu({ lastEditedById: 'mudur' }));
        await expect(servis.uygula('f1', 'MUDUR_ONAY', undefined, MUDUR)).rejects.toMatchObject({ status: 403 });
        expect(prisma.finding.updateMany).not.toHaveBeenCalled();
    });

    it('iade gerekçesiz, kapanış kısa açıklamayla yapılamaz', async () => {
        prisma.finding.findFirst.mockResolvedValue(bulgu());
        await expect(servis.uygula('f1', 'MUDUR_IADE', '  ', MUDUR)).rejects.toThrow('Revizyon gerekçesi zorunludur');
        prisma.finding.findFirst.mockResolvedValue(bulgu({ status: 'Doğrulama Bekliyor', notificationDate: new Date() }));
        await expect(servis.uygula('f1', 'KAPAT', 'tamam', MUDUR)).rejects.toThrow('en az 20 karakter');
    });

    it('tebliğ ve risk kabulü genel uçtan yapılamaz', async () => {
        for (const islem of ['TEBLIG_ET', 'RISK_KABUL', 'SURE_UZAT'] as const) {
            await expect(servis.uygula('f1', islem, 'x', MUDUR)).rejects.toThrow('bu uçtan yapılamaz');
        }
    });

    it('kapatınca açık aksiyonlar tamamlanır ve bekleyen belgeler kabul edilir; risk kabulünde yapılmadan kapanır', async () => {
        prisma.finding.findFirst.mockResolvedValue(bulgu({ status: 'Doğrulama Bekliyor', notificationDate: new Date() }));
        await servis.uygula('f1', 'KAPAT', 'Belgeler incelendi, bulgu giderildi.', MUDUR);
        expect(prisma.evidence.updateMany.mock.calls[0][0].data).toMatchObject({ dogrulandiMi: true, dogrulayanId: 'mudur' });
        expect(prisma.findingAction.updateMany.mock.calls[0][0].data.durum).toBe('TAMAMLANDI');
        await servis.yurut('f1', 'RISK_KABUL', 'Komite kararı', MUDUR);
        expect(prisma.findingAction.updateMany.mock.calls[1][0].data.durum).toBe('KAPATILDI');
    });

    it('silme reddedilince önceki duruma döner', async () => {
        prisma.finding.findFirst.mockResolvedValue(bulgu({ status: 'Silinme Onayı Bekliyor', previousStatus: 'Tebliğe Hazır', deletionRequestedById: 'mufettis' }));
        await expect(servis.uygula('f1', 'SILME_RED', undefined, MUDUR)).resolves.toMatchObject({ durum: 'Tebliğe Hazır' });
    });

    it('görülemeyen bulguda işlem yapılamaz', async () => {
        prisma.finding.findFirst.mockResolvedValue(null);
        await expect(servis.sunulanlar('f1', MUFETTIS)).rejects.toMatchObject({ status: 404 });
    });
});

describe('itiraz kararları', () => {
    const akis = { kendiliginden: jest.fn() };
    beforeEach(() => jest.clearAllMocks());

    it('itirazı açan ve bulguyu hazırlayan karar veremez', async () => {
        const itiraz = (ek = {}, bulgu = {}) => ({ id: 'i1', itirazEdenId: 'birim', finding: { id: 'f1', createdById: 'mufettis', ...bulgu }, ...ek });
        const prisma: any = { findingObjection: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 0 }) } };
        const servis = new ConciliationService(prisma, gunluk as any, akis as any);
        const karar = { durum: 'REDDEDILDI' as const, karar: MUDUR, kararGerekce: 'gerekçe' };
        prisma.findingObjection.findUnique.mockResolvedValue(itiraz({ itirazEdenId: 'mudur' }));
        await expect(servis.decideObjection('i1', karar)).rejects.toThrow('Kendi itirazınıza');
        prisma.findingObjection.findUnique.mockResolvedValue(itiraz({}, { createdById: 'mudur' }));
        await expect(servis.decideObjection('i1', karar)).rejects.toThrow('Kendi hazırladığınız bulguya');
        prisma.findingObjection.findUnique.mockResolvedValue(itiraz());
        await expect(servis.decideObjection('i1', karar)).rejects.toThrow('daha önce karara bağlanmış');
        expect(akis.kendiliginden).not.toHaveBeenCalled();
    });
});
