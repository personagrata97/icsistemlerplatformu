import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ROL } from '../../auth/permission-catalog';
import { sifreCoz } from '../../common/field-crypto';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { BildirimDosyasi, dosyaSorunlari, dosyayiTemizle, ERTELEME, TEROR } from './bildirim-formu';
import { bildirimBelgesi } from './bildirim-belgesi';
import { ISLEM_TIPLERI, SUPHE_KATEGORILERI } from './masak-kodlari';
import { SENARYOLAR } from './senaryolar';
import { VAKA, vakaAkisi, VakaBaglami } from './vaka-akisi';
import { vakaGorur, VakaService } from './vaka.service';

const uzman = rolKullanicisi(ROL.UYUM_UZMANI, { id: 'uzman' }), gorevli = rolKullanicisi(ROL.UYUM_GOREVLISI, { id: 'gorevli' }), mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mudur' });
const b = (o: Partial<VakaBaglami> = {}): VakaBaglami => ({ durum: VAKA.KARARDA, onerenId: 'uzman', baskaYetkili: true, eksik: 0, ...o });

describe('Şüpheli işlem akışı', () => {
    it('Vakaları yalnızca inceleyen ve karar veren görür', () => {
        expect([uzman, gorevli].every(vakaGorur)).toBe(true);
        expect([mudur, rolKullanicisi(ROL.RISK_YONETICISI, { id: 'r' }), rolKullanicisi(ROL.SISTEM_YONETICISI, { id: 'a' }), { permissions: [{ module: 'SANCTION', action: 'VIEW' }] }].some(vakaGorur)).toBe(false);
    });

    it('Öneren kişi karar veremez; başka yetkili yoksa verebilir', () => {
        const kendi = b({ onerenId: 'gorevli' });
        expect(() => vakaAkisi.denetle('KARAR_VER', kendi, gorevli, null, undefined, 'Vaka')).toThrow(ForbiddenException);
        expect(vakaAkisi.denetle('KARAR_VER', { ...kendi, baskaYetkili: false }, gorevli, null, undefined, 'Vaka')).toBeNull();
        expect(vakaAkisi.denetle('KARAR_VER', b(), gorevli, null, undefined, 'Vaka')).toBeNull();
        expect(vakaAkisi.gecerli('KARAR_VER', b(), uzman)).toBe(false);
    });

    it('Eksik dosya tamamlanmaz, bildirimi yalnızca karar veren kaydeder', () => {
        expect(() => vakaAkisi.denetle('TAMAMLA', b({ durum: VAKA.HAZIRLIK, eksik: 2 }), uzman, null, undefined, 'Vaka')).toThrow(ConflictException);
        expect(vakaAkisi.gecerli('BILDIRIMI_KAYDET', b({ durum: VAKA.HAZIR }), uzman)).toBe(false);
        expect(vakaAkisi.gecerli('BILDIRIMI_KAYDET', b({ durum: VAKA.HAZIR }), gorevli)).toBe(true);
    });
});

const kisi = { baglanti: 'Kendisi Adına İşlem Yapan', ad: 'Ali', soyad: 'Can', uyruk: 'Türkiye Cumhuriyeti', tckn: '10000000146' };
const tam = (o: any = {}): BildirimDosyasi => dosyayiTemizle({ genel: { kategori: 'Suç gelirlerinin aklanması', aciliyet: 'Normal' }, kisiler: [kisi], islemler: [], kategoriler: ['SK-01'], aciklama: 'x'.repeat(300), ...o });
const kosul = { ayniMetin: null, belgeVar: false, bugun: '2026-12-25' };
const engeller = (d: BildirimDosyasi, o = {}) => dosyaSorunlari(d, { ...kosul, ...o }).filter(s => s.engel).map(s => s.ileti);

