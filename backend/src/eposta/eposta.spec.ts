import { EventEmitter2 } from '@nestjs/event-emitter';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { smtpYakala } from '../../test/smtp-yakala';
import { BulguTakibiService, gelenAdimlar } from '../audit/bulgu-takibi.service';
import { CommunicationService } from '../audit/communication.service';
import { EthicsService } from '../audit/ethics.service';
import { EtikIncelemeService } from '../audit/etik-inceleme.service';
import { BULGU } from '../audit/finding-workflow';
import { FindingWorkflowService } from '../audit/finding-workflow.service';
import { FindingService } from '../audit/finding.service';
import { birimeHitap } from '../audit/yazi-metni';
import { ROL } from '../auth/permission-catalog';
import { yetkileriEsitle } from '../auth/permission-sync';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { NotificationService } from '../common/notification/notification.service';
import type { PrismaService } from '../common/prisma.service';
import { EpostaService } from './eposta.service';
import { cozumle, GelenEpostaService } from './gelen.service';
import { microsoftOturumuKapat } from './microsoft365';
import { DURUM, GondericiService } from './gonderici.service';
import { birimAlicilari, epostaEkle } from './kuyruk';
import { bloklar, duzMetin, METIN_KODLARI, metinTanimi, metniDenetle, yaziBloklari } from './sablonlar';

const U = 'emlakkatilimtfs.com.tr', a = (ad: string) => `${ad}@${U}`, gun = (n: number, t = Date.now()) => new Date(t + n * 86400000);

describe('Metinler', () => {
    it('bütün varsayılan metinler kendi kuralına uyar', () => {
        for (const k of METIN_KODLARI) expect([k, metniDenetle(k, metinTanimi(k).konu, metinTanimi(k).metin)]).toEqual([k, null]);
    });
    it('boş bilgi satırı yazılmaz, değerin içindeki metin biçimi değiştiremez', () => {
        expect(bloklar('Yer: {Yer}\nTarih: {Tarih}', { Yer: null, Tarih: 'A: {Yer}' })).toEqual([{ tur: 'bilgi', satirlar: [['Tarih', 'A: {Yer}']] }]);
        expect(duzMetin('Sayın\nYer: {Yer}\nSon', {})).toBe('Sayın\nSon');
    });
    it('tanımsız alan, satır içindeki kayıt listesi ve eksik takip kodu kabul edilmez', () => {
        expect(metniDenetle('BULGU_TEBLIG', 'x', '{Şifre}')).toContain('kullanılamaz');
        expect(metniDenetle('BULGU_HATIRLATMA', 'x', 'Liste: {Kayıtlar}')).toContain('ayrı bir satıra');
        expect(metniDenetle('ETIK_ALINDI', 'x', 'Alındı')).toContain('{Takip Kodu}');
    });
    it('birime hitap ekleri', () => {
        expect(birimeHitap('Mali İşler Müdürlüğü')).toEqual({ hitap: 'Mali İşler Müdürlüğüne', iyelik: 'Müdürlüğünüz' });
        expect(birimeHitap('Kadıköy Şubesi').hitap).toBe('Kadıköy Şubesine');
        expect(birimeHitap('Operasyon').hitap).toBe('Operasyon Birimine');
    });
});

it('hatırlatma adımları: kaçırılan gün tamamlanır, kademe gecikme gününden sonra başlar', () => {
    const k = [{ gun: 7, alici: 'TEFTIS' as const }, { gun: 30, alici: 'UST_BIRIM' as const }];
    expect(gelenAdimlar(5, [3, 1], [7], k)).toEqual({ hatirlatma: [], kademe: [] });
    expect(gelenAdimlar(1, [3, 1], [7], k).hatirlatma).toEqual(['ONCE:3', 'ONCE:1']);
    expect(gelenAdimlar(-8, [3, 1], [7, 15], k)).toMatchObject({ hatirlatma: ['SONRA:7'], kademe: [{ adim: 'TEFTIS:' }] });
});

