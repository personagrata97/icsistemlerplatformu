import { GostergeService } from './gosterge.service';
import { GOSTERGELER } from './gostergeler';

describe('GostergeService', () => {
    let prisma: any;
    let uyarilar: any;
    let kayitlar: any;
    let servis: GostergeService;
    const limitler = [{ id: 'y', kpi_kodu: 'NPL', esik_deger: 3, karsilastirma: 'GT', seviye: 'YELLOW' }, { id: 'k', kpi_kodu: 'NPL', esik_deger: 5, karsilastirma: 'GT', seviye: 'RED' }];

    beforeEach(() => {
        const sozlesme = {
            sozlesme_id: 's1', musteri_id: 'm1', gecikme_gun: 120, toplam_tutar: 100, taksit_tutari: 1, vade: 60, baslangic_tarihi: new Date(), finansman_vadesi: null, finansman_konusu: null, plan_turu: null, grup_no: null,
            grup_tasarruf_ay_sayisi: null, teslim_tarihi_planlanan: null, teslim_tarihi_gerceklesen: null, teslimatlar: [], musteri: { musteriTuru: 'GERCEK', risk_grubu_kodu: null, bolge: 'Ege' },
        };
        prisma = {
            $transaction: jest.fn(async (l: any[]) => Promise.all(l)),
            sozlesme: { findMany: jest.fn().mockResolvedValue([sozlesme]), aggregate: jest.fn().mockResolvedValue({ _sum: { toplam_tutar: null } }), count: jest.fn().mockResolvedValue(0) },
            likiditePozisyonu: { findFirst: jest.fn().mockResolvedValue(null) }, riskBilanco: { findFirst: jest.fn().mockResolvedValue(null) },
            senaryo: { findMany: jest.fn().mockResolvedValue([{ senaryo_kodu: 'BAZ', ad: 'Baz Senaryo' }, { senaryo_kodu: 'X', ad: 'Olumsuz', iptalArtisi: 0, gecikmeArtisi: -1, teslimatArtisi: 0, likiditeDususu: 0 }]), count: jest.fn().mockResolvedValue(1), delete: jest.fn(), create: jest.fn() },
            riskLimit: { findMany: jest.fn().mockResolvedValue(limitler), createMany: jest.fn(), update: jest.fn() }, riskKpi: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn(), update: jest.fn() },
            gunlukRiskOzet: { deleteMany: jest.fn(), createMany: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
        };
        uyarilar = { degerlendir: jest.fn() };
        kayitlar = { createLog: jest.fn() };
        servis = new GostergeService(prisma, uyarilar, kayitlar);
    });

    it('seviyeyi limit tablosundan verir; verisi olmayan göstergeyi boş yazar ve uyarı doğurmaz', async () => {
        await servis.hesapla();
        const satirlar = prisma.gunlukRiskOzet.createMany.mock.calls[0][0].data;
        expect(satirlar).toHaveLength(GOSTERGELER.length * 2);
        const bul = (senaryo: string, kod: string) => satirlar.find((s: any) => s.senaryo_kodu === senaryo && s.kpi_kodu === kod);
        expect(bul('BAZ', 'NPL')).toMatchObject({ deger: 100, risk_seviyesi: 'RED' });
        expect(bul('BAZ', 'OZKAYNAK_YETERLILIK')).toMatchObject({ deger: null, risk_seviyesi: null, veri_notu: 'Bilanço verisi girilmemiş.' });
        expect(uyarilar.degerlendir).toHaveBeenCalledWith('NPL', 100);
        expect(uyarilar.degerlendir.mock.calls.map((c: any[]) => c[0])).not.toContain('OZKAYNAK_YETERLILIK');
        expect(uyarilar.degerlendir.mock.calls.filter((c: any[]) => c[0] === 'NPL')).toHaveLength(1);
    });

    it('aynı anda gelen hesaplamalar sıraya girer', async () => {
        let suren = 0, enCok = 0;
        prisma.$transaction.mockImplementation(async () => { enCok = Math.max(enCok, ++suren); await new Promise(r => setTimeout(r, 5)); suren--; });
        await Promise.all([servis.hesapla(), servis.hesapla(), servis.hesapla()]);
        expect([enCok, prisma.$transaction.mock.calls.length]).toEqual([1, 3]);
    });

    it('kullanıcının limitine dokunmaz; yalnızca limitsiz göstergeye başlangıç limiti yazar', async () => {
        prisma.riskKpi.findMany.mockResolvedValue(GOSTERGELER.map(g => ({ kpi_kodu: g.kod, aciklama: g.ad, birim: g.birim, limitler: g.kod === 'LCR' ? [] : [{ id: 'x' }] })));
        await servis.onModuleInit();
        expect(prisma.riskLimit.createMany).toHaveBeenCalledTimes(1);
        expect(prisma.riskLimit.createMany.mock.calls[0][0].data.every((l: any) => l.kpi_kodu === 'LCR')).toBe(true);
        expect([prisma.riskKpi.create, prisma.riskKpi.update].flatMap(f => f.mock.calls)).toEqual([]);
    });

    it('limit değişikliği tutarlı olmalı; gerekçesiyle kayda geçer ve göstergeler yeniden hesaplanır', async () => {
        const gerekce = 'Yönetim kurulu kararı';
        await expect(servis.limitleriGuncelle('NPL', { limitler: [{ id: 'k', esik_deger: 2 }], gerekce })).rejects.toThrow('üstünde olmalı');
        await expect(servis.limitleriGuncelle('NPL', { limitler: [{ id: 'baska', esik_deger: 2 }], gerekce })).rejects.toThrow('ait değil');
        await expect(servis.limitleriGuncelle('NPL', { limitler: [{ id: 'k', esik_deger: 5 }], gerekce })).rejects.toThrow('değişiklik yok');
        expect(await servis.limitleriGuncelle('NPL', { limitler: [{ id: 'k', esik_deger: 6 }], gerekce })).toEqual({ hesaplandi: true });
        expect(kayitlar.createLog.mock.calls[0][0].details).toBe('Takipteki Alacak Oranı: Kritik limit %5 iken %6 yapıldı. Gerekçe: Yönetim kurulu kararı');
        expect(prisma.gunlukRiskOzet.createMany).toHaveBeenCalledTimes(1);
    });

    it('baz senaryo değiştirilemez ve silinemez', async () => {
        const dto = { ad: 'Yeni', iptalArtisi: 1, gecikmeArtisi: 0, teslimatArtisi: 0, likiditeDususu: 0 };
        await expect(servis.senaryoKaydet(dto, 'BAZ')).rejects.toThrow('değiştirilemez');
        await expect(servis.senaryoSil('BAZ')).rejects.toThrow('silinemez');
        await expect(servis.senaryoKaydet({ ...dto, iptalArtisi: 0 })).rejects.toThrow('En az bir varsayım');
    });
});
