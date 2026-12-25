import { AyarService } from './ayar.service';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';

describe('MASAK Uyum ayarları', () => {
    const [ali, ayse] = ['ali', 'ayse'].map(id => ({ ...rolKullanicisi(ROL.UYUM_GOREVLISI, { id }), displayName: id }));
    const kur = (baskaYetkili = 1) => {
        const kayitlar = new Map<string, any>();
        const prisma: any = {
            sanctionParameter: {
                findMany: jest.fn(async () => [...kayitlar.values()]), findUnique: jest.fn(async ({ where }) => kayitlar.get(where.kod) ?? null),
                upsert: jest.fn(async ({ where, create, update }) => kayitlar.set(where.kod, kayitlar.has(where.kod) ? { ...kayitlar.get(where.kod), ...update } : { id: where.kod, ...create })),
                update: jest.fn(async ({ where, data }) => kayitlar.set(where.kod, { ...kayitlar.get(where.kod), ...data })),
            },
            user: { count: jest.fn().mockResolvedValue(baskaYetkili), findMany: jest.fn().mockResolvedValue([]) },
        };
        const incelemeler = { puanlariYenile: jest.fn() };
        const masak = { uyariSayilari: jest.fn(async (a: any) => ({ YUKSEK_TUTAR: a.sayi('yuksekTutarEsigi') > 500000 ? 2 : 5 })) };
        const bildirim = { create: jest.fn(), notifyByPermission: jest.fn() };
        return { kayitlar, incelemeler, bildirim, servis: new AyarService(prisma, { createLog: jest.fn() } as any, bildirim as any, masak as any, {} as any, incelemeler as any) };
    };
    const gerekce = 'Sektör ortalamasına göre';

    it('değişiklik ikinci yetkilinin onayına kadar uygulanmaz', async () => {
        const { kayitlar, incelemeler, servis } = kur();
        expect(await servis.degistir('riskYuksekEsigi', { deger: '70', gerekce }, ali)).toEqual({ onayda: true });
        expect(kayitlar.get('riskYuksekEsigi')).toMatchObject({ deger: '75', oneri: '70', onerenId: 'ali' });
        await expect(servis.degistir('riskYuksekEsigi', { deger: '60', gerekce }, ayse)).rejects.toThrow('onay bekleyen');
        await expect(servis.sonuclandir('riskYuksekEsigi', 'ONAYLA', ali)).rejects.toThrow('Kendi önerdiğiniz');
        await servis.sonuclandir('riskYuksekEsigi', 'ONAYLA', ayse);
        expect(kayitlar.get('riskYuksekEsigi')).toMatchObject({ deger: '70', oneri: null, onerenId: null, guncelleyen: 'ayse' });
        expect(incelemeler.puanlariYenile).toHaveBeenCalled();
    });

    it('tek yetkilinin değişikliği doğrudan uygulanır', async () => {
        const { kayitlar, servis } = kur(0);
        expect(await servis.degistir('kurulusKodu', { deger: 'K-1', gerekce }, ali)).toEqual({ onayda: false });
        expect(kayitlar.get('kurulusKodu').deger).toBe('K-1');
    });

    it('geri çevrilen değişiklik önerene bildirilir, eski değer kalır', async () => {
        const { kayitlar, bildirim, servis } = kur();
        await servis.degistir('yuksekTutarEsigi', { deger: '600000', gerekce }, ali);
        await expect(servis.sonuclandir('yuksekTutarEsigi', 'GERI_CEK', ayse)).rejects.toThrow('yalnızca öneren');
        await servis.sonuclandir('yuksekTutarEsigi', 'GERI_CEVIR', ayse, 'Eşik yüksek kalıyor');
        expect(kayitlar.get('yuksekTutarEsigi')).toMatchObject({ deger: '500000', oneri: null });
        expect(bildirim.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'ali' }));
    });

    it.each([['eslesmeSupheliEsigi', '96', 'büyük olamaz'], ['riskOrtaEsigi', '80', 'büyük olamaz'], ['parcaliOdemeGun', '2,5', 'tam sayı'], ['parcaliOdemeGun', '99', 'En çok 60'], ['riskliUlkeler', 'IR, IRAN', 'iki harften'], ['yuksekTutarEsigi', '', 'sayı girin'], ['olmayan', '1', 'bulunamadı']])(
        '%s için "%s" kabul edilmez', (kod, deger, ileti) => expect(kur().servis.degistir(kod, { deger, gerekce }, ali)).rejects.toThrow(ileti));

    it('senaryo eşiğinin eldeki veride kaç uyarı üreteceği kaydetmeden görülür', async () => {
        expect(await kur().servis.etki('yuksekTutarEsigi', '750000')).toMatchObject({ satirlar: [{ ad: 'Yüksek Tutarlı İşlem', simdi: 5, yeni: 2 }] });
        expect(await kur().servis.etki('bildirimSuresi', '5')).toBeNull();
    });
});
