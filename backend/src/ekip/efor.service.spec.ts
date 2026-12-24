import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { gunAnahtari } from '../common/is-gunu';
import { EFOR } from './efor.dto';
import { EforService } from './efor.service';

const muf = { ...rolKullanicisi(ROL.MUFETTIS), id: 'muf', displayName: 'Ali Kaya' }, mudur = { ...rolKullanicisi(ROL.TEFTIS_MUDURU), id: 'mdr', displayName: 'Müdür' };
const kontrol = { ...rolKullanicisi(ROL.IC_KONTROL_YONETICISI), id: 'kon' };
const EKIP: Record<string, string[]> = { AUDIT: ['muf', 'mdr'], CONTROL: ['kon'] };
const dto = { modul: 'AUDIT' as const, date: '2026-12-21', hours: 8, activityType: 'Saha Çalışması', auditId: 'd1' };
const kayit = (ek = {}) => ({ id: 'e1', userId: 'muf', modul: 'AUDIT', date: '2026-12-21', hours: 8, activityType: 'Saha Çalışması', status: EFOR.TASLAK, audit: null, ...ek });

function kur({ kayitlar = [] as any[], gorevli = 1, yoneticiler = [{ id: 'mdr' }], izinler = [] as any[], kacinci = 0 } = {}) {
    const yazilan: any[] = [], bildirim: any[] = [], log: any[] = [];
    const uyar = (e: any, w: any) => (!w.id || (w.id.in ? w.id.in.includes(e.id) : w.id.not ? e.id !== w.id.not : e.id === w.id)) && (!w.userId || typeof w.userId !== 'string' || e.userId === w.userId) && (!w.modul || e.modul === w.modul) && (typeof w.date !== 'string' || e.date === w.date);
    const auditTimesheet = {
        findMany: async ({ where }: any) => kayitlar.filter(e => uyar(e, where)),
        findFirst: async ({ where }: any) => kayitlar.find(e => uyar(e, where)) ?? null,
        create: async ({ data }: any) => { yazilan.push(data); return data; },
        update: async ({ data }: any) => { yazilan.push(data); return data; },
        updateMany: async ({ where, data }: any) => { yazilan.push({ where, ...data }); return { count: where.id.in.length - kacinci }; },
        delete: async ({ where }: any) => { yazilan.push({ silinen: where.id }); },
    };
    const prisma: any = {
        auditTimesheet, audit: { count: async () => gorevli, findMany: async () => [], findFirst: async () => null }, userLeave: { findMany: async () => izinler },
        user: { findMany: async () => yoneticiler, findUnique: async () => ({ displayName: 'Ali Kaya' }) },
        $transaction: async (is: any) => (typeof is === 'function' ? is({ auditTimesheet }) : Promise.all(is)),
    };
    const ekip: any = { ekipteMi: async (id: string, m: string) => EKIP[m].includes(id), liste: async (m: string) => EKIP[m].map(id => ({ id, displayName: id, title: null, isActive: true })) };
    return { s: new EforService(prisma, ekip, { createLog: async (l: any) => log.push(l) } as any, { create: async (b: any) => bildirim.push(b) } as any), yazilan, bildirim, log };
}

