import { geciciVeritabani } from '../../../test/gecici-veritabani';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { FindingWorkflowService } from '../../audit/finding-workflow.service';
import { BULGU } from '../../audit/finding-workflow';
import { ROL } from '../../auth/permission-catalog';
import { yetkileriEsitle } from '../../auth/permission-sync';
import type { PrismaService } from '../prisma.service';
import { gecerliSurum, rolunAkislari } from './ek-durum';
import { EkOnayService } from './ek-onay.service';
import { IsAkisiService, SURUM } from './is-akisi.service';

const G = 'Prosedür değişikliği nedeniyle';
const gun = (n: number, t = Date.now()) => new Date(t + n * 86400000);

it('sürüm seçimi: açık kayıt kendi kuralıyla kalır, yeni kayıt yenisiyle ilerler', () => {
    const s = (surumNo: number, yururluk: Date, acikKayitlar = false) => ({ surumNo, yururluk, acikKayitlar, ayar: null as any });
    const l = [s(3, gun(5)), s(2, gun(-1)), s(1, gun(-10))];
    expect(gecerliSurum(l, gun(0))?.surumNo).toBe(2);
    expect(gecerliSurum(l, gun(-3))?.surumNo).toBe(1);
    expect(gecerliSurum(l, gun(-20))).toBeNull();
    expect(gecerliSurum([s(2, gun(-1), true), l[2]], gun(-20))?.surumNo).toBe(2);
});

