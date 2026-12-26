import { geciciVeritabani } from '../../test/gecici-veritabani';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { BulguTakibiService } from '../audit/bulgu-takibi.service';
import { FindingWorkflowService } from '../audit/finding-workflow.service';
import { BULGU } from '../audit/finding-workflow';
import { FindingService } from '../audit/finding.service';
import { ROL } from '../auth/permission-catalog';
import { yetkileriEsitle } from '../auth/permission-sync';
import { oturumKullanicisi, ROLLERIYLE } from '../auth/session-user';
import { birimiYanitlayanlar, yanitBirimiDenetle, yanitVerenBirimler } from '../common/birim-yanit';
import { NotificationService } from '../common/notification/notification.service';
import type { PrismaService } from '../common/prisma.service';
import { OrganizationService } from '../organization/organization.service';
import { UnitPortalService } from './unit-portal.service';

const GUN = 86400000;
const gun = (n: number) => new Date(Date.now() + n * GUN).toISOString().slice(0, 10);

describe('Birimi kim yanıtlar', () => {
    let db: PrismaService, kapat: () => Promise<void>, portal: UnitPortalService, bulgular: FindingService, takip: BulguTakibiService;
    const kayit = { createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) } as any, Y = 'AUDIT:UNIT_RESPOND' as const;
    const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur', displayName: 'mudur' });
    let sira = 0;
    const kisi = (id: string, department: string | null, rol: string | null = ROL.BIRIM) => db.user.create({ data: { id, username: id, displayName: id, department, ...(rol && { roles: { create: { role: { connect: { code: rol } } } } }) } });
    /** Portala giren kişi; oturumdaki gibi veritabanından okunur. */
    const giris = async (id: string) => {
        const u = oturumKullanicisi(await db.user.findUniqueOrThrow({ where: { id }, include: ROLLERIYLE }));
        return { id: u.id, ad: u.displayName, birimler: u.birimler, kaynaklar: ['TEFTIS'] as any };
    };
    const bulgu = (ek = {}) => db.finding.create({ data: { code: `B-${++sira}`, auditId: 'd', title: `Bulgu ${sira}`, risk: 'Orta', status: BULGU.TEBLIG_EDILDI, description: 'x', department: 'Operasyon', createdById: 'mufettis', notificationDate: new Date(), ...ek } });
    const yanit = (termin: string) => ({ gorus: 'KATILIYOR' as const, aciklama: 'Tespite katılıyoruz.', aksiyonlar: [{ tanim: 'Prosedür güncellenecek', termin }] });
    const okunan = (userId: string) => db.notification.findMany({ where: { userId }, select: { title: true, link: true } });

    beforeAll(async () => {
        // Yıl sonu dönemine termin verilemediği için gün sabitlenir.
        jest.useFakeTimers({ now: new Date('2026-03-02T09:00:00'), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'hrtime', 'performance'] });
        ({ db, kapat } = await geciciVeritabani('birim-yanit'));
        await yetkileriEsitle(db);
        await kisi('mudur', 'Teftiş Kurulu', ROL.TEFTIS_MUDURU);
        await kisi('mufettis', 'Teftiş Kurulu', ROL.MUFETTIS);
        await kisi('calisan', 'Operasyon');
        await kisi('gmy', 'Genel Müdürlük');
        await kisi('vekil', 'Hukuk');
        await kisi('rolsuz', 'Operasyon', null);
        await db.orgUnit.createMany({ data: [{ id: 'opr', name: 'Operasyon', code: 'OPR', type: 'x' }, { id: 'huk', name: 'Hukuk', code: 'HUK', type: 'x' }, { id: 'bos', name: 'Arşiv', code: 'ARS', type: 'x' }] });
        await db.audit.create({ data: { id: 'd', auditCode: 'BİR-1', title: 'Operasyon Denetimi', type: 'Birim Denetimi', department: 'Operasyon', startDate: '2026-01-01', status: 'Devam Ediyor', creatorId: 'mufettis' } });
        const bildirim = new NotificationService(db), akis = new FindingWorkflowService(db, kayit);
        akis.onModuleInit();
        bulgular = new FindingService(db, kayit, akis, {} as any, {} as any);
        takip = new BulguTakibiService(db, akis, kayit, bildirim);
        portal = new UnitPortalService(db, bulgular, {} as any, {} as any, kayit, bildirim, {} as any);
    }, 60000);
    afterAll(() => { jest.useRealTimers(); return kapat(); });
    beforeEach(async () => {
        await db.finding.deleteMany(); await db.notification.deleteMany(); await db.evidence.deleteMany();
        await db.orgUnit.update({ where: { id: 'opr' }, data: { sorumluId: 'gmy', vekilId: 'vekil', isActive: true } });
        await db.orgUnit.update({ where: { id: 'huk' }, data: { sorumluId: null, vekilId: null } });
        await db.user.updateMany({ data: { isActive: true } });
        await db.user.update({ where: { id: 'calisan' }, data: { department: 'Operasyon' } });
    });

    it('birimde çalışan, sorumlu ve vekil yanıtlar; rolü olmayan, ayrılan ve görevi biten yanıtlamaz', async () => {
        const kimler = async (b: string) => (await birimiYanitlayanlar(db, Y, b)).sort();
        expect(await kimler('Operasyon')).toEqual(['calisan', 'gmy', 'vekil']);
        expect(await kimler('Hukuk')).toEqual(['vekil']);
        expect(await birimiYanitlayanlar(db, Y, null)).toEqual([]);
        await db.user.update({ where: { id: 'gmy' }, data: { isActive: false } });
        expect(await kimler('Operasyon')).toEqual(['calisan', 'vekil']);
        await db.orgUnit.update({ where: { id: 'opr' }, data: { vekilId: 'rolsuz' } });
        expect(await kimler('Operasyon')).toEqual(['calisan']);
        await db.user.update({ where: { id: 'calisan' }, data: { department: 'Hukuk' } });
        expect(await kimler('Operasyon')).toEqual([]);
        await expect(yanitBirimiDenetle(db, Y, 'Operasyon')).rejects.toThrow('yanıt verebilecek kullanıcı yok');
        await expect(yanitBirimiDenetle(db, Y, 'Hukuk', 'gmy')).rejects.toThrow('bu birim adına yanıt veremez');
    });

    it('pasif birimin sorumlusu o birimin kaydını göremez', async () => {
        await db.orgUnit.update({ where: { id: 'opr' }, data: { isActive: false } });
        expect((await giris('gmy')).birimler).toEqual(['Genel Müdürlük']);
        expect((await yanitVerenBirimler(db, Y)).find(b => b.birim === 'Hukuk')!.kisiler.map(k => k.id)).toEqual(['vekil']);
    });

    it('başka birimde kayıtlı sorumlu bulguyu açar ve birim adına yanıtlar', async () => {
        const f = await bulgu(), g = await giris('gmy');
        expect((await portal.list(g)).map(k => [k.id, k.birim])).toEqual([[f.id, 'Operasyon']]);
        expect((await portal.respond('TEFTIS', f.id, yanit(gun(20)), g)).yanit).toMatchObject({ gorusKodu: 'KATILIYOR' });
        expect(await okunan('gmy')).toEqual([]);
        expect((await okunan('mufettis'))[0].title).toBe('Bulguya birim yanıtı');
    });

    it('birden çok birimin sorumlusu bütün kayıtlarını birim adıyla görür, ilgisiz birimi göremez', async () => {
        await db.orgUnit.update({ where: { id: 'huk' }, data: { sorumluId: 'gmy' } });
        await bulgu(); await bulgu({ department: 'Hukuk' }); const baska = await bulgu({ department: 'Arşiv' });
        const g = await giris('gmy');
        expect((await portal.list(g)).map(k => k.birim).sort()).toEqual(['Hukuk', 'Operasyon']);
        await expect(portal.detail('TEFTIS', baska.id, g)).rejects.toThrow('biriminize tebliğ edilmemiş');
        expect(await portal.list({ ...g, birimler: [] })).toEqual([]);
    });

    it('çalışan yanıtlayınca birim sorumlusuna bildirim gider', async () => {
        const f = await bulgu();
        await portal.respond('TEFTIS', f.id, yanit(gun(20)), await giris('calisan'));
        expect(await okunan('gmy')).toEqual([{ title: 'Biriminiz adına yanıt verildi', link: `/portal/TEFTIS/${f.id}` }]);
        expect(await okunan('vekil')).toEqual([]);
    });

    it('müfettiş termin verdiyse aksiyon o tarihi aşamaz; birim önce süre uzatma isteyebilir', async () => {
        const f = await bulgu({ dueDate: new Date(gun(20)) }), c = await giris('calisan');
        expect(await portal.detail('TEFTIS', f.id, c)).toMatchObject({ enGecTermin: new Date(gun(20)), islemler: { yanitla: true, sureUzat: true } });
        await expect(portal.respond('TEFTIS', f.id, yanit(gun(21)), c)).rejects.toThrow('bulgunun termininden');
        await portal.requestExtension(f.id, { yeniTarih: gun(30), gerekce: 'Yazılım değişikliği bu tarihte tamamlanacak.' }, c);
        const talep = await db.extensionRequest.findFirstOrThrow({ where: { findingId: f.id } });
        await bulgular.handleExtensionRequest(talep.id, 'Onaylandı', '', mudur);
        await portal.respond('TEFTIS', f.id, yanit(gun(30)), c);
        expect(await db.finding.findUniqueOrThrow({ where: { id: f.id } })).toMatchObject({ dueDate: new Date(gun(30)), terminBirimden: false });
    });

    it('termini birim verdiyse iade edilen yanıtta birim termini yeniden belirler; müfettiş değiştirirse kesinleşir', async () => {
        const f = await bulgu(), c = await giris('calisan');
        expect((await portal.detail('TEFTIS', f.id, c)).islemler.sureUzat).toBe(false);
        await portal.respond('TEFTIS', f.id, yanit(gun(15)), c);
        expect(await db.finding.findUniqueOrThrow({ where: { id: f.id } })).toMatchObject({ dueDate: new Date(gun(15)), terminBirimden: true });
        await db.finding.update({ where: { id: f.id }, data: { status: BULGU.TEBLIG_EDILDI, yanitIadeGerekcesi: 'Eksik' } });
        expect((await portal.detail('TEFTIS', f.id, c)).enGecTermin).toBeNull();
        await portal.respond('TEFTIS', f.id, yanit(gun(25)), c);
        expect(await db.finding.findUniqueOrThrow({ where: { id: f.id } })).toMatchObject({ dueDate: new Date(gun(25)), terminBirimden: true });
        await db.finding.update({ where: { id: f.id }, data: { status: BULGU.TEBLIG_EDILDI } });
        await portal.respond('TEFTIS', f.id, { gorus: 'KATILMIYOR', aciklama: 'Tespite katılmıyoruz.' }, c);
        expect(await db.finding.findUniqueOrThrow({ where: { id: f.id } })).toMatchObject({ dueDate: null, terminBirimden: false });
    });

    it('birimin gönderdiği belge, gönderen kişi birim değiştirse de portalda kalır; müfettişin belgesi görünmez', async () => {
        const f = await bulgu(), belge = (ad: string, birimden: boolean, yukleyenId: string) => db.evidence.create({ data: { ad, birimden, yukleyenId, kaynakTuru: 'BULGU', kaynakId: f.id, kanitTuru: 'Belge' } as any });
        await belge('birimin.pdf', true, 'calisan'); await belge('denetim.pdf', false, 'mufettis');
        await db.user.update({ where: { id: 'calisan' }, data: { department: 'Hukuk' } });
        expect((await portal.detail('TEFTIS', f.id, await giris('gmy'))).kanitlar.map(k => k.ad)).toEqual(['birimin.pdf']);
        await expect(portal.detail('TEFTIS', f.id, await giris('calisan'))).rejects.toThrow('tebliğ edilmemiş');
    });

    it('termin hatırlatması sorumluya da gider', async () => {
        await bulgu({ status: BULGU.TAKIPTE, dueDate: new Date(gun(-3)) });
        await (takip as any).birimeHatirlat('Operasyon', [{ bulgu: { id: 'x', code: 'B', title: 't', department: 'Operasyon' }, termin: new Date(), konu: 'k', kalan: -3 }]);
        for (const id of ['calisan', 'gmy', 'vekil']) expect((await okunan(id)).length).toBe(1);
    });

    it('yanıtın son günü tebliğde ve iadede yazılır; yanıtlanmayan bulgu hatırlatılır, yanıtlanınca hatırlatma kesilir', async () => {
        const f = await bulgu({ status: BULGU.TEBLIGE_HAZIR, notificationDate: null, createdById: 'mudur' }), c = await giris('calisan'), oku = () => db.finding.findUniqueOrThrow({ where: { id: f.id } });
        await bulgular.notifyFinding(f.id, mudur);
        const ilk = (await oku()).yanitSonTarihi!;
        expect(ilk.toISOString().slice(0, 10)).toBe('2026-03-11');
        expect(await portal.detail('TEFTIS', f.id, c)).toMatchObject({ sonTarih: ilk, gecikti: false });
        await db.notification.deleteMany();
        await takip.izle(new Date('2026-03-09T08:00:00'));
        expect(await okunan('gmy')).toEqual([{ title: 'Bulgu yanıtınız bekleniyor', link: `/portal/TEFTIS/${f.id}` }]);
        await takip.izle(new Date('2026-03-23T08:00:00'));
        expect((await okunan('gmy')).map(b => b.title)).toContain('Bulgu yanıtı gecikti');
        await portal.respond('TEFTIS', f.id, yanit(gun(20)), c);
        await db.notification.deleteMany();
        await takip.izle(new Date('2026-03-16T08:00:00'));
        expect(await okunan('gmy')).toEqual([]);
        await db.finding.update({ where: { id: f.id }, data: { yanitSonTarihi: null } });
        await (bulgular as any).workflow.yurut(f.id, 'YANITI_IADE_ET', 'Termin gerekçesi eksik.', mudur);
        expect((await oku()).yanitSonTarihi).toEqual(ilk);
    });

    it('organizasyon ekranı kimsenin yanıtlayamayacağı birimi ve rolü olmayan sorumluyu gösterir', async () => {
        await db.orgUnit.update({ where: { id: 'bos' }, data: { sorumluId: 'rolsuz' } });
        const servis = new OrganizationService(db, kayit), { birimler } = await servis.yonetim();
        const b = (ad: string) => birimler.find(x => x.name === ad)!;
        expect(b('Operasyon')).toMatchObject({ yanitsiz: [], yanitlayanlar: ['calisan', 'gmy', 'vekil'] });
        expect(b('Arşiv')).toMatchObject({ yanitsiz: ['audit', 'control', 'risk'], yanitlayanlar: [] });
        const k = await servis.kisiler();
        expect(k.find(x => x.id === 'rolsuz')).toMatchObject({ yanitlar: false, rolBekliyor: false });
        expect(k.find(x => x.id === 'gmy')).toMatchObject({ yanitlar: true });
    });
});