it('otomatik yanıt ve teslim edilemedi iletisi etik bildirim sayılmaz', async () => {
    const p = (ek: any = {}) => ({ from: { value: [{ address: 'Ali@Dis.com', name: 'Ali' }] }, headers: new Map(), attachments: [], text: ' metin ', ...ek }) as any;
    expect(await cozumle(p(), 'etik@x', Buffer.from('x'))).toMatchObject({ kimden: 'ali@dis.com', metin: 'metin' });
    expect(await cozumle(p({ headers: new Map([['auto-submitted', 'auto-replied']]) }), 'etik@x', Buffer.from('x'))).toBeNull();
    expect(await cozumle(p({ from: { value: [{ address: 'MAILER-DAEMON@dis.com' }] } }), 'etik@x', Buffer.from('x'))).toBeNull();
});

describe('Gönderim', () => {
    let db: PrismaService, kapat: () => Promise<void>, smtp: Awaited<ReturnType<typeof smtpYakala>>, gonderici: GondericiService, bildirimler: NotificationService;
    let takip: BulguTakibiService, iletisim: CommunicationService, etik: EthicsService, bulgular: FindingService, akis: FindingWorkflowService, ayarlar: EpostaService;
    const kayit = { createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) } as any, ortam = { ...process.env };
    const k = (id: string, rol: string) => rolKullanicisi(rol, { id, displayName: id });
    const mudur = k('mudur', ROL.TEFTIS_MUDURU), mufettis = k('mufettis', ROL.MUFETTIS);
    let sira = 0;
    const bulgu = (ek = {}) => db.finding.create({ data: { code: `B-${++sira}`, auditId: 'd', title: `Bulgu ${sira}`, risk: 'Orta', status: BULGU.TEBLIG_EDILDI, description: 'x', rootCause: 'x', recommendation: 'x', department: 'Operasyon', createdById: 'mufettis', notificationDate: new Date(), ...ek } });
    const giden = () => db.gidenEposta.findMany({ orderBy: { created_at: 'asc' } });

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('eposta'));
        smtp = await smtpYakala();
        Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.port), SMTP_FROM: `Pharos <${a('pharos')}>`, SMTP_USER: '', SMTP_PASS: '', SMTP_SECURE: 'false', M365_TENANT_ID: '', M365_CLIENT_ID: '', M365_CLIENT_SECRET: '', ETHICS_EMAIL_USER: '' });
        await yetkileriEsitle(db);
        for (const [id, rol, birim] of [['mudur', ROL.TEFTIS_MUDURU, 'Teftiş'], ['mufettis', ROL.MUFETTIS, 'Teftiş'], ['sorumlu', ROL.BIRIM, 'Operasyon'], ['vekil', ROL.BIRIM, 'Operasyon']]) {
            await db.user.create({ data: { id, username: id, displayName: id, email: a(id), department: birim, roles: { create: { role: { connect: { code: rol } } } } } });
        }
        await db.orgUnit.create({ data: { id: 'ust', name: 'GMY', code: 'GMY', type: 'x', eposta: a('gmy') } });
        await db.orgUnit.create({ data: { id: 'opr', name: 'Operasyon', code: 'OPR', type: 'x', parentId: 'ust', eposta: a('operasyon'), sorumluId: 'sorumlu', vekilId: 'vekil', bilgiEpostalari: JSON.stringify([a('bilgi'), 'biri@gmail.com']) } });
        await db.audit.create({ data: { id: 'd', auditCode: 'BİR-1', title: 'Operasyon Denetimi', type: 'Birim Denetimi', department: 'Operasyon', startDate: '2026-01-01', status: 'Devam Ediyor', teamMembers: { create: [{ userId: 'mufettis', rol: 'BASKAN' }] } } });
        bildirimler = new NotificationService(db);
        gonderici = new GondericiService(db, bildirimler);
        akis = new FindingWorkflowService(db, kayit);
        akis.onModuleInit();
        const numaralar = { sonraki: async () => `ETK-${++sira}` } as any;
        bulgular = new FindingService(db, kayit, akis, {} as any, numaralar);
        takip = new BulguTakibiService(db, akis, kayit, bildirimler);
        iletisim = new CommunicationService(db, kayit);
        etik = new EthicsService(db, kayit, numaralar, new EtikIncelemeService(db, kayit, bildirimler));
        ayarlar = new EpostaService(db, kayit, gonderici, new GelenEpostaService(new EventEmitter2(), bildirimler));
        jest.spyOn((gonderici as any).logger, 'warn').mockImplementation();
    }, 60000);
    afterAll(async () => { process.env = ortam; await smtp.kapat(); await kapat(); });
    beforeEach(async () => { smtp.gelen.length = 0; smtp.reddet(null); await db.finding.deleteMany(); await db.bulguHatirlatmasi.deleteMany(); await db.gidenEposta.deleteMany(); await db.notification.deleteMany(); await db.metinSablonu.deleteMany(); await db.userLeave.deleteMany(); jest.clearAllMocks(); });

    it('birimin adresleri: sorumlu izindeyse vekili eklenir, kurum dışı adres çıkarılır, eksiğin nedeni söylenir', async () => {
        expect(await birimAlicilari(db, 'Operasyon')).toEqual({ kime: [a('operasyon'), a('sorumlu')], bilgi: [a('bilgi')], eksik: null });
        await db.userLeave.create({ data: { userId: 'sorumlu', type: 'Yıllık İzin', status: 'Onaylandı', startDate: gun(-1), endDate: gun(1) } });
        expect((await birimAlicilari(db, 'Operasyon')).kime).toContain(a('vekil'));
        expect((await birimAlicilari(db, 'Yok')).eksik).toContain('tanımlı değil');
    });

    it('üst birimin kadrosu ve adresi boşsa gecikme onun üstüne bildirilir', async () => {
        const bul = (birim: string) => (takip as any).adresliUstBirim(birim).then((b: any) => b?.name ?? null);
        expect(await bul('Operasyon')).toBe('GMY');
        await db.orgUnit.create({ data: { id: 'tepe', name: 'Genel Müdürlük', code: 'GM', type: 'x', eposta: a('gm') } });
        await db.orgUnit.update({ where: { id: 'ust' }, data: { eposta: null, parentId: 'tepe' } });
        expect(await bul('Operasyon')).toBe('Genel Müdürlük');
        await db.orgUnit.update({ where: { id: 'tepe' }, data: { eposta: null } });
        expect(await bul('Operasyon')).toBe('GMY');
        expect(await bul('Genel Müdürlük')).toBeNull();
        await db.orgUnit.update({ where: { id: 'ust' }, data: { eposta: a('gmy'), parentId: null } });
        await db.orgUnit.delete({ where: { id: 'tepe' } });
    });

    it('tebliğ birimin adresine gider; içerik şifreli saklanır, kişisel e-posta ayrıca gitmez', async () => {
        const f = await bulgu({ status: BULGU.TEBLIGE_HAZIR, notificationDate: null });
        await expect(bulgular.tebligAlicilari(f.id, mudur)).resolves.toMatchObject({ birim: 'Operasyon', eksik: null, yanitlayanlar: [{ id: 'sorumlu' }, { id: 'vekil' }] });
        await bulgular.notifyFinding(f.id, mudur);
        const [e] = await giden();
        expect(e).toMatchObject({ metin: 'BULGU_TEBLIG', durum: DURUM.BEKLIYOR, konu: `Biriminize bulgu tebliğ edildi: ${f.title}` });
        expect(e.icerik).not.toContain('Yanıt');
        expect(await db.notification.count({ where: { userId: 'sorumlu', epostaBekliyor: false } })).toBe(1);
        await gonderici.isle();
        expect(smtp.gelen).toHaveLength(1);
        expect(smtp.gelen[0].alicilar.sort()).toEqual([a('bilgi'), a('operasyon'), a('sorumlu')]);
        expect(smtp.gelen[0].posta.text).toContain(`Bulgu No: ${f.code}`);
        expect(smtp.gelen[0].posta.html).toContain(`/portal/TEFTIS/${f.id}`);
        expect((await giden())[0].durum).toBe(DURUM.GONDERILDI);
    });

    it('yanıtlayacak kimsesi olmayan birime tebliğ edilmez', async () => {
        const f = await bulgu({ status: BULGU.TEBLIGE_HAZIR, notificationDate: null, department: 'GMY' });
        await expect(bulgular.notifyFinding(f.id, mudur)).rejects.toThrow();
        expect(await giden()).toHaveLength(0);
    });

    it('geçici hatada yeniden denenir, reddedilen adreste gönderene haber verilir ve yeniden gönderilebilir', async () => {
        await epostaEkle(db, 'BULGU_TEBLIG', { kime: [a('x')], gonderenId: 'mudur', alanlar: {} });
        smtp.reddet('451 sonra');
        await gonderici.isle();
        let [e] = await giden();
        expect(e).toMatchObject({ durum: DURUM.BEKLIYOR, deneme: 1 });
        expect(e.sonrakiDeneme.getTime()).toBeGreaterThan(Date.now());
        smtp.reddet('550 yok');
        await db.gidenEposta.updateMany({ data: { sonrakiDeneme: new Date() } });
        await gonderici.isle();
        [e] = await giden();
        expect(e.durum).toBe(DURUM.GONDERILEMEDI);
        expect(await db.notification.count({ where: { userId: 'mudur', title: 'E-posta gönderilemedi' } })).toBe(1);
        smtp.reddet(null);
        await ayarlar.yenidenGonder(e.id, mudur);
        await gonderici.isle();
        expect(smtp.gelen).toHaveLength(1);
        await expect(ayarlar.yenidenGonder(e.id, mudur)).rejects.toThrow('gönderilemeyen');
    });

    it('iş bekleyen bildirim iki dakika okunmazsa tek e-postada toplanır; kapatana ve okuyana gitmez', async () => {
        const ver = (userId: string, title: string) => bildirimler.create({ userId, title, description: 'açıklama', type: 'warning', module: 'audit' });
        await ver('mudur', 'Birinci'); await ver('mudur', 'İkinci'); await ver('mufettis', 'Üçüncü');
        await db.user.update({ where: { id: 'mufettis' }, data: { epostaBildirimi: false } });
        await gonderici.isle();
        expect(smtp.gelen).toHaveLength(0);
        await db.notification.updateMany({ data: { createdAt: gun(-1) } });
        await gonderici.isle();
        expect(smtp.gelen.map(g => [g.alicilar, g.posta.subject])).toEqual([[[a('mudur')], 'İşlem bekleyen 2 bildiriminiz var']]);
        await gonderici.isle();
        expect(smtp.gelen).toHaveLength(1);
        await db.user.update({ where: { id: 'mufettis' }, data: { epostaBildirimi: true } });
    });

    it('termin takibi: birime tek e-posta, müdüre ve üst birime birer kez haber; tatilde gönderilmez', async () => {
        const pazartesi = new Date('2026-12-07T08:00:00+03:00');
        await bulgu({ dueDate: gun(2, +pazartesi) });
        const eski = await bulgu({ status: BULGU.TAKIPTE, dueDate: gun(-31, +pazartesi) });
        await bulgu({ dueDate: gun(-31, +pazartesi), notificationDate: null });
        await takip.izle(new Date('2026-12-06T08:00:00+03:00'));
        expect(await giden()).toHaveLength(0);
        expect((await db.finding.findUniqueOrThrow({ where: { id: eski.id } })).status).toBe(BULGU.TARIHI_GECMIS);
        await takip.izle(pazartesi);
        expect((await giden()).map(e => [e.metin, JSON.parse(e.kime)])).toEqual([['BULGU_HATIRLATMA', [a('operasyon'), a('sorumlu')]], ['BULGU_GECIKME', [a('gmy')]]]);
        expect(await db.notification.count({ where: { userId: 'mudur' } })).toBe(1);
        await takip.izle(gun(1, +pazartesi));
        // İkinci gün yalnızca "1 gün kala" hatırlatması kalmıştır.
        expect((await giden()).map(e => e.metin)).toEqual(['BULGU_HATIRLATMA', 'BULGU_GECIKME', 'BULGU_HATIRLATMA']);
        await takip.izle(gun(1, +pazartesi));
        expect(await giden()).toHaveLength(3);
    });

    it('üst birimin adresi yoksa gecikme sessizce kaybolmaz', async () => {
        const f = getActiveGovernanceConfig().findingPolicy, once = f.escalations;
        f.escalations = [{ gun: 1, alici: 'BIRIM', birimId: 'yok' }];
        await bulgu({ dueDate: new Date('2026-12-01T12:00:00Z') });
        await takip.izle(new Date('2026-12-07T08:00:00+03:00'));
        f.escalations = once;
        expect(await db.notification.findFirst({ where: { userId: 'mudur', title: 'Gecikme üst kademeye bildirilemedi' } })).not.toBeNull();
    });

    it('yazı: hazır metin dolar, e-postayla gönderilir, geri çekilince alıcıları silinir', async () => {
        const t = await iletisim.yaziTaslagi('d', 'OPENING_SCOPE_LETTER', mufettis);
        expect(t.metin).toContain('Operasyon Birimine');
        expect(t.metin).not.toMatch(/\{|undefined|null/);
        expect((await iletisim.yaziTaslagi('d', 'ASSIGNMENT_LETTER', mufettis)).kime).toEqual([a('mufettis')]);
        const y = await iletisim.yaziEkle('d', { type: 'OPENING_SCOPE_LETTER', subject: 'Konu {x}', content: 'AMAÇ\n{y}', status: 'Gönderildi', epostayla: true } as any, mufettis);
        expect(JSON.parse(y.alicilar!)).toMatchObject({ kime: [a('operasyon'), a('sorumlu')] });
        await gonderici.isle();
        expect(smtp.gelen[0].posta.subject).toBe('Konu {x}');
        expect(smtp.gelen[0].posta.text).toContain('{y}');
        // Altında birimin resmî adı yazar; kişinin yazdığı yazıya otomatik denmez.
        expect(smtp.gelen[0].posta.text.trim()).toMatch(/Teftiş Kurulu Müdürlüğü$/);
    });

    it('yazıdaki art arda bilgi satırları tablo olur, cümle içindeki iki nokta bozulmaz', () => {
        expect(yaziBloklari('Sayın A,\n\nBirim: X\nTarih: 01.01.2026\n\nNot: tek satır')).toEqual([
            { tur: 'metin', satirlar: ['Sayın A,'] }, { tur: 'bilgi', satirlar: [['Birim', 'X'], ['Tarih', '01.01.2026']] }, { tur: 'metin', satirlar: ['Not: tek satır'] },
        ]);
    });

    it('toplantı: davet, değişiklik ve iptal aynı takvim kaydını günceller; tutanak yazmak e-posta göndermez', async () => {
        const dto = { type: 'OPENING', title: 'Açılış', status: 'Planlandı', meetingDate: gun(3).toISOString(), dakika: 45, location: 'Salon', davetliler: [a('sorumlu'), a('vekil')] } as any;
        await expect(iletisim.toplantiEkle('d', { ...dto, davetliler: ['x@gmail.com'] }, mufettis)).rejects.toThrow('kurum içine');
        const t: any = await iletisim.toplantiEkle('d', dto, mufettis);
        await gonderici.isle();
        const ics = (i: number) => smtp.gelen[i].posta.attachments.concat().map(e => e.content.toString()).concat(smtp.gelen[i].ham).join('\n');
        expect(ics(0)).toContain('method=REQUEST');
        await iletisim.toplantiGuncelle('d', t.id, { ...dto, minutes: 'not' }, mufettis);
        expect(await giden()).toHaveLength(1);
        await iletisim.toplantiGuncelle('d', t.id, { ...dto, davetliler: [a('sorumlu')] }, mufettis);
        expect((await giden()).slice(1).map(e => [e.metin, JSON.parse(e.kime)])).toEqual([['TOPLANTI_IPTALI', [a('vekil')]]]);
        await iletisim.toplantiGuncelle('d', t.id, { ...dto, status: 'İptal Edildi' }, mufettis);
        const son = (await giden()).slice(2);
        expect(son.map(e => [e.metin, JSON.parse(e.kime), JSON.parse(e.takvim!).uid])).toEqual([['TOPLANTI_IPTALI', [a('sorumlu')], `${t.id}@pharos`]]);
        await iletisim.toplantiSil('d', t.id, mufettis);
        expect(await giden()).toHaveLength(3);
    });

    it('etik: gelen e-posta bildirim açar, yanıtı aynı bildirime bağlanır, başkasının yanıtı bağlanmaz', async () => {
        const posta = (ek = {}) => ({ kimlik: '<1@dis>', kimden: 'ali@dis.com', konu: 'Konu', metin: 'Olay', ekler: [], yanitladigi: [], ...ek });
        await etik.epostaGeldi(posta());
        const [b] = await db.ethicsReport.findMany();
        await gonderici.isle();
        expect(smtp.gelen[0].alicilar).toEqual(['ali@dis.com']);
        expect((await giden())[0]).toMatchObject({ gizli: true, icerik: '' });
        const kimlik = smtp.gelen[0].posta.messageId!;
        await etik.epostaGeldi(posta({ kimlik: '<2@dis>', metin: 'Ek bilgi\n\n> Olay', yanitladigi: [kimlik] }));
        expect(await db.ethicsReport.count()).toBe(1);
        expect(await db.ethicsMessage.count({ where: { reportId: b.id } })).toBe(1);
        await etik.epostaGeldi(posta({ kimlik: '<3@dis>', kimden: 'baska@dis.com', yanitladigi: [kimlik] }));
        expect(await db.ethicsReport.count()).toBe(2);
        const l = await ayarlar.giden({}, mudur);
        expect(JSON.stringify(l)).not.toContain('ali@dis.com');
    });

    it('metin düzenleme: yalnız kendi modülü, tanımlı alanlar; varsayılana dönünce satır kalkar; zorunlu e-posta kapanmaz', async () => {
        const t = metinTanimi('BULGU_HATIRLATMA'), kontrol = k('ky', ROL.IC_KONTROL_YONETICISI);
        await expect(ayarlar.metin('BULGU_TEBLIG', kontrol)).rejects.toThrow('modülün yöneticisi');
        await expect(ayarlar.metniKaydet('BULGU_TEBLIG', { konu: 'x', metin: 'y', acik: false }, mudur)).rejects.toThrow('kapatılamaz');
        await ayarlar.metniKaydet('BULGU_HATIRLATMA', { konu: t.konu, metin: t.metin, acik: false }, mudur);
        expect(await epostaEkle(db, 'BULGU_HATIRLATMA', { kime: [a('x')] })).toBe(false);
        await ayarlar.metniKaydet('BULGU_HATIRLATMA', { konu: t.konu, metin: t.metin, acik: true }, mudur);
        expect(await db.metinSablonu.count()).toBe(0);
        expect((await ayarlar.onizle('BULGU_TEBLIG', { konu: '<b>', metin: '<script>' }, mudur)).html).not.toMatch(/<script|<b>/);
    });
});

