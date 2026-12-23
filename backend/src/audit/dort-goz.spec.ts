import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { AuditService } from './audit.service';
import { ConciliationService } from './conciliation-new.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { FollowUpService } from './follow-up.service';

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
            auditFollowUp: sifir(), findingAction: sifir(), findingObjection: sifir(), extensionRequest: sifir(),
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

    it('silme reddedilince önceki duruma döner', async () => {
        prisma.finding.findFirst.mockResolvedValue(bulgu({ status: 'Silinme Onayı Bekliyor', previousStatus: 'Tebliğe Hazır', deletionRequestedById: 'mufettis' }));
        await expect(servis.uygula('f1', 'SILME_RED', undefined, MUDUR)).resolves.toMatchObject({ durum: 'Tebliğe Hazır' });
    });

    it('görülemeyen bulguda işlem yapılamaz', async () => {
        prisma.finding.findFirst.mockResolvedValue(null);
        await expect(servis.sunulanlar('f1', MUFETTIS)).rejects.toMatchObject({ status: 404 });
    });
});

describe('itiraz ve kanıt kararları', () => {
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

    it('kanıtı yükleyen karar veremez; bütün aksiyonlar bitince bulgu kapanmaz, doğrulamaya geçer', async () => {
        const kanit = { id: 'k1', aksiyonId: 'x1', dosyaAdi: 'd', yukleyenId: 'mufettis', aksiyon: { findingId: 'f1', aksiyonTanimi: 't' } };
        const prisma: any = {
            actionEvidence: { findUnique: jest.fn().mockResolvedValue(kanit), updateMany: jest.fn().mockResolvedValue({ count: 1 }), count: jest.fn().mockResolvedValue(0) },
            findingAction: { update: jest.fn(), count: jest.fn().mockResolvedValue(0) }, auditFollowUp: { updateMany: jest.fn().mockResolvedValue({}) },
        };
        const servis = new FollowUpService(prisma, gunluk as any, akis as any);
        await expect(servis.approveEvidence('k1', 'mufettis', 'ONAYLANDI')).rejects.toThrow('Kendi yüklediğiniz kanıt');
        await servis.approveEvidence('k1', 'gozetim', 'ONAYLANDI');
        expect(akis.kendiliginden).toHaveBeenCalledWith('f1', ['Takip Ediliyor', 'Tarihi Geçmiş'], 'Doğrulama Bekliyor', expect.any(String));
    });
});