describe('Bildirim dosyası', () => {
    it('Kod listeleri eksiksizdir, senaryolar var olan tiplere bağlıdır', () => {
        expect(Object.keys(SUPHE_KATEGORILERI)).toHaveLength(41);
        // 16 müşteri profili, 35 sektöre özgü, 41 terör, riskli ülke ve öteki tipler
        expect(ISLEM_TIPLERI).toHaveLength(92);
        const kodlar = ISLEM_TIPLERI.map(t => t.kod);
        for (const s of Object.values(SENARYOLAR)) for (const t of s.tipler) expect(kodlar).toContain(t);
    });

    it('Tanımsız alan, listede olmayan seçenek ve koşulu sağlanmayan alan saklanmaz', () => {
        const d = dosyayiTemizle({ genel: { kategori: 'Uydurma', orgut: 'Bölücü Terör Örgütleri', __proto__: { x: 1 }, fazla: 'x' }, kisiler: [{ ...kisi, iliski: 'kalmaz', sahte: 'evet' }], kategoriler: ['SK-01', 'SK-01', 'SK-99', 'SK-02', 'SK-03', 'SK-04'], aciklama: 5 });
        expect(d.genel).toMatchObject({ kategori: null, orgut: null });
        expect(d.genel).not.toHaveProperty('fazla');
        expect(d.kisiler[0]).toMatchObject({ iliski: null, sahte: false });
        expect(d).toMatchObject({ kategoriler: ['SK-01', 'SK-02', 'SK-03'], aciklama: '' });
        for (const bozuk of [null, 'x', [], { kisiler: 'x', genel: [] }]) expect(() => dosyayiTemizle(bozuk)).not.toThrow();
    });

    it('Tam dosyada engel yoktur', () => { expect(engeller(tam())).toEqual([]); });

    it('Kişi ve kuruluş yoksa, kimlik numarası eksik ya da yanlışsa tamamlanmaz', () => {
        expect(engeller(tam({ kisiler: [] }))).toEqual(['En az bir gerçek kişi ya da kuruluş eklenir.']);
        expect(engeller(tam({ kisiler: [{ ...kisi, tckn: null }] }))).toEqual(['Ali Can: Kimlik numaralarından biri girilmemiş.']);
        expect(engeller(tam({ kisiler: [{ ...kisi, tckn: '12345678901' }] }))).toEqual(['Ali Can: T.C. Kimlik No 11 haneli geçerli bir numara değil.']);
    });

    it('Terör bildiriminde örgüt ve uygun kategori aranır', () => {
        expect(engeller(tam({ genel: { kategori: TEROR, aciliyet: 'Normal' } }))).toEqual(['Terör Örgütü boş.', 'Terörizmin finansmanı bildiriminde SK-23 ya da SK-35 seçilir.']);
    });

    it('Erteleme talebi gerekçe ve belge ister', () => {
        const d = tam({ genel: { kategori: 'Suç gelirlerinin aklanması', aciliyet: ERTELEME } });
        expect(engeller(d)).toHaveLength(2);
        expect(engeller(tam({ genel: { ...d.genel, ertelemeGerekcesi: 'Para çıkıyor' } }), { belgeVar: true })).toEqual([]);
    });

    it('İşlemde tarih sırası, teşebbüs ve TL tutarı denetlenir', () => {
        const i = { durum: 'Gerçekleşmiş', cesit: 'Çoklu İşlem', tarih: '2026-12-10', bitis: '2026-12-01', paraBirimi: 'TRY', tutar: 10, tutarTl: 11, ulke: 'Türkiye' };
        expect(engeller(tam({ islemler: [i] }))).toEqual(['1. işlem: Son işlem tarihi ilk işlemden önce.', '1. işlem: Türk lirası işlemde iki tutar aynı değil.']);
        expect(engeller(tam({ islemler: [{ ...i, durum: 'Teşebbüs Aşamasında', bitis: '2027-01-01', tutarTl: 10 }] }))).toEqual(['1. işlem: Son İşlem Tarihi ileri bir gün.', '1. işlem: Teşebbüs aşamasında kalan işlem tek işlem olarak bildirilir.']);
    });

    it('Kısa ve başka bildirimle aynı açıklama kabul edilmez', () => {
        expect(engeller(tam({ aciklama: 'kısa' }))).toHaveLength(1);
        expect(engeller(tam(), { ayniMetin: 'VKA-2026-001' })[0]).toContain('VKA-2026-001');
    });

    it('PDF üretilir', async () => {
        const { icerik } = await bildirimBelgesi({ no: 'VKA-2026-001', dosya: tam(), ilk: null, kurulusKodu: null, bildirimTarihi: null, bildirimNo: null, taslak: true, hazirlayan: null, kararVeren: null, belgeler: ['Dekont'] });
        expect(icerik.subarray(0, 4).toString()).toBe('%PDF');
    });
});

