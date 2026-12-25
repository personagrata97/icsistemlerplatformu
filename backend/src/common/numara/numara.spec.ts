import { NUMARA_TURLERI, numaraYaz, siraOku } from './numara';
import { NumaraService } from './numara.service';

const kurgu = (denetimler: string[] = [], ayarlar: any[] = []) => {
    const sayaclar = new Map<string, number>(), ad = (w: any) => `${w.anahtar_yil.anahtar}|${w.anahtar_yil.yil}`;
    const prisma: any = {
        audit: { findMany: async () => denetimler.map(auditCode => ({ auditCode })) },
        finding: { findMany: async () => [] },
        numaraDuzeni: { findUnique: async ({ where }: any) => ayarlar.find(a => a.anahtar === where.anahtar) ?? null, findMany: async () => ayarlar, upsert: jest.fn() },
        numaraSayaci: {
            findUnique: async ({ where }: any) => (sayaclar.has(ad(where)) ? {} : null),
            upsert: async ({ where, create }: any) => { if (!sayaclar.has(ad(where))) sayaclar.set(ad(where), create.son); },
            update: async ({ where }: any) => { sayaclar.set(ad(where), sayaclar.get(ad(where))! + 1); return { son: sayaclar.get(ad(where)) }; },
        },
    };
    return { prisma, servis: new NumaraService(prisma, { createLog: jest.fn() } as any) };
};
const MUDUR = { permissions: [{ module: 'AUDIT', action: 'GOVERNANCE_PUBLISH' }] };

describe('Kayıt numaraları', () => {
    it('üç biçimi de yazar ve geri okur', () => {
        for (const [bicim, no] of [['{ÖNEK}-{YIL}-{SIRA}', 'ŞUB-2026-07'], ['{ÖNEK}.{SIRA}.{YIL}', 'ŞUB.07.2026'], ['{YIL}-{ÖNEK}-{SIRA}', '2026-ŞUB-07']] as const) {
            expect(numaraYaz({ onek: 'ŞUB', bicim, hane: 2 }, 2026, 7)).toBe(no);
            expect(siraOku(no, 'ŞUB', 2026)).toBe(7);
        }
        expect(siraOku('ŞUB-2025-07', 'ŞUB', 2026)).toBe(0);
        expect(siraOku('ŞUB-DENEME-001', 'ŞUB', 2026)).toBe(0);
    });

    it('eldeki en büyük numaradan sürer, yıl değişince baştan başlar', async () => {
        const { servis } = kurgu(['ŞUB-2026-03', 'ŞUB-2026-09', 'ŞUB.11.2026']);
        expect(await servis.sonraki('DENETIM:Şube Denetimi', { yil: 2026 })).toBe('ŞUB-2026-12');
        expect(await servis.sonraki('DENETIM:Şube Denetimi', { yil: 2026 })).toBe('ŞUB-2026-13');
        expect(await servis.sonraki('DENETIM:Şube Denetimi', { yil: 2027 })).toBe('ŞUB-2027-01');
    });

    it('aynı anda istenen numaralar çakışmaz, elle yazılmış numara atlanır', async () => {
        const elle: string[] = [], { servis } = kurgu(elle);
        const nolar = await Promise.all(Array.from({ length: 20 }, () => servis.sonraki('DENETIM:Soruşturma', { yil: 2026 })));
        expect(new Set(nolar).size).toBe(20);
        elle.push('SOR-2026-21');
        expect(await servis.sonraki('DENETIM:Soruşturma', { yil: 2026 })).toBe('SOR-2026-22');
    });

    it('bulgu numarası birimin koduyla başlar ve her birimde ayrı sayılır', async () => {
        const { servis } = kurgu();
        expect(await servis.sonraki('BULGU', { onek: 'KAD', yil: 2026 })).toBe('KAD-2026-001');
        expect(await servis.sonraki('BULGU', { onek: 'OPR', yil: 2026 })).toBe('OPR-2026-001');
        expect(await servis.sonraki('BULGU', { yil: 2026 })).toBe('BUL-2026-001');
    });

    it('her modülün düzenini kendi yöneticisi değiştirir; aynı kısaltma iki kez verilmez', async () => {
        const { servis, prisma } = kurgu();
        const dto = { onek: 'şbe', bicim: '{ÖNEK}-{YIL}-{SIRA}' as const, hane: 3 };
        await servis.guncelle('DENETIM:Şube Denetimi', dto, MUDUR);
        expect(prisma.numaraDuzeni.upsert.mock.calls[0][0].update).toEqual({ ...dto, onek: 'ŞBE' });
        await expect(servis.guncelle('KONTROL', dto, MUDUR)).rejects.toThrow('ilgili modülün yöneticisi');
        await expect(servis.guncelle('DENETIM:Şube Denetimi', { ...dto, onek: 'EKS' }, MUDUR)).rejects.toThrow('Kontrol Eksikliği');
        await expect(servis.guncelle('DENETIM:Şube Denetimi', { ...dto, onek: 'Ş B' }, MUDUR)).rejects.toThrow('Kısaltma');
    });

    it('kişi başka modülün satırını görmez', async () => {
        const moduller = [...new Set((await kurgu().servis.liste(MUDUR)).map(s => s.modul))];
        expect(moduller).not.toContain('control');
        expect(moduller).toContain('audit');
    });

    it('varsayılan kısaltmalar birbirinden farklıdır', () => {
        const onekler = NUMARA_TURLERI.map(t => t.onek);
        expect(new Set(onekler).size).toBe(onekler.length);
    });
});
