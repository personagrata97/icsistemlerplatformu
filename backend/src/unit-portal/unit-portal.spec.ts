import { ConciliationService } from '../audit/conciliation-new.service';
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
import { RiskKabuluService } from '../risk-kabulu/risk-kabulu.service';
import { UnitPortalService } from './unit-portal.service';

const GUN = 86400000;
const gun = (n: number) => new Date(Date.now() + n * GUN).toISOString().slice(0, 10);

describe('Birimi kim yanıtlar', () => {
    let db: PrismaService, kapat: () => Promise<void>, portal: UnitPortalService, bulgular: FindingService, takip: BulguTakibiService;
    const kayit = { getHistoryOf: async () => new Map(), createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) } as any, Y = 'AUDIT:UNIT_RESPOND' as const;
    const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur', displayName: 'mudur' });
    let sira = 0;
    const kisi = (id: string, department: string | null, rol: string | null = ROL.BIRIM) => db.user.create({ data: { id, username: id, displayName: id, department, ...(rol && { roles: { create: { role: { connect: { code: rol } } } } }) } });
    /** Portala giren kişi; oturumdaki gibi veritabanından okunur. */
    const giris = async (id: string) => {
        const u = oturumKullanicisi(await db.user.findUniqueOrThrow({ where: { id }, include: ROLLERIYLE }));
        return { id: u.id, ad: u.displayName, birimler: u.birimler, kaynaklar: ['TEFTIS'] as any };
    };
    const bulgu = (ek = {}) => db.finding.create({ data: { code: `B-${++sira}`, auditId: 'd', title: `Bulgu ${sira}`, risk: 'Orta', status: BULGU.TEBLIG_EDILDI, description: 'x', department: 'Operasyon', createdById: 'mufettis', notificationDate: new Date(), ...ek } });
    const yanit = (termin: string) => ({ gorus: 'KATILIYOR' as const, aciklama: 'Tespite katılıyoruz.', aksiyonlar: [{ tanim: 'Prosedür güncellenecek', sorumlu: 'Şube Müdürü', termin }] });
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
        portal = new UnitPortalService(db, bulgular, {} as any, {} as any, kayit, bildirim, {} as any, new RiskKabuluService(db, kayit, bildirim, akis, {} as any, {} as any));
    }, 60000);
    afterAll(() => { jest.useRealTimers(); return kapat(); });
    beforeEach(async () => {
        await db.finding.deleteMany(); await db.notification.deleteMany(); await db.evidence.deleteMany();
        await db.orgUnit.update({ where: { id: 'opr' }, data: { sorumluId: 'gmy', vekilId: 'vekil', isActive: true } });
        await db.orgUnit.update({ where: { id: 'huk' }, data: { sorumluId: null, vekilId: null } });
        await db.user.updateMany({ data: { isActive: true } });
        await db.user.update({ where: { id: 'calisan' }, data: { department: 'Operasyon' } });
    });

    it('birim, haberi olmayan denetimi görmez', async () => {
        const denetim = (id: string, ek = {}) => db.audit.create({ data: { id, auditCode: id, title: id, type: 'Birim Denetimi', department: 'Operasyon', startDate: '2026-03-01', status: 'Planlandı', creatorId: 'mufettis', opinion: 'gizli kanaat', ...ek } });
        const gorulen = async () => (await portal.denetimler(await giris('calisan'))).map(d => d.id).sort();
        await denetim('habersiz'); await denetim('sahada', { status: 'Devam Ediyor' }); await denetim('taslak', { status: 'Taslak' }); await denetim('gizli', { status: 'Tamamlandı', isConfidential: true });
        await denetim('sorusturma', { status: 'Tamamlandı', type: 'Soruşturma' }); await denetim('biten', { status: 'Tamamlandı' }); await denetim('baska', { status: 'Tamamlandı', department: 'Hukuk' });
        expect(await gorulen()).toEqual(['biten']);
        const yazi = (type: string, status = 'Gönderildi') => db.auditCommunication.create({ data: { auditId: 'habersiz', type, subject: 'x', content: 'x', status } as any });
        await yazi('ASSIGNMENT_LETTER'); await yazi('NOTIFICATION', 'Taslak');
        expect(await gorulen()).toEqual(['biten']);
        await yazi('NOTIFICATION');
        await db.auditMeeting.create({ data: { auditId: 'sahada', type: 'OPENING', title: 'Açılış', meetingDate: new Date(), davetTarihi: new Date() } as any });
        await bulgu({ auditId: 'sorusturma' }); await bulgu({ auditId: 'baska' }); await bulgu({ auditId: 'gizli' }); await bulgu({ auditId: 'taslak', status: BULGU.TASLAK });
        expect(await gorulen()).toEqual(['baska', 'biten', 'habersiz', 'sahada', 'sorusturma']);
        await db.audit.update({ where: { id: 'sahada' }, data: { status: 'Müdür Onayında' } });
        const [d] = (await portal.denetimler(await giris('calisan'))).filter(x => x.id === 'sahada');
        expect(d).toMatchObject({ durum: 'Devam Ediyor', birimler: ['Operasyon'], bulgular: [] });
        expect(JSON.stringify(d)).not.toContain('gizli kanaat');
        await db.auditCommunication.deleteMany(); await db.auditMeeting.deleteMany(); await db.finding.deleteMany(); await db.audit.deleteMany({ where: { id: { not: 'd' } } });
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
        await portal.requestExtension(f.id, { yeniTarih: gun(30), gerekce: 'Yazılım değişikliği bu tarihte tamamlanacak.' }, undefined, c);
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
        await portal.respond('TEFTIS', f.id, { gorus: 'KATILMIYOR', aciklama: 'Tespite katılmıyoruz, tutanak tam.' }, c);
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

    it('kısmen katılan birim noktaları tek tek gerekçelendirir; değerlendirme yazılmadan ve yanıtı veren kişi tarafından takibe alınamaz', async () => {
        const f = await bulgu({ rootCause: 'Görevlendirme yok' }), c = await giris('calisan'), akis = (bulgular as any).workflow;
        const kismen = (noktalar?: any[]) => portal.respond('TEFTIS', f.id, { ...yanit(gun(20)), gorus: 'KISMEN_KATILIYOR', noktalar }, c);
        expect((await portal.detail('TEFTIS', f.id, c)).katilmamaNoktalari.map(n => n.kod)).toEqual(['TESPIT', 'RISK', 'KOK_NEDEN']);
        await expect(kismen()).rejects.toThrow('Katılmadığınız noktaları seçin');
        await expect(kismen([{ nokta: 'RISK', gerekce: 'Yüksek değil' }])).rejects.toThrow('en az 20 karakterle');
        await expect(kismen([{ nokta: 'ONERI', gerekce: 'Bu bulguda öneri yazılmamış.' }])).rejects.toThrow('bu kayıtta yok');
        const detay = await kismen([{ nokta: 'RISK', gerekce: 'Üç sayımın ikisi aynı gün düzeltildi.' }]);
        expect(detay.yanit).toMatchObject({ gorus: 'Kısmen katılıyor', aciklama: 'Risk seviyesi: Üç sayımın ikisi aynı gün düzeltildi.', noktalar: [{ nokta: 'RISK' }] });
        expect(await bulgular.getFinding(f.id, mudur)).toMatchObject({ birimGorusu: 'KISMEN_KATILIYOR', yanitlayan: expect.any(String) });
        await expect(akis.uygula(f.id, 'TAKIBE_AL', undefined, mudur)).rejects.toThrow('görüşünüz için en az 20 karakter');
        const not = 'Düzeltme sonradan yapıldığı için risk seviyesi değişmedi.';
        await expect(akis.uygula(f.id, 'TAKIBE_AL', not, { ...mudur, id: 'calisan' })).rejects.toThrow('Birimin yanıtını siz verdiniz');
        await akis.uygula(f.id, 'TAKIBE_AL', not, mudur);
        expect((await portal.detail('TEFTIS', f.id, c)).yanit).toMatchObject({ degerlendirme: not });
        expect((await okunan('calisan')).map(b => b.title)).toContain('Yanıtınız incelendi, aksiyonlarınız takibe alındı');
    });

    it('reddedilen itiraz yinelenemez; kabul edilen itirazda bulgu risk kabulüne değil düzeltmeye döner', async () => {
        const c = await giris('calisan'), itirazlar = new ConciliationService(db, kayit, (bulgular as any).workflow);
        const itiraz = { gorus: 'KATILMIYOR' as const, aciklama: 'Sayım tutanakları denetimden önce imzalanmıştı.' };
        const karar = async (findingId: string, durum: any) => itirazlar.decideObjection((await db.findingObjection.findFirstOrThrow({ where: { findingId } })).id, { durum, karar: mudur, kararGerekce: 'Tutanaklar yeniden incelendi.' });
        const ret = await bulgu(), kabul = await bulgu();
        await portal.respond('TEFTIS', ret.id, itiraz, c);
        await karar(ret.id, 'REDDEDILDI');
        expect(await portal.detail('TEFTIS', ret.id, c)).toMatchObject({ itirazEngeli: expect.stringContaining('yeniden itiraz'), iadeGerekcesi: 'Tutanaklar yeniden incelendi.' });
        await expect(portal.respond('TEFTIS', ret.id, itiraz, c)).rejects.toThrow('yeniden itiraz edemezsiniz');
        await portal.respond('TEFTIS', kabul.id, itiraz, c);
        await karar(kabul.id, 'KABUL_EDILDI');
        expect(await db.finding.findUniqueOrThrow({ where: { id: kabul.id } })).toMatchObject({ status: BULGU.REVIZYON, notificationDate: null, isRiskAccepted: false });
        expect(await db.findingObjection.findFirstOrThrow({ where: { findingId: kabul.id } })).toMatchObject({ durum: 'KABUL_EDILDI', kararGerekce: 'Tutanaklar yeniden incelendi.' });
    });

    it('ikinci süre uzatmada onaylayanın adı ve belgesi aranır', async () => {
        const f = await bulgu({ status: BULGU.TAKIPTE, dueDate: new Date(gun(5)), responseDate: new Date(), isAgreed: true }), c = await giris('calisan');
        const ekle = jest.fn(); (bulgular as any).kanitServisi = { ekle };
        await db.extensionRequest.create({ data: { findingId: f.id, currentDeadline: gun(1), requestedDeadline: gun(5), reason: 'x', status: 'Onaylandı', requestorId: 'calisan', requestorName: 'x' } });
        const talep = { yeniTarih: gun(15), gerekce: 'Yazılım değişikliği henüz tamamlanmadı.' }, belge = { originalname: 'onay.pdf' } as any;
        await expect(portal.requestExtension(f.id, talep, belge, c)).rejects.toThrow('adını yazın ve onay belgesini ekleyin');
        await expect(portal.requestExtension(f.id, { ...talep, ustOnaylayan: 'Ali Kaya' }, undefined, c)).rejects.toThrow('onay belgesini ekleyin');
        await portal.requestExtension(f.id, { ...talep, ustOnaylayan: 'Ali Kaya' }, belge, c);
        expect(ekle).toHaveBeenCalledWith('BULGU', f.id, belge, expect.objectContaining({ birimden: true, aciklama: 'Süre uzatma onayı: Ali Kaya' }), expect.anything());
        expect(await db.extensionRequest.findFirstOrThrow({ where: { findingId: f.id, status: 'Beklemede' } })).toMatchObject({ ustOnaylayan: 'Ali Kaya' });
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
