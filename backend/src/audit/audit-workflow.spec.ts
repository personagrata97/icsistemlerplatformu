import { readFileSync } from 'fs';
import { join } from 'path';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { BagimsizlikService } from './bagimsizlik.service';
import { AuditTeamService } from './audit-team.service';
import { AuditWorkflowService } from './audit-workflow.service';
import { AuditService } from './audit.service';
import { DENETIM_AKISI, DENETIM_ISLEMLERI, DenetimAyarlari, DenetimBaglami, DenetimIslemi } from './denetim-akisi';
import { DENETIM } from './denetim-durumu';
import { ekipGorunumu } from './denetim-ekibi';

const kisi = (id: string, rol: any) => rolKullanicisi(rol, { id, displayName: id });
const MUFETTIS = kisi('mufettis', ROL.MUFETTIS);
const BASKA = kisi('baska', ROL.MUFETTIS);
const GOZETMEN = kisi('gozetmen', ROL.GOZETIM);
const MUDUR = kisi('mudur', ROL.TEFTIS_MUDURU);
const ADMIN = kisi('admin', ROL.SISTEM_YONETICISI);
const BIRIM = kisi('birim', ROL.BIRIM);

const AYAR: DenetimAyarlari = {
    requireIndependenceDeclaration: true, requireApprovedProgramForFieldwork: true, requireWorkpaperSupervisorSignOff: true,
    requireJustificationOnStatusReturn: true, closingRequiresAllFindingsApproved: true,
};
const baglam = (ek: Partial<DenetimBaglami> = {}): DenetimBaglami => ({
    durum: DENETIM.PLANLANDI, olusturanId: 'mudur', gozetimSorumlusuId: 'gozetmen', ekip: ['mufettis'], onaylayanlar: ['mudur'], silmeOnaylayanlar: ['mudur'],
    silmeTalepEdenId: null, gozdenGecirenId: null, eksikAlanlar: [], beyaniEksikler: [], onayliProgram: 1, onaysizProgram: 0, bitmeyenAdim: 0, onaysizAdim: 0, hazirlananBulgu: 0, onaysizBulgu: 0, onaysizKagit: 0,
    tebligliBulgu: 0, bekleyenSureTalebi: null, ...ek,
});
const engeli = (islem: DenetimIslemi, b: DenetimBaglami, k: any, ayar = AYAR) => {
    const i = DENETIM_AKISI.sunulan(b, k, ayar).find(x => x.islem === islem);
    return i ? i.engel : 'SUNULMUYOR';
};

