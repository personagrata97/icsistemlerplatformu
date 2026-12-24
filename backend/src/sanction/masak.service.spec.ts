import { Test, TestingModule } from '@nestjs/testing';
import { MasakService } from './masak.service';
import { NotificationService } from '../common/notification/notification.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';

describe('MasakService Suspicious Transactions', () => {
    let service: MasakService;

    const mockPrisma: any = {
        odemeHareketi: {
            findMany: jest.fn(),
        },
    };

    const bildirimler = { notifyByPermission: jest.fn() };

    beforeEach(async () => {
        delete mockPrisma.sozlesme;
        delete mockPrisma.musteri;
        delete mockPrisma.suspiciousTransaction;
        delete mockPrisma.sanctionParameter;

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                MasakService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: NotificationService, useValue: bildirimler },
                { provide: AuditLogService, useValue: { createLog: jest.fn() } },
            ],
        }).compile();

        service = module.get<MasakService>(MasakService);
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('should detect suspicious transactions exceeding 500k TL threshold', async () => {
        mockPrisma.odemeHareketi.findMany.mockResolvedValue([
            {
                hareket_id: 'mov-1',
                tarih: new Date(),
                tutar: 600000,
                tip: 'PESINAT',
                sozlesme: {
                    musteri: { ad_soyad: 'Şüpheli Müşteri' }
                }
            }
        ]);

        const result = await service.scanForSuspiciousTransactions();

        expect(result.tespit_edilen_supheli_islem_sayisi).toBe(1);
        expect(result.islemler[0].musteri).toBe('Şüpheli Müşteri');
        expect(result.islemler[0].risk_skoru).toBe('YUKSEK');
    });

    it('should detect Smurfing (3x 200k TL within 7 days), 3rd-party/unverified IBAN, rapid devir, and FATF high-risk nationality', async () => {
        const now = new Date();
        const d1 = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000);
        const d2 = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
        const d3 = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

        mockPrisma.odemeHareketi.findMany.mockResolvedValue([
            {
                hareket_id: 'sm-1',
                tarih: d1,
                tutar: 200000,
                tip: 'TAKSIT',
                sozlesme: { musteri_id: 'c-smurf', musteri: { musteri_id: 'c-smurf', ad_soyad: 'Parçalı Ödeyen', musteriTuru: 'GERCEK' } },
            },
            {
                hareket_id: 'sm-2',
                tarih: d2,
                tutar: 200000,
                tip: 'TAKSIT',
                sozlesme: { musteri_id: 'c-smurf', musteri: { musteri_id: 'c-smurf', ad_soyad: 'Parçalı Ödeyen', musteriTuru: 'GERCEK' } },
            },
            {
                hareket_id: 'sm-3',
                tarih: d3,
                tutar: 200000,
                tip: 'TAKSIT',
                alacakliTuru: 'UCUNCU_TARAF',
                alacakliIban: 'TR330006100519786457841326',
                ibanSahipligiDogrulandi: false,
                alacakliAdSoyad: 'Üçüncü Şahıs',
                sozlesme: { musteri_id: 'c-smurf', musteri: { musteri_id: 'c-smurf', ad_soyad: 'Parçalı Ödeyen', musteriTuru: 'GERCEK' } },
            },
        ]);

        mockPrisma.sozlesme = {
            findMany: jest.fn().mockResolvedValue([
                {
                    sozlesme_id: 'SZ-DEV-1',
                    musteri_id: 'c-devir',
                    toplam_tutar: 900000,
                    baslangic_tarihi: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
                    devirVarMi: true,
                    devirTarihi: now,
                    devralanAdSoyad: 'Yakın Akraba',
                    musteri: { ad_soyad: 'Hızlı Devreden' },
                },
            ]),
        };

        mockPrisma.musteri = {
            findMany: jest.fn().mockResolvedValue([
                {
                    musteri_id: 'c-fatf',
                    ad_soyad: 'Yabancı Uyruklu',
                    uyruk: 'IR',
                    sozlesmeler: [{ toplam_tutar: 400000 }],
                },
            ]),
        };

        const result = await service.scanForSuspiciousTransactions();
        const codes = result.islemler.map((i: any) => i.senaryo_kodu);

        expect(codes).toContain('SMURFING_PARCALAMA');
        expect(codes).toContain('UCUNCU_SAHIS_IBAN');
        expect(codes).toContain('ERKEN_CAYMA_DEVIR');
        expect(codes).toContain('YUKSEK_RISK_UYRUK_PEP');
    });

    describe('Vaka kaydı', () => {
        const hareket = (id: string) => ({
            hareket_id: id, tarih: new Date(), tutar: 600000, tip: 'PESINAT',
            sozlesme: { musteri_id: 'm1', musteri: { musteri_id: 'm1', ad_soyad: 'Gizli Kişi' } },
        });
        const kur = (vakalar: any[]) => {
            mockPrisma.suspiciousTransaction = { findMany: jest.fn().mockResolvedValue(vakalar), create: jest.fn(), findUnique: jest.fn(), update: jest.fn() };
        };

        it('karara bağlanmış işlem yeniden vaka açmaz, aynı müşterinin yeni işlemi açar', async () => {
            kur([{ customerId: 'm1', customerName: 'Gizli Kişi', transactionType: 'YUKSEK_TUTAR', status: 'Kapatildi_Suphesiz', sourceKey: 'h1' }]);
            mockPrisma.odemeHareketi.findMany.mockResolvedValue([hareket('h1'), hareket('h2')]);
            await service.scanForSuspiciousTransactions({ persist: true });
            expect(mockPrisma.suspiciousTransaction.create).toHaveBeenCalledTimes(1);
            expect(mockPrisma.suspiciousTransaction.create.mock.calls[0][0].data.sourceKey).toBe('h2');
        });

        it('müşterinin aynı türde açık vakası varken ikincisi açılmaz', async () => {
            kur([{ customerId: 'm1', customerName: 'Gizli Kişi', transactionType: 'YUKSEK_TUTAR', status: 'İncelemede', sourceKey: 'h1' }]);
            mockPrisma.odemeHareketi.findMany.mockResolvedValue([hareket('h2')]);
            await service.scanForSuspiciousTransactions({ persist: true });
            expect(mockPrisma.suspiciousTransaction.create).not.toHaveBeenCalled();
        });

        it('müşteri adı sunucu günlüğüne yazılmaz ve hareketler sayıyla sınırlanmaz', async () => {
            kur([]);
            mockPrisma.odemeHareketi.findMany.mockResolvedValue([hareket('h1')]);
            const yazilan: string[] = [];
            for (const y of ['log', 'warn', 'error'] as const) jest.spyOn((service as any).logger, y).mockImplementation((m: any) => { yazilan.push(String(m)); });
            await service.scanForSuspiciousTransactions({ persist: true });
            expect(yazilan.join(' ')).not.toContain('Gizli Kişi');
            expect(mockPrisma.odemeHareketi.findMany.mock.calls[0][0].take).toBeUndefined();
            expect(bildirimler.notifyByPermission).toHaveBeenCalledTimes(1);
            expect(JSON.stringify(bildirimler.notifyByPermission.mock.calls)).not.toMatch(/Gizli Kişi|üpheli|600/);
        });

        it('geç gelen dosyada tarama önceki son ödemeden başlar', async () => {
            kur([]);
            mockPrisma.odemeHareketi.findMany.mockResolvedValue([]);
            await service.scanForSuspiciousTransactions({ persist: true, oncekiHareket: new Date('2026-01-10') });
            expect(mockPrisma.odemeHareketi.findMany.mock.calls[0][0].where.tarih.gte).toEqual(new Date('2026-01-03'));
        });

        it('karara bağlanmış vaka değiştirilemez', async () => {
            kur([]);
            mockPrisma.suspiciousTransaction.findUnique.mockResolvedValue({ id: 'v1', status: 'MASAK_Bildirildi', description: '' });
            await expect(service.updateCaseStatus('v1', 'Kapatildi_Suphesiz', 'gerekçe')).rejects.toThrow('karara bağlanmış');
        });
    });
});