it('Microsoft 365: belirteç bir kez alınır, ileti gönderen kutudan yollanır, ret nedeni okunur', async () => {
    const ortam = { ...process.env }, cagri = jest.spyOn(global, 'fetch').mockImplementation(async (u: any) => (String(u).includes('/token') ? new Response(JSON.stringify({ access_token: 'J', expires_in: 3600 })) : new Response(null, { status: 202 })));
    Object.assign(process.env, { M365_TENANT_ID: 'k', M365_CLIENT_ID: 'c', M365_CLIENT_SECRET: 's', SMTP_FROM: `Pharos <${a('pharos')}>` });
    const g = new GondericiService({} as any, {} as any), yolla = () => (g as any).yolla(Buffer.from('Konu: ü'), false, [a('x')]);
    await yolla(); await yolla();
    expect(cagri.mock.calls.map(c => String(c[0]))).toEqual(['https://login.microsoftonline.com/k/oauth2/v2.0/token', ...Array(2).fill(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(a('pharos'))}/sendMail`)]);
    expect(Buffer.from(String(cagri.mock.calls[1][1]!.body), 'base64').toString()).toBe('Konu: ü');
    cagri.mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Kutu yok' } }), { status: 404 }));
    await expect(yolla()).rejects.toThrow('Kutu yok');
    cagri.mockRestore(); process.env = ortam;
});
