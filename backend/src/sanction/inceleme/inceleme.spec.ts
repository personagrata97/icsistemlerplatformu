import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';
import { gunAnahtari } from '../../common/is-gunu';
import { TARAMA_AYARLARI } from '../tarama-ayarlari';
import { ayEkle, eksikler, IncelemeService } from './inceleme.service';
import { KAYNAK } from './inceleme-akisi';
import { RiskGirdisi, riskPuani } from './risk-puani';

const ilk = (kod: string) => TARAMA_AYARLARI.find(a => a.kod === kod)!.varsayilan;
const ayar = { metin: ilk, sayi: (kod: string) => Number(ilk(kod)) };

describe('Müşteri risk puanı', () => {
    const bos: RiskGirdisi = { musteriTuru: 'GERCEK', uyruk: 'TR', tutar: 0, dogrulananEslesme: false, acikEslesme: false, devirFesih: 0, ucuncuKisiOdemesi: 0, tedbirli: false };
    const puan = (g: Partial<RiskGirdisi>) => riskPuani({ ...bos, ...g }, ayar);

    it('etken yoksa düşük risktir', () => expect(puan({})).toEqual({ puan: 0, seviye: 'DUSUK', nedenler: [] }));
    it('etkenlerin puanları toplanır ve nedenleri yazılır', () => {
        const r = puan({ uyruk: ' ir ', acikEslesme: true, devirFesih: 2, tutar: 6_000_000 });
        expect(r).toMatchObject({ puan: 85, seviye: 'YUKSEK' });
        expect(r.nedenler.map(n => n.puan)).toEqual([35, 25, 10, 15]);
    });
    it('şirketin eşiği ayrıdır, iki tutar etkeni birlikte sayılmaz', () => {
        expect(puan({ musteriTuru: 'TUZEL', tutar: 6_000_000 }).puan).toBe(15);
        expect(puan({ musteriTuru: 'GERCEK', tutar: 2_000_000 }).puan).toBe(0);
    });
    it('doğrulanmış eşleşme ve tedbir kararı tek başına yüksek risktir', () => {
        expect(puan({ dogrulananEslesme: true })).toMatchObject({ puan: 75, seviye: 'YUKSEK' });
        expect(puan({ tedbirli: true })).toMatchObject({ puan: 75, seviye: 'YUKSEK' });
    });
    it('puan 100 ile sınırlıdır', () => expect(puan({ dogrulananEslesme: true, uyruk: 'IR', devirFesih: 1, ucuncuKisiOdemesi: 1, tutar: 1e9 }).puan).toBe(100));
});