describe('Vaka kayıtları', () => {
    const prisma: any = {}, kayitlar = { createLog: jest.fn() }, bildirimler = { create: jest.fn() }, numaralar = { sonraki: jest.fn().mockResolvedValue('VKA-2026-001') };
    const servis = new VakaService(prisma, kayitlar as any, bildirimler as any, { kaynakTanimla: jest.fn() } as any, numaralar as any);
    const uyari = (anahtar: string, musteriId: string | null = 'M-1') => ({ kaynak: 'SENARYO', senaryo: 'YUKSEK_TUTAR' as const, anahtar, konu: 'Ali Can', musteriId, aciklama: 'Tek seferde 600.000 TL', tutar: 600000, tarih: null });
    beforeEach(() => {
        jest.clearAllMocks();
        prisma.masakUyari = { findMany: jest.fn().mockResolvedValue([]), createMany: jest.fn() };
        prisma.masakVaka = { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'v1' }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) };
        prisma.user = { findMany: jest.fn().mockResolvedValue([{ id: 'gorevli' }]) };
        prisma.musteri = { findUnique: jest.fn().mockResolvedValue(null) };
    });

    it('Aynı müşterinin uyarıları tek vakada toplanır ve açıklama şifreli saklanır', async () => {
        await expect(servis.uyariEkle([uyari('H1'), uyari('H2'), uyari('H2')])).resolves.toMatchObject({ yeniUyari: 2, yeniVaka: 1 });
        const satirlar = prisma.masakVaka.create.mock.calls[0][0].data.uyarilar.create;
        expect(satirlar[0].aciklama).not.toContain('600.000');
        expect(sifreCoz(satirlar[0].aciklama)).toBe('Tek seferde 600.000 TL');
    });

    it('İşlenmiş uyarı atlanır, açık vakaya eklenir', async () => {
        prisma.masakUyari.findMany.mockResolvedValue([{ kaynakAnahtari: 'H1' }]);
        prisma.masakVaka.findFirst.mockResolvedValue({ id: 'v9', no: 'X', durum: VAKA.INCELEMEDE, tipler: null });
        await expect(servis.uyariEkle([uyari('H1'), uyari('H2')])).resolves.toMatchObject({ yeniUyari: 1, yeniVaka: 0, vakaIds: ['v9'] });
        expect(prisma.masakVaka.create).not.toHaveBeenCalled();
    });

    it('Çalışana müşteri numarasının kayıtlı olmadığı söylenmez, bildirimde ve işlem kaydında ad geçmez', async () => {
        await servis.supheEkle({ konu: 'Ali Can', musteriNo: 'YOK', aciklama: 'Kimlik göstermek istemedi, acele etti.' }, 'IC_BILDIRIM', { id: 'birim' });
        expect(sifreCoz(prisma.masakVaka.create.mock.calls[0][0].data.uyarilar.create[0].aciklama)).toContain('YOK');
        expect(JSON.stringify([bildirimler.create.mock.calls, kayitlar.createLog.mock.calls])).not.toMatch(/Ali|şüpheli/i);
        await expect(servis.supheEkle({ konu: 'Ali Can', musteriNo: 'YOK', aciklama: 'x' }, 'ELLE', { id: 'uzman' })).rejects.toThrow('Bu numarada müşteri bulunamadı');
    });
});
