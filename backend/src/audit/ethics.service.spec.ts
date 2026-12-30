import * as fs from 'fs';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { ROL } from '../auth/permission-catalog';
import { yetkileriEsitle } from '../auth/permission-sync';
import { oturumKullanicisi, ROLLERIYLE } from '../auth/session-user';
import { sifreCoz } from '../common/field-crypto';
import { gunAnahtari } from '../common/is-gunu';
import { NotificationService } from '../common/notification/notification.service';
import type { PrismaService } from '../common/prisma.service';
import { takipKoduOzeti, TAKIP_KODU_BICIMI } from './ethics-code.util';
import { ETIK } from './etik-akisi';
import { EtikIncelemeService } from './etik-inceleme.service';
import { EthicsService } from './ethics.service';

const GUN = 86400000, OZET = 'Kasa sayımında tutulan tutanaklar ile kamera kayıtları karşılaştırıldı, bildirim doğrulandı.';
const METIN = 'Kadıköy Şubesinde tahsisat sırası ücret karşılığı değiştiriliyor.';
const eml = (ek = '', kimlik = 'a1@dis', govde = 'Şubede olanları yazıyorum.') => Buffer.from(`From: Ali Can <ali@dis.com>\r\nTo: mudur@kurum.com\r\nSubject: Ihbar\r\nMessage-ID: <${kimlik}>\r\nDate: Mon, 02 Mar 2026 10:00:00 +0300\r\n${ek || `Content-Type: text/plain; charset=utf-8\r\n\r\n${govde}\r\n`}`);
const EKLI = `MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=s\r\n\r\n--s\r\nContent-Type: text/plain\r\n\r\nEkte.\r\n--s\r\nContent-Type: text/plain; name="not.txt"\r\nContent-Disposition: attachment; filename="not.txt"\r\n\r\nek metni\r\n--s\r\nContent-Type: application/octet-stream; name="arac.exe"\r\nContent-Disposition: attachment; filename="arac.exe"\r\n\r\nMZ\r\n--s--\r\n`;

