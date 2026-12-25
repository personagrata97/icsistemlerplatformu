import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { AlertService } from './alert.service';
import { UYARI, uyariAkisi } from './uyari-akisi';

const limit = (karsilastirma: string, esik_deger: number, seviye: string) => ({ karsilastirma, esik_deger, seviye });

describe('Uyarı akışı', () => {
    const yonetici = rolKullanicisi(ROL.RISK_YONETICISI);
    const uzman = rolKullanicisi(ROL.RISK_UZMANI);
    const b = (durum: string, ek = {}) => ({ durum, bitmemisAksiyon: 0, tamamlananAksiyon: 0, normaleDondu: false, baskaAcik: false, ...ek });

    it('uyarı, aksiyon tamamlanmadan ya da gösterge limitin içine dönmeden kapatılamaz', () => {
        expect(() => uyariAkisi.denetle('KAPAT', b(UYARI.ACIK), yonetici, null, 'Değerlendirildi.', 'Uyarı')).toThrow('kapatılabilir');
        expect(() => uyariAkisi.denetle('KAPAT', b(UYARI.AKSIYONDA, { bitmemisAksiyon: 1, normaleDondu: true }), yonetici, null, 'Değerlendirildi.', 'Uyarı')).toThrow('1 aksiyonun');
        expect(uyariAkisi.denetle('KAPAT', b(UYARI.ACIK, { normaleDondu: true }), yonetici, null, 'Değerlendirildi.', 'Uyarı')).toBe('Değerlendirildi.');
        expect(() => uyariAkisi.denetle('KAPAT', b(UYARI.AKSIYONDA, { tamamlananAksiyon: 1 }), yonetici, null, ' ', 'Uyarı')).toThrow('gerekçesi');
        expect(() => uyariAkisi.denetle('KAPAT', b(UYARI.AKSIYONDA, { tamamlananAksiyon: 1 }), uzman, null, 'Değerlendirildi.', 'Uyarı')).toThrow('yapamazsınız');
    });

    it('birim yanıtladıktan sonra uyarı başka birime atanamaz; yanıt gerekçeyle iade edilir', () => {
        expect(uyariAkisi.sunulan(b(UYARI.YANITLANDI), uzman, null).map(i => i.islem)).toEqual(['YANITI_IADE_ET', 'AKSIYON_EKLE']);
        expect(uyariAkisi.sunulan(b(UYARI.KAPANDI), yonetici, null).map(i => [i.islem, i.engel])).toEqual([['YENIDEN_AC', null]]);
        expect(uyariAkisi.sunulan(b(UYARI.KAPANDI), uzman, null)).toEqual([]);
        expect(() => uyariAkisi.denetle('YENIDEN_AC', b(UYARI.KAPANDI, { baskaAcik: true }), yonetici, null, 'Yanlış kapatıldı.', 'Uyarı')).toThrow('daha yeni bir açık uyarısı');
    });
});