describe('denetim akışı', () => {
    it('beyan ve program tamamlanmadan saha başlamaz', () => {
        expect(engeli('BASLAT', baglam({ beyaniEksikler: ['Ayşe'] }), MUFETTIS)).toContain('Ayşe');
        expect(engeli('BASLAT', baglam({ onaysizProgram: 2 }), MUDUR)).toContain('2 çalışma programı');
        expect(engeli('BASLAT', baglam({ onayliProgram: 0 }), MUFETTIS)).toContain('onaylı çalışma programı yok');
        expect(engeli('BASLAT', baglam(), MUFETTIS)).toBeNull();
        expect(engeli('BASLAT', baglam({ beyaniEksikler: ['Ayşe'], onaysizProgram: 1 }), MUFETTIS, { ...AYAR, requireIndependenceDeclaration: false, requireApprovedProgramForFieldwork: false })).toBeNull();
    });

    it('sahada ekibe katılan kişinin beyanı gözden geçirmeden önce aranır', () => {
        expect(engeli('INCELEMEYE_GONDER', baglam({ durum: DENETIM.SAHADA, beyaniEksikler: ['Ali'] }), MUFETTIS)).toContain('Ali');
    });

    it('test adımları bitmeden gözden geçirme, onaylanmadan müdür onayı istenemez', () => {
        expect(engeli('INCELEMEYE_GONDER', baglam({ durum: DENETIM.SAHADA, bitmeyenAdim: 2 }), MUFETTIS)).toContain('2 test adımı');
        expect(engeli('INCELEMEYE_GONDER', baglam({ durum: DENETIM.SAHADA, onaysizAdim: 2 }), MUFETTIS)).toBeNull();
        expect(engeli('MUDURE_GONDER', baglam({ durum: DENETIM.INCELEMEDE, onaysizAdim: 1 }), GOZETMEN)).toContain('1 test adımı');
        expect(engeli('TAMAMLA', baglam({ durum: DENETIM.MUDURDE, onaysizAdim: 1 }), MUDUR)).toContain('1 test adımı');
    });

    it('hiçbir işlem aşama atlayarak tamamlamaya götürmez', () => {
        for (const durum of Object.values(DENETIM).filter(d => d !== DENETIM.MUDURDE)) {
            expect(engeli('TAMAMLA', baglam({ durum }), MUDUR)).toBe('SUNULMUYOR');
        }
    });

    it('ekipteki kişi gözden geçirmeyi, gözden geçiren müdür onayını veremez', () => {
        const inceleme = baglam({ durum: DENETIM.INCELEMEDE });
        expect(engeli('MUDURE_GONDER', inceleme, GOZETMEN)).toBeNull();
        expect(engeli('MUDURE_GONDER', { ...inceleme, ekip: ['gozetmen'], gozetimSorumlusuId: null }, GOZETMEN)).toContain('Ekibinde yer aldığınız');
        expect(engeli('MUDURE_GONDER', inceleme, MUDUR)).toContain('başka yetkili yok');
        expect(engeli('MUDURE_GONDER', { ...inceleme, onaylayanlar: ['mudur', 'mudur2'] }, MUDUR)).toBeNull();
        expect(engeli('MUDURE_GONDER', inceleme, MUFETTIS)).toBe('SUNULMUYOR');
        expect(engeli('MUDURE_GONDER', { ...inceleme, gozetimSorumlusuId: 'baska' }, BASKA)).toBeNull();
        const onay = baglam({ durum: DENETIM.MUDURDE, gozdenGecirenId: 'gozetmen' });
        expect(engeli('TAMAMLA', onay, MUDUR)).toBeNull();
        expect(engeli('TAMAMLA', { ...onay, gozdenGecirenId: 'mudur' }, MUDUR)).toContain('ayrıca müdür olarak');
        expect(engeli('TAMAMLA', { ...onay, ekip: ['mudur'] }, MUDUR)).toContain('onaylayamazsınız');
        expect(engeli('TAMAMLA', onay, GOZETMEN)).toBe('SUNULMUYOR');
    });

    it('onaysız bulgu ve çalışma kâğıdı varken kapanmaz', () => {
        const onay = baglam({ durum: DENETIM.MUDURDE });
        expect(engeli('TAMAMLA', { ...onay, onaysizBulgu: 1 }, MUDUR)).toContain('1 bulgu');
        expect(engeli('TAMAMLA', { ...onay, onaysizKagit: 3 }, MUDUR)).toContain('3 çalışma kâğıdı');
        expect(engeli('MUDURE_GONDER', baglam({ durum: DENETIM.INCELEMEDE, hazirlananBulgu: 1 }), GOZETMEN)).toContain('bulgu');
    });

    it('sistem yöneticisi, birim ve görevli olmayan müfettiş işlem göremez', () => {
        for (const durum of Object.values(DENETIM)) {
            for (const k of [ADMIN, BIRIM]) expect(DENETIM_AKISI.sunulan(baglam({ durum, bekleyenSureTalebi: { isteyenId: 'x' } }), k, AYAR)).toEqual([]);
        }
        expect(engeli('BASLAT', baglam(), BASKA)).toBe('SUNULMUYOR');
        expect(engeli('PLANLA', baglam({ durum: DENETIM.TASLAK }), MUFETTIS)).toBe('SUNULMUYOR');
        expect(engeli('PLANLA', baglam({ durum: DENETIM.TASLAK, olusturanId: 'mufettis' }), MUFETTIS)).toBeNull();
    });

    it('tebliğ edilmiş bulgusu olan denetim iptal edilemez ve silinemez; talebi açan silmeyi ve süreyi onaylayamaz', () => {
        expect(engeli('IPTAL_ET', baglam({ tebligliBulgu: 1 }), MUDUR)).toContain('iptal edilemez');
        expect(engeli('SILME_TALEBI', baglam({ tebligliBulgu: 1 }), MUFETTIS)).toContain('silinemez');
        expect(engeli('SILME_TALEBI', baglam(), MUDUR)).toContain('başka yetkili bulunmuyor');
        expect(engeli('SILME_ONAY', baglam({ durum: DENETIM.SILME_ONAYINDA, silmeTalepEdenId: 'mudur' }), MUDUR)).toContain('Kendi silme talebinizi');
        expect(engeli('SURE_ONAY', baglam({ durum: DENETIM.SAHADA, bekleyenSureTalebi: { isteyenId: 'mudur' } }), MUDUR)).toContain('Kendi süre uzatma');
        expect(engeli('SURE_UZAT', baglam({ durum: DENETIM.SAHADA, bekleyenSureTalebi: { isteyenId: 'mudur' } }), MUFETTIS)).toBe('SUNULMUYOR');
    });

    it('gönderen kişi geri çeker, bekleyen süre ve silme talebini isteyen geri çeker', () => {
        const inceleme = baglam({ durum: DENETIM.INCELEMEDE });
        expect(engeli('GERI_CEK', inceleme, MUFETTIS)).toBeNull();
        expect(engeli('GERI_CEK', inceleme, GOZETMEN)).toBe('SUNULMUYOR');
        const onayda = baglam({ durum: DENETIM.MUDURDE, gozdenGecirenId: 'gozetmen' });
        expect(engeli('GERI_CEK', onayda, GOZETMEN)).toBeNull();
        expect(engeli('GERI_CEK', onayda, MUFETTIS)).toBe('SUNULMUYOR');
        const talep = baglam({ durum: DENETIM.SAHADA, bekleyenSureTalebi: { isteyenId: 'mufettis' } });
        expect(engeli('SURE_GERI_CEK', talep, MUFETTIS)).toBeNull();
        expect(engeli('SURE_GERI_CEK', talep, MUDUR)).toBe('SUNULMUYOR');
        const silme = baglam({ durum: DENETIM.SILME_ONAYINDA, silmeTalepEdenId: 'mudur' });
        expect(engeli('SILME_GERI_CEK', silme, MUDUR)).toBeNull();
        expect(engeli('SILME_RED', silme, MUDUR)).toBe('SUNULMUYOR');
    });

    it('iade gerekçesi yönetim ayarına bağlıdır', () => {
        const b = baglam({ durum: DENETIM.INCELEMEDE });
        expect(() => DENETIM_AKISI.denetle('SAHAYA_IADE', b, GOZETMEN, AYAR, ' ', 'Denetimin')).toThrow('İade gerekçesi zorunludur');
        expect(DENETIM_AKISI.denetle('SAHAYA_IADE', b, GOZETMEN, { ...AYAR, requireJustificationOnStatusReturn: false }, undefined, 'Denetimin')).toBeNull();
        expect(() => DENETIM_AKISI.denetle('toString' as any, b, MUDUR, AYAR, undefined, 'Denetimin')).toThrow('Tanımsız işlem');
    });

    it('arayüz ve sunucu aynı durum adlarını kullanır, arayüz bütün işlemleri tanır', () => {
        const oku = (yol: string) => readFileSync(join(__dirname, '../../../frontend', yol), 'utf8');
        const govde = (m: string) => m.slice(m.indexOf('export const DENETIM ='));
        expect(govde(oku('lib/denetim-durumu.ts'))).toBe(govde(readFileSync(join(__dirname, 'denetim-durumu.ts'), 'utf8')));
        const api = oku('lib/audit-api.ts');
        const turler = api.slice(api.indexOf('export type DenetimIslemi'), api.indexOf(';', api.indexOf('export type DenetimIslemi')));
        expect([...turler.matchAll(/'([A-Z_]+)'/g)].map(m => m[1]).sort()).toEqual(Object.keys(DENETIM_ISLEMLERI).sort());
    });
});

