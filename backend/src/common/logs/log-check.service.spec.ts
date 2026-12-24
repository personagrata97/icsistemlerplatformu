import { LogCheckService } from './log-check.service';
import { kayitOzeti, ZINCIR_BASI } from './log-chain';

process.env.LOG_SIGNING_KEY ||= 'deneme-imza-anahtari-0123456789-abcdef';

describe('İşlem kayıtlarının bütünlük kontrolü', () => {
    let satirlar: any[], kontroller: any[], bildirim: any, servis: LogCheckService;
    const ekle = (n: number) => {
        for (let i = 0; i < n; i++) {
            const son = satirlar[satirlar.length - 1], k: any = { sequence: (son?.sequence ?? 0) + 1, date: new Date(2026, 0, 1), user: 'Ayşe', action: 'GÜNCELLEME', previousHash: son?.hash ?? ZINCIR_BASI, requestId: i % 2 ? 'r1' : null, device: null };
            satirlar.push({ ...k, hash: kayitOzeti(k.previousHash, k) });
        }
    };
    beforeEach(() => {
        satirlar = []; kontroller = []; bildirim = { notifyByPermission: jest.fn() };
        servis = new LogCheckService({
            auditLog: {
                findMany: ({ where, take }: any) => Promise.resolve(satirlar.filter(s => s.sequence > where.sequence.gt).slice(0, take)),
                findFirst: ({ where }: any) => Promise.resolve(satirlar.find(s => s.sequence === where.sequence && s.hash === where.hash) ?? null),
            },
            logCheck: { findMany: () => Promise.resolve(kontroller.slice(-1)), create: ({ data }: any) => { kontroller.push({ ...data, date: new Date() }); return Promise.resolve(kontroller[kontroller.length - 1]); } },
        } as any, bildirim);
        ekle(5);
    });

    it('sağlam kayıtlarda bildirim göndermez', async () => {
        await servis.geceKontrolu(); ekle(3); await servis.geceKontrolu();
        expect(kontroller.map(k => [k.totalChecked, k.brokenCount, k.missingTail])).toEqual([[5, 0, false], [8, 0, false]]);
        expect(bildirim.notifyByPermission).not.toHaveBeenCalled();
    });
    it('içeriği, isteği ya da cihazı değiştirilen kaydı ve aradan silineni bulur', async () => {
        satirlar[1] = { ...satirlar[1], requestId: 'baska' };
        expect(await servis.kontrolEt()).toMatchObject({ valid: false, brokenAt: { sequence: 2 } });
        satirlar = []; ekle(5); satirlar.splice(2, 1);
        expect(await servis.kontrolEt()).toMatchObject({ valid: false, brokenAt: { sequence: 4 } });
    });
    it('sondan silinen kayıtları bulur ve yöneticiye bildirir; durum sonraki kontrolde de sürer', async () => {
        await servis.kontrolEt();
        satirlar = satirlar.slice(0, 3); ekle(4);
        await servis.geceKontrolu();
        expect(bildirim.notifyByPermission).toHaveBeenCalledWith('ADMIN:LOG_VIEW', expect.objectContaining({ description: expect.stringContaining('Son kayıtlardan') }));
        expect((await servis.kontrolEt()).valid).toBe(false);
    });
    it('kontrol sonucunun kendisi değiştirilirse de fark edilir', async () => {
        await servis.kontrolEt();
        kontroller[0].lastSequence = 3; kontroller[0].lastHash = satirlar[2].hash;
        expect((await servis.kontrolEt()).valid).toBe(false);
    });
});