describe('Etik Hat', () => {
    let db: PrismaService, kapat: () => Promise<void>, etik: EthicsService, inceleme: EtikIncelemeService, sira = 0;
    const kayitlar = { createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) } as any;
    const u = async (id: string) => oturumKullanicisi(await db.user.findUniqueOrThrow({ where: { id }, include: ROLLERIYLE })) as any;
    const oku = (id: string) => db.ethicsReport.findUniqueOrThrow({ where: { id } });
    const bildirimler = async (userId: string) => (await db.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } })).map(b => b.title);
    const gunler = async (id: string) => { const b = await oku(id); return Math.round((b.slaDeadline!.getTime() - (b.gelisTarihi ?? b.created_at).getTime()) / GUN); };
    const ac = async (ek = {}) => { const { trackingCode } = await etik.createReport({ type: 'Yolsuzluk', description: METIN, anonymous: true, ...ek }); return { kod: trackingCode, id: (await db.ethicsReport.findUniqueOrThrow({ where: { trackingCode: takipKoduOzeti(trackingCode) } })).id }; };
    const incelemeyeAl = async (ek = {}) => { const b = await ac(ek); await inceleme.ata(b.id, { kisiId: 'mufettis', oncelik: 'Yüksek' }, await u('mudur')); await inceleme.beyan(b.id, { catisma: false }, await u('mufettis')); return b; };
    const sun = async (id: string, kim = 'mufettis', ek = {}) => inceleme.sonucSun(id, { sonuc: 'Doğrulandı', ozet: OZET, disiplin: 'Kınama', ...ek }, await u(kim));
    const elle = (ek = {}) => ({ type: 'Yolsuzluk', description: METIN, source: 'E-posta', gelisTarihi: '2026-03-02', ...ek }) as any;

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('etik'));
        await yetkileriEsitle(db);
        const kisi = (id: string, displayName: string, title: string, rol: string) => db.user.create({ data: { id, username: id, displayName, title, email: `${id}@kurum.com`, roles: { create: { role: { connect: { code: rol } } } } } });
        await kisi('mudur', 'Ayşe Demirel', 'Teftiş Kurulu Müdürü', ROL.TEFTIS_MUDURU); await kisi('kurul', 'Hasan Öz', 'Yönetim Kurulu Üyesi', ROL.ETIK_KURULU);
        await kisi('mufettis', 'Mert Yıldız', 'Müfettiş', ROL.MUFETTIS); await kisi('mufettis2', 'Elif Kılıç', 'Müfettiş', ROL.MUFETTIS);
        const bildirim = new NotificationService(db);
        inceleme = new EtikIncelemeService(db, kayitlar, bildirim);
        inceleme.onModuleInit();
        etik = new EthicsService(db, kayitlar, { sonraki: async () => `ETK-${++sira}` } as any, inceleme);
        // Ekler gerçek klasöre yazılmasın.
        jest.spyOn(fs.promises, 'mkdir').mockResolvedValue(undefined);
        jest.spyOn(fs.promises, 'writeFile').mockResolvedValue();
        for (const s of [etik, inceleme]) jest.spyOn((s as any).logger, 'error').mockImplementation();
    }, 60000);
    afterAll(async () => { jest.restoreAllMocks(); await kapat(); });
    beforeEach(async () => { await db.ethicsReport.deleteMany(); await db.notification.deleteMany(); await db.gidenEposta.deleteMany(); kayitlar.createLog.mockClear(); });

    describe('kayıt', () => {
        it('bildirim şifreli yazılır, takip kodunun yalnızca özeti saklanır, sahibine alındı yazısı gider', async () => {
            const { id, kod } = await ac({ anonymous: false, name: 'Ali Can', email: 'ali@dis.com' }), b = await oku(id);
            expect(kod).toMatch(TAKIP_KODU_BICIMI);
            expect(JSON.stringify(b)).not.toMatch(new RegExp(`${kod}|Ali Can|ali@dis|tahsisat`));
            expect(sifreCoz(b.description)).toBe(METIN);
            expect(b).toMatchObject({ status: ETIK.YENI, priority: 'Orta', source: 'Etik Hat' });
            expect(await gunler(id)).toBe(30);
            expect(await db.gidenEposta.findMany()).toMatchObject([{ metin: 'ETIK_ALINDI' }]);
            expect(await bildirimler('mudur')).toEqual(['Yeni etik bildirim']);
            expect(JSON.stringify(kayitlar.createLog.mock.calls)).not.toMatch(new RegExp(`${kod}|Ali|tahsisat`));
        });

        it('anonim bildirimde gönderilmiş kimlik saklanmaz', async () => {
            const { id } = await ac({ name: 'Ali Can', email: 'ali@dis.com', phone: '1' });
            expect(await oku(id)).toMatchObject({ name: null, email: null, phone: null, anonymous: true });
            expect(await db.gidenEposta.count()).toBe(0);
        });

        it('takip koduyla inceleme notu, inceleyen ve kurum içi belge görünmez', async () => {
            const { id, kod } = await incelemeyeAl();
            await inceleme.not(id, 'Kamera kaydı istendi', await u('mufettis'));
            await inceleme.mesaj(id, 'Elinizde belge var mı?', await u('mufettis'));
            await inceleme.belge(id, { originalname: 'tutanak.txt', mimetype: 'text/plain', buffer: Buffer.from('x') }, await u('mufettis'));
            await etik.sahibininEki(kod, { originalname: 'dekont.txt', mimetype: 'text/plain', buffer: Buffer.from('x') });
            const s = await etik.queryReportByCode(kod);
            expect(s).toMatchObject({ asama: 'INCELENIYOR', messages: [{ content: 'Elinizde belge var mı?', kurumdan: true }], evidences: [{ fileName: 'dekont.txt' }] });
            expect(JSON.stringify(s)).not.toMatch(/Kamera|tutanak|Mert|mufettis|private_uploads/);
        });

        it('sahibinin mesajı ve eki inceleyene haber verir; kapanan bildirime eklenemez', async () => {
            const { id, kod } = await incelemeyeAl();
            await db.notification.deleteMany();
            await etik.sahibininMesaji(kod, 'Yeni bilgi'); await etik.sahibininMesaji(kod, 'Bir daha');
            await etik.sahibininEki(kod, { originalname: 'a.txt', mimetype: 'text/plain', buffer: Buffer.from('x') });
            expect(await bildirimler('mufettis')).toEqual(['Bildirim sahibinden mesaj var', 'Etik bildirime dosya eklendi']);
            await db.ethicsReport.update({ where: { id }, data: { status: ETIK.KAPANDI } });
            await expect(etik.sahibininMesaji(kod, 'x')).rejects.toThrow('sonuçlandı');
            await expect(etik.sahibininMesaji('YOK', 'x')).rejects.toMatchObject({ status: 404 });
        });
    });

    describe('elle kayıt', () => {
        it('e-posta dosyası okunur, ekleri bildirime girer, aynı e-posta ikinci kez kaydedilmez', async () => {
            const dosya = { originalname: 'ihbar.eml', mimetype: 'message/rfc822', buffer: eml(EKLI, 'a2@dis') }, mudur = await u('mudur');
            await expect(etik.epostayiOku(dosya)).resolves.toMatchObject({ ad: 'Ali Can', eposta: 'ali@dis.com', konu: 'Ihbar', tarih: '2026-03-02', ekler: [{ ad: 'not.txt' }, { ad: 'arac.exe' }], kayitli: false });
            const s = await etik.elleKaydet(elle({ name: 'Ali Can', email: 'ali@dis.com', koduGonder: true }), { eposta: dosya }, mudur);
            // Kod sahibine gitti; kaydeden görmez.
            expect(s).toMatchObject({ trackingCode: null, alinmayan: [expect.stringContaining('arac.exe')] });
            const ekler = await db.ethicsEvidence.findMany({ where: { reportId: s.id! }, orderBy: { created_at: 'asc' } });
            expect(ekler.map(e => [e.fileName, e.isInternal])).toEqual([['not.txt', false], ['ihbar.eml', true]]);
            expect(gunAnahtari((await oku(s.id!)).gelisTarihi!)).toBe('2026-03-02');
            expect((await etik.epostayiOku(dosya)).kayitli).toBe(true);
            await expect(etik.elleKaydet(elle(), { eposta: dosya }, mudur)).rejects.toThrow('daha önce kaydedilmiş');
        });

        it('adı yazılmayan bildirimde özgün e-posta saklanmaz; müfettiş kaydettiği bildirimi göremez, kodu alır', async () => {
            const s = await etik.elleKaydet(elle(), { eposta: { originalname: 'i.eml', mimetype: '', buffer: eml('', 'a3@dis') } }, await u('mufettis'));
            expect(s).toMatchObject({ id: null, trackingCode: expect.stringMatching(TAKIP_KODU_BICIMI) });
            expect(await db.ethicsReport.findFirst()).toMatchObject({ anonymous: true, name: null });
            expect(await db.ethicsEvidence.count()).toBe(0);
            await expect(etik.elleKaydet(elle({ gelisTarihi: '2099-01-01' }), {}, await u('mudur'))).rejects.toThrow('ileri');
        });
    });

    describe('Etik Hat e-postası', () => {
        const posta = (ek = {}) => ({ kimlik: `<p${++sira}@dis>`, kimden: 'ali@dis.com', ad: 'Ali Can', konu: 'İhbar', metin: METIN, ekler: [], yanitladigi: [], ...ek });
        const son = () => db.ethicsReport.findFirstOrThrow({ orderBy: { created_at: 'desc' } });

        it('kaydedilemeyen e-posta için false döner; aynı e-posta iki kez kaydedilmez', async () => {
            const p = posta();
            const s = jest.spyOn(etik as any, 'bildirimYaz').mockRejectedValueOnce(new Error('db'));
            expect(await etik.epostaGeldi(p)).toBe(false);
            s.mockRestore();
            expect([await etik.epostaGeldi(p), await etik.epostaGeldi(p)]).toEqual([true, true]);
            expect(await db.ethicsReport.count()).toBe(1);
        });

        it('yetkili kendisine gelen ihbarı iletirse bildirimin sahibi asıl gönderendir', async () => {
            await etik.epostaGeldi(posta({ kimden: 'mudur@kurum.com', ad: 'Ayşe Demirel', konu: 'FW: Ihbar', metin: '', ekler: [{ ad: 'ek', tur: 'message/rfc822', icerik: eml('', 'ic@dis') }] }));
            let b = await son();
            expect([sifreCoz(b.name), sifreCoz(b.email), sifreCoz(b.description)]).toEqual(['Ali Can', 'ali@dis.com', 'Ihbar\n\nŞubede olanları yazıyorum.']);
            expect(await bildirimler('mudur')).toEqual(['Yeni etik bildirim']);
            await etik.epostaGeldi(posta({ kimden: 'mudur@kurum.com', ad: 'Ayşe Demirel', konu: 'İlt: Şikâyet', metin: 'Kimden: Veli Er <veli@dis.com>\nGönderildi: ...\n\nMetin' }));
            b = await son();
            expect([sifreCoz(b.name), sifreCoz(b.email)]).toEqual(['Veli Er', 'veli@dis.com']);
            await db.gidenEposta.deleteMany();
            await etik.epostaGeldi(posta({ kimden: 'mudur@kurum.com', konu: 'FW: x', metin: 'Gönderen okunamıyor' }));
            expect(await son()).toMatchObject({ anonymous: true, name: null, email: null });
            expect(await db.gidenEposta.count()).toBe(0);
        });

        it('kapanan bildirime gelen yanıt yeni bildirim açar', async () => {
            const p = posta();
            await etik.epostaGeldi(p);
            await etik.epostaGeldi(posta({ yanitladigi: [p.kimlik], metin: 'Ek bilgi' }));
            expect([await db.ethicsReport.count(), await db.ethicsMessage.count()]).toEqual([1, 1]);
            await db.ethicsReport.updateMany({ data: { status: ETIK.KAPANDI } });
            await etik.epostaGeldi(posta({ yanitladigi: [p.kimlik], metin: 'Yine oldu' }));
            expect(await db.ethicsReport.count()).toBe(2);
        });
    });

    describe('gizleme', () => {
        it('adı geçen yetkili bildirimi hiçbir yerden göremez, haber almaz, incelemeye aday olamaz', async () => {
            const { id } = await ac({ description: 'Ayşe Demirel tahsisat sırasını değiştiriyor.' }), mudur = await u('mudur');
            await expect(inceleme.getir(id, mudur)).rejects.toMatchObject({ status: 404 });
            await expect(inceleme.ata(id, { kisiId: 'mufettis', oncelik: 'Orta' }, mudur)).rejects.toMatchObject({ status: 404 });
            expect(await inceleme.listele({}, mudur)).toMatchObject({ items: [], ozet: { yeni: 0 }, dagilim: { konular: [] } });
            expect([await bildirimler('mudur'), await bildirimler('kurul')]).toEqual([[], ['Yeni etik bildirim']]);
            expect(await inceleme.getir(id, await u('kurul'))).toMatchObject({ gizlenenler: [{ id: 'mudur', kendiliginden: true }] });
            expect((await inceleme.adaylar(id, await u('kurul'))).find(k => k.id === 'mudur')?.engel).toBeTruthy();
        });

        it('inceleyenin adı sonradan geçerse bildirim elinden alınır; açılan kişi yeniden gizlenmez', async () => {
            const { id, kod } = await incelemeyeAl();
            await etik.sahibininMesaji(kod, 'Mert Yıldız da bu işin içinde.');
            expect(await oku(id)).toMatchObject({ status: ETIK.YENI, assigneeId: null });
            await expect(inceleme.getir(id, await u('mufettis'))).rejects.toMatchObject({ status: 404 });
            await inceleme.gizlemeyiDuzenle(id, { kisiler: [], gerekce: 'Ad benzerliği olduğu anlaşıldı.' }, await u('mudur'));
            await etik.sahibininMesaji(kod, 'Mert Yıldız diyorum.');
            expect((await inceleme.getir(id, await u('mudur'))).gizlenenler).toEqual([]);
        });

        it('yetkili bildirimi herkese kapatamaz ve kendini seçemez', async () => {
            const { id } = await ac(), mudur = await u('mudur');
            await expect(inceleme.gizlemeyiDuzenle(id, { kisiler: ['kurul'], gerekce: 'Kendi aramızda kalsın.' }, mudur)).rejects.toThrow('başka görebilecek');
            await expect(inceleme.gizlemeyiDuzenle(id, { kisiler: ['mudur'], gerekce: 'Çıkar çatışması var.' }, mudur)).rejects.toThrow('Kendinizi');
            await inceleme.gizlemeyiDuzenle(id, { kisiler: ['mufettis2'], gerekce: 'Şubede yakını çalışıyor.' }, mudur);
            expect(await bildirimler('kurul')).toContain('Etik bildirimi göremeyecek kişiler değişti');
            expect(JSON.stringify(kayitlar.createLog.mock.calls)).not.toMatch(/mufettis2|Elif/);
        });

        it('bildirimin sahibi yetkiliyse kendi bildirimini göremez', async () => {
            const { id } = await ac({ anonymous: false, name: 'M. Y.', email: 'MUFETTIS@kurum.com' });
            await expect(inceleme.ata(id, { kisiId: 'mufettis', oncelik: 'Orta' }, await u('mudur'))).rejects.toThrow('inceleyemez');
        });
    });

    describe('inceleme', () => {
        it('beyan vermeden içerik gelmez; başkasının bildirimi bulunamaz', async () => {
            const { id } = await ac({ anonymous: false, name: 'Ali Can', email: 'ali@dis.com' });
            await inceleme.ata(id, { kisiId: 'mufettis', oncelik: 'Kritik' }, await u('mudur'));
            expect(await gunler(id)).toBe(7);
            const g = await inceleme.getir(id, await u('mufettis'));
            expect(g).toMatchObject({ icerikAcik: false, mesajlar: [], ekler: [], gecmis: [] });
            expect(JSON.stringify(g)).not.toMatch(/tahsisat|Ali Can/);
            await expect(inceleme.not(id, 'x', await u('mufettis'))).rejects.toMatchObject({ status: 403 });
            await expect(inceleme.getir(id, await u('mufettis2'))).rejects.toMatchObject({ status: 404 });
            await inceleme.beyan(id, { catisma: false }, await u('mufettis'));
            expect(await inceleme.getir(id, await u('mufettis'))).toMatchObject({ icerikAcik: true, description: METIN, name: 'Ali Can' });
        });

        it('çıkar çatışması bildiren kişi bildirimi bırakır ve artık göremez', async () => {
            const { id } = await ac();
            await inceleme.ata(id, { kisiId: 'mufettis', oncelik: 'Orta' }, await u('mudur'));
            await expect(inceleme.beyan(id, { catisma: true }, await u('mufettis'))).rejects.toThrow('10 karakter');
            await expect(inceleme.beyan(id, { catisma: true, aciklama: 'Şube müdürü kuzenim.' }, await u('mufettis'))).resolves.toEqual({ id: null });
            expect(await oku(id)).toMatchObject({ status: ETIK.YENI, assigneeId: null });
            await expect(inceleme.getir(id, await u('mufettis'))).rejects.toMatchObject({ status: 404 });
            expect((await inceleme.getir(id, await u('mudur'))).notlar[0].metin).toContain('kuzenim');
        });

        it('sonucu sunan kapatamaz; iade gerekçesi notlara yazılır, kapatınca sahibine yanıt gider', async () => {
            const { id, kod } = await incelemeyeAl({ anonymous: false, name: 'Ali Can', email: 'ali@dis.com' });
            await sun(id);
            await expect(inceleme.kapat(id, { yanit: 'İnceleme tamamlandı, teşekkürler.' }, await u('mufettis'))).rejects.toMatchObject({ status: 403 });
            await inceleme.islem(id, { islem: 'IADE_ET', not: 'Kasa tutanağı da incelensin.' }, await u('kurul'));
            expect(await inceleme.getir(id, await u('mufettis'))).toMatchObject({ status: ETIK.INCELENIYOR, sonuc: { ad: 'Doğrulandı', gecerli: false, disiplin: { oneri: 'Kınama' } } });
            await sun(id);
            await expect(inceleme.kapat(id, {}, await u('kurul'))).rejects.toThrow('yanıt');
            await inceleme.kapat(id, { yanit: 'Bildiriminiz incelendi, gerekli işlem yapıldı.' }, await u('kurul'));
            expect(await oku(id)).toMatchObject({ status: ETIK.KAPANDI, closedById: 'kurul' });
            expect(await etik.queryReportByCode(kod)).toMatchObject({ asama: 'SONUCLANDI', messages: [{ content: 'Bildiriminiz incelendi, gerekli işlem yapıldı.' }] });
            await expect(inceleme.not(id, 'x', await u('kurul'))).rejects.toMatchObject({ status: 409 });
            await inceleme.islem(id, { islem: 'YENIDEN_AC', not: 'Yeni belge geldi.' }, await u('kurul'));
            const b = await inceleme.getir(id, await u('kurul'));
            expect(b).toMatchObject({ status: ETIK.INCELENIYOR, sonuc: null, closedAt: null });
            expect(b.notlar[0].metin).toContain(OZET);
        });

        it('kendi incelemesini sunan müdür kapatamaz, incelemeden kapatmayı da ikinci kişi onaylar', async () => {
            const { id } = await ac(), mudur = await u('mudur');
            await inceleme.ata(id, { kisiId: 'mudur', oncelik: 'Orta' }, mudur);
            await inceleme.beyan(id, { catisma: false }, mudur);
            await sun(id, 'mudur');
            await expect(inceleme.kapat(id, { yanit: 'İnceleme tamamlandı, teşekkürler.' }, mudur)).rejects.toThrow('başka bir yetkili');
            const { id: iki } = await ac();
            await inceleme.incelemedenKapat(iki, { neden: 'İstenmeyen E-posta', aciklama: 'Reklam içerikli toplu e-posta.' }, mudur);
            await expect(inceleme.kapat(iki, {}, mudur)).rejects.toThrow('başka bir yetkili');
            expect(await bildirimler('kurul')).toContain('Etik bildirim incelenmeden kapatılacak');
            await db.user.update({ where: { id: 'kurul' }, data: { isActive: false } });
            // Başka yetkili kalmadıysa incelenmemiş bildirim takılı kalmaz, incelenen bildirimi yine de inceleyen kapatamaz.
            await inceleme.kapat(iki, {}, mudur);
            await expect(inceleme.kapat(id, { yanit: 'İnceleme tamamlandı, teşekkürler.' }, mudur)).rejects.toThrow('Etik Kurulu Üyesi');
            await db.user.update({ where: { id: 'kurul' }, data: { isActive: true } });
        });

        it('sonuç ile öneri tutarlı olur, göremediği kaydı bağlayamaz', async () => {
            const { id } = await incelemeyeAl();
            await expect(sun(id, 'mufettis', { sonuc: 'Doğrulanmadı' })).rejects.toThrow('Doğrulanmayan');
            await expect(sun(id, 'mufettis', { disiplin: null })).rejects.toThrow('nedenini');
            await expect(sun(id, 'mufettis', { denetimler: ['yok'] })).rejects.toThrow('denetimlerden');
            await expect(sun(id, 'mufettis', { bulguId: 'yok' })).rejects.toThrow('bulgu');
        });

        it('bağlanacak kayıt listesi yalnızca inceleyene açıktır ve görebildiği kayıtlardan oluşur', async () => {
            const { id } = await incelemeyeAl();
            await db.audit.createMany({ data: [{ id: 'acik', auditCode: 'D-1', title: 'Kadıköy', type: 'Şube Denetimi', status: 'Saha Çalışması', startDate: '2026-01-05' }, { id: 'baska', auditCode: 'D-2', title: 'Gizli', type: 'Soruşturma', status: 'Saha Çalışması', startDate: '2026-01-05', isConfidential: true }] as any });
            await db.auditTeamMember.create({ data: { auditId: 'acik', userId: 'mufettis', rol: 'EKIP_UYESI' } });
            const { denetimler } = await inceleme.baglanabilir(id, await u('mufettis'));
            expect(denetimler.map(d => d.id)).not.toContain('baska');
            expect(denetimler).toContainEqual({ id: 'acik', ad: 'D-1 Kadıköy' });
            await expect(inceleme.baglanabilir(id, await u('mufettis2'))).rejects.toThrow();
        });

        it('öncelik değişince yalnızca gün sayısı değişir ve gerekçe istenir; inceleyen gerekçeyle değişir', async () => {
            const { id } = await incelemeyeAl(), mudur = await u('mudur');
            expect(await gunler(id)).toBe(15);
            await expect(inceleme.bilgiDuzenle(id, { konu: 'Yolsuzluk', oncelik: 'Düşük' }, mudur)).rejects.toThrow('Gerekçe');
            await inceleme.bilgiDuzenle(id, { konu: 'Yolsuzluk', oncelik: 'Düşük', gerekce: 'Parasal etkisi yok.' }, mudur);
            expect(await gunler(id)).toBe(45);
            await expect(inceleme.ata(id, { kisiId: 'mufettis2' }, mudur)).rejects.toThrow('gerekçe');
            await inceleme.ata(id, { kisiId: 'mufettis2', gerekce: 'Mert izne ayrılıyor.' }, mudur);
            expect(await oku(id)).toMatchObject({ status: ETIK.BEYANDA, assigneeId: 'mufettis2', assigneeConflictDeclared: false });
            expect(await bildirimler('mufettis')).toContain('Etik bildirim başka birine verildi');
        });

        it('süre hatırlatması iş kimdeyse ona gider, gizlenen kişiye gitmez', async () => {
            const { id } = await ac({ description: 'Ayşe Demirel hakkında yazıyorum, kayıt dışı ödeme alıyor.' });
            await db.ethicsReport.update({ where: { id }, data: { slaDeadline: new Date(Date.now() - 7 * GUN) } });
            await db.notification.deleteMany();
            await etik.sureleriIzle();
            expect([await bildirimler('mudur'), await bildirimler('kurul')]).toEqual([[], ['Etik bildirimin süresi geçti']]);
            expect(await inceleme.listele({ sure: 'GECIKTI' }, await u('kurul'))).toMatchObject({ total: 1, ozet: { geciken: 1 } });
        });
    });
});
