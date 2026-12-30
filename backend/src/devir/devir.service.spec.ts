import { geciciVeritabani } from '../../test/gecici-veritabani';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { AuditTeamService } from '../audit/audit-team.service';
import { BagimsizlikService } from '../audit/bagimsizlik.service';
import { ROL } from '../auth/permission-catalog';
import { yetkileriEsitle } from '../auth/permission-sync';
import type { PrismaService } from '../common/prisma.service';
import { DevirService } from './devir.service';

describe('İş devri', () => {
    let db: PrismaService, kapat: () => Promise<void>, servis: DevirService;
    const kayit = { createLog: jest.fn() }, bildirim = { create: jest.fn() }, etik = { devret: jest.fn() };
    const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur' }), icKontrol = rolKullanicisi(ROL.IC_KONTROL_YONETICISI, { id: 'ky' });
    const GEREKCE = 'Görevden ayrıldı';
    const kisi = (id: string, rol: string, department = 'Teftiş Kurulu', isActive = true) => db.user.create({ data: { id, username: id, displayName: id.toUpperCase(), department, isActive, roles: { create: { role: { connect: { code: rol } } } } } });

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('devir'));
        await yetkileriEsitle(db);
        for (const [id, rol] of [['mudur', ROL.TEFTIS_MUDURU], ['ayrilan', ROL.MUFETTIS], ['yeni', ROL.MUFETTIS], ['gozetmen', ROL.GOZETIM], ['uzman', ROL.IC_KONTROL_UZMANI]]) await kisi(id, rol);
        await kisi('pasif', ROL.MUFETTIS, 'Teftiş Kurulu', false);
        await kisi('b1', ROL.BIRIM, 'Operasyon', false);
        await kisi('b2', ROL.BIRIM, 'Operasyon');
        await kisi('b3', ROL.BIRIM, 'Hukuk');
        servis = new DevirService(db, kayit as any, bildirim as any, new AuditTeamService(db, kayit as any, new BagimsizlikService(db)), etik as any);
    }, 60000);
    afterAll(() => kapat());
    beforeEach(() => jest.clearAllMocks());

    const denetim = (kod: string, status = 'Devam Ediyor') => db.audit.create({
        data: {
            auditCode: kod, title: `Denetim ${kod}`, type: 'Birim Denetimi', startDate: '2026-01-01', status, creatorId: 'mudur', supervisorId: 'gozetmen',
            teamMembers: { create: [{ userId: 'ayrilan', rol: 'EKIP_BASKANI', planlananGun: 7 }, { userId: 'gozetmen', rol: 'GOZETIM' }] },
        },
    });
    const devret = (isler: [string, string, string][], ek = {}) => servis.devret('AUDIT', 'ayrilan', { isler: isler.map(([tur, id, devralanId]) => ({ tur, id, devralanId })) as any, gerekce: GEREKCE, ...ek }, mudur);

    it('rol, planlanan gün ve başlanmamış adımlar yeni kişiye geçer; onaydaki adım hazırlayanda kalır', async () => {
        const d = await denetim('D1');
        const p = await db.auditProgram.create({ data: { auditId: d.id, baslik: 'P', sorumluId: 'ayrilan', steps: { create: [{ title: 'A', assigneeId: 'ayrilan', status: 'Planlandı' }, { title: 'B', assigneeId: 'ayrilan', status: 'Onay Bekliyor' }] as any } }, include: { steps: true } });
        const { gruplar } = await servis.oku('AUDIT', 'ayrilan', mudur);
        expect(gruplar[0].kayitlar[0]).toMatchObject({ kod: 'D1', ayrinti: 'Ekip Başkanı · 1 test adımı' });
        expect(gruplar[0].adaylar.map(a => a.id)).toEqual(expect.arrayContaining(['yeni', 'gozetmen', 'mudur']));
        expect(gruplar[0].adaylar.map(a => a.id)).not.toEqual(expect.arrayContaining(['pasif']));

        expect(await devret([['DENETIM', d.id, 'yeni']])).toEqual({ devredilen: 1, kalan: [] });
        const uyeler = await db.auditTeamMember.findMany({ where: { auditId: d.id } });
        expect(uyeler.find(u => u.userId === 'ayrilan')!.aktif).toBe(false);
        expect(uyeler.find(u => u.userId === 'yeni')).toMatchObject({ aktif: true, rol: 'EKIP_BASKANI', planlananGun: 7 });
        const adimlar = await db.auditTest.findMany({ where: { programId: p.id }, orderBy: { title: 'asc' } });
        expect(adimlar.map(a => a.assigneeId)).toEqual(['yeni', 'ayrilan']);
    });

    it('gözetim sorumlusu kendi denetiminin çalışmasını devralamaz; nedeni yazılır, kayıt yerinde kalır', async () => {
        const d = await denetim('D2');
        const { devredilen, kalan } = await devret([['DENETIM', d.id, 'gozetmen']]);
        expect(devredilen).toBe(0);
        expect(kalan).toEqual([expect.objectContaining({ kod: 'D2', neden: expect.stringContaining('gözetim sorumlusu') })]);
        expect(await db.auditTeamMember.count({ where: { auditId: d.id, userId: 'ayrilan', aktif: true } })).toBe(1);
    });

    it('süren denetimin bulgusu yalnızca ekipteki kişiye geçer; denetimle birlikte devredilirse sorun olmaz', async () => {
        const d = await denetim('D3');
        const bulgu = (code: string) => db.finding.create({ data: { auditId: d.id, code, title: code, status: 'Taslak', risk: 'Orta', assignedUserId: 'ayrilan' } });
        const b = await bulgu('B1');
        expect((await devret([['BULGU', b.id, 'yeni']])).kalan[0].neden).toContain('Önce denetim görevini');
        // Sıra istekte ters verilse de denetim önce geçer.
        expect(await devret([['BULGU', b.id, 'yeni'], ['DENETIM', d.id, 'yeni']])).toEqual({ devredilen: 2, kalan: [] });
        expect((await db.finding.findUniqueOrThrow({ where: { id: b.id } })).assignedUserId).toBe('yeni');
        expect(bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'yeni', title: 'Size iş devredildi' }));
    });

    it('teftiş yetkisi olmayan ya da pasif kişi seçilemez', async () => {
        const d = await denetim('D4');
        for (const id of ['uzman', 'pasif']) expect((await devret([['DENETIM', d.id, id]])).kalan[0].neden).toBe('Seçilen kişi bu işi devralamaz.');
    });

    it('birimdeki sorumluluk yalnızca aynı birimdeki kişiye geçer ve başka modülden görünmez', async () => {
        const k = await db.controlItem.create({ data: { code: 'K1', title: 'Kontrol', department: 'Operasyon', ownerId: 'b1', creatorId: 'uzman' } });
        const { kisi: { aktif }, gruplar } = await servis.oku('CONTROL', 'b1', icKontrol);
        expect(aktif).toBe(false);
        expect(gruplar).toEqual([expect.objectContaining({ tur: 'KONTROL', birim: 'Operasyon', adaylar: [expect.objectContaining({ id: 'b2' })] })]);
        expect((await servis.oku('RISK', 'b1', icKontrol)).gruplar).toEqual([]);
        const ver = (devralanId: string) => servis.devret('CONTROL', 'b1', { isler: [{ tur: 'KONTROL', id: k.id, devralanId }], gerekce: GEREKCE }, icKontrol);
        expect((await ver('b3')).kalan).toHaveLength(1);
        expect(await ver('b2')).toEqual({ devredilen: 1, kalan: [] });
        expect(kayit.createLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'İş devredildi', targetType: 'ControlItem', details: `K1: B1 yerine B2. Gerekçe: ${GEREKCE}` }));
    });

    it('etik bildirimi yalnızca atama yetkisi olan devreder', async () => {
        const e = await db.ethicsReport.create({ data: { type: 'Diğer', recordNo: 'ETK-1', status: 'İnceleniyor', description: 'x', priority: 'Orta', assigneeId: 'ayrilan', trackingCode: 't1' } });
        const turler = async (u: any) => (await servis.oku('AUDIT', 'ayrilan', u)).gruplar.map(g => g.tur);
        expect(await turler(mudur)).toContain('ETIK');
        expect(await turler({ ...mudur, permissions: mudur.permissions.filter(p => p.action !== 'ASSIGN') })).not.toContain('ETIK');
        await devret([['ETIK', e.id, 'yeni']]);
        expect(etik.devret).toHaveBeenCalledWith(e.id, 'yeni', expect.objectContaining({ id: 'mudur' }));
    });
});
