import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { IZIN } from './izin.dto';
import { IzinService } from './izin.service';

const muf = { ...rolKullanicisi(ROL.MUFETTIS), id: 'muf' }, mudur = { ...rolKullanicisi(ROL.TEFTIS_MUDURU), id: 'mdr' };
const risk = { ...rolKullanicisi(ROL.RISK_YONETICISI), id: 'rsk' }, uyum = { ...rolKullanicisi(ROL.UYUM_GOREVLISI), id: 'uym' };
const EKIP: Record<string, string[]> = { AUDIT: ['muf', 'mdr'], RISK: ['rsk'], SANCTION: ['uym', 'uzm'], CONTROL: [] };
const dto = { type: 'Yıllık İzin', startDate: '2027-01-04', endDate: '2027-01-08' };
const kayit = (ek = {}) => ({ id: 'i1', type: 'Sağlık Raporu', startDate: new Date('2027-01-04'), endDate: new Date('2027-01-08'), status: IZIN.BEKLEMEDE, user: { id: 'muf', displayName: 'Ali Kaya' }, proxyUser: null, ...ek });

function kur({ izin = null as any, cakisan = null as any, yoneticiler = [{ id: 'mdr' }], guncellenen = 1 } = {}) {
    const yazilan: any[] = [], bildirim: any[] = [], log: any[] = [];
    const prisma: any = {
        user: { findMany: async () => yoneticiler, findFirst: async () => ({ displayName: 'Vekil Kişi' }) },
        userLeave: {
            findFirst: async ({ where }: any) => (where.startDate ? cakisan : izin && (!where.userId || where.userId === izin.user.id) ? izin : null),
            create: async ({ data }: any) => { yazilan.push(data); return kayit({ ...data, user: { id: data.userId, displayName: 'Ali Kaya' }, proxyUser: data.proxyUserId ? { id: data.proxyUserId } : null }); },
            updateMany: async ({ where, data }: any) => { yazilan.push({ where, ...data }); return { count: guncellenen }; },
        },
    };
    const ekip: any = { ekipteMi: async (id: string, m: string) => EKIP[m].includes(id) };
    return { s: new IzinService(prisma, ekip, { createLog: async (l: any) => log.push(l) } as any, { create: async (b: any) => bildirim.push(b) } as any), yazilan, bildirim, log };
}

describe('İzin talebi ve kararı', () => {
    it('talep beklemede açılır, yalnızca modülün yöneticisine bildirilir; vekile karardan önce yazılmaz', async () => {
        const { s, yazilan, bildirim } = kur();
        await s.talepEt(muf, { ...dto, modul: 'AUDIT', proxyUserId: 'gzt' });
        expect(yazilan[0]).toMatchObject({ userId: 'muf', status: IZIN.BEKLEMEDE });
        expect(bildirim.map(b => b.userId)).toEqual(['mdr']);
        expect(bildirim[0].link).toBe('/audit/profile?tab=leaves');
    });

    it('kişi ekibinde olmadığı modülden izin isteyemez', async () => {
        await expect(kur().s.talepEt(muf, { ...dto, modul: 'RISK' })).rejects.toThrow(ForbiddenException);
    });

    it('kimse kendi iznini onaylayamaz, düzenleyemez', async () => {
        const izin = kayit({ user: { id: 'mdr', displayName: 'Müdür' } });
        await expect(kur({ izin }).s.kararVer(mudur, 'i1', { karar: IZIN.ONAYLI })).rejects.toThrow('Kendi izniniz');
        await expect(kur({ izin }).s.yoneticiDuzenle(mudur, 'i1', dto)).rejects.toThrow(ForbiddenException);
        await expect(kur({ izin: kayit() }).s.kararVer(muf, 'i1', { karar: IZIN.ONAYLI })).rejects.toThrow(ForbiddenException);
    });

    it('yönetici başka modülün personelinin iznine ulaşamaz', async () => {
        await expect(kur({ izin: kayit() }).s.kararVer(risk, 'i1', { karar: IZIN.ONAYLI })).rejects.toThrow(NotFoundException);
        await expect(kur().s.ekibinIzinleri(risk, 'AUDIT')).rejects.toThrow(ForbiddenException);
    });

    it('MASAK ekibinin talebini uyum görevlisi karara bağlar', async () => {
        const { s, yazilan } = kur({ izin: kayit({ user: { id: 'uzm', displayName: 'Uzman' } }) });
        await s.kararVer(uyum, 'i1', { karar: IZIN.ONAYLI });
        expect(yazilan[0]).toMatchObject({ status: IZIN.ONAYLI });
    });

    it('ret ve iptal gerekçe ister; onaylı izin yeniden onaylanmaz, bekleyen talep iptal edilmez', async () => {
        await expect(kur({ izin: kayit() }).s.kararVer(mudur, 'i1', { karar: IZIN.RET })).rejects.toThrow('Gerekçe');
        await expect(kur({ izin: kayit({ status: IZIN.ONAYLI }) }).s.kararVer(mudur, 'i1', { karar: IZIN.ONAYLI })).rejects.toThrow(BadRequestException);
        await expect(kur({ izin: kayit() }).s.kararVer(mudur, 'i1', { karar: IZIN.IPTAL, gerekce: 'x' })).rejects.toThrow('onaylı izin');
    });

    it('aynı anda verilen ikinci karar yazılmaz', async () => {
        await expect(kur({ izin: kayit(), guncellenen: 0 }).s.kararVer(mudur, 'i1', { karar: IZIN.ONAYLI })).rejects.toThrow(ConflictException);
    });

    it('çakışan tarih, ters aralık ve kendine vekâlet kabul edilmez', async () => {
        await expect(kur({ cakisan: kayit() }).s.talepEt(muf, { ...dto, modul: 'AUDIT' })).rejects.toThrow('kayıtlı izin var');
        await expect(kur().s.talepEt(muf, { ...dto, modul: 'AUDIT', endDate: '2027-01-01' })).rejects.toThrow('önce olamaz');
        await expect(kur().s.talepEt(muf, { ...dto, modul: 'AUDIT', proxyUserId: 'muf' })).rejects.toThrow('kendisine vekil');
    });

    it('kişi yalnızca karara bağlanmamış talebini geri çeker', async () => {
        await expect(kur({ izin: kayit({ status: IZIN.ONAYLI }) }).s.geriCek(muf, 'i1')).rejects.toThrow(BadRequestException);
        await expect(kur({ izin: kayit() }).s.geriCek(risk, 'i1')).rejects.toThrow(NotFoundException);
    });

    it('başka yönetici yokken yöneticinin izni bekletilmez, nedeni işlem kaydına yazılır', async () => {
        const { s, yazilan, log } = kur({ yoneticiler: [] });
        await s.talepEt(mudur, { ...dto, modul: 'AUDIT' });
        expect(yazilan[0].status).toBe(IZIN.ONAYLI);
        expect(log[0].details).toContain('başka yönetici yok');
    });

    it('işlem kaydına izin türü yazılmaz', async () => {
        const { s, log } = kur({ izin: kayit() });
        await s.kararVer(mudur, 'i1', { karar: IZIN.ONAYLI });
        expect(JSON.stringify(log)).not.toContain('Sağlık');
    });
});