describe('AlertService', () => {
    const acikUyari = { uyari_id: 'u1', durum: 'IN_ACTION', risk_seviyesi: 'YELLOW', esik_deger: 3, normaleDonme: null };
    let prisma: any;
    let bildirim: any;
    let kanitlar: any;
    let servis: AlertService;

    beforeEach(() => {
        prisma = {
            riskKpi: { findUnique: jest.fn().mockResolvedValue({ kpi_kodu: 'NPL', aciklama: 'Takipteki Sözleşme Oranı', birim: 'YUZDE', limitler: [limit('GT', 3, 'YELLOW'), limit('GT', 5, 'RED')] }) },
            uyari: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ uyari_id: 'u2' }), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findUnique: jest.fn() },
            riskAction: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), count: jest.fn().mockResolvedValue(1) },
            user: { findMany: jest.fn().mockResolvedValue([]) },
        };
        bildirim = { notifyByPermission: jest.fn(), create: jest.fn() };
        kanitlar = { kaynakTanimla: jest.fn(), kararBekleyen: jest.fn().mockResolvedValue(0), ekle: jest.fn().mockResolvedValue({ ad: 'a.pdf' }) };
        servis = new AlertService(prisma, bildirim, { createLog: jest.fn() } as any, kanitlar);
        servis.onModuleInit();
    });

    it('kritik aşımda tek uyarı doğar; Risk Yönetimine ve Teftişe bildirilir', async () => {
        await servis.degerlendir('NPL', 6);
        expect(prisma.uyari.create).toHaveBeenCalledTimes(1);
        expect(prisma.uyari.create.mock.calls[0][0].data).toMatchObject({ risk_seviyesi: 'RED', durum: 'OPEN', mesaj: 'Takipteki Sözleşme Oranı %6 oldu; üst sınır %5.' });
        expect(bildirim.notifyByPermission.mock.calls.map((c: any[]) => c[0])).toEqual(['RISK:ALERT_CLOSE', 'AUDIT:PLAN_APPROVE']);
    });

    it('süren aşımda yeni uyarı açılmaz; yalnızca ağırlaşırsa bildirilir', async () => {
        prisma.uyari.findFirst.mockResolvedValue(acikUyari);
        await servis.degerlendir('NPL', 4);
        expect(prisma.uyari.create).not.toHaveBeenCalled();
        expect(bildirim.notifyByPermission).not.toHaveBeenCalled();
        await servis.degerlendir('NPL', 6);
        expect(prisma.uyari.create).not.toHaveBeenCalled();
        expect(bildirim.notifyByPermission).toHaveBeenCalledTimes(2);
    });

    it('aynı seviyede bir sonraki eşik aşılırsa da bildirilir', async () => {
        prisma.riskKpi.findUnique.mockResolvedValue({ kpi_kodu: 'LCR', aciklama: 'Likidite Yeterlilik Oranı', birim: 'YUZDE', limitler: [limit('LT', 200, 'YELLOW'), limit('LT', 120, 'YELLOW'), limit('LT', 100, 'RED')] });
        prisma.uyari.findFirst.mockResolvedValue({ ...acikUyari, esik_deger: 200 });
        await servis.degerlendir('LCR', 150);
        expect(bildirim.notifyByPermission).not.toHaveBeenCalled();
        await servis.degerlendir('LCR', 115);
        expect(bildirim.notifyByPermission.mock.calls[0][1].description).toContain('alt sınır %120');
    });

    it('gösterge limitin içine dönünce uyarı kapanmaz, bir kez bildirilir', async () => {
        prisma.uyari.findFirst.mockResolvedValue(acikUyari);
        await servis.degerlendir('NPL', 2);
        expect(prisma.uyari.update.mock.calls[0][0].data.normaleDonme).toBeInstanceOf(Date);
        expect(prisma.uyari.update.mock.calls[0][0].data.durum).toBeUndefined();
        expect(bildirim.notifyByPermission).toHaveBeenCalledTimes(1);
        prisma.uyari.findFirst.mockResolvedValue({ ...acikUyari, normaleDonme: new Date() });
        await servis.degerlendir('NPL', 2);
        expect(bildirim.notifyByPermission).toHaveBeenCalledTimes(1);
    });

    it('aşım sürerken kapatılan uyarı yeniden açılmaz; gösterge normale dönüp yine aşarsa ya da ağırlaşırsa açılır', async () => {
        const kapanan = { ...acikUyari, durum: 'CLOSED' };
        prisma.uyari.findFirst.mockResolvedValue(kapanan);
        await servis.degerlendir('NPL', 4);
        expect(prisma.uyari.create).not.toHaveBeenCalled();
        await servis.degerlendir('NPL', 6);
        expect(prisma.uyari.create).toHaveBeenCalledTimes(1);
        await servis.degerlendir('NPL', 2);
        expect(prisma.uyari.update).toHaveBeenCalledWith({ where: { uyari_id: 'u1' }, data: { normaleDonme: expect.any(Date) } });
        prisma.uyari.findFirst.mockResolvedValue({ ...kapanan, normaleDonme: new Date() });
        await servis.degerlendir('NPL', 4);
        expect(prisma.uyari.create).toHaveBeenCalledTimes(2);
    });

    it('yanıt verebilecek kullanıcısı olmayan birime uyarı atanamaz', async () => {
        prisma.uyari.findUnique.mockResolvedValue({ uyari_id: 'u1', durum: 'OPEN', aksiyonlar: [], normaleDonme: null });
        await expect(servis.ata('u1', { birim: 'Hazine' }, rolKullanicisi(ROL.RISK_YONETICISI))).rejects.toThrow('yanıt verebilecek kullanıcı yok');
        expect(prisma.uyari.updateMany).not.toHaveBeenCalled();
    });

    it('aksiyonu ekleyen tamamlandı diyemez; incelenmemiş belge varken karar verilemez', async () => {
        const user = rolKullanicisi(ROL.RISK_YONETICISI);
        const aksiyon = { id: 'a1', alertId: 'u1', olusturanId: user.id, aksiyonTanimi: 'Tahsilat planı', durum: 'ACIK', uyari: { durum: 'IN_ACTION' } };
        prisma.riskAction.findUnique.mockResolvedValue(aksiyon);
        await expect(servis.aksiyonDurumu('a1', { durum: 'TAMAMLANDI', aciklama: 'Yerinde görüldü.' }, user)).rejects.toThrow('Kendi eklediğiniz');
        prisma.riskAction.findUnique.mockResolvedValue({ ...aksiyon, olusturanId: 'baskasi' });
        kanitlar.kararBekleyen.mockResolvedValue(1);
        await expect(servis.aksiyonDurumu('a1', { durum: 'TAMAMLANDI', aciklama: 'Yerinde görüldü.' }, user)).rejects.toThrow('bekleyen belgesi');
        expect(prisma.riskAction.updateMany).not.toHaveBeenCalled();
    });

    it('kapanan uyarının aksiyonuna belge eklenemez', async () => {
        prisma.riskAction.findUnique.mockResolvedValue({ id: 'a1', durum: 'ACIK', uyari: { durum: 'CLOSED' } });
        await expect(servis.kanitEkle('a1', {} as any, {}, { id: 'x' })).rejects.toThrow('Kapanan uyarının');
        expect(kanitlar.ekle).not.toHaveBeenCalled();
    });

    it('belge kararı aksiyona yansır', async () => {
        const kaynak = kanitlar.kaynakTanimla.mock.calls[0][1];
        await kaynak.kararSonrasi('a1', true, 'a.pdf');
        expect(prisma.riskAction.updateMany.mock.calls[0][0].data.durum).toBe('TAMAMLANDI');
        await kaynak.kararSonrasi('a1', false, 'a.pdf');
        expect(prisma.riskAction.updateMany.mock.calls[1][0].data).toEqual({ durum: 'ACIK', tamamlanmaTarihi: null });
        expect(await kaynak.gorur('a1', rolKullanicisi(ROL.MUFETTIS))).toBe(false);
    });
});
