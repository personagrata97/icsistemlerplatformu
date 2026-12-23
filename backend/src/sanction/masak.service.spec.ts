import { Test, TestingModule } from '@nestjs/testing';
import { MasakService, addBusinessDays } from './masak.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';

describe('MasakService Suspicious Transactions', () => {
    let service: MasakService;

    const mockPrisma: any = {
        odemeHareketi: {
            findMany: jest.fn(),
        },
    };

    beforeEach(async () => {
        delete mockPrisma.sozlesme;
        delete mockPrisma.musteri;
        delete mockPrisma.suspiciousTransaction;
        delete mockPrisma.sanctionParameter;

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                MasakService,
                { provide: PrismaService, useValue: mockPrisma },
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

    it('should calculate 10 business-day SLA skipping weekends', () => {
        const monday = new Date('2026-12-07T09:00:00Z');
        const deadline = addBusinessDays(monday, 10);
        // 10 iş günü = 2 tam hafta -> 21 Aralık 2026 Pazartesi
        expect(deadline.toISOString().split('T')[0]).toBe('2026-12-21');
    });
});
