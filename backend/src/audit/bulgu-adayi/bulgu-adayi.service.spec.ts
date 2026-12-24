import { BadRequestException } from '@nestjs/common';
import { BulguAdayiService } from './bulgu-adayi.service';

describe('Bulgu adayları', () => {
    const uyari = { uyari_id: 'u1', mesaj: 'Takipteki Sözleşme Oranı %6 oldu; üst sınır %5.', tarih: new Date('2026-12-01'), birimId: 'Risk İzleme', gerceklesen_deger: 6, esik_deger: 5, kpi: { aciklama: 'Takipteki Sözleşme Oranı', birim: 'YUZDE' } };
    const eksiklik = { id: 'e1', code: 'KE-1', title: 'Teslimat onayı eksik', description: 'İki dosyada onay yok.', severity: 'Yüksek', responsibleUnit: 'Operasyon', created_at: new Date('2026-12-05'), control: null };
    const kullanici = { id: 'k1' };
    let kararlar: any[];
    let prisma: any;
    let bulgular: any;
    let servis: BulguAdayiService;

    beforeEach(() => {
        kararlar = [];
        prisma = {
            uyari: { findMany: jest.fn().mockResolvedValue([uyari]) },
            controlDeficiency: { findMany: jest.fn().mockResolvedValue([eksiklik]) },
            bulguAdayiKarari: {
                findMany: jest.fn().mockImplementation(async () => kararlar),
                findUnique: jest.fn().mockImplementation(async () => kararlar[0] ?? null),
                create: jest.fn().mockResolvedValue({}), update: jest.fn(), delete: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            },
        };
        bulgular = { createFinding: jest.fn().mockResolvedValue({ id: 'b1', code: 'DNT-1' }) };
        servis = new BulguAdayiService(prisma, bulgular);
    });

    const karar = (ek: object) => ({ id: 'x', kaynakTuru: 'KONTROL_EKSIKLIGI', kaynakId: 'e1', karar: 'BULGU', gerekce: null, bulguId: 'b1', kararVerenId: 'k2', tarih: new Date(), kararVeren: { displayName: 'A' }, bulgu: { id: 'b1', code: 'DNT-1', isDeleted: false }, ...ek });

    it('iki kaynağı tek listede, en yeniden eskiye verir; süzgeç sayıları değiştirmez', async () => {
        const hepsi = await servis.listele({} as any);
        expect(hepsi.items.map(a => a.kaynakId)).toEqual(['e1', 'u1']);
        const suzulu = await servis.listele({ ara: 'TAKİPTEKİ' } as any);
        expect(suzulu.items.map(a => a.kaynakId)).toEqual(['u1']);
        expect(suzulu.ozet.bekleyen).toBe(2);
    });

    it('bulgu, müfettişin seçtiği denetim ve risk seviyesiyle açılır; kaynak kayda yazılmaz', async () => {
        await servis.bulguAc({ kaynakTuru: 'KONTROL_EKSIKLIGI', kaynakId: 'e1', denetimId: 'd1', risk: 'Orta' } as any, kullanici);
        expect(bulgular.createFinding).toHaveBeenCalledWith(expect.objectContaining({ auditId: 'd1', risk: 'Orta', title: 'Teslimat onayı eksik' }), kullanici);
        expect(prisma.controlDeficiency.update).toBeUndefined();
    });

    it('bulgu açılamazsa karar geri alınır', async () => {
        bulgular.createFinding.mockRejectedValue(new BadRequestException('Denetim kapalı.'));
        await expect(servis.bulguAc({ kaynakTuru: 'KONTROL_EKSIKLIGI', kaynakId: 'e1', denetimId: 'd1', risk: 'Orta' } as any, kullanici)).rejects.toThrow('Denetim kapalı.');
        expect(prisma.bulguAdayiKarari.delete).toHaveBeenCalled();
    });

    it('bulgu açılmış kayıt ikinci kez değerlendirilemez; bulgu silinirse aday yeniden bekler', async () => {
        kararlar = [karar({})];
        await expect(servis.gerekGorulmedi({ kaynakTuru: 'KONTROL_EKSIKLIGI', kaynakId: 'e1', gerekce: 'x' } as any, kullanici)).rejects.toThrow('DNT-1');
        kararlar = [karar({ bulgu: { id: 'b1', code: 'DNT-1', isDeleted: true } })];
        expect((await servis.listele({} as any)).ozet.bekleyen).toBe(2);
    });

    it('aynı anda karar verenlerden ikincisi uyarılır', async () => {
        prisma.bulguAdayiKarari.create.mockRejectedValue({ code: 'P2002' });
        await expect(servis.gerekGorulmedi({ kaynakTuru: 'KONTROL_EKSIKLIGI', kaynakId: 'e1', gerekce: 'x' } as any, kullanici)).rejects.toThrow('başka biri');
    });
});
