import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { durumRengi } from '../common/belge/belge';
import { belgeCiz, belgeKaydet, belgedekiBulgular, icerikOzeti } from '../common/belge/belge-kaydi';
import { IMZA, ImzaService } from './imza.service';

const muf = rolKullanicisi(ROL.MUFETTIS, { id: 'muf' }), baska = rolKullanicisi(ROL.MUFETTIS, { id: 'baska' }), mudur = rolKullanicisi(ROL.TEFTIS_MUDURU, { id: 'mdr' });
const metin = (() => { const { yazici, metin } = belgeKaydet({ ad: 'Rapor' }); yazici.baslik('Bölüm'); yazici.paragraf('Metin'); return metin(); })();

describe('Belge imzası', () => {
    let belge: any, giris: any, kayit: any, servis: ImzaService;
    const imza = (ek: any) => ({ id: ek.id, no: 0, sira: 1, userId: null, yetki: null, ad: null, unvan: 'Müfettiş', imzaTarihi: null, cikarmaGerekcesi: null, ...ek });
    beforeEach(() => {
        belge = {
            id: 'b', kaynak: 'Audit', kaynakId: 'd', ad: 'Rapor', icerik: metin, ozet: icerikOzeti(metin), yontem: 'SISTEM', durum: IMZA.BEKLIYOR, created_at: new Date(),
            imzalar: [imza({ id: 'i1', userId: 'muf', ad: 'Müfettiş' }), imza({ id: 'i2', yetki: 'AUDIT:AUDIT_APPROVE', unvan: 'Müdür', sira: 2 })],
        };
        giris = { sifreyiDogrula: jest.fn() };
        kayit = { createLog: jest.fn() };
        const prisma: any = {
            $transaction: (f: any) => f(prisma),
            signedDocument: {
                findUnique: async () => structuredClone(belge), findMany: async () => [structuredClone(belge)],
                updateMany: jest.fn(async ({ data }: any) => { Object.assign(belge, data); return { count: 1 }; }),
            },
            documentSignature: {
                updateMany: jest.fn(async ({ where, data }: any) => {
                    const i = belge.imzalar.find((x: any) => x.id === where.id && !x.imzaTarihi && !x.cikarmaGerekcesi);
                    if (i) Object.assign(i, data);
                    return { count: i ? 1 : 0 };
                }),
            },
            user: { findUniqueOrThrow: async ({ where }: any) => ({ displayName: `Ad ${where.id}`, title: null }), findMany: async () => [{ id: 'mdr' }] },
            audit: { findMany: async () => [{ id: 'd' }] }, generatedReport: { findMany: async () => [] }, aiDocument: { findMany: async () => [] }, riskKabulu: { findMany: async () => [] },
        };
        servis = new ImzaService(prisma, giris, kayit, { create: jest.fn() } as any);
    });

    it('imzayı yalnızca listedeki kişi, sırası gelince ve şifresiyle atar', async () => {
        await expect(servis.imzala('b', 'x', baska)).rejects.toThrow('beklenen imza yok');
        await expect(servis.imzala('b', 'x', mudur)).rejects.toThrow('beklenen imza yok');
        expect(giris.sifreyiDogrula).not.toHaveBeenCalled();
        await servis.imzala('b', 'x', muf);
        expect(giris.sifreyiDogrula).toHaveBeenCalledWith('muf', 'x');
        expect(belge.durum).toBe(IMZA.BEKLIYOR);
        await expect(servis.imzala('b', 'x', muf)).rejects.toThrow('beklenen imza yok');
        await servis.imzala('b', 'x', mudur);
        expect(belge.durum).toBe(IMZA.TAMAM);
        expect(belge.imzalar[1]).toMatchObject({ userId: 'mdr', ad: 'Ad mdr', unvan: 'Müdür' });
        expect(kayit.createLog.mock.calls.every(([k]: any) => k.targetId === 'd' && k.details.includes(belge.ozet))).toBe(true);
        await expect(servis.imzala('b', 'x', mudur)).rejects.toThrow('imza beklemiyor');
    });

    it('şifre yanlışsa imza atılmaz', async () => {
        giris.sifreyiDogrula.mockRejectedValue(new Error('Şifre hatalı.'));
        await expect(servis.imzala('b', 'x', muf)).rejects.toThrow('Şifre hatalı.');
        expect(belge.imzalar[0].imzaTarihi).toBeNull();
    });

    it('metni değiştirilmiş belge imzalanmaz ve çizilmez', async () => {
        belge.icerik = metin.replace('Metin', 'Başka metin');
        await expect(servis.imzala('b', 'x', muf)).rejects.toThrow('değişmiş');
        expect(() => servis.ciz(belge)).toThrow('değişmiş');
    });

    it('aynı kişi hem hazırlayan hem yönetici olarak iki imza atamaz', async () => {
        belge.imzalar[0].userId = 'mdr';
        await servis.imzala('b', 'x', mudur);
        expect(servis.gorunum(belge, mudur)!.imzalayabilir).toBe(false);
    });

    it('listeden yalnızca yönetici, imzasını atmamış kişiyi çıkarır; son imzacı çıkarılamaz', async () => {
        await expect(servis.cikar('b', 'i1', 'Ayrıldı', muf)).rejects.toThrow('yetkiniz yok');
        await servis.cikar('b', 'i1', 'Ayrıldı', mudur);
        expect((await servis.bekleyenler(mudur))).toHaveLength(1);
        await expect(servis.cikar('b', 'i2', 'Ayrıldı', mudur)).rejects.toThrow('en az bir imza');
    });
});

describe('Dondurulan belge', () => {
    it('etiket renkleri ve bulgu bağlantıları korunur; PDF ve Word yeniden çizilir', async () => {
        const { yazici, metin } = belgeKaydet({ ad: 'Rapor', kapak: { baslik: 'Rapor', konu: 'Şube' } });
        yazici.baslik('Bulgular');
        yazici.tablo({ kolonlar: ['No', { ad: 'Durum', etiket: durumRengi }], satirlar: [['B-1', 'Tamamlandı'], [undefined, ['Taslak', 'alt']]], baglar: ['f1', null] });
        yazici.bulgu({ anahtar: 'f1', baslik: 'B-1', etiketler: [['Orta', 'orta']], kunye: [['Birim', null]], alanlar: [['Tespit', 'Metin']] });
        expect(belgedekiBulgular(metin())).toEqual(['f1']);
        expect(JSON.parse(metin()).bolumler[1][1][0].kolonlar[1].etiket).toEqual({ 'Tamamlandı': 'yesil', Taslak: 'gri' });
        const imzacilar = [{ ad: 'A', unvan: 'Müfettiş', imza: new Date() }, { ad: 'B', unvan: 'Müfettiş', imza: null }];
        expect((await belgeCiz(metin(), 'pdf', imzacilar)).subarray(0, 4).toString()).toBe('%PDF');
        expect((await belgeCiz(metin(), 'docx', [])).subarray(0, 2).toString()).toBe('PK');
    });
});
