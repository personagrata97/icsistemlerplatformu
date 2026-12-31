import { geciciVeritabani } from '../../test/gecici-veritabani';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { FindingWorkflowService } from '../audit/finding-workflow.service';
import { BULGU } from '../audit/finding-workflow';
import { ROL } from '../auth/permission-catalog';
import { yetkileriEsitle } from '../auth/permission-sync';
import { oturumKullanicisi, ROLLERIYLE } from '../auth/session-user';
import type { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../common/notification/notification.service';
import { EKSIKLIK } from '../control/eksiklik-akisi';
import { EksiklikService } from '../control/eksiklik.service';
import { UnitPortalService } from '../unit-portal/unit-portal.service';
import { RISK_KABULU } from './risk-kabulu-akisi';
import type { AuthService } from '../auth/auth.service';
import { akisAyarlariniOku } from '../common/akis-ayari/ek-durum';
import { IsAkisiService } from '../common/akis-ayari/is-akisi.service';
import { IMZA, ImzaService, makamliUnvan } from '../imza/imza.service';
import { imzaMakami, makamAdi, onayBirimleri } from './onay-makami';
import { RiskKabuluService } from './risk-kabulu.service';

const GUN = 86400000, gun = (n: number) => new Date(Date.now() + n * GUN).toISOString().slice(0, 10);
const TALEP = () => ({ gerekce: 'Yeni sistem altı ay sonra devreye girecek, o tarihe kadar yazılımda değişiklik yapılamıyor.', onlem: 'Her gün sonunda ikinci bir çalışan sayımı kontrol edecek.', bitisTarihi: gun(180) });
const NOT = 'Alınan önlem riski kabul edilebilir düzeyde tutuyor.';

describe('Risk kabulü', () => {
    let db: PrismaService, kapat: () => Promise<void>, kabuller: RiskKabuluService, portal: UnitPortalService, akis: FindingWorkflowService, eksiklikler: EksiklikService, imzalar: ImzaService, sira = 0;
    const kayit = { getHistoryOf: async () => new Map(), createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) } as any;
    const sifreyiDogrula = jest.fn(async (_: string, sifre: string) => { if (sifre !== 'dogru') throw new Error('Şifre hatalı.'); }), giris = { sifreyiDogrula } as unknown as AuthService;
    const mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur', displayName: 'Müdür' });
    const kisi = (id: string, department: string | null, rol: string = ROL.BIRIM) => db.user.create({ data: { id, username: id, displayName: id, department, title: 'Ünvan', roles: { create: { role: { connect: { code: rol } } } } } });
    const u = async (id: string) => oturumKullanicisi(await db.user.findUniqueOrThrow({ where: { id }, include: ROLLERIYLE })) as any;
    const p = async (id: string) => { const k = await u(id); return { id, ad: id, birimler: k.birimler, kaynaklar: ['TEFTIS', 'KONTROL'] as any }; };
    const bulgu = (ek = {}) => db.finding.create({ data: { code: `B-${++sira}`, auditId: 'd', title: 'Kasa sayımı', risk: 'Orta', status: BULGU.TEBLIG_EDILDI, department: 'Operasyon', notificationDate: new Date(), yanitSonTarihi: new Date(Date.now() + 3 * GUN), ...ek } });
    const iste = async (id: string, kim = 'calisan', kaynak: any = 'TEFTIS') => (await portal.kabulIste(kaynak, id, TALEP(), await p(kim), await u(kim))).id;
    const oku = (id: string) => db.riskKabulu.findUniqueOrThrow({ where: { id } });
    const bulguOku = (id: string) => db.finding.findUniqueOrThrow({ where: { id } });
    const bildirimler = async (userId: string) => (await db.notification.findMany({ where: { userId } })).map(b => b.title);
    const kabulEt = async (id: string) => { await kabuller.islem(id, 'OLUMLU_GORUS', NOT, await u('risk')); await kabuller.islem(id, 'ONAYLA', NOT, await u('gmy'), 'dogru'); };

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('risk-kabulu'));
        await yetkileriEsitle(db);
        const birim = (id: string, name: string, type: string, parentId: string | null) => db.orgUnit.create({ data: { id, code: id, name, type, parentId } });
        await birim('yk', 'Yönetim Kurulu', 'Kurul', null); await birim('gm', 'Genel Müdürlük', 'Genel Müdürlük', null);
        await birim('gmyo', 'Operasyon GMY', 'Genel Müdür Yardımcılığı', 'gm'); await birim('opr', 'Operasyon', 'Müdürlük', 'gmyo');
        await birim('gmys', 'Satış GMY', 'Genel Müdür Yardımcılığı', 'gm'); await birim('sat', 'Satış', 'Müdürlük', 'gmys');
        await birim('ry', 'Risk Yönetimi', 'Müdürlük', 'yk'); await db.orgUnit.update({ where: { id: 'ry' }, data: { moduller: 'risk' } });
        await kisi('calisan', 'Operasyon'); await kisi('gmy', 'Operasyon GMY'); await kisi('gm', 'Genel Müdürlük'); await kisi('uye', 'Yönetim Kurulu'); await kisi('satis', 'Satış');
        await kisi('risk', 'Risk Yönetimi', ROL.RISK_YONETICISI); await db.userRole.create({ data: { user: { connect: { id: 'risk' } }, role: { connect: { code: ROL.BIRIM } } } });
        for (const [id, sorumluId] of [['gmyo', 'gmy'], ['gm', 'gm'], ['yk', 'uye'], ['ry', 'risk'], ['opr', 'calisan']]) await db.orgUnit.update({ where: { id }, data: { sorumluId } });
        await db.user.create({ data: { id: 'mudur', username: 'mudur', displayName: 'Müdür' } });
        await db.audit.create({ data: { id: 'd', title: 'Denetim', type: 'Süreç Denetimi', status: 'Sahada', startDate: '2026-01-05' } });
        const bildirim = new NotificationService(db);
        akis = new FindingWorkflowService(db, kayit); eksiklikler = new EksiklikService(db, kayit, bildirim, {} as any, {} as any);
        kabuller = new RiskKabuluService(db, kayit, bildirim, akis, eksiklikler, imzalar = new ImzaService(db, giris, kayit, bildirim));
        portal = new UnitPortalService(db, { getFindingActions: async () => [] } as any, eksiklikler, {} as any, kayit, bildirim, { kaynaginKanitlari: async () => [] } as any, kabuller);
    }, 60000);
    afterAll(() => kapat());

    it('birim ister, Risk Yönetimi görüş verir, bağlı Genel Müdür Yardımcısı onaylar', async () => {
        const f = await bulgu(), id = await iste(f.id);
        expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.GORUSTE, birim: 'Operasyon' });
        expect(await bildirimler('risk')).toContain('Risk kabulü talebi görüşünüzü bekliyor');
        expect(await portal.detail('TEFTIS', f.id, await p('calisan'))).toMatchObject({ asama: 'INCELEMEDE', riskKabulu: { id }, islemler: { yanitla: false, riskKabulu: false } });
        await expect(kabuller.islem(id, 'OLUMLU_GORUS', NOT, mudur)).rejects.toThrow();
        await expect(kabuller.islem(id, 'ONAYLA', NOT, await u('gmy'), 'dogru')).rejects.toThrow();
        await kabuller.islem(id, 'OLUMLU_GORUS', NOT, await u('risk'));
        expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.ONAYDA, onayBirimi: 'Operasyon GMY', gorusVerenId: 'risk' });
        for (const kim of ['calisan', 'gm', 'risk']) await expect(kabuller.islem(id, 'ONAYLA', NOT, await u(kim), 'dogru')).rejects.toThrow();
        for (const sifre of [undefined, 'yanlis']) await expect(kabuller.islem(id, 'ONAYLA', NOT, await u('gmy'), sifre)).rejects.toThrow('Şifre hatalı.');
        expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.ONAYDA, onaylar: '[]' });
        await kabuller.islem(id, 'ONAYLA', NOT, await u('gmy'), 'dogru');
        expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.KABUL, onayBirimi: null });
        // Onay, formun imzasıdır: rapor imzasıyla aynı kayda yazılır, imzalanan metin sonradan değişmez.
        const belge = await imzalar.aktif('RiskKabulu', id);
        expect(belge).toMatchObject({ durum: IMZA.TAMAM, yontem: 'SISTEM', imzalar: [{ userId: 'gmy', ad: 'gmy', unvan: 'Ünvan', makam: 'Operasyon GMY', aciklama: NOT }] });
        expect((await kabuller.form(id, await u('risk'))).icerik.subarray(0, 4).toString()).toBe('%PDF');
        await db.signedDocument.update({ where: { id: belge!.id }, data: { icerik: belge!.icerik.replace('Kasa', 'Masa') } });
        await expect(kabuller.form(id, await u('risk'))).rejects.toThrow('değişmiş');
        expect(await bulguOku(f.id)).toMatchObject({ status: BULGU.RISK_KABUL, isRiskAccepted: true, riskAcceptedBy: 'gmy, Operasyon GMY' });
        expect(await bildirimler('calisan')).toContain('Risk kabul edildi');
    });

    it('kritik riskte Genel Müdür de onaylar', async () => {
        const f = await bulgu({ risk: 'Kritik' }), id = await iste(f.id);
        await kabulEt(id);
        expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.ONAYDA, onayBirimi: 'Genel Müdürlük' });
        expect(await imzalar.aktif('RiskKabulu', id)).toMatchObject({ durum: IMZA.BEKLIYOR, imzalar: [{ ad: 'gmy' }, { ad: null, unvan: 'Genel Müdür', imzaTarihi: null }] });
        expect((await bulguOku(f.id)).status).toBe(BULGU.TEBLIG_EDILDI);
        await kabuller.islem(id, 'ONAYLA', NOT, await u('gm'), 'dogru');
        expect(await imzalar.aktif('RiskKabulu', id)).toMatchObject({ durum: IMZA.TAMAM, imzalar: [{ ad: 'gmy' }, { ad: 'gm' }] });
        expect((await bulguOku(f.id)).status).toBe(BULGU.RISK_KABUL);
        expect(JSON.parse((await oku(id)).onaylar)).toHaveLength(2);
    });

    it('ikinci yönetici reddederse ilk imza geçersiz olur', async () => {
        const f = await bulgu({ risk: 'Kritik' }), id = await iste(f.id);
        await kabulEt(id);
        await kabuller.islem(id, 'ONAY_RED', NOT, await u('gm'));
        expect((await oku(id)).durum).toBe(RISK_KABULU.REDDEDILDI);
        expect(await imzalar.aktif('RiskKabulu', id)).toBeNull();
    });

    it('Genel Müdür onayı ve en uzun süre akış ayarından değişir, açık talep açıldığı günkü kuralla ilerler', async () => {
        const eski = await bulgu({ risk: 'Kritik' }), eskiTalep = await iste(eski.id);
        await kabuller.islem(eskiTalep, 'OLUMLU_GORUS', NOT, await u('risk'));
        const akislar = new IsAkisiService(db, kayit, new NotificationService(db));
        const ayar = (kurallar: Record<string, number>) => ({ ekOnaylar: [], notlar: {}, hatirlatmalar: {}, kurallar });
        const kaydet = (kurallar: Record<string, number>, kim: any) => akislar.kaydet('RISK_KABULU', { ayar: ayar(kurallar), gerekce: 'Yönetim Kurulu kararı', acikKayitlar: false }, kim);
        await expect(kaydet({ GENEL_MUDUR: 0 }, mudur)).rejects.toThrow('ilgili modülün yöneticisi');
        await expect(kaydet({ EN_UZUN_SURE: 40 }, await u('risk'))).rejects.toThrow('1 ile 36 arasında');
        await expect(kaydet({ OLMAYAN: 1 }, await u('risk'))).rejects.toThrow('böyle bir kural yok');
        expect(await kaydet({ GENEL_MUDUR: 0, EN_UZUN_SURE: 3 }, await u('risk'))).toMatchObject({ dogrudan: true });
        expect((await akislar.getir('RISK_KABULU', await u('risk'))).surumler[0].farklar).toEqual([
            { ad: expect.stringContaining('Genel Müdür de onaylasın'), eski: 'Evet', yeni: 'Hayır' }, { ad: expect.stringContaining('en uzun'), eski: '12 ay', yeni: '3 ay' },
        ]);
        const yeni = await bulgu({ risk: 'Kritik' });
        expect((await portal.kabulHazirligi('TEFTIS', yeni.id, await p('calisan'))).onaylayanlar).toHaveLength(1);
        await expect(iste(yeni.id)).rejects.toThrow('Risk en geç');
        await kabuller.islem(eskiTalep, 'ONAYLA', NOT, await u('gmy'), 'dogru');
        expect(await oku(eskiTalep)).toMatchObject({ durum: RISK_KABULU.ONAYDA, onayBirimi: 'Genel Müdürlük' });
        await db.isAkisiSurumu.deleteMany(); await akisAyarlariniOku(db);
    });

    it('imzada yöneticinin makamı yazar, vekil vekil olarak imzalar', async () => {
        expect(makamAdi({ name: 'Operasyon Genel Müdür Yardımcılığı', type: 'Genel Müdür Yardımcılığı' })).toBe('Operasyon Genel Müdür Yardımcısı');
        expect(makamAdi({ name: 'Satış Direktörlüğü', type: 'Direktörlük' })).toBe('Satış Direktörü');
        expect(makamAdi({ name: 'Yönetim Kurulu', type: 'Kurul' })).toBe('Yönetim Kurulu');
        const makam = { birim: 'Genel Müdürlük', makam: 'Genel Müdür', kisiler: [{ id: 'a', ad: 'A', unvan: null, vekil: false, izinli: false }, { id: 'b', ad: 'B', unvan: null, vekil: true, izinli: false }] };
        expect([imzaMakami(makam, 'a'), imzaMakami(makam, 'b')]).toEqual(['Genel Müdür', 'Genel Müdür Vekili']);
        expect(makamliUnvan('Genel Müdür Yardımcısı', 'Operasyon Genel Müdür Yardımcısı')).toEqual(['Operasyon Genel Müdür Yardımcısı']);
        expect(makamliUnvan('Müdür', 'Yönetim Kurulu')).toEqual(['Müdür', 'Yönetim Kurulu']);
    });

    it('üst yönetici birimin türünden değil yerinden bulunur: Genel Müdüre bağlı yönetici direktör de olabilir', () => {
        const b = (name: string, type: string, parentId: string | null, moduller = '') => ({ id: name, name, type, parentId, moduller });
        const sema = [
            b('YK', 'Kurul', null), b('GM', 'Genel Müdürlük', 'YK'), b('Satış Direktörlüğü', 'Direktörlük', 'GM'), b('Satış', 'Müdürlük', 'Satış Direktörlüğü'), b('Satış Servisi', 'Servis', 'Satış'),
            b('Hazine GMY', 'Genel Müdür Yardımcılığı', 'GM'), b('Mali Direktörlük', 'Direktörlük', 'Hazine GMY'), b('Muhasebe', 'Servis', 'Mali Direktörlük'),
            b('Krediler', 'Grup Başkanlığı', 'GM'), b('Tahsis', 'Müdürlük', 'Krediler'), b('Risk', 'Müdürlük', 'YK', 'risk'),
        ];
        expect(onayBirimleri(sema, 'Satış')).toEqual(['Satış Direktörlüğü', 'GM']);
        expect(onayBirimleri(sema, 'Satış Servisi')).toEqual(['Satış Direktörlüğü', 'GM']);
        expect(onayBirimleri(sema, 'Muhasebe')).toEqual(['Hazine GMY', 'GM']);
        expect(onayBirimleri(sema, 'Tahsis')).toEqual(['Krediler', 'GM']);
        expect(onayBirimleri(sema, 'Satış Direktörlüğü')).toEqual(['GM']);
        expect(onayBirimleri(sema, 'Risk')).toEqual(['YK']);
        // Genel Müdürlük tanımlanmamış kurumda en üstteki birimler
        expect(onayBirimleri([b('Satış Direktörlüğü', 'Direktörlük', null), b('Satış', 'Müdürlük', 'Satış Direktörlüğü')], 'Satış')).toEqual(['Satış Direktörlüğü']);
        expect(makamAdi({ name: 'Satış', type: 'Direktörlük' })).toBe('Satış Direktörü');
        expect(makamAdi({ name: 'Krediler', type: 'Grup Başkanlığı' })).toBe('Krediler Grup Başkanı');
    });

    it('Genel Müdür Yardımcısı tanımlı değilse Genel Müdür onaylar', async () => {
        const f = await bulgu({ department: 'Satış' });
        expect(await portal.kabulHazirligi('TEFTIS', f.id, await p('satis'))).toMatchObject({ engel: null, onaylayanlar: [{ birim: 'Genel Müdürlük', makam: 'Genel Müdür' }], atlanan: ['Satış GMY'] });
    });

    describe('talep beklerken onaylayacak yönetici kalmazsa', () => {
        const kadro = (id: string, sorumluId: string | null) => db.orgUnit.update({ where: { id }, data: { sorumluId } });
        const gorusle = async () => { const f = await bulgu(), id = await iste(f.id); await kabuller.islem(id, 'OLUMLU_GORUS', NOT, await u('risk')); return id; };
        afterEach(async () => { await kadro('gmyo', 'gmy'); await kadro('gm', 'gm'); await db.user.update({ where: { id: 'gmy' }, data: { department: 'Operasyon GMY' } }); await db.userLeave.deleteMany(); });

        it('kadro boşalınca onay Genel Müdüre geçer ve geçmişe yazılır', async () => {
            const id = await gorusle();
            await kadro('gmyo', null);
            await kabuller.sureleriIzle();
            expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.ONAYDA, onayBirimi: 'Genel Müdürlük' });
            expect(kayit.createLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'Risk kabulünün onayı bir üst yöneticiye geçti', details: expect.stringContaining('görevinde kimse yok') }));
            await kabuller.islem(id, 'ONAYLA', NOT, await u('gm'), 'dogru');
            expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.KABUL });
        });

        it('Genel Müdür kadrosu da boşsa talep beklemede kalır, Risk Yönetimi haberdar edilir, kişi tanımlanınca sürer', async () => {
            const id = await gorusle();
            await kadro('gmyo', null); await kadro('gm', null);
            await kabuller.sureleriIzle();
            expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.ONAYDA, onayBirimi: 'Operasyon GMY' });
            expect(await bildirimler('risk')).toContain('Risk kabulünü onaylayacak yönetici yok');
            await kadro('gmyo', 'gmy');
            await kabuller.islem(id, 'ONAYLA', NOT, await u('gmy'), 'dogru');
            expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.KABUL });
        });

        it('vekili olmayan yönetici izindeyse talep süresi kadar bekler, sonra bir üste geçer', async () => {
            const id = await gorusle(), simdi = Date.now();
            await db.userLeave.create({ data: { userId: 'gmy', type: 'Yıllık İzin', status: 'Onaylandı', startDate: new Date(simdi - 3 * GUN), endDate: new Date(simdi + 40 * GUN) } });
            await kabuller.sureleriIzle();
            expect(await oku(id)).toMatchObject({ onayBirimi: 'Operasyon GMY' });
            await db.riskKabulu.update({ where: { id }, data: { asamaTarihi: new Date(simdi - 30 * GUN) } });
            await kabuller.sureleriIzle();
            expect(await oku(id)).toMatchObject({ onayBirimi: 'Genel Müdürlük' });
        });
    });

    it('Genel Müdür tanımlı değilken kritik risk yalnız Genel Müdür Yardımcısının onayıyla kabul edilmez', async () => {
        const f = await bulgu({ risk: 'Kritik' }), onceki = await iste(f.id);
        await db.orgUnit.update({ where: { id: 'gm' }, data: { sorumluId: null } });
        await kabuller.islem(onceki, 'GERI_CEK', NOT, await u('calisan'));
        expect(await portal.kabulHazirligi('TEFTIS', f.id, await p('calisan'))).toMatchObject({ engel: expect.stringContaining('Genel Müdür sistemde tanımlı değil'), onaylayanlar: [] });
        await expect(iste(f.id)).rejects.toThrow('Genel Müdürlük');
        await db.orgUnit.update({ where: { id: 'gm' }, data: { sorumluId: 'gm' } });
    });

    it('formu talebi görebilen indirir', async () => {
        const f = await bulgu(), id = await iste(f.id);
        await kabulEt(id);
        for (const kim of ['calisan', 'gmy']) expect((await kabuller.form(id, await u(kim), true)).icerik.subarray(0, 4).toString()).toBe('%PDF');
        expect((await kabuller.form(id, await u('risk'))).ad).toBe(`${f.code} - Risk Kabul Formu`);
        const f2 = await bulgu(), red = await iste(f2.id);
        await kabuller.islem(red, 'OLUMLU_GORUS', NOT, await u('risk')); await kabuller.islem(red, 'ONAY_RED', NOT, await u('gmy'));
        expect(await oku(red)).toMatchObject({ durum: RISK_KABULU.REDDEDILDI, sonucVeren: 'gmy', sonucVerenUnvan: 'Ünvan' });
        await kabuller.form(red, mudur);
        await expect(kabuller.form(id, await u('satis'), true)).rejects.toThrow('bulunamadı');
        await expect(kabuller.form(id, await u('calisan'))).rejects.toThrow('bulunamadı');
    });

    it('Risk Yönetiminin kendi bulgusunda talep doğrudan kurula gider', async () => {
        const f = await bulgu({ department: 'Risk Yönetimi' }), id = await iste(f.id, 'risk');
        expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.ONAYDA, onayBirimi: 'Yönetim Kurulu' });
        await expect(kabuller.islem(id, 'ONAYLA', NOT, await u('risk'), 'dogru')).rejects.toThrow();
        await kabuller.islem(id, 'ONAYLA', NOT, await u('uye'), 'dogru');
        expect((await bulguOku(f.id)).status).toBe(BULGU.RISK_KABUL);
    });

    it('olumsuz görüşte talep biter, yanıt süresi baştan işler ve aynı tebliğde yeniden istenemez', async () => {
        const f = await bulgu(), id = await iste(f.id), once = f.yanitSonTarihi!;
        await expect(kabuller.islem(id, 'OLUMSUZ_GORUS', 'kısa', await u('risk'))).rejects.toThrow();
        await kabuller.islem(id, 'OLUMSUZ_GORUS', 'Önlem yetersiz, kasada açık oluşabilir.', await u('risk'));
        expect((await oku(id)).durum).toBe(RISK_KABULU.REDDEDILDI);
        expect((await bulguOku(f.id)).yanitSonTarihi!.getTime()).toBeGreaterThan(once.getTime());
        await expect(iste(f.id)).rejects.toThrow('yeniden istenemez');
        expect(await portal.detail('TEFTIS', f.id, await p('calisan'))).toMatchObject({ asama: 'YANIT_BEKLIYOR', kabulSonucu: { yeni: true, sonucNotu: 'Önlem yetersiz, kasada açık oluşabilir.' } });
        // Riskin kabulünü isteyen birim ret üzerine tespite itiraz ederek süre kazanamaz.
        await expect(portal.respond('TEFTIS', f.id, { gorus: 'KATILMIYOR', aciklama: 'Tespit doğru değil, tutanaklar tamamdı.' } as any, await p('calisan'))).rejects.toThrow('itiraz edemezsiniz');
    });

    it('geri çekilen talep yanıt süresini uzatmaz, bulgunun tebliği geri alınınca talep düşer', async () => {
        const f = await bulgu(), id = await iste(f.id);
        await kabuller.islem(id, 'GERI_CEK', 'Aksiyon almaya karar verdik.', await u('calisan'));
        expect((await bulguOku(f.id)).yanitSonTarihi).toEqual(f.yanitSonTarihi);
        const ikinci = await iste(f.id);
        await akis.uygula(f.id, 'TEBLIGI_GERI_AL', 'Tespit yanlış yazılmış.', mudur);
        expect((await oku(ikinci)).durum).toBe(RISK_KABULU.GERI_CEKILDI);
    });

    it('Teftiş Kurulu talebi durdurur ama kabul edemez', async () => {
        const f = await bulgu(), id = await iste(f.id);
        expect((await kabuller.kaydinTalepleri('TEFTIS', f.id, mudur))[0].islemler.map(i => i.islem)).toEqual(['DURDUR']);
        await kabuller.islem(id, 'DURDUR', 'Mevzuata aykırılık var, risk kabul edilemez.', mudur);
        expect((await oku(id)).durum).toBe(RISK_KABULU.DURDURULDU);
        expect(await imzalar.aktif('RiskKabulu', id)).toBeNull();
        await expect(kabuller.kaydinTalepleri('TEFTIS', f.id, await u('satis'))).rejects.toThrow('bulunamadı');
        await expect(kabuller.portaldaGetir(id, await u('satis'))).rejects.toThrow('bulunamadı');
    });

    it('iade edilen talep düzeltilir, süresinde düzeltilmezse düşer', async () => {
        const f = await bulgu(), id = await iste(f.id);
        await kabuller.islem(id, 'IADE_ET', 'Önlemin sorumlusunu yazın.', await u('risk'));
        await kabuller.duzelt(id, { ...TALEP(), onlem: 'Şube müdürü her gün sonunda sayımı kontrol edecek.' }, await u('calisan'));
        expect(await oku(id)).toMatchObject({ durum: RISK_KABULU.GORUSTE, sonucNotu: null });
        await kabuller.islem(id, 'IADE_ET', 'Önlemin sorumlusunu yazın.', await u('risk'));
        await kabuller.sureleriIzle(new Date(Date.now() + 30 * GUN));
        expect((await oku(id)).durum).toBe(RISK_KABULU.GERI_CEKILDI);
    });

    it('süre dolunca bulgu yeniden birime döner; önce 30 ve 7 gün kala birer kez haber verilir', async () => {
        const f = await bulgu(), id = await iste(f.id); await kabulEt(id); await db.notification.deleteMany();
        const bitis = (await oku(id)).bitisTarihi.getTime(), sayi = async () => (await bildirimler('calisan')).filter(b => b === 'Risk kabulünün süresi doluyor').length;
        await db.riskKabulu.updateMany({ where: { id: { not: id } }, data: { durum: RISK_KABULU.REDDEDILDI } });
        for (const kalan of [31, 30, 29, 7, 6]) await kabuller.sureleriIzle(new Date(bitis - kalan * GUN));
        expect(await sayi()).toBe(2);
        await kabuller.sureleriIzle(new Date(bitis + GUN));
        expect(await bulguOku(f.id)).toMatchObject({ status: BULGU.TEBLIG_EDILDI, isRiskAccepted: false, riskAcceptedBy: null, yanitIadeGerekcesi: expect.stringContaining('doldu') });
        expect((await portal.detail('TEFTIS', f.id, await p('calisan'))).islemler).toMatchObject({ yanitla: true, riskKabulu: true });
    });

    it('bitiş tarihi ileri bir gün ve en çok ayardaki süre kadar olur', async () => {
        const f = await bulgu(), k = await p('calisan'), kim = await u('calisan');
        await expect(portal.kabulIste('TEFTIS', f.id, { ...TALEP(), bitisTarihi: gun(0) }, k, kim)).rejects.toThrow('ileri bir tarih');
        await expect(portal.kabulIste('TEFTIS', f.id, { ...TALEP(), bitisTarihi: gun(500) }, k, kim)).rejects.toThrow('en geç');
    });

    it('kontrol eksikliğinde kabul eksikliği kapatır, sona erince birim yeniden plan girer', async () => {
        await db.controlItem.create({ data: { id: 'k', code: 'K-1', title: 'Kontrol', department: 'Operasyon', status: 'Aktif' } as any });
        const e = await db.controlDeficiency.create({ data: { code: 'E-1', controlId: 'k', severity: 'Orta', title: 'Eksik', description: 'x', responsibleUnit: 'Operasyon', status: EKSIKLIK.BIRIMDE, createdById: 'mudur', sentToUnitAt: new Date(), replyDeadline: new Date(Date.now() + GUN) } as any });
        const id = await iste(e.id, 'calisan', 'KONTROL'), oku2 = () => db.controlDeficiency.findUniqueOrThrow({ where: { id: e.id } });
        await kabulEt(id);
        expect(await oku2()).toMatchObject({ status: EKSIKLIK.KAPANDI, riskKabul: true, kararMakami: 'gmy, Operasyon GMY' });
        await kabuller.islem(id, 'SONA_ERDIR', 'Önlem uygulanmıyor, iki şubede açık çıktı.', await u('risk'));
        expect(await oku2()).toMatchObject({ status: EKSIKLIK.BIRIMDE, riskKabul: false, closedAt: null });
        expect(await portal.detail('KONTROL', e.id, await p('calisan'))).toMatchObject({ kabulSonaErdi: true, islemler: { yanitla: true, riskKabulu: true } });
        // Birim yeniden yanıt verdikten sonra gelen iade, kabulün sona ermesi sayılmaz.
        await db.controlDeficiency.update({ where: { id: e.id }, data: { unitResponse: 'KATILIYOR', unitRespondedAt: new Date(Date.now() + 1000), returnReason: 'Plan eksik.' } });
        expect(await portal.detail('KONTROL', e.id, await p('calisan'))).toMatchObject({ kabulSonaErdi: false, iadeGerekcesi: 'Plan eksik.' });
    });
});
