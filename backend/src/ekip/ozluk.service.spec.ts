import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { OzlukService } from './ozluk.service';

describe('OzlukService', () => {
    const mufettis = rolKullanicisi(ROL.MUFETTIS, { id: 'u1' }), mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'm1' });
    let prisma: any, ekip: any, servis: OzlukService;
    beforeEach(() => {
        const tablo = () => ({ create: jest.fn().mockResolvedValue({ id: 'k1' }), update: jest.fn(), findFirst: jest.fn().mockResolvedValue({ id: 'k1' }), findMany: jest.fn().mockResolvedValue([]) });
        prisma = { userTraining: tablo(), userCertificate: tablo(), userExperience: tablo(), userEducation: tablo(), userPromotion: tablo() };
        ekip = { ekipteMi: jest.fn(async (_id: string, ...m: string[]) => m.length > 0) };
        servis = new OzlukService(prisma, ekip);
    });
    const egitim = { name: 'Eğitim', startDate: '2026-01-05', endDate: '2026-01-06', hours: 8, status: 'Tamamlandı' as const };

    it('müfettiş başkasının kaydına erişemez, yönetici yalnızca ekibindekine erişir', async () => {
        await expect(servis.oku('u2', mufettis)).rejects.toThrow('ekibinizdekilerin');
        await expect(servis.ekle('u2', 'egitimler', egitim, mufettis)).rejects.toThrow('ekibinizdekilerin');
        await servis.ekle('u2', 'egitimler', egitim, mudur);
        expect(ekip.ekipteMi).toHaveBeenLastCalledWith('u2', 'AUDIT');
        expect(prisma.userTraining.create.mock.calls[0][0].data.userId).toBe('u2');
        ekip.ekipteMi.mockResolvedValue(false);
        await expect(servis.sil('u9', 'egitimler', 'k1', 'yanlış kayıt', mudur)).rejects.toThrow('ekibinizdekilerin');
    });

    it('kaydı yalnızca adresteki kişinin kayıtları içinde arar', async () => {
        prisma.userTraining.findFirst.mockResolvedValue(null);
        await expect(servis.duzenle('ben', 'egitimler', 'baskasinin', egitim, mufettis)).rejects.toThrow('bulunamadı');
        expect(prisma.userTraining.findFirst.mock.calls[0][0].where).toEqual({ id: 'baskasinin', userId: 'u1', isDeleted: false });
    });

    it('toplu atanan eğitim kişisel kayıttan değiştirilemez', async () => {
        prisma.userTraining.findFirst.mockResolvedValue({ id: 'k1', batchId: 'b1' });
        await expect(servis.sil('ben', 'egitimler', 'k1', undefined, mufettis)).rejects.toThrow('Toplu atanan');
        await expect(servis.duzenle('ben', 'egitimler', 'k1', egitim, mufettis)).rejects.toThrow('Toplu atanan');
    });

    it('kişi kendi kaydını gerekçesiz siler, yönetici gerekçe yazar', async () => {
        await servis.sil('ben', 'deneyimler', 'k1', undefined, mufettis);
        await expect(servis.sil('u2', 'deneyimler', 'k1', ' ', mudur)).rejects.toThrow('gerekçe');
        await servis.sil('u2', 'deneyimler', 'k1', 'İki kez girilmiş', mudur);
        expect(prisma.userExperience.update.mock.calls[1][0].data).toMatchObject({ isDeleted: true, deletedById: 'm1', deleteReason: 'İki kez girilmiş' });
    });

    it('tarihleri birbirine göre denetler', async () => {
        const is = { companyName: 'A', position: 'B', startDate: '2020-01-01' };
        await expect(servis.ekle('ben', 'egitimler', { ...egitim, endDate: '2026-01-01' }, mufettis)).rejects.toThrow('başlangıçtan önce');
        await expect(servis.ekle('ben', 'egitimler', { ...egitim, endDate: '2099-01-01' }, mufettis)).rejects.toThrow('Bitmemiş');
        await expect(servis.ekle('ben', 'deneyimler', is, mufettis)).rejects.toThrow('Bitiş tarihini');
        await expect(servis.ekle('ben', 'sertifikalar', { name: 'S', date: '2099-01-01' }, mufettis)).rejects.toThrow('bugünden sonra');
        await servis.ekle('ben', 'deneyimler', { ...is, endDate: '2021-01-01', isCurrent: true }, mufettis);
        expect(prisma.userExperience.create.mock.calls[0][0].data).toMatchObject({ endDate: null, isCurrent: true });
    });

    it('yılın eğitim saatini eğitimin bittiği yıla yazar', async () => {
        const yil = new Date().getUTCFullYear(), e = (son: string, status = 'Tamamlandı') => ({ endDate: new Date(son), hours: 5, status, batchId: null });
        prisma.userTraining.findMany.mockResolvedValue([e(`${yil}-01-01`), e(`${yil - 1}-12-31`), e(`${yil}-12-31`, 'Planlandı')]);
        expect((await servis.oku('ben', mufettis)).egitimOzeti).toMatchObject({ yil, tamamlanan: 5, planlanan: 5 });
    });
});
