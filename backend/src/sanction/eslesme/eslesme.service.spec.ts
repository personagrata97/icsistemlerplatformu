import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';
import { EslesmeService } from './eslesme.service';

describe('Yaptırım eşleşmesi', () => {
    const uzman = rolKullanicisi(ROL.UYUM_UZMANI, { id: 'uzman' }), gorevli = rolKullanicisi(ROL.UYUM_GOREVLISI, { id: 'gorevli' });
    const kur = (ek: object = {}, baskaOnaylayan = 1) => {
        const kayit: any = {
            id: 'e1', musteriId: 'm1', durum: 'ACIK', ilkDurum: 'ACIK', skor: 97, oneri: null, onerenId: null, entity: { adSoyad: 'Liste Adı', takmaAdlar: null, dogumTarihleri: null, kararNo: '2026/1', list: { ad: 'MASAK' } }, musteri: { ad_soyad: 'Müşteri Adı' }, ...ek,
        };
        const prisma: any = {
            sanctionMatch: { findUnique: jest.fn(async () => ({ ...kayit })), updateMany: jest.fn(async ({ where, data }) => (where.durum === kayit.durum ? (Object.assign(kayit, data), { count: 1 }) : { count: 0 })) },
            uyumNotu: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) }, user: { count: jest.fn().mockResolvedValue(baskaOnaylayan), findMany: jest.fn().mockResolvedValue([]) },
        };
        const vakalar = { uyariEkle: jest.fn().mockResolvedValue({ vakaIds: ['v1'] }), isBildir: jest.fn() }, bildirim = { create: jest.fn(), notifyByPermission: jest.fn() }, incelemeler = { puanlariYenile: jest.fn() };
        return { kayit, prisma, vakalar, bildirim, incelemeler, servis: new EslesmeService(prisma, bildirim as any, { createLog: jest.fn() } as any, vakalar as any, incelemeler as any) };
    };
    const gerekce = 'Doğum tarihi ve uyruk tutuyor';

    it('doğrulama ikinci yetkilinin onayıyla kesinleşir ve vaka açar', async () => {
        const { kayit, vakalar, incelemeler, servis } = kur();
        await servis.karar('e1', { sonuc: 'DOGRULANDI', gerekce }, uzman);
        expect(kayit).toMatchObject({ durum: 'ONAYDA', oneri: 'DOGRULANDI', onerenId: 'uzman' });
        expect(vakalar.uyariEkle).not.toHaveBeenCalled();
        await servis.islem('e1', { islem: 'ONAYLA' }, gorevli);
        expect(kayit).toMatchObject({ durum: 'DOGRULANDI', kararVerenId: 'gorevli' });
        expect(vakalar.uyariEkle).toHaveBeenCalledWith([expect.objectContaining({ kaynak: 'YAPTIRIM', musteriId: 'm1' })]);
        expect(incelemeler.puanlariYenile).toHaveBeenCalledWith(['m1']);
    });

    it('öneren kendi önerisini onaylayamaz, tek onay yetkilisi doğrudan karar verir', async () => {
        await expect(kur({ durum: 'ONAYDA', oneri: 'DOGRULANDI', onerenId: 'gorevli' }).servis.islem('e1', { islem: 'ONAYLA' }, gorevli)).rejects.toThrow('yapamazsınız');
        const { kayit, servis } = kur({}, 0);
        await servis.karar('e1', { sonuc: 'DOGRULANDI', gerekce }, gorevli);
        expect(kayit.durum).toBe('DOGRULANDI');
    });

    it('düşük benzerlikte yanlış eşleşme tek kişiyle kapanır, yüksek benzerlikte onay ister', async () => {
        const dusuk = kur({ durum: 'INCELEMEDE', ilkDurum: 'INCELEMEDE' }), yuksek = kur();
        await dusuk.servis.karar('e1', { sonuc: 'YANLIS_ESLESME', gerekce }, uzman);
        await yuksek.servis.karar('e1', { sonuc: 'YANLIS_ESLESME', gerekce }, uzman);
        expect([dusuk.kayit.durum, yuksek.kayit.durum]).toEqual(['YANLIS_ESLESME', 'ONAYDA']);
        expect(dusuk.vakalar.uyariEkle).not.toHaveBeenCalled();
    });

    it('iade edilen eşleşme taramadaki durumuna döner, öneren haberdar olur', async () => {
        const { kayit, bildirim, servis } = kur({ durum: 'ONAYDA', ilkDurum: 'INCELEMEDE', oneri: 'DOGRULANDI', onerenId: 'uzman' });
        await servis.islem('e1', { islem: 'IADE_ET', not: 'Kimlik belgesine bakılmamış' }, gorevli);
        expect(kayit).toMatchObject({ durum: 'INCELEMEDE', oneri: null, onerenId: null });
        expect(bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'uzman' }));
    });
});