describe('Efor kaydı', () => {
    it('kişi yalnızca ekibinde olduğu modüle ve görevli olduğu denetime yazar', async () => {
        const { s, yazilan } = kur();
        await s.ekle(muf, dto);
        expect(yazilan).toEqual([expect.objectContaining({ userId: 'muf', modul: 'AUDIT', auditId: 'd1', status: EFOR.TASLAK })]);
        await expect(kur().s.ekle(muf, { ...dto, modul: 'CONTROL', activityType: 'Kontrol Testi', auditId: undefined })).rejects.toThrow(ForbiddenException);
        await expect(kur({ gorevli: 0 }).s.ekle(muf, dto)).rejects.toThrow('görevli olduğunuz');
        await expect(kur().s.ekle(muf, { ...dto, activityType: 'Kontrol Testi' })).rejects.toThrow(BadRequestException);
        await expect(kur().s.ekle(muf, { ...dto, activityType: 'Eğitim' })).rejects.toThrow('denetime bağlanmaz');
    });

    it('ileri tarihe ve bir güne 24 saatten fazla yazılamaz; düzenlenen kayıt kendisiyle toplanmaz', async () => {
        await expect(kur().s.ekle(muf, { ...dto, date: gunAnahtari(new Date(Date.now() + 2 * 86400000)) })).rejects.toThrow('İleri tarihli');
        const kayitlar = [kayit({ hours: 20 })];
        await expect(kur({ kayitlar }).s.ekle(muf, dto)).rejects.toThrow('21.12.2026 için 20 saat kayıtlı');
        await expect(kur({ kayitlar }).s.duzenle(muf, 'e1', { ...dto, hours: 22 })).resolves.toMatchObject({ hours: 22 });
    });

    it('tarih aralığında hafta sonu ve onaylı izin günleri atlanır', async () => {
        const { s, yazilan } = kur({ izinler: [{ startDate: new Date('2026-12-15'), endDate: new Date('2026-12-15') }] });
        expect(await s.ekle(muf, { ...dto, date: '2026-12-11', endDate: '2026-12-16' })).toEqual({ adet: 3 });
        expect(yazilan.map(y => y.date)).toEqual(['2026-12-11', '2026-12-14', '2026-12-16']);
        await expect(kur().s.ekle(muf, { ...dto, date: '2026-12-12', endDate: '2026-12-13' })).rejects.toThrow('iş günü yok');
        await expect(kur().s.ekle(muf, { ...dto, date: '2026-10-01', endDate: '2026-12-01' })).rejects.toThrow('en çok 31');
    });

    it('onaydaki ve onaylanan kayıt değiştirilemez, silinemez; başkasının kaydına ulaşılamaz', async () => {
        for (const status of [EFOR.ONAYDA, EFOR.ONAYLI]) {
            await expect(kur({ kayitlar: [kayit({ status })] }).s.duzenle(muf, 'e1', dto)).rejects.toThrow(BadRequestException);
            await expect(kur({ kayitlar: [kayit({ status })] }).s.sil(muf, 'e1')).rejects.toThrow(BadRequestException);
        }
        await expect(kur({ kayitlar: [kayit()] }).s.sil(mudur, 'e1')).rejects.toThrow(NotFoundException);
        await expect(kur({ kayitlar: [kayit()] }).s.onayaGonder(mudur, ['e1'])).rejects.toThrow(NotFoundException);
    });

    it('onaya gönderilen kayıt yöneticiye bildirilir; başka yönetici yoksa doğrudan onaylanır', async () => {
        const a = kur({ kayitlar: [kayit(), kayit({ id: 'e2', date: '2026-12-22' })] });
        await a.s.onayaGonder(muf, ['e1', 'e2']);
        expect(a.yazilan[0]).toMatchObject({ status: EFOR.ONAYDA });
        expect(a.bildirim).toEqual([expect.objectContaining({ userId: 'mdr', link: '/audit/staff/timesheet?ay=2026-12', description: 'Ali Kaya: 21.12.2026 - 22.12.2026, 16 saat.' })]);
        const b = kur({ kayitlar: [kayit({ userId: 'mdr' })], yoneticiler: [] });
        await b.s.onayaGonder(mudur, ['e1']);
        expect(b.yazilan[0]).toMatchObject({ status: EFOR.ONAYLI, approvedById: 'mdr' });
        expect(b.log[0].details).toContain('başka yönetici yok');
    });
});

describe('Efor onayı', () => {
    const bekleyen = kayit({ status: EFOR.ONAYDA });
    const onay = { modul: 'AUDIT' as const, kayitlar: ['e1'], karar: EFOR.ONAYLI };

    it('yönetici onaylar, kişiye bildirilir', async () => {
        const { s, yazilan, bildirim } = kur({ kayitlar: [bekleyen] });
        await s.kararVer(mudur, onay);
        expect(yazilan[0]).toMatchObject({ status: EFOR.ONAYLI, approvedById: 'mdr' });
        expect(bildirim[0]).toMatchObject({ userId: 'muf', link: '/audit/profile?tab=timesheet' });
    });

    it('kimse kendi eforunu onaylayamaz, yetkisiz kişi ve başka modülün yöneticisi karar veremez', async () => {
        await expect(kur({ kayitlar: [kayit({ userId: 'mdr', status: EFOR.ONAYDA })] }).s.kararVer(mudur, onay)).rejects.toThrow('Kendi eforunuz');
        await expect(kur({ kayitlar: [bekleyen] }).s.kararVer(muf, onay)).rejects.toThrow(ForbiddenException);
        await expect(kur({ kayitlar: [bekleyen] }).s.kararVer(kontrol, onay)).rejects.toThrow(ForbiddenException);
        await expect(kur({ kayitlar: [bekleyen] }).s.kararVer(kontrol, { ...onay, modul: 'CONTROL' })).rejects.toThrow(NotFoundException);
        await expect(kur().s.ekibin(kontrol, 'AUDIT')).rejects.toThrow(ForbiddenException);
    });

    it('geri gönderme gerekçe ister; taslağa karar verilmez, aynı anda verilen ikinci karar reddedilir', async () => {
        await expect(kur({ kayitlar: [bekleyen] }).s.kararVer(mudur, { ...onay, karar: EFOR.REVIZYON })).rejects.toThrow('Gerekçe');
        await expect(kur({ kayitlar: [kayit()] }).s.kararVer(mudur, onay)).rejects.toThrow('onay beklemiyor');
        await expect(kur({ kayitlar: [bekleyen], kacinci: 1 }).s.kararVer(mudur, onay)).rejects.toThrow(ConflictException);
    });
});