describe('denetim akışı servisi', () => {
    let prisma: any; let servis: AuditWorkflowService;
    const denetim = (ek = {}) => ({
        id: 'a1', title: 'D', auditCode: 'D-1', type: 'Birim Denetimi', status: DENETIM.PLANLANDI, isDeleted: false, creatorId: 'mudur', supervisorId: 'gozetmen', department: 'Operasyon',
        plannedStartDate: new Date('2026-01-05'), plannedEndDate: new Date('2026-02-05'), actualStartDate: null, reviewedById: null, deletionRequestedById: null, previousStatus: null,
        auditableUnitId: 'b1', opinion: 'Yeterli',
        teamMembers: [{ userId: 'mufettis', rol: 'EKIP_UYESI', user: { displayName: 'Ayşe' } }, { userId: 'gozetmen', rol: 'GOZETIM', user: { displayName: 'Veli' } }], ...ek,
    });
    beforeEach(() => {
        const sayac = () => ({ count: jest.fn().mockResolvedValue(0) });
        prisma = {
            audit: { findFirst: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn() },
            user: { findMany: jest.fn().mockResolvedValue([{ id: 'mudur' }]) },
            independenceDeclaration: { findMany: jest.fn().mockResolvedValue([{ userId: 'mufettis' }, { userId: 'gozetmen' }]) },
            auditProgram: { count: jest.fn(async ({ where }: any) => (where.onayDurumu === 'Onaylandı' ? 1 : 0)) }, finding: sayac(), auditWorkpaper: sayac(), auditTest: sayac(),
            auditExtensionRequest: { findFirst: jest.fn().mockResolvedValue(null), updateMany: jest.fn().mockResolvedValue({ count: 1 }), create: jest.fn() },
            auditableUnit: { findUnique: jest.fn().mockResolvedValue({ auditCycle: 3 }), update: jest.fn() },
            notification: { createMany: jest.fn() },
        };
        prisma.$transaction = (is: any) => is(prisma);
        servis = new AuditWorkflowService(prisma, { createLog: jest.fn() } as any, { imzayaAc: jest.fn().mockResolvedValue(null) } as any, { gecersizKil: jest.fn() } as any);
    });

    it('başlatınca başlangıç tarihi yazılır; eksik beyan engeller', async () => {
        prisma.audit.findFirst.mockResolvedValue(denetim());
        await expect(servis.uygula('a1', 'BASLAT', undefined, MUFETTIS)).resolves.toMatchObject({ durum: DENETIM.SAHADA });
        expect(prisma.audit.updateMany.mock.calls[0][0]).toMatchObject({ where: { status: DENETIM.PLANLANDI }, data: { progress: 25, actualStartDate: expect.any(Date) } });
        prisma.independenceDeclaration.findMany.mockResolvedValue([{ userId: 'gozetmen' }]);
        await expect(servis.uygula('a1', 'BASLAT', undefined, MUFETTIS)).rejects.toThrow('Ayşe');
    });

    it('aynı anda değişen kayda yazmaz', async () => {
        prisma.audit.findFirst.mockResolvedValue(denetim());
        prisma.audit.updateMany.mockResolvedValue({ count: 0 });
        await expect(servis.uygula('a1', 'BASLAT', undefined, MUFETTIS)).rejects.toMatchObject({ status: 409 });
    });

    it('tamamlanınca denetim evrenindeki birimin tarihleri ve sonucu güncellenir', async () => {
        prisma.audit.findFirst.mockResolvedValue(denetim({ status: DENETIM.MUDURDE, reviewedById: 'gozetmen' }));
        await servis.uygula('a1', 'TAMAMLA', undefined, MUDUR);
        const veri = prisma.auditableUnit.update.mock.calls[0][0].data;
        expect(veri).toMatchObject({ lastAuditId: 'a1', lastAuditResult: 'Yeterli' });
        expect(Number(veri.nextAuditDate.slice(0, 4))).toBe(new Date().getFullYear() + 3);
    });

    it('silme iki kişiliktir; ret önceki duruma döndürür', async () => {
        prisma.audit.findFirst.mockResolvedValue(denetim());
        await expect(servis.uygula('a1', 'SILME_TALEBI', '', MUFETTIS)).rejects.toThrow('Silme gerekçesi zorunludur');
        await servis.uygula('a1', 'SILME_TALEBI', 'Mükerrer', MUFETTIS);
        expect(prisma.audit.updateMany.mock.calls[0][0].data).toMatchObject({ previousStatus: DENETIM.PLANLANDI, deletionRequestedById: 'mufettis' });
        prisma.audit.findFirst.mockResolvedValue(denetim({ status: DENETIM.SILME_ONAYINDA, previousStatus: DENETIM.SAHADA, deletionRequestedById: 'mudur' }));
        await expect(servis.uygula('a1', 'SILME_ONAY', undefined, MUDUR)).rejects.toThrow('Kendi silme talebinizi');
        await expect(servis.uygula('a1', 'SILME_GERI_CEK', undefined, MUDUR)).resolves.toMatchObject({ durum: DENETIM.SAHADA });
        prisma.audit.findFirst.mockResolvedValue(denetim({ status: DENETIM.SILME_ONAYINDA, previousStatus: DENETIM.SAHADA, deletionRequestedById: 'mufettis' }));
        await expect(servis.uygula('a1', 'SILME_RED', undefined, MUDUR)).resolves.toMatchObject({ durum: DENETIM.SAHADA });
    });

    it('süre uzatma: geri tarih istenemez, onayda iki bitiş alanı da değişir, talebi açan karar veremez', async () => {
        prisma.audit.findFirst.mockResolvedValue(denetim({ status: DENETIM.SAHADA }));
        await expect(servis.sureUzatmaIste('a1', { yeniBitis: '2026-02-01', gerekce: 'x' }, MUFETTIS)).rejects.toThrow('sonra olmalı');
        const talep = { id: 't1', auditId: 'a1', requestedById: 'mufettis', requestedEndDate: new Date('2026-03-01') };
        prisma.auditExtensionRequest.findFirst.mockResolvedValue(talep);
        await servis.uygula('a1', 'SURE_ONAY', undefined, MUDUR);
        expect(prisma.audit.update.mock.calls[0][0].data).toEqual({ plannedEndDate: talep.requestedEndDate, endDate: '2026-03-01' });
        prisma.auditExtensionRequest.findFirst.mockResolvedValue({ ...talep, requestedById: 'mudur' });
        await expect(servis.uygula('a1', 'SURE_ONAY', undefined, MUDUR)).rejects.toThrow('Kendi süre uzatma');
    });
});