describe('İş akışının ekrandan değişmesi', () => {
    let db: PrismaService, kapat: () => Promise<void>, akislar: IsAkisiService, onaylar: EkOnayService, bulgular: FindingWorkflowService;
    const kayit = { createLog: jest.fn() }, bildirim = { create: jest.fn().mockResolvedValue({}) };
    const k = (id: string, rol: string) => rolKullanicisi(rol, { id });
    const mudur = k('mudur', ROL.TEFTIS_MUDURU), mudur2 = k('mudur2', ROL.TEFTIS_MUDURU), gozetmen = k('gozetmen', ROL.GOZETIM), gozetmen2 = k('gozetmen2', ROL.GOZETIM), mufettis = k('mufettis', ROL.MUFETTIS);
    const EK = (ek = {}) => ({ islem: 'GOZETIM_ONAY', ad: 'Bölge Gözetim Onayı', roller: [ROL.GOZETIM], ...ek });
    const kaydet = (ayar: any = {}, ek: any = {}, user: any = mudur) => akislar.kaydet('BULGU', { ayar: { ekOnaylar: [], notlar: {}, hatirlatmalar: {}, ...ayar }, gerekce: G, acikKayitlar: false, ...ek }, user);
    let sira = 0;
    const bulgu = (ek = {}) => db.finding.create({ data: { code: `B-${++sira}`, auditId: 'd', title: `Bulgu ${sira}`, risk: 'Orta', status: BULGU.GOZETIMDE, description: 'x', rootCause: 'x', recommendation: 'x', department: 'Operasyon', createdById: 'mufettis', submittedById: 'mufettis', ...ek } });
    const adlar = async (id: string, u: any) => (await bulgular.sunulanlar(id, u)).islemler.map(i => [i.ad, i.engel]);
    const sifirla = async () => { await db.isAkisiSurumu.deleteMany(); await db.ekOnay.deleteMany(); await db.bekleyenIs.deleteMany(); await onaylar.onModuleInit(); };

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('akis'));
        await yetkileriEsitle(db);
        for (const [id, rol] of [['mudur', ROL.TEFTIS_MUDURU], ['gozetmen', ROL.GOZETIM], ['gozetmen2', ROL.GOZETIM], ['mufettis', ROL.MUFETTIS], ['ky', ROL.IC_KONTROL_YONETICISI], ['birim', ROL.BIRIM]]) {
            await db.user.create({ data: { id, username: id, displayName: id, roles: { create: { role: { connect: { code: rol } } } } } });
        }
        await db.audit.create({ data: { id: 'd', title: 'D', type: 'Birim Denetimi', startDate: '2026-01-01', status: 'Devam Ediyor', supervisorId: 'gozetmen', teamMembers: { create: [{ userId: 'mufettis', rol: 'UYE' }] } } });
        akislar = new IsAkisiService(db, kayit as any, bildirim as any);
        onaylar = new EkOnayService(db, kayit as any, bildirim as any);
        bulgular = new FindingWorkflowService(db, kayit as any, { updateOpenFindingsCount: jest.fn() } as any);
        bulgular.onModuleInit();
    }, 60000);
    afterAll(() => kapat());
    beforeEach(async () => { await sifirla(); await db.notification.deleteMany(); jest.clearAllMocks(); });

    it('yeni bulgu iki onayla, açık bulgu tek onayla ilerler', async () => {
        const eski = await bulgu({ created_at: gun(-2) });
        expect(await kaydet({ ekOnaylar: [EK()] })).toMatchObject({ dogrudan: true });
        const yeni = await bulgu();
        expect(await adlar(eski.id, gozetmen)).toContainEqual(['Gözetim Onayı Ver', null]);
        await expect(bulgular.uygula(eski.id, 'GOZETIM_ONAY', undefined, gozetmen)).resolves.toMatchObject({ durum: BULGU.MUDURDE });

        expect(await adlar(yeni.id, gozetmen)).toEqual(expect.arrayContaining([['Gözetim Onayı Ver', 'Önce "Bölge Gözetim Onayı" verilir.'], ['Bölge Gözetim Onayı Ver', null]]));
        await expect(bulgular.uygula(yeni.id, 'GOZETIM_ONAY', undefined, gozetmen)).rejects.toThrow('Önce "Bölge Gözetim Onayı" verilir.');
        await onaylar.ver('BULGU', yeni.id, { islem: 'GOZETIM_ONAY', not: 'Uygun' }, gozetmen2);
        expect(kayit.createLog).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'Bölge Gözetim Onayı verildi', targetType: 'Finding', targetId: yeni.id }));
        expect(bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'gozetmen' }));
        await expect(onaylar.ver('BULGU', yeni.id, { islem: 'GOZETIM_ONAY' }, gozetmen)).rejects.toThrow('beklenen bir ek onay yok');
        await expect(bulgular.uygula(yeni.id, 'GOZETIM_ONAY', undefined, gozetmen2)).rejects.toThrow('ek onayını siz verdiniz');
        await expect(bulgular.uygula(yeni.id, 'GOZETIM_ONAY', undefined, gozetmen)).resolves.toMatchObject({ durum: BULGU.MUDURDE });
    });

    it('ek onaycı bulguyu iade eder; bulgu yeniden gelince onay baştan alınır', async () => {
        await kaydet({ ekOnaylar: [EK({ islem: 'MUDUR_ONAY', ad: 'Kalite Onayı', roller: [ROL.GOZETIM] })] });
        const b = await bulgu({ status: BULGU.MUDURDE });
        await onaylar.ver('BULGU', b.id, { islem: 'MUDUR_ONAY' }, gozetmen);
        expect((await adlar(b.id, gozetmen2)).map(a => a[0])).not.toContain('Kalite Onayı Ver');
        await bulgular.uygula(b.id, 'MUDUR_IADE', 'Eksik', mudur);
        await db.finding.update({ where: { id: b.id }, data: { status: BULGU.MUDURDE } });
        expect(await adlar(b.id, mudur)).toContainEqual(['Müdür Onayı Ver', 'Önce "Kalite Onayı" verilir.']);
        await expect(bulgular.uygula(b.id, 'MUDUR_IADE', 'Kanıt yetersiz', gozetmen)).resolves.toMatchObject({ durum: BULGU.REVIZYON });
    });

    it('ek onayı verecek kişiden başka asıl onaylayan kalmıyorsa onay verilmez, kayıt kilitlenmez', async () => {
        await kaydet({ ekOnaylar: [EK()] });
        const b = await bulgu();
        await db.user.update({ where: { id: 'gozetmen2' }, data: { isActive: false } });
        // Tek müdür gözetim onayı veremez: müdür onayını verecek başka kimse kalmaz.
        expect(await adlar(b.id, gozetmen)).toContainEqual(['Bölge Gözetim Onayı Ver', expect.stringContaining('başka yetkili kalmıyor')]);
        await db.user.update({ where: { id: 'gozetmen2' }, data: { isActive: true } });
        expect(await adlar(b.id, gozetmen)).toContainEqual(['Bölge Gözetim Onayı Ver', null]);
    });

    it('hazırlayan ek onay veremez, rolü olmayan onayı görmez, müdüre sıra gelmeden haber gitmez', async () => {
        await kaydet({ ekOnaylar: [EK({ islem: 'MUDUR_ONAY', ad: 'Ekip Onayı', roller: [ROL.MUFETTIS, ROL.GOZETIM] })] });
        const b = await bulgu();
        await bulgular.uygula(b.id, 'GOZETIM_ONAY', undefined, gozetmen);
        expect(await db.notification.count({ where: { title: 'Müdür onayı bekleyen bulgu' } })).toBe(0);
        expect(bildirim.create.mock.calls.map(c => c[0].userId).sort()).toEqual(['gozetmen2']);
        expect(await adlar(b.id, mufettis)).toContainEqual(['Ekip Onayı Ver', 'Kendi hazırladığınız bulguya onay veremezsiniz.']);
        await expect(onaylar.ver('BULGU', b.id, { islem: 'MUDUR_ONAY' }, mudur)).rejects.toThrow('beklenen bir ek onay yok');
        await expect(onaylar.ver('BULGU', b.id, { islem: 'MUDUR_ONAY' }, k('birim', ROL.BIRIM))).rejects.toThrow('görme yetkiniz yok');
        await onaylar.ver('BULGU', b.id, { islem: 'MUDUR_ONAY' }, gozetmen2);
        expect(bildirim.create).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'mudur', description: `${b.code}: Müdür Onayı Ver` }));
    });

    it('not kuralı sıkılaşır, gevşemez', async () => {
        await expect(kaydet({ notlar: { TEBLIGI_GERI_AL: 5 } })).rejects.toThrow('en az 10 karakterdir');
        await expect(kaydet({ notlar: { TEBLIG_ET: 20 } })).rejects.toThrow('buradan ayarlanmaz');
        await expect(kaydet({ notlar: { TEBLIGI_GERI_AL: 10 } })).rejects.toThrow('Değiştirilmiş bir kural yok');
        await kaydet({ notlar: { GOZETIM_ONAY: 20 } });
        const b = await bulgu();
        await expect(bulgular.uygula(b.id, 'GOZETIM_ONAY', 'kısa', gozetmen)).rejects.toThrow('en az 20 karakter');
    });

    it('geçersiz ek onay kaydedilmez', async () => {
        const dene = (ek: any) => expect(kaydet({ ekOnaylar: [EK(ek)] })).rejects;
        await dene({ islem: 'TEBLIG_ET' }).toThrow('ek onay konmaz');
        await dene({ islem: 'constructor' }).toThrow('ek onay konmaz');
        await dene({ roller: [ROL.IC_KONTROL_YONETICISI] }).toThrow('kaydı açamıyor');
        await dene({ ad: 'Müdür Onayı' }).toThrow('başka bir onay var');
        await expect(kaydet({ ekOnaylar: ['A Onayı', 'B Onayı', 'C Onayı', 'D Onayı'].map(ad => EK({ ad })) })).rejects.toThrow('en çok 3');
        await expect(kaydet({ hatirlatmalar: { [BULGU.TAMAMLANDI]: 3 } })).rejects.toThrow('işlem beklenmediği');
        await expect(kaydet({ ekOnaylar: [EK()] }, { yururluk: '2020-01-01' })).rejects.toThrow('geçmiş bir gün olamaz');
        await expect(kaydet({ ekOnaylar: [EK({ islem: 'MUDUR_ONAY', roller: [ROL.TEFTIS_MUDURU] })] })).rejects.toThrow('2 ayrı kişi yapar');
        await db.user.updateMany({ where: { id: { in: ['gozetmen', 'gozetmen2'] } }, data: { isActive: false } });
        await dene({}).toThrow('etkin kullanıcı yok');
        await db.user.updateMany({ where: { id: { in: ['gozetmen', 'gozetmen2'] } }, data: { isActive: true } });
    });

    it('her yönetici yalnızca kendi modülünün akışlarını görür ve değiştirir', async () => {
        await expect(kaydet({ ekOnaylar: [EK()] }, {}, k('ky', ROL.IC_KONTROL_YONETICISI))).rejects.toThrow('ilgili modülün yöneticisi');
        await expect(kaydet({ ekOnaylar: [EK()] }, {}, mufettis)).rejects.toThrow('ilgili modülün yöneticisi');
        expect((await akislar.liste(mudur)).every(a => a.modul === 'audit')).toBe(true);
        expect((await akislar.liste(mudur)).length).toBeGreaterThan(0);
    });

    describe('ikinci yetkili varken', () => {
        beforeAll(() => db.user.create({ data: { id: 'mudur2', username: 'mudur2', displayName: 'mudur2', roles: { create: { role: { connect: { code: ROL.TEFTIS_MUDURU } } } } } }));
        afterAll(() => db.user.update({ where: { id: 'mudur2' }, data: { isActive: false } }));

        it('değişikliği hazırlayan onaylayamaz; onaylanınca yürürlüğe girer', async () => {
            const { id, dogrudan } = await kaydet({ ekOnaylar: [EK()] });
            expect(dogrudan).toBe(false);
            expect(bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'mudur2' }));
            const b = await bulgu();
            expect(await adlar(b.id, gozetmen)).toContainEqual(['Gözetim Onayı Ver', null]);
            await expect(kaydet({ notlar: { GOZETIM_ONAY: 20 } })).rejects.toThrow('onay bekleyen bir değişiklik');
            await expect(akislar.onayla(id, mudur)).rejects.toThrow('başka bir yetkili');
            await akislar.onayla(id, mudur2);
            await expect(akislar.onayla(id, mudur2)).rejects.toThrow('daha önce sonuçlandırılmış');
            expect(await adlar(b.id, gozetmen)).toContainEqual(['Gözetim Onayı Ver', null]);
            expect(await adlar((await bulgu()).id, gozetmen)).toContainEqual(['Gözetim Onayı Ver', 'Önce "Bölge Gözetim Onayı" verilir.']);
            expect(await rolunAkislari(db, ROL.GOZETIM)).toEqual(['Bulgu']);
        });

        it('geri çevirme ve geri çekme ayrı kaydedilir; yürürlüğe girmemiş sürüm geri çekilir', async () => {
            const bir = await kaydet({ ekOnaylar: [EK()] });
            await akislar.geriCevir(bir.id, G, mudur2);
            const iki = await kaydet({ ekOnaylar: [EK()] });
            await akislar.geriCevir(iki.id, G, mudur);
            const uc = await kaydet({ ekOnaylar: [EK()] }, { yururluk: gun(5).toISOString().slice(0, 10) });
            await akislar.onayla(uc.id, mudur2);
            expect(await adlar((await bulgu()).id, gozetmen)).toContainEqual(['Gözetim Onayı Ver', null]);
            await akislar.geriCevir(uc.id, G, mudur);
            expect((await akislar.getir('BULGU', mudur)).surumler.map(s => s.durum)).toEqual([SURUM.GERI_CEKILDI, SURUM.GERI_CEKILDI, SURUM.GERI_CEVRILDI]);
        });
    });

    it('bekleyen iş, süre dolunca o adımı yapabilecek kişilere hatırlatılır ve aynı aralıkla yinelenir', async () => {
        const basla = new Date('2027-03-01T06:00:00Z'); // pazartesi
        await kaydet({ hatirlatmalar: { [BULGU.GOZETIMDE]: 3 } }, { acikKayitlar: true });
        await db.finding.updateMany({ data: { isDeleted: true } });
        const b = await bulgu({ created_at: basla });
        const calistir = async (g: string) => { bildirim.create.mockClear(); await onaylar.hatirlat(new Date(`${g}T05:45:00Z`)); return bildirim.create.mock.calls.map(c => c[0].userId).sort(); };
        expect(await calistir('2027-03-02')).toEqual([]);
        expect(await calistir('2027-03-03')).toEqual([]);
        expect(await calistir('2027-03-04')).toEqual(['gozetmen', 'gozetmen2']);
        expect(bildirim.create.mock.calls[0][0].description).toBe(`${b.code}, 3 iş günüdür "${BULGU.GOZETIMDE}" durumunda.`);
        expect(await calistir('2027-03-05')).toEqual([]);
        expect(await calistir('2027-03-07')).toEqual([]); // pazar
        expect(await calistir('2027-03-09')).toEqual(['gozetmen', 'gozetmen2']);
        await bulgular.uygula(b.id, 'GOZETIM_ONAY', undefined, gozetmen);
        expect(await db.bekleyenIs.findMany()).toEqual([expect.objectContaining({ durum: BULGU.MUDURDE })]);
        expect(await calistir('2027-03-20')).toEqual([]);
    });
});
