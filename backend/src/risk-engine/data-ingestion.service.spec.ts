import { Test, TestingModule } from '@nestjs/testing';
import * as xlsx from 'xlsx';
import { DataIngestionService } from './data-ingestion.service';
import { PrismaService } from '../common/prisma.service';

describe('DataIngestionService - Akıllı Sütun Eşleştirme', () => {
    let service: DataIngestionService;

    const mockPrisma = {
        musteri: {
            findFirst: jest.fn(),
            create: jest.fn(),
        },
        sozlesme: {
            create: jest.fn(),
        },
        odemeHareketi: {
            create: jest.fn(),
        },
        likiditePozisyonu: {
            upsert: jest.fn(),
        },
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                DataIngestionService,
                { provide: PrismaService, useValue: mockPrisma },
            ],
        }).compile();

        service = module.get<DataIngestionService>(DataIngestionService);
        jest.clearAllMocks();
    });

    describe('detectColumnMapping', () => {
        it('should correctly map fields using loose name-matching', () => {
            const rawData = [
                {
                    'Müşteri Adı Soyadı': 'Ahmet Yılmaz',
                    'Sözleşme No': 'SZ-1001',
                    'Sözleşme Tutarı': 250000,
                    'Vade': 120,
                    'Gecikme Günü': 15,
                },
            ];

            const mapping = (service as any).detectColumnMapping(rawData);

            expect(mapping['Müşteri Adı Soyadı']).toBe('ad_soyad');
            expect(mapping['Sözleşme No']).toBe('sozlesme_no');
            expect(mapping['Sözleşme Tutarı']).toBe('sozlesme_tutari');
            expect(mapping['Vade']).toBe('vade');
            expect(mapping['Gecikme Günü']).toBe('gecikme_gunu');
        });

        it('should fallback to heuristics when headers are arbitrary', () => {
            const rawData = [
                {
                    'Sutun_1': 'Ali Veli',
                    'Sutun_2': 'SZ-9002',
                    'Sutun_3': 150000,
                    'Sutun_4': 60,
                    'Sutun_5': 90,
                },
                {
                    'Sutun_1': 'Fatma Kaya',
                    'Sutun_2': 'SZ-9003',
                    'Sutun_3': 300000,
                    'Sutun_4': 120,
                    'Sutun_5': 0,
                },
            ];

            const mapping = (service as any).detectColumnMapping(rawData);

            expect(mapping['Sutun_1']).toBe('ad_soyad');
            expect(mapping['Sutun_2']).toBe('sozlesme_no');
            expect(mapping['Sutun_3']).toBe('sozlesme_tutari');
            expect(mapping['Sutun_4']).toBe('vade');
            expect(mapping['Sutun_5']).toBe('gecikme_gunu');
        });
    });

    describe('mapColumns', () => {
        it('should map raw row values using detected mapping dictionary', () => {
            const mapping = {
                'Kişi': 'ad_soyad',
                'Ref': 'sozlesme_no',
                'Meblağ': 'sozlesme_tutari',
                'Taksit Sayısı': 'vade',
            };

            const rawRow = {
                'Kişi': 'Zeynep Şen',
                'Ref': 'SZ-777',
                'Meblağ': '500000',
                'Taksit Sayısı': '120',
            };

            const result = (service as any).mapColumns(rawRow, mapping);

            expect(result.ad_soyad).toBe('Zeynep Şen');
            expect(result.sozlesme_no).toBe('SZ-777');
            expect(result.sozlesme_tutari).toBe(500000);
            expect(result.vade).toBe(120);
        });
    });

    describe('validateExcelData (Haftalık LYO / Likidite Pozisyonu)', () => {
        it('should detect and validate a TFŞ Weekly LYO Excel workbook and upsert rows', async () => {
            const ws = xlsx.utils.json_to_sheet([
                {
                    tarih: '2026-12-16',
                    nakit: 30000000,
                    likit_varlik: 15000000,
                    teslimat_yukumlulugu_30gun: 15000000,
                    kisa_vadeli_yukumluluk: 5000000,
                },
                {
                    tarih: '2026-12-17',
                    nakit: 32000000,
                    likit_varlik: 18000000,
                    teslimat_yukumlulugu_30gun: 16000000,
                    kisa_vadeli_yukumluluk: 4000000,
                },
            ]);
            const wb = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(wb, ws, 'Likidite_Pozisyonu');
            const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

            const { report, mappedData } = await service.validateExcelData(buffer);

            expect(report.is_valid).toBe(true);
            expect(report.dataset_type).toBe('LIKIDITE');
            expect(report.kabul_edilen).toBe(2);
            expect(mappedData.datasetType).toBe('LIKIDITE');
            expect(mappedData.rows).toHaveLength(2);

            mockPrisma.likiditePozisyonu.upsert.mockResolvedValue({});
            const count = await service.processAndLoadData(mappedData);
            expect(count).toBe(2);
            expect(mockPrisma.likiditePozisyonu.upsert).toHaveBeenCalledTimes(2);
        });

        it('should validate the Turkish TFŞ Weekly LYO template columns cleanly', async () => {
            const ws = xlsx.utils.json_to_sheet([
                {
                    'Tarih': '2026-12-18',
                    'Nakit (TL)': 42000000,
                    'Likit Varlık (TL)': 38000000,
                    '30 Günlük Teslimat Yükümlülüğü (TL)': 24000000,
                    'Kısa Vadeli Yükümlülük (TL)': 9000000,
                },
            ]);
            const wb = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(wb, ws, 'Likidite Pozisyonu');
            const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

            const { report, mappedData } = await service.validateExcelData(buffer);

            expect(report.is_valid).toBe(true);
            expect(report.reddedilen).toBe(0);
            expect(report.dataset_type).toBe('LIKIDITE');
            expect(mappedData.rows[0].nakit).toBe(42000000);
            expect(mappedData.rows[0].kisa_vadeli_yukumluluk).toBe(9000000);
        });

        it('should validate the Turkish TFŞ Contract Portfolio template columns cleanly', async () => {
            const ws = xlsx.utils.json_to_sheet([
                {
                    'Sözleşme No': 'SZ-2026-0001',
                    'Ad Soyad / Ünvan': 'Ahmet Demir',
                    'TC Kimlik / VKN': '10000000001',
                    'Segment': 'Tüzel',
                    'Bölge': 'Marmara',
                    'Şube': 'Kadıköy Şube',
                    'Sözleşme Tutarı (TL)': 2500000,
                    'Vade (Ay)': 120,
                    'Gecikme Günü': 0,
                    'Başlangıç Tarihi': '2026-01-15',
                    'Teslimat Ayı': 55,
                    'İptal / Cayma Durumu': 'Hayır',
                },
            ]);
            const wb = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(wb, ws, 'Sözleşme Portföyü');
            const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

            const { report, mappedData } = await service.validateExcelData(buffer);

            expect(report.is_valid).toBe(true);
            expect(report.reddedilen).toBe(0);
            expect(report.dataset_type).toBe('SOZLESME');
            expect(mappedData[0].sozlesme_no).toBe('SZ-2026-0001');
            expect(mappedData[0].segment).toBe('TÜZEL');
            expect(mappedData[0].teslimat_ayi).toBe(55);
        });

        it('should validate the Turkish TFŞ Balance Sheet template columns cleanly', async () => {
            const ws = xlsx.utils.json_to_sheet([
                {
                    'Dönem Tarihi': '2026-12-18',
                    'Ödenmiş Sermaye (TL)': 250000000,
                    'Yedek Akçeler (TL)': 35000000,
                    'Geçmiş Yıl Kâr / Zararı (TL)': 18000000,
                    'Dönem Net Kâr / Zararı (TL)': 12000000,
                    'Sermaye Benzeri Krediler (TL)': 0,
                    'İndirim Kalemleri (TL)': 5000000,
                    'Tasarruf Fon Havuzu (TL)': 1850000000,
                    'Dış Mali Yükümlülük (TL)': 45000000,
                },
            ]);
            const wb = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(wb, ws, 'TFŞ Bilanço ve Özkaynak');
            const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

            const { report, mappedData } = await service.validateExcelData(buffer);

            expect(report.is_valid).toBe(true);
            expect(report.reddedilen).toBe(0);
            expect(report.dataset_type).toBe('BILANCO');
            expect(mappedData.rows[0].odenmisSermaye).toBe(250000000);
            expect(mappedData.rows[0].bankaVeDisMaliYukumluluk).toBe(45000000);
        });
    });
});