describe('denetim kaydı ve ekibi', () => {
    let prisma: any; let ekip: AuditTeamService; let servis: AuditService; let gorevler: any[];
    const kayit = (ek = {}) => ({
        id: 'a1', title: 'D', auditCode: 'D-1', type: 'Birim Denetimi', status: DENETIM.PLANLANDI, creatorId: 'mudur', supervisorId: 'gozetmen', department: 'Operasyon', auditableUnitId: 'b1',
        processId: null, period: null, riskLevel: 'Orta', isConfidential: false, confidentialityNote: null, plannedStartDate: new Date('2026-01-05'), plannedEndDate: new Date('2026-02-05'),
        teamMembers: [{ userId: 'mufettis', rol: 'EKIP_UYESI' }, { userId: 'gozetmen', rol: 'GOZETIM' }], ...ek,
    });
    const yeni = { title: 'Yeni', type: 'Birim Denetimi', auditableUnitId: 'b1', plannedStartDate: '2026-03-01', plannedEndDate: '2026-03-20', auditors: ['mufettis'], supervisorId: 'gozetmen' };
    beforeEach(() => {
        gorevler = [];
        prisma = {
            audit: { findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), create: jest.fn(({ data }) => ({ id: 'a2', ...data })), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
            auditableUnit: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', name: 'Operasyon' }) }, process: { findFirst: jest.fn().mockResolvedValue(null) },
            user: { findMany: jest.fn(({ where }) => Promise.resolve((where.id ?? where.AND[1].id).in.map((id: string) => ({ id, displayName: id, department: null, promotions: id === 'mufettis' ? gorevler : [], experiences: [] })))) }, orgUnit: { findMany: jest.fn().mockResolvedValue([]) },
            independenceDeclaration: { findMany: jest.fn().mockResolvedValue([]) },
            userLeave: { findMany: jest.fn().mockResolvedValue([]) },
            auditTeamMember: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null), create: jest.fn(), update: jest.fn(), count: jest.fn().mockResolvedValue(0) },
            notification: { createMany: jest.fn() },
        };
        prisma.$transaction = (is: any) => is(prisma);
        const gunluk = { createLog: jest.fn() } as any;
        ekip = new AuditTeamService(prisma, gunluk, new BagimsizlikService(prisma));
        servis = new AuditService(prisma, gunluk, {} as any, {} as any, {} as any, ekip, {} as any, { denetiminSatiri: async () => null, satiraBagla: jest.fn() } as any, { sonraki: async () => 'ŞUB-2026-01' } as any);
        jest.spyOn(servis, 'getAudit').mockResolvedValue({} as any);
    });

    it('gövdede gelen durum dikkate alınmaz; denetim planlı ya da taslak başlar', async () => {
        await expect(servis.createAudit({ ...yeni, status: 'Tamamlandı', progress: 100 } as any, MUDUR)).resolves.toMatchObject({ status: DENETIM.PLANLANDI, progress: 10 });
        await expect(servis.createAudit({ title: 'T', type: 'Birim Denetimi', auditableUnitId: 'b1', taslak: true }, MUDUR)).resolves.toMatchObject({ status: DENETIM.TASLAK });
        await expect(servis.createAudit({ ...yeni, auditors: [] }, MUDUR)).rejects.toThrow('en az bir müfettişi');
        expect(prisma.auditTeamMember.create.mock.calls.map((c: any) => c[0].data)).toEqual([
            { auditId: 'a2', userId: 'mufettis', rol: 'EKIP_UYESI' }, { auditId: 'a2', userId: 'gozetmen', rol: 'GOZETIM' },
        ]);
    });

    it('birimde süren denetim ve takvim çakışması ancak onayla geçilir; bağımsızlık engeli geçilemez', async () => {
        prisma.audit.findFirst.mockResolvedValueOnce({ auditCode: 'D-9', title: 'X', status: DENETIM.SAHADA });
        await expect(servis.createAudit(yeni, MUDUR)).rejects.toMatchObject({ response: { code: 'PARALEL_DENETIM' } });
        prisma.auditTeamMember.findMany.mockResolvedValue([{ userId: 'mufettis', audit: { auditCode: 'D-8', title: 'Y' } }]);
        await expect(servis.createAudit(yeni, MUDUR)).rejects.toMatchObject({ response: { code: 'TAKVIM_CAKISMASI' } });
        gorevler = [{ type: 'Geçici Görevlendirme', department: 'Operasyon', promotionDate: new Date('2025-01-01'), endDate: new Date('2025-06-01') }];
        await expect(servis.createAudit({ ...yeni, allowParallel: true, allowCapacityOverlap: true }, MUDUR)).rejects.toThrow('mufettis (Operasyon biriminde 01.06.2025 tarihine kadar çalıştı');
    });

    it('müfettiş içeriği yazar, planı ve ekibi değiştiremez; onaydaki denetim değişmez', async () => {
        prisma.audit.findFirst.mockResolvedValue(kayit({ status: DENETIM.SAHADA }));
        await servis.updateAudit('a1', { scope: 'Kapsam', status: 'Tamamlandı' } as any, MUFETTIS);
        expect(prisma.audit.updateMany.mock.calls[0][0].data).not.toHaveProperty('status');
        await expect(servis.updateAudit('a1', { auditors: ['mufettis', 'baska'] }, MUFETTIS)).rejects.toThrow('yalnızca gözetim sorumlusu ya da müdür');
        await expect(servis.updateAudit('a1', { plannedEndDate: '2026-05-01' }, MUDUR)).rejects.toThrow('süre uzatma talebi');
        await expect(servis.updateAudit('a1', { plannedEndDate: '2026-02-05', title: 'Yeni ad' }, MUDUR)).resolves.toBeDefined();
        await expect(servis.updateAudit('a1', { supervisorId: null }, MUDUR)).rejects.toThrow('boş bırakılamaz');
        for (const status of [DENETIM.MUDURDE, DENETIM.TAMAMLANDI, DENETIM.IPTAL, DENETIM.SILME_ONAYINDA]) {
            prisma.audit.findFirst.mockResolvedValue(kayit({ status }));
            await expect(servis.updateAudit('a1', { scope: 'x' }, MUDUR)).rejects.toMatchObject({ status: 400 });
        }
        prisma.audit.findFirst.mockResolvedValue(kayit());
        await expect(servis.updateAudit('a1', { scope: 'x' }, BASKA)).rejects.toMatchObject({ status: 403 });
    });

    it('ekip değişince kalanların rolü korunur, çıkan pasifleşir, gözetim sorumlusu tek olur', async () => {
        prisma.auditTeamMember.findMany.mockResolvedValue([
            { id: '1', userId: 'mufettis', rol: 'EKIP_BASKANI', aktif: true }, { id: '2', userId: 'eski', rol: 'EKIP_UYESI', aktif: true }, { id: '3', userId: 'gozetmen', rol: 'GOZETIM', aktif: true },
        ]);
        await expect(ekip.yaz(prisma, 'a1', { uyeler: ['mufettis', 'baska'], gozetimId: 'mudur' })).resolves.toEqual(['baska', 'mudur']);
        expect(prisma.auditTeamMember.update.mock.calls.map((c: any) => [c[0].where.id, c[0].data])).toEqual([['2', { aktif: false }], ['3', { aktif: false }]]);
    });

    it('son müfettiş ve gözetim sorumlusu çıkarılamaz, müfettiş ekibi yönetemez', async () => {
        prisma.audit.findFirst.mockResolvedValue(kayit());
        prisma.auditTeamMember.findFirst.mockResolvedValue({ id: '1', userId: 'mufettis', rol: 'EKIP_UYESI', user: { displayName: 'A' } });
        await expect(ekip.cikar('a1', '1', MUDUR)).rejects.toThrow('müfettiş kalmıyor');
        prisma.auditTeamMember.findFirst.mockResolvedValue({ id: '3', userId: 'gozetmen', rol: 'GOZETIM', user: { displayName: 'V' } });
        await expect(ekip.cikar('a1', '3', MUDUR)).rejects.toThrow('yeni sorumluyu');
        await expect(ekip.ekle('a1', { userId: 'baska', rol: 'EKIP_UYESI' }, MUFETTIS)).rejects.toMatchObject({ status: 403 });
    });

    it('eski kayıtlardaki ekip adları görünür kalır', () => {
        const eski = { team: '["Selim","Sema"]', supervisor: 'Ahmet', teamMembers: [], supervisorUser: null };
        expect(ekipGorunumu(eski)).toMatchObject({ supervisor: 'Ahmet', team: [{ name: 'Selim' }, { name: 'Sema' }] });
        expect(ekipGorunumu({ ...eski, team: 'Ali Veli, Can' }).team).toHaveLength(2);
    });
});