describe('çalışma programı, denetim silme ve denetim süresi', () => {
    let prisma: any; let servis: AuditService;
    const program = (ek = {}) => ({ id: 'p1', auditId: 'a1', baslik: 'P', onayDurumu: 'Kontrol Bekliyor', createdById: 'mufettis', submittedById: 'mufettis', sorumluId: null, kontrolEdenId: null, audit: { id: 'a1', supervisorId: null }, ...ek });
    beforeEach(() => {
        jest.clearAllMocks();
        prisma = {
            auditProgram: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: jest.fn().mockResolvedValue({}) },
            audit: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
            finding: { count: jest.fn().mockResolvedValue(0) },
            auditTeamMember: { findMany: jest.fn().mockResolvedValue([]) },
            auditExtensionRequest: { findUnique: jest.fn(), updateMany: jest.fn() },
            user: { findMany: jest.fn().mockResolvedValue([{ id: 'mudur' }]), count: jest.fn().mockResolvedValue(1) },
        };
        servis = new AuditService(prisma, {} as any, gunluk as any, {} as any, {} as any, {} as any, {} as any);
        jest.spyOn(servis as any, 'notifyUsersInApp').mockResolvedValue(undefined);
        jest.spyOn(servis as any, 'getAuditTeamUserIds').mockResolvedValue([]);
    });

    it('program: hazırlayan kontrol edemez, kontrol eden onaylayamaz, kontrol aşaması atlanamaz', async () => {
        prisma.auditProgram.findUnique.mockResolvedValue(program({ createdById: 'gozetim' }));
        await expect(servis.supervisorApproveProgram('p1', GOZETIM)).rejects.toThrow('kontrol edemezsiniz');
        prisma.auditProgram.findUnique.mockResolvedValue(program());
        await expect(servis.managerApproveProgram('p1', MUDUR)).rejects.toThrow('müdür onayı aşamasında değil');
        prisma.auditProgram.findUnique.mockResolvedValue(program({ onayDurumu: 'Müdür Onayında', kontrolEdenId: 'mudur' }));
        await expect(servis.managerApproveProgram('p1', MUDUR)).rejects.toThrow('onaylayamazsınız');
        expect(prisma.auditProgram.updateMany).not.toHaveBeenCalled();
    });

    it('program: gözetim sorumlusu yoksa doğrudan müdür onayına gider', async () => {
        prisma.auditProgram.findUnique.mockResolvedValue(program({ onayDurumu: 'Taslak' }));
        await servis.submitProgramForControl('p1', MUFETTIS);
        expect(prisma.auditProgram.updateMany.mock.calls[0][0].data.onayDurumu).toBe('Müdür Onayında');
        prisma.auditProgram.findUnique.mockResolvedValue(program({ onayDurumu: 'Taslak', audit: { supervisorId: 'gozetim' } }));
        await servis.submitProgramForControl('p1', MUFETTIS);
        expect(prisma.auditProgram.updateMany.mock.calls[1][0].data.onayDurumu).toBe('Kontrol Bekliyor');
    });

    it('denetim: müdür tek başına silemez, kendi talebini onaylayamaz; ret önceki duruma döndürür', async () => {
        const denetim = { id: 'a1', title: 'D', auditCode: 'D-1', status: 'Planlandı', isDeleted: false };
        prisma.audit.findUnique.mockResolvedValue(denetim);
        prisma.user.findMany.mockResolvedValue([{ id: 'mudur2' }]);
        await servis.deleteAudit('a1', MUDUR, 'Mükerrer');
        expect(prisma.audit.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'Silinme Onayı Bekliyor', previousStatus: 'Planlandı', deletionRequestedById: 'mudur' });
        const bekleyen = { ...denetim, status: 'Silinme Onayı Bekliyor', previousStatus: 'Devam Ediyor', deletionRequestedById: 'mudur' };
        prisma.audit.findUnique.mockResolvedValue(bekleyen);
        await expect(servis.approveDeleteAudit('a1', MUDUR)).rejects.toThrow('Kendi silme talebinizi');
        await servis.rejectDeleteAudit('a1', MUDUR);
        expect(prisma.audit.updateMany.mock.calls[1][0].data.status).toBe('Devam Ediyor');
    });

    it('denetim: tebliğ edilmiş bulgusu varsa silinemez; durum alanından silme yapılamaz', async () => {
        prisma.audit.findUnique.mockResolvedValue({ id: 'a1', title: 'D', status: 'Devam Ediyor', isDeleted: false, creatorId: 'mudur' });
        prisma.finding.count.mockResolvedValue(1);
        await expect(servis.deleteAudit('a1', MUDUR, 'Mükerrer')).rejects.toThrow('tebliğ edilmiş bulgusu');
        await expect(servis.updateAudit('a1', { status: 'Silindi', statusJustification: 'x' }, MUDUR)).rejects.toThrow('silme talebi');
    });

    it('denetim süresi: talebi açan karar veremez', async () => {
        prisma.auditExtensionRequest.findUnique.mockResolvedValue({ id: 'u1', auditId: 'a1', status: 'Beklemede', requestedById: 'mudur', audit: {} });
        await expect(servis.handleAuditExtension('u1', { status: 'Onaylandı' }, MUDUR)).rejects.toThrow('Kendi süre uzatma talebinize');
        expect(prisma.auditExtensionRequest.updateMany).not.toHaveBeenCalled();
    });
});