describe('Müşteri incelemesi', () => {
    const uzman = rolKullanicisi(ROL.UYUM_UZMANI, { id: 'uzman' }), gorevli = rolKullanicisi(ROL.UYUM_GOREVLISI, { id: 'gorevli' });
    const tamBilgi = { bilgiler: JSON.stringify({ amac: 'Konut', faaliyet: 'Esnaf', fonKaynagi: 'Birikim' }), kaynaklar: JSON.stringify(Object.keys(KAYNAK).map(kod => ({ kod, sonuc: 'TEMIZ', not: '' }))) };
    const gun = (n: number) => gunAnahtari(new Date(Date.now() + n * 86400000));
    const kur = (ek: object = {}) => {
        const kayit: any = { id: 'i1', no: 'MİN-2026-001', musteriId: 'm1', neden: 'OLUMSUZ_HABER', aciklama: 'Haber', durum: 'INCELEMEDE', sorumluId: null, onerenId: null, sonuc: null, updated_at: new Date(), ...tamBilgi, ...ek };
        const prisma: any = {
            musteriIncelemesi: {
                findUnique: jest.fn(async () => ({ ...kayit })), updateMany: jest.fn(async ({ data }) => { Object.assign(kayit, data); return { count: 1 }; }), findMany: jest.fn().mockResolvedValue([]), create: jest.fn(async ({ data }) => ({ id: 'yeni', ...data })),
            },
            musteri: { findUnique: jest.fn().mockResolvedValue({ ad_soyad: 'Ali Can', matches: [], sozlesmeler: [] }) }, odemeHareketi: { findMany: jest.fn().mockResolvedValue([]) }, musteriRiski: { findUnique: jest.fn().mockResolvedValue({ puan: 80, seviye: 'YUKSEK', nedenler: '[]' }), findMany: jest.fn().mockResolvedValue([]) },
            uyumNotu: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) }, user: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn().mockResolvedValue([]) }, sanctionParameter: { findMany: jest.fn().mockResolvedValue([]) },
        };
        const vakalar = { uyariEkle: jest.fn().mockResolvedValue({ vakaIds: ['v1'] }), isBildir: jest.fn() }, bildirim = { create: jest.fn(), notifyByPermission: jest.fn() }, riskler = { hesapla: jest.fn() };
        const kanitlar = { kaynaginKanitlari: jest.fn().mockResolvedValue([]) }, kayitlar = { createLog: jest.fn(), getHistory: jest.fn().mockResolvedValue([]) };
        return { kayit, prisma, vakalar, bildirim, servis: new IncelemeService(prisma, kayitlar as any, bildirim as any, kanitlar as any, { sonraki: jest.fn().mockResolvedValue('MİN-2026-002') } as any, vakalar as any, riskler as any) };
    };
    const gerekce = 'Kaynaklar tarandı, müşteriyle görüşüldü';

    it('bilgiler ve kaynaklar tamamlanmadan sonuç yazılmaz', async () => {
        expect(eksikler({ bilgiler: null, kaynaklar: null })).toHaveLength(4);
        expect(eksikler({ ...tamBilgi, kaynaklar: tamBilgi.kaynaklar.replace('TEMIZ', 'KAYIT') })).toEqual(['olumsuz kayıtların açıklaması']);
        await expect(kur({ bilgiler: null }).servis.oner('i1', { sonuc: 'DEVAM', gerekce }, uzman)).rejects.toThrow('Önce tamamlayın');
    });

    it('ilişkiyi sonlandırma kararı onaylanınca vaka açılır', async () => {
        const { kayit, vakalar, servis } = kur();
        await servis.oner('i1', { sonuc: 'SONLANDIR', gerekce }, uzman);
        expect(kayit).toMatchObject({ durum: 'ONAYDA', onerenId: 'uzman', sorumluId: 'uzman' });
        await expect(servis.islem('i1', { islem: 'ONAYLA' }, uzman)).rejects.toThrow('yapamazsınız');
        await servis.islem('i1', { islem: 'ONAYLA' }, gorevli);
        expect(kayit).toMatchObject({ durum: 'SONUCLANDI', kararVerenId: 'gorevli', riskPuani: 80 });
        expect(vakalar.uyariEkle).toHaveBeenCalledWith([expect.objectContaining({ kaynak: 'INCELEME' })]);
    });

    it('tedbirli sonuç, aralığı aşmayan bir yeniden inceleme günü ister', async () => {
        for (const sonrakiTarih of [undefined, gun(0), gun(400)]) await expect(kur().servis.oner('i1', { sonuc: 'TEDBIRLI', gerekce, sonrakiTarih }, uzman)).rejects.toThrow(/inceleme/);
        const { kayit, servis } = kur();
        await servis.oner('i1', { sonuc: 'TEDBIRLI', gerekce, sonrakiTarih: gun(90) }, uzman);
        expect(gunAnahtari(kayit.sonrakiTarih)).toBe(gun(90));
    });

    it('kamusal nüfuz sahibi müşteriye tedbirsiz devam kararı verilmez', () => expect(kur({ neden: 'KAMU_GOREVI' }).servis.oner('i1', { sonuc: 'DEVAM', gerekce }, uzman)).rejects.toThrow('Kamusal nüfuz'));

    it.each([
        ['hiç incelenmemiş', [], 1], ['süren incelemesi var', [{ id: 'a', durum: 'INCELEMEDE' }], 0], ['yakında incelenmiş', [{ id: 'a', durum: 'SONUCLANDI', riskPuani: 80, kararTarihi: new Date() }], 0],
        ['puanı yükselmiş', [{ id: 'a', durum: 'SONUCLANDI', riskPuani: 75, kararTarihi: new Date() }], 1], ['incelemesi eskimiş', [{ id: 'a', durum: 'SONUCLANDI', riskPuani: 80, kararTarihi: new Date(Date.now() - 400 * 86400000) }], 1],
    ])('yüksek riskli müşteri, %s', async (_, incelemeler, beklenen) => {
        const { prisma, bildirim, servis } = kur();
        prisma.musteriRiski.findMany.mockResolvedValue([{ musteriId: 'm1', puan: 80, nedenler: '[{"ad":"Riskli ülke uyruğu (IR)","puan":25}]', musteri: { incelemeler } }]);
        expect(await servis.otomatikAc()).toBe(beklenen);
        expect(bildirim.notifyByPermission).toHaveBeenCalledTimes(beklenen);
    });

    it('ay eklenince ay sonu taşmaz', () => expect(gunAnahtari(ayEkle(new Date('2026-08-31'), 6))).toBe('2027-02-28'));
});
