import { geciciVeritabani } from '../../test/gecici-veritabani';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { yetkileriEsitle } from '../auth/permission-sync';
import { gunAnahtari } from '../common/is-gunu';
import type { PrismaService } from '../common/prisma.service';
import { EGITIM } from './egitim';
import { EgitimService } from './egitim.service';
import { EkipService } from './ekip.service';
import { OzlukService } from './ozluk.service';

const gun = (fark: number) => gunAnahtari(new Date(Date.now() + fark * 86400000));
const GECMIS = { name: 'Suistimal Denetimi', startDate: gun(-10), endDate: gun(-9), hours: 12, ucret: 0 }, GELECEK = { name: 'Veri Analizi', startDate: gun(10), endDate: gun(11), hours: 12, ucret: 0 };
const BELGE = { originalname: 'katilim.pdf' } as any;

describe('Eğitim akışı', () => {
    let db: PrismaService, kapat: () => Promise<void>, s: EgitimService, bildirim: any[], yetkiye: any[], belgeler: any[];
    const mudur: any = { ...rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur' }), displayName: 'Müdür' }, ali: any = { ...rolKullanicisi(ROL.MUFETTIS, { id: 'ali' }), displayName: 'Ali Kaya' }, ece: any = { ...rolKullanicisi(ROL.MUFETTIS, { id: 'ece' }), displayName: 'Ece Ak' }, risk: any = rolKullanicisi(ROL.RISK_YONETICISI, { id: 'risk' });
    const durum = async (id: string) => (await db.userTraining.findUniqueOrThrow({ where: { id } })).status;
    const basliklar = (kisi: string) => bildirim.filter(b => b.userId === kisi).map(b => b.title);

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('egitim'));
        await yetkileriEsitle(db);
        for (const [id, ad, rol] of [['mudur', 'Müdür', ROL.TEFTIS_MUDURU], ['ali', 'Ali Kaya', ROL.MUFETTIS], ['ece', 'Ece Ak', ROL.MUFETTIS]]) await db.user.create({ data: { id, username: id, passwordHash: 'x', displayName: ad, roles: { create: { role: { connect: { code: rol } } } } } as any });
    }, 60000);
    afterAll(() => kapat());
    beforeEach(async () => {
        await db.userTraining.deleteMany(); await db.trainingBatch.deleteMany(); await db.userLeave.deleteMany();
        await db.user.updateMany({ data: { isActive: true } });
        bildirim = []; yetkiye = []; belgeler = [];
        const ekip = new EkipService(db, {} as any, {} as any, {} as any, {} as any);
        s = new EgitimService(db, ekip, new OzlukService(db, ekip), { ekle: async (...a: any[]) => belgeler.push(a), belgeleriSil: async () => null } as any, { createLog: async () => null } as any,
            { create: async (b: any) => bildirim.push(b), notifyByPermission: async (y: string, b: any) => yetkiye.push([y, b]) } as any);
    });

    it('gidilecek eğitim önce talep edilir, onaydan sonra planlanır, saat ancak katılım onaylanınca sayılır', async () => {
        const { id, status } = await s.ekle('ben', GELECEK, undefined, ali);
        expect(status).toBe(EGITIM.ONAYDA);
        expect(basliklar('mudur')).toEqual(['Eğitim talebi onayınızı bekliyor']);
        await expect(s.karar('ben', id, { karar: 'ONAYLA' }, ali)).rejects.toThrow('Kendi eğitiminiz');
        await s.karar('ali', id, { karar: 'ONAYLA' }, mudur);
        expect(await durum(id)).toBe(EGITIM.PLANLANDI);
        await expect(s.katilimBildir(id, { ucret: 0, katildi: true }, BELGE, ali)).rejects.toThrow('son günü');
        await db.userTraining.update({ where: { id }, data: { startDate: new Date(GECMIS.startDate), endDate: new Date(GECMIS.endDate) } });
        await expect(s.katilimBildir(id, { ucret: 0, katildi: true, aciklama: 'belge yok' }, undefined, ali)).rejects.toThrow('Katılım belgesini');
        await s.katilimBildir(id, { ucret: 0, katildi: true }, BELGE, ali);
        expect(await durum(id)).toBe(EGITIM.KATILIM);
        const yil = Number(GECMIS.endDate.slice(0, 4)), saat = async () => (await s.oku('AUDIT', yil, mudur)).kisiler.find(k => k.id === 'ali')!.tamamlanan;
        expect(await saat()).toBe(0);
        await s.karar('ali', id, { karar: 'ONAYLA' }, mudur);
        expect([await durum(id), await saat(), belgeler.length]).toEqual([EGITIM.TAMAM, 12, 1]);
        await expect(s.sil('ben', id, undefined, ali)).rejects.toThrow('yöneticiniz silebilir');
        await expect(s.kisiselDuzenle('ben', id, { ...GECMIS, hours: 24 }, undefined, ali)).rejects.toThrow('yöneticiniz değiştirebilir');
    });

    it('bitmiş eğitim belgesiz bildirilemez, ret gerekçe ister ve düzeltilen kayıt yeniden onaya gider', async () => {
        await expect(s.ekle('ben', GECMIS, undefined, ali)).rejects.toThrow('Katılım belgesini');
        const { id } = await s.ekle('ben', GECMIS, BELGE, ali);
        expect(await durum(id)).toBe(EGITIM.KATILIM);
        await expect(s.karar('ali', id, { karar: 'REDDET', gerekce: 'olmaz' }, mudur)).rejects.toThrow('en az 10');
        await s.karar('ali', id, { karar: 'REDDET', gerekce: 'Belgedeki tarih farklı.' }, mudur);
        expect(await durum(id)).toBe(EGITIM.RET);
        await s.kisiselDuzenle('ben', id, GECMIS, BELGE, ali);
        expect(await db.userTraining.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: EGITIM.KATILIM, kararNotu: null, kararVeren: null });
    });

    it('yükleme başarısız olursa eğitim kaydı kalmaz', async () => {
        (s as any).kanitlar.ekle = async () => { throw new Error('dosya türü'); };
        await expect(s.ekle('ben', GECMIS, BELGE, ali)).rejects.toThrow('dosya türü');
        expect(await db.userTraining.count()).toBe(0);
    });

    it('planlanan eğitim değişirse yeniden onaylanır, katılmayan nedenini yazar', async () => {
        const { id } = await s.ekle('ben', GELECEK, undefined, ali);
        await s.karar('ali', id, { karar: 'ONAYLA' }, mudur);
        await s.kisiselDuzenle('ben', id, { ...GELECEK, hours: 20 }, undefined, ali);
        expect(await durum(id)).toBe(EGITIM.ONAYDA);
        await s.karar('ali', id, { karar: 'ONAYLA' }, mudur);
        await db.userTraining.update({ where: { id }, data: { startDate: new Date(GECMIS.startDate), endDate: new Date(GECMIS.endDate) } });
        await expect(s.katilimBildir(id, { ucret: 0, katildi: false }, undefined, ali)).rejects.toThrow('Neden');
        await s.katilimBildir(id, { ucret: 0, katildi: false, aciklama: 'Görev çıktı.' }, undefined, ali);
        expect(await durum(id)).toBe(EGITIM.KATILMADI);
    });

    it('tek yönetici kendi eğitimini bekletmez, yönetici yoksa müfettişin talebi onaysız ilerlemez', async () => {
        expect((await s.ekle('ben', GELECEK, undefined, mudur)).status).toBe(EGITIM.PLANLANDI);
        await db.user.update({ where: { id: 'mudur' }, data: { isActive: false } });
        expect((await s.ekle('ben', GELECEK, undefined, ali)).status).toBe(EGITIM.ONAYDA);
        expect(yetkiye.map(y => y[0])).toEqual(['AUDIT:STAFF_MANAGE']);
    });

    it('aynı eğitim iki kez kaydedilemez, saat günle sınırlıdır', async () => {
        await s.ekle('ben', GECMIS, BELGE, ali);
        await expect(s.ekle('ben', { ...GECMIS, name: 'suistimal  denetimi' }, BELGE, ali)).rejects.toThrow('zaten kayıtlı');
        await expect(s.ata('AUDIT', { ...GECMIS, katilimcilar: ['ali', 'ece'] }, mudur)).rejects.toThrow('Ali Kaya');
        await expect(s.ekle('ben', { ...GELECEK, hours: 40 }, undefined, ali)).rejects.toThrow('en çok 24 saat');
        await expect(s.ekle('ben', { ...GELECEK, endDate: gun(9) }, undefined, ali)).rejects.toThrow('başlangıçtan önce');
    });

    it('başka modülün yöneticisi karar veremez', async () => {
        const { id } = await s.ekle('ben', GELECEK, undefined, ali);
        await expect(s.karar('ali', id, { karar: 'ONAYLA' }, risk)).rejects.toThrow('ekibinizdekilerin');
        await expect(s.ayrinti('ali', id, ece)).rejects.toThrow('ekibinizdekilerin');
    });

    describe('Eğitim ücreti', () => {
        const yil = (t: string) => Number(t.slice(0, 4)), PAHALI = { ...GELECEK, ucret: 10000 }, GEC = { startDate: new Date(GECMIS.startDate), endDate: new Date(GECMIS.endDate) };
        const ucretler = async (t = GECMIS.endDate) => (await s.oku('AUDIT', yil(t), mudur)).ucretler!;

        it('talepte tahmini ücret yöneticiye görünür, ödenen ücret katılım onaylanınca harcamaya girer', async () => {
            const { id } = await s.ekle('ben', PAHALI, undefined, ali);
            expect(bildirim[0].description).toContain('tahmini ücret 10.000 TL');
            expect(await s.ayrinti('ali', id, mudur)).toMatchObject({ tahminiUcret: 10000, ucret: null, yilUcreti: { yil: yil(GELECEK.endDate), kisi: 0, ekip: 0 } });
            expect((await s.ayrinti('ben', id, ali)).yilUcreti).toBeNull();
            await s.karar('ali', id, { karar: 'ONAYLA' }, mudur);
            expect(await ucretler(GELECEK.endDate)).toMatchObject({ harcanan: 0, planlanan: 10000 });
            await db.userTraining.update({ where: { id }, data: GEC });
            await s.katilimBildir(id, { katildi: true, ucret: 12500.5 }, BELGE, ali);
            expect(await ucretler()).toMatchObject({ harcanan: 0, planlanan: 12500.5 });
            await s.karar('ali', id, { karar: 'ONAYLA' }, mudur);
            expect(await ucretler()).toMatchObject({ harcanan: 12500.5, planlanan: 0 });
            expect(await s.ayrinti('ben', id, ali)).toMatchObject({ tahminiUcret: 10000, ucret: 12500.5 });
        });

        it('ücreti onaylanan eğitim silinemez, vazgeçilince iade alınmayan ücret harcamada kalır', async () => {
            const { id } = await s.ekle('ben', PAHALI, undefined, ali);
            await s.karar('ali', id, { karar: 'ONAYLA' }, mudur);
            await expect(s.sil('ben', id, undefined, ali)).rejects.toThrow('silinemez');
            await expect(s.katilimBildir(id, { katildi: true, ucret: 0 }, BELGE, ali)).rejects.toThrow('son günü');
            await expect(s.katilimBildir(id, { katildi: false, ucret: 4000 }, undefined, ali)).rejects.toThrow('vazgeçtiğinizi');
            await s.katilimBildir(id, { katildi: false, ucret: 4000, aciklama: 'Denetim görevi çıktı.' }, undefined, ali);
            expect(await durum(id)).toBe(EGITIM.IPTAL);
            expect(await ucretler(GELECEK.endDate)).toMatchObject({ harcanan: 4000, planlanan: 0 });
            // Tutarı düzelten yönetici iptali geri almış olmaz.
            await s.kisiselDuzenle('ali', id, { ...GELECEK, ucret: 3000 }, undefined, mudur);
            expect([await durum(id), (await ucretler(GELECEK.endDate)).harcanan]).toEqual([EGITIM.IPTAL, 3000]);
        });

        it('ekip eğitiminin ücreti bir kez sayılır, kişiye payı düşer ve müfettişe görünmez', async () => {
            const { id } = await s.ata('AUDIT', { ...GECMIS, ucret: 9000, katilimcilar: ['ali', 'ece'] }, mudur);
            const tumu = await s.oku('AUDIT', yil(GECMIS.endDate), mudur), benimki = await s.oku('AUDIT', yil(GECMIS.endDate), ali);
            expect([tumu.ucretler!.harcanan, tumu.egitimler[0].ucret, tumu.kisiler.find(k => k.id === 'ali')!.ucret]).toEqual([9000, 9000, 4500]);
            expect([benimki.ucretler, benimki.egitimler[0].ucret, benimki.kisiler[0].ucret]).toEqual([null, null, null]);
            // Ekipten ayrılanın payı toplamdan düşmez.
            await db.user.update({ where: { id: 'ece' }, data: { isActive: false } });
            expect((await ucretler()).harcanan).toBe(9000);
            await expect(s.iptal('AUDIT', id, { gerekce: 'Eğitmen gelmedi.' }, mudur)).rejects.toThrow('İade alınmayan');
            await s.iptal('AUDIT', id, { gerekce: 'Eğitmen gelmedi.', ucret: 0 }, mudur);
            expect((await ucretler()).harcanan).toBe(0);
        });
    });

    describe('Ekip eğitimi', () => {
        const kisinin = (batchId: string, userId: string) => db.userTraining.findFirstOrThrow({ where: { batchId, userId, isDeleted: false } });

        it('bittikten sonra katılım kişi kişi kaydedilir, katılmayan silinmez', async () => {
            const { id } = await s.ata('AUDIT', { ...GELECEK, katilimcilar: ['ali', 'ece', 'ali'] }, mudur);
            expect(await db.userTraining.count({ where: { batchId: id } })).toBe(2);
            expect(basliklar('ali')).toEqual(['Eğitim atandı']);
            await expect(s.katilimYaz('AUDIT', id, ['ali'], 0, mudur)).rejects.toThrow('son günü');
            await expect(s.katilimBildir((await kisinin(id, 'ali')).id, { ucret: 0, katildi: true }, BELGE, ali)).rejects.toThrow('yöneticiniz kaydeder');
            const tarih = { startDate: new Date(GECMIS.startDate), endDate: new Date(GECMIS.endDate) };
            await db.trainingBatch.update({ where: { id }, data: tarih }); await db.userTraining.updateMany({ where: { batchId: id }, data: tarih });
            await s.katilimYaz('AUDIT', id, ['ali'], 0, mudur);
            expect([(await kisinin(id, 'ali')).status, (await kisinin(id, 'ece')).status]).toEqual([EGITIM.TAMAM, EGITIM.KATILMADI]);
            await s.katilimYaz('AUDIT', id, ['ali', 'ece'], 0, mudur);
            expect((await kisinin(id, 'ece')).status).toBe(EGITIM.TAMAM);
        });

        it('tarih değişikliği ve listeden çıkarılma kişiye bildirilir', async () => {
            const { id } = await s.ata('AUDIT', { ...GELECEK, katilimcilar: ['ali', 'ece'] }, mudur);
            bildirim.length = 0;
            await s.duzenle('AUDIT', id, { ...GELECEK, startDate: gun(20), endDate: gun(21), katilimcilar: ['ali', 'mudur'] }, mudur);
            expect([basliklar('ali'), basliklar('ece'), basliklar('mudur')]).toEqual([['Eğitimin tarihi değişti'], ['Eğitim listesinden çıkarıldınız'], []]);
            await expect(s.iptal('AUDIT', id, { gerekce: ' ' }, mudur)).rejects.toThrow('gerekçesini');
            await s.iptal('AUDIT', id, { gerekce: 'Eğitmen gelemiyor.' }, mudur);
            await expect(s.duzenle('AUDIT', id, { ...GELECEK, katilimcilar: ['ali'] }, mudur)).rejects.toThrow('İptal edilen');
        });

        it('müfettiş yalnızca kendi eğitimini görür, ayrılana ve ekip dışına eğitim atanmaz', async () => {
            await s.ata('AUDIT', { ...GECMIS, katilimcilar: ['ali', 'ece'] }, mudur);
            const yil = Number(GECMIS.endDate.slice(0, 4)), gorunen = await s.oku('AUDIT', yil, ali), tumu = await s.oku('AUDIT', yil, mudur);
            expect([gorunen.kisiler.length, gorunen.egitimler[0].katilimcilar.length, gorunen.egitimler[0].duzenlenebilir]).toEqual([1, 1, false]);
            expect([tumu.egitimler.length, tumu.egitimler[0].katilimcilar.length, tumu.egitimler[0].katilimGirilebilir]).toEqual([1, 2, true]);
            await expect(s.ata('AUDIT', { ...GELECEK, katilimcilar: ['yok'] }, mudur)).rejects.toThrow('aktif personelinden');
        });

        it('izin ve eğitim çakışması atamadan önce görünür', async () => {
            await db.userLeave.create({ data: { userId: 'ali', type: 'Yıllık İzin', startDate: new Date(gun(10)), endDate: new Date(gun(12)), status: 'Onaylandı' } as any });
            expect(await s.cakismalar('AUDIT', ['ali', 'ece'], GELECEK.startDate, GELECEK.endDate, mudur)).toEqual([expect.objectContaining({ kisi: 'Ali Kaya', tur: 'IZIN' })]);
        });
    });
});
