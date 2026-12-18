import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import * as xlsx from 'xlsx';
import { saveBalanceSheetSnapshot } from './balance-sheet.util';

export interface DataQualityReport {
    dataset_type?: 'SOZLESME' | 'LIKIDITE' | 'BILANCO';
    toplam_satir: number;
    kabul_edilen: number;
    reddedilen: number;
    hatalar: string[];
    uyarilar: string[];
    eksik_bagimliliklar: string[];
    is_valid: boolean;
}

@Injectable()
export class DataIngestionService {
    private readonly logger = new Logger(DataIngestionService.name);

    constructor(private prisma: PrismaService) { }

    private normalizeKey(key: string): string {
        return key
            .toLocaleLowerCase('tr-TR')
            .replace(/ı/g, 'i')
            .replace(/ş/g, 's')
            .replace(/ğ/g, 'g')
            .replace(/ü/g, 'u')
            .replace(/ö/g, 'o')
            .replace(/ç/g, 'c')
            .replace(/â/g, 'a')
            .replace(/î/g, 'i')
            .replace(/û/g, 'u')
            .replace(/[\s\.\-\_\/\(\)]/g, '');
    }

    /**
     * Sütun adlarını ve verilerin içeriğini analiz ederek akıllı eşleştirme yapar
     */
    private detectColumnMapping(rawData: any[]): Record<string, string> {
        const mapping: Record<string, string> = {};
        if (rawData.length === 0) return mapping;

        const headers = Object.keys(rawData[0]);
        const assignedFields = new Set<string>();

        // Aşama 1: Sütun İsmine Göre Eşleştirme (Gevşek Eşleşme)
        for (const header of headers) {
            const normalized = this.normalizeKey(header);
            let field: string | null = null;

            if (normalized.includes('tckn') || normalized.includes('kimlik') || normalized === 'tc') {
                field = 'tc_kimlik';
            } else if (normalized.includes('tarih') || normalized.includes('baslangic') || normalized === 'date') {
                field = 'tarih';
            } else if (normalized.includes('tutar') || normalized.includes('bedel') || normalized.includes('hacim') || normalized.includes('volume') || normalized.includes('amount')) {
                field = 'sozlesme_tutari';
            } else if (normalized.includes('gecikme') || normalized.includes('dpd') || normalized.includes('npl') || normalized.includes('delay')) {
                field = 'gecikme_gunu';
            } else if (normalized.includes('bakiye') || normalized.includes('kalan') || normalized.includes('balance')) {
                field = 'kalan_bakiye';
            } else if (normalized.includes('sozlesmeno') || normalized.includes('sozlesmeid') || normalized.includes('hesapno') || normalized === 'sozlesme' || normalized === 'hesap' || normalized.includes('contractno')) {
                field = 'sozlesme_no';
            } else if (normalized.includes('musteri') || normalized.includes('adsoyad') || normalized.includes('adisoyadi') || normalized.includes('unvan') || normalized === 'ad' || normalized === 'adi' || normalized === 'isim') {
                field = 'ad_soyad';
            } else if (normalized.includes('iptal') || normalized.includes('fesih')) {
                field = 'iptal_mi';
            } else if (normalized.includes('erkenteslim') || normalized.includes('teslimatvadesi') || normalized.includes('teslimatayi') || normalized.includes('teslimayi')) {
                field = 'teslimat_ayi';
            } else if (normalized.includes('vade') || normalized.includes('sure') || normalized.includes('ay') || normalized.includes('period') || normalized.includes('month')) {
                field = 'vade';
            } else if (normalized.includes('bolge') || normalized.includes('region')) {
                field = 'bolge';
            } else if (normalized.includes('sube') || normalized.includes('branch')) {
                field = 'sube';
            } else if (normalized.includes('segment')) {
                field = 'segment';
            } else if (normalized.includes('enyuksektaksit') || normalized.includes('maxtaksit') || normalized.includes('maximumtaksit')) {
                field = 'en_yuksek_taksit';
            } else if (normalized.includes('endusuktaksit') || normalized.includes('mintaksit') || normalized.includes('minimumtaksit')) {
                field = 'en_dusuk_taksit';
            }

            if (field && !assignedFields.has(field)) {
                mapping[header] = field;
                assignedFields.add(field);
            }
        }

        // Aşama 2: Değer Analizine Göre Eşleştirme (Heuristic)
        const unassignedHeaders = headers.filter(h => !mapping[h]);
        const requiredFields = ['ad_soyad', 'sozlesme_no', 'sozlesme_tutari', 'vade', 'gecikme_gunu'];
        const missingFields = requiredFields.filter(f => !assignedFields.has(f));

        if (missingFields.length > 0 && rawData.length > 0) {
            const sampleRows = rawData.slice(0, Math.min(20, rawData.length));

            for (const field of missingFields) {
                let bestHeader: string | null = null;

                for (const header of unassignedHeaders) {
                    const values = sampleRows.map(row => row[header]).filter(val => val !== null && val !== undefined && String(val).trim() !== '');
                    if (values.length === 0) continue;

                    if (field === 'ad_soyad') {
                        // Boşluk barındıran ve harf içeren string değerler
                        const spaceStrings = values.filter(val => typeof val === 'string' && val.includes(' ') && /[a-zA-ZıİğĞüÜşŞöÖçÇ]/.test(val));
                        if (spaceStrings.length / values.length > 0.5) {
                            bestHeader = header;
                            break;
                        }
                    } else if (field === 'sozlesme_no') {
                        // Genellikle SZ veya CTR ile başlayan, ya da hem harf hem sayı barındıran ID'ler
                        const isCode = values.filter(val => {
                            const s = String(val).trim();
                            return s.length > 3 && (/\d/.test(s) && /[a-zA-Z]/.test(s) || s.startsWith('SZ') || s.startsWith('CTR') || s.startsWith('SZ-'));
                        });
                        if (isCode.length / values.length > 0.5) {
                            bestHeader = header;
                            break;
                        }
                    } else if (field === 'sozlesme_tutari') {
                        // 1000'den büyük sayısal değerler (Genellikle sözleşme tutarları büyüktür)
                        const largeNums = values.filter(val => {
                            const n = Number(val);
                            return !isNaN(n) && n > 1000;
                        });
                        if (largeNums.length / values.length > 0.8) {
                            bestHeader = header;
                            break;
                        }
                    } else if (field === 'vade') {
                        // 6 ile 360 arasındaki vade ayları
                        const typicalVade = values.filter(val => {
                            const n = Number(val);
                            return !isNaN(n) && Number.isInteger(n) && n >= 6 && n <= 360;
                        });
                        if (typicalVade.length / values.length > 0.8) {
                            bestHeader = header;
                            break;
                        }
                    } else if (field === 'gecikme_gunu') {
                        // 0 ile 1000 arasındaki tam sayılar (Gecikme DPD günleri)
                        const typicalGecikme = values.filter(val => {
                            const n = Number(val);
                            return !isNaN(n) && Number.isInteger(n) && n >= 0 && n < 1000;
                        });
                        if (typicalGecikme.length / values.length > 0.8) {
                            bestHeader = header;
                            break;
                        }
                    }
                }

                if (bestHeader) {
                    mapping[bestHeader] = field;
                    assignedFields.add(field);
                    unassignedHeaders.splice(unassignedHeaders.indexOf(bestHeader), 1);
                }
            }
        }

        return mapping;
    }

    /**
     * Akıllı Sütun Eşleştirme (Smart Column Mapping)
     */
    private mapColumns(rawRow: any, mapping: Record<string, string>): any {
        const mappedRow: any = {};
        const keys = Object.keys(rawRow);

        for (const key of keys) {
            const field = mapping[key];
            if (field) {
                const val = rawRow[key];
                if (field === 'sozlesme_tutari' || field === 'kalan_bakiye' || field === 'gecikme_gunu' || field === 'vade' || field === 'en_yuksek_taksit' || field === 'en_dusuk_taksit' || field === 'teslimat_ayi') {
                    mappedRow[field] = Number(val);
                } else if (field === 'tarih') {
                    if (typeof val === 'number') {
                        // Handle Excel serial date values
                        mappedRow.tarih = new Date((val - 25569) * 86400 * 1000);
                    } else if (val) {
                        mappedRow.tarih = new Date(val);
                    }
                } else if (field === 'iptal_mi') {
                    const strVal = String(val).toLowerCase();
                    mappedRow.iptal_mi = ['evet', 'true', 'iptal', 'fesih', '1'].includes(strVal);
                } else if (field === 'sozlesme_no') {
                    mappedRow.sozlesme_no = String(val);
                } else if (field === 'segment') {
                    const segNorm = this.normalizeKey(String(val ?? ''));
                    if (segNorm.includes('tuzel')) mappedRow.segment = 'TÜZEL';
                    else if (segNorm.includes('bireysel')) mappedRow.segment = 'BİREYSEL';
                    else mappedRow.segment = String(val ?? '').trim() || 'BİREYSEL';
                } else {
                    mappedRow[field] = val;
                }
            }
        }
        return mappedRow;
    }

    private isLiquidityDataset(rawRows: any[]): boolean {
        if (!rawRows || rawRows.length === 0) return false;
        const headers = Object.keys(rawRows[0]).map((h) => this.normalizeKey(h));
        const hasDate = headers.some((h) => h.includes('tarih') || h === 'date');
        const liquidityTokens = headers.filter((h) =>
            h.includes('nakit') ||
            h.includes('kasanakit') ||
            h.includes('likitvarlik') ||
            h.includes('katilimhesap') ||
            h.includes('bankalar') ||
            h.includes('girisler') ||
            h.includes('tahsilat') ||
            h.includes('kisavadeliyukumluluk') ||
            h.includes('yukumluluk') ||
            h.includes('borclar') ||
            h.includes('ayrilma') ||
            h.includes('cikislar') ||
            h.includes('teslimatyukumlulugu') ||
            h.includes('tahsisatodeme')
        );
        const hasContractSignals = headers.some((h) => h.includes('sozlesmeno') || h.includes('adsoyad') || h.includes('gecikme') || h === 'vade' || h.startsWith('vade'));
        return hasDate && liquidityTokens.length >= 2 && !hasContractSignals;
    }

    private isBalanceSheetDataset(rawRows: any[]): boolean {
        if (!rawRows || rawRows.length === 0) return false;
        const headers = Object.keys(rawRows[0]).map((h) => this.normalizeKey(h));
        const balanceTokens = headers.filter((h) =>
            h.includes('odenmissermaye') ||
            h.includes('yedekakce') ||
            h.includes('gecmisyilkar') ||
            h.includes('donemnetkar') ||
            h.includes('sermayebenzeri') ||
            h.includes('tasarruffonhavuzu') ||
            h.includes('dismaliyukumluluk') ||
            h.includes('bankaborc')
        );
        const hasContractSignals = headers.some((h) => h.includes('sozlesmeno') || h.includes('adsoyad') || h.includes('gecikme'));
        return balanceTokens.length >= 2 && !hasContractSignals;
    }

    private validateBalanceSheetExcel(validRawRows: any[]): { report: DataQualityReport; mappedData: { datasetType: 'BILANCO'; rows: any[] } } {
        const headers = validRawRows.length > 0 ? Object.keys(validRawRows[0]) : [];
        const mapping: Record<string, string> = {};
        const assigned = new Set<string>();

        for (const h of headers) {
            const n = this.normalizeKey(h);
            let target: string | null = null;
            if (n.includes('donem') && n.includes('tarih') || n === 'tarih' || n === 'donemtarihi') target = 'donemTarihi';
            else if (n.includes('odenmissermaye')) target = 'odenmisSermaye';
            else if (n.includes('yedekakce') || n.includes('yedek')) target = 'yedekAkceler';
            else if (n.includes('gecmisyil')) target = 'gecmisYilKarZarar';
            else if (n.includes('donemnet') || n.includes('donemkar')) target = 'donemNetKarZarar';
            else if (n.includes('sermayebenzeri')) target = 'sermayeBenzeriKrediler';
            else if (n.includes('indirim')) target = 'indirimKalemleri';
            else if (n.includes('tasarruffonhavuzu') || n.includes('fonhavuzu')) target = 'tasarrufFonHavuzu';
            else if (n.includes('dismaliyukumluluk') || n.includes('bankave') || n.includes('bankaborc')) target = 'bankaVeDisMaliYukumluluk';

            if (target && !assigned.has(target)) {
                mapping[h] = target;
                assigned.add(target);
            }
        }

        const report: DataQualityReport = {
            dataset_type: 'BILANCO',
            toplam_satir: validRawRows.length,
            kabul_edilen: 0,
            reddedilen: 0,
            hatalar: [],
            uyarilar: [],
            eksik_bagimliliklar: [],
            is_valid: true,
        };

        const rows: any[] = [];
        validRawRows.forEach((raw, idx) => {
            const mapped: any = {
                donemTarihi: new Date().toISOString().split('T')[0],
                odenmisSermaye: 0,
                yedekAkceler: 0,
                gecmisYilKarZarar: 0,
                donemNetKarZarar: 0,
                sermayeBenzeriKrediler: 0,
                indirimKalemleri: 0,
                tasarrufFonHavuzu: 0,
                bankaVeDisMaliYukumluluk: 0,
            };

            for (const [k, field] of Object.entries(mapping)) {
                if (field === 'donemTarihi') {
                    const parsed = this.parseFlexibleDate(raw[k]);
                    if (parsed) mapped.donemTarihi = parsed.toISOString().split('T')[0];
                } else {
                    mapped[field] = Number(raw[k] ?? 0);
                }
            }

            if (!Number.isFinite(mapped.odenmisSermaye) || mapped.odenmisSermaye <= 0) {
                report.reddedilen++;
                if (report.hatalar.length < 5) report.hatalar.push(`Satır ${idx + 2}: Ödenmiş sermaye sıfırdan büyük geçerli bir tutar olmalıdır.`);
                return;
            }

            const balanceFieldLabels: Record<string, string> = {
                yedekAkceler: 'Yedek Akçeler (TL)',
                sermayeBenzeriKrediler: 'Sermaye Benzeri Krediler (TL)',
                indirimKalemleri: 'İndirim Kalemleri (TL)',
                tasarrufFonHavuzu: 'Tasarruf Fon Havuzu (TL)',
                bankaVeDisMaliYukumluluk: 'Dış Mali Yükümlülük (TL)',
            };
            for (const nonNeg of ['yedekAkceler', 'sermayeBenzeriKrediler', 'indirimKalemleri', 'tasarrufFonHavuzu', 'bankaVeDisMaliYukumluluk']) {
                if (!Number.isFinite(mapped[nonNeg]) || mapped[nonNeg] < 0) {
                    report.reddedilen++;
                    if (report.hatalar.length < 5) report.hatalar.push(`Satır ${idx + 2}: ${balanceFieldLabels[nonNeg] || nonNeg} alanı negatif olamaz.`);
                    return;
                }
            }

            report.kabul_edilen++;
            rows.push(mapped);
        });

        if (report.kabul_edilen === 0) {
            report.is_valid = false;
            report.hatalar.push('TFŞ bilanço ve öz kaynak için geçerli satır bulunamadı.');
        }

        return { report, mappedData: { datasetType: 'BILANCO', rows } };
    }

    private parseFlexibleDate(val: any): Date | null {
        if (val === null || val === undefined || String(val).trim() === '') return null;
        if (typeof val === 'number' && Number.isFinite(val)) {
            const d = new Date((val - 25569) * 86400 * 1000);
            if (isNaN(d.getTime())) return null;
            return new Date(`${d.toISOString().split('T')[0]}T00:00:00.000Z`);
        }
        const s = String(val).trim();
        const isoMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
        if (isoMatch) {
            const y = isoMatch[1];
            const m = isoMatch[2].padStart(2, '0');
            const d = isoMatch[3].padStart(2, '0');
            const dt = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
            return isNaN(dt.getTime()) ? null : dt;
        }
        const trMatch = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
        if (trMatch) {
            const d = trMatch[1].padStart(2, '0');
            const m = trMatch[2].padStart(2, '0');
            const y = trMatch[3];
            const dt = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
            return isNaN(dt.getTime()) ? null : dt;
        }
        const parsed = new Date(s);
        if (isNaN(parsed.getTime())) return null;
        return new Date(`${parsed.toISOString().split('T')[0]}T00:00:00.000Z`);
    }

    private validateLiquidityExcel(validRawRows: any[]): { report: DataQualityReport; mappedData: { datasetType: 'LIKIDITE'; rows: any[] } } {
        const headers = validRawRows.length > 0 ? Object.keys(validRawRows[0]) : [];
        const mapping: Record<string, string> = {};
        const assigned = new Set<string>();

        for (const h of headers) {
            const n = this.normalizeKey(h);
            let target: string | null = null;
            if (n.includes('tarih') || n === 'date') target = 'tarih';
            else if (n.includes('nakit') || n.includes('kasanakit') || n.includes('hazirdeger') || n === 'kasa') target = 'nakit';
            else if (n.includes('likitvarlik') || n.includes('bankalar') || n.includes('katilimhesap') || n.includes('girisler') || n.includes('taksit') || n.includes('organizasyon')) target = 'likit_varlik';
            else if (n.includes('teslimatyukumlulugu') || n.includes('tahsisatodeme') || n.includes('planlananteslimat') || n.includes('cikislar')) target = 'teslimat_yukumlulugu_30gun';
            else if (n.includes('kisavadeliyukumluluk') || n.includes('borc') || n.includes('ayrilma') || n.includes('yukumluluk')) target = 'kisa_vadeli_yukumluluk';

            if (target && !assigned.has(target)) {
                mapping[h] = target;
                assigned.add(target);
            }
        }

        const report: DataQualityReport = {
            dataset_type: 'LIKIDITE',
            toplam_satir: validRawRows.length,
            kabul_edilen: 0,
            reddedilen: 0,
            hatalar: [],
            uyarilar: [],
            eksik_bagimliliklar: [],
            is_valid: true,
        };

        const rows: any[] = [];
        validRawRows.forEach((raw, idx) => {
            const mapped: any = {
                nakit: 0,
                likit_varlik: 0,
                kisa_vadeli_yukumluluk: 0,
                teslimat_yukumlulugu_30gun: 0,
            };
            for (const [k, field] of Object.entries(mapping)) {
                if (field === 'tarih') {
                    mapped.tarih = this.parseFlexibleDate(raw[k]);
                } else {
                    const num = Number(raw[k] ?? 0);
                    mapped[field] = num;
                }
            }

            if (!mapped.tarih) {
                report.reddedilen++;
                if (report.hatalar.length < 5) report.hatalar.push(`Satır ${idx + 2}: Geçerli bir tarih (YYYY-AA-GG) bulunamadı.`);
                return;
            }
            const liquidityFieldLabels: Record<string, string> = {
                nakit: 'Nakit (TL)',
                likit_varlik: 'Likit Varlık (TL)',
                kisa_vadeli_yukumluluk: 'Kısa Vadeli Yükümlülük (TL)',
                teslimat_yukumlulugu_30gun: '30 Günlük Teslimat Yükümlülüğü (TL)',
            };
            for (const key of ['nakit', 'likit_varlik', 'kisa_vadeli_yukumluluk', 'teslimat_yukumlulugu_30gun']) {
                if (!Number.isFinite(mapped[key]) || mapped[key] < 0) {
                    report.reddedilen++;
                    if (report.hatalar.length < 5) report.hatalar.push(`Satır ${idx + 2}: ${liquidityFieldLabels[key] || key} tutarı sıfır veya pozitif sayı olmalıdır.`);
                    return;
                }
            }

            report.kabul_edilen++;
            rows.push(mapped);
        });

        if (report.kabul_edilen === 0) {
            report.is_valid = false;
            report.hatalar.push('Likidite pozisyonu için geçerli satır bulunamadı.');
        }

        return { report, mappedData: { datasetType: 'LIKIDITE', rows } };
    }

    /**
     * Ön İnceleme (Pre-Flight Check)
     */
    async validateExcelData(buffer: Buffer): Promise<{ report: DataQualityReport, mappedData: any }> {
        const workbook = xlsx.read(buffer, { type: 'buffer' });
        this.logger.log(`Okunan sayfa isimleri: ${workbook.SheetNames.join(', ')}`);
        
        let sheetName = workbook.SheetNames[0];
        let sheet = workbook.Sheets[sheetName];
        let rawData: any[] = [];
        
        // Boş olmayan ilk sayfayı ve o sayfadaki başlık satırını bul
        for (const name of workbook.SheetNames) {
            const currentSheet = workbook.Sheets[name];
            const rows = xlsx.utils.sheet_to_json<any[]>(currentSheet, { header: 1 });
            
            let headerRowIndex = 0;
            let maxScore = 0;
            
            for (let i = 0; i < Math.min(20, rows.length); i++) {
                const row = rows[i];
                if (!Array.isArray(row)) continue;
                
                let score = 0;
                for (const cell of row) {
                    if (cell === null || cell === undefined || cell === '') continue;
                    const normalized = this.normalizeKey(String(cell));
                    
                    if (normalized.includes('tckn') || normalized.includes('kimlik') || normalized === 'tc' ||
                        normalized.includes('tarih') || normalized.includes('baslangic') || normalized === 'date' ||
                        normalized.includes('tutar') || normalized.includes('bedel') || normalized.includes('hacim') || normalized.includes('volume') || normalized.includes('amount') ||
                        normalized.includes('gecikme') || normalized.includes('dpd') || normalized.includes('npl') || normalized.includes('delay') ||
                        normalized.includes('sozlesmeno') || normalized.includes('sozlesmeid') || normalized.includes('hesapno') || normalized === 'sozlesme' || normalized === 'hesap' || normalized.includes('contractno') ||
                        normalized.includes('musteri') || normalized.includes('adsoyad') || normalized.includes('adisoyadi') || normalized.includes('unvan') || normalized === 'ad' || normalized === 'adi' || normalized === 'isim' ||
                        normalized.includes('vade') || normalized.includes('sure') || normalized.includes('ay') || normalized.includes('period') || normalized.includes('month')) {
                        score++;
                    }
                }
                
                if (score > maxScore) {
                    maxScore = score;
                    headerRowIndex = i;
                }
            }
            
            // Eğer anlamlı bir başlık satırı eşleşmesi varsa veya başka satır yoksa bu index'i kullan
            const data = xlsx.utils.sheet_to_json(currentSheet, { range: headerRowIndex });
            if (data.length > 0) {
                sheetName = name;
                sheet = currentSheet;
                rawData = data;
                this.logger.log(`Sayfa seçildi: ${name}, tespit edilen başlık satırı index: ${headerRowIndex}, veri satırı sayısı: ${data.length}`);
                break;
            }
        }

        // Filter out completely empty rows
        const validRawRows = rawData.filter((row: any) => {
            return Object.values(row).some(val => val !== null && val !== undefined && String(val).trim() !== '');
        });

        // Haftalık LYO / Likidite Pozisyonu veya TFŞ Bilanço veri seti tespiti
        if (this.isBalanceSheetDataset(validRawRows)) {
            return this.validateBalanceSheetExcel(validRawRows);
        }
        if (this.isLiquidityDataset(validRawRows)) {
            return this.validateLiquidityExcel(validRawRows);
        }

        // Detect column mapping using loose name checks and content heuristics
        const columnMapping = this.detectColumnMapping(validRawRows);

        const report: DataQualityReport = {
            dataset_type: 'SOZLESME',
            toplam_satir: validRawRows.length,
            kabul_edilen: 0,
            reddedilen: 0,
            hatalar: [],
            uyarilar: [],
            eksik_bagimliliklar: [],
            is_valid: true
        };

        const mappedData: any[] = [];
        let hasGecikmeGunu = false;
        let hasSozlesmeTutari = false;

        validRawRows.forEach((row: any, index: number) => {
            const mapped = this.mapColumns(row, columnMapping);
            let rowValid = true;

            // Type Validations
            if (!mapped.ad_soyad) {
                rowValid = false;
                if (report.hatalar.length < 5) report.hatalar.push(`Satır ${index + 2}: Müşteri adı (Ad Soyad) bulunamadı.`);
            }

            if (mapped.gecikme_gunu !== undefined && !isNaN(mapped.gecikme_gunu)) hasGecikmeGunu = true;
            if (mapped.sozlesme_tutari !== undefined && !isNaN(mapped.sozlesme_tutari)) hasSozlesmeTutari = true;

            // Temmuz 2026 Mevzuat Kontrolleri (Taksit 1/3 Kuralı, Erken Teslimat Oranı ve Teslimat Süreleri)
            if (mapped.en_yuksek_taksit && mapped.en_dusuk_taksit) {
                const maxTaksit = Number(mapped.en_yuksek_taksit);
                const minTaksit = Number(mapped.en_dusuk_taksit);
                if (maxTaksit > 0 && minTaksit < maxTaksit / 3) {
                    if (report.uyarilar.length < 5) {
                        report.uyarilar.push(`Satır ${index + 2}: Taksit 1/3 Kuralı İhlali! En düşük taksit (${minTaksit.toFixed(0)} TL), en yüksek taksitin (${maxTaksit.toFixed(0)} TL) üçte birinden az olamaz.`);
                    }
                }
            }

            if (mapped.teslimat_ayi && mapped.vade) {
                const teslimAy = Number(mapped.teslimat_ayi);
                const vade = Number(mapped.vade);
                
                // Temmuz 2026 BDDK: En erken teslimat vadesi 6 ay (180 gün) olmalıdır.
                if (teslimAy < 6) {
                    if (report.uyarilar.length < 5) {
                        report.uyarilar.push(`Satır ${index + 2}: Teslim Süresi İhlali! En erken teslimat vadesi 6 aydan (180 gün) az olamaz.`);
                    }
                }
                
                // Temmuz 2026 BDDK: Tahsisat vadesi toplam vadenin %45'inden önce olamaz (Erken Teslim Azami Oranı)
                const erkenTeslimOrani = teslimAy / vade;
                if (erkenTeslimOrani < 0.45) {
                    if (report.uyarilar.length < 5) {
                        report.uyarilar.push(`Satır ${index + 2}: Erken Teslim Oranı İhlali! Teslimat vadesi (${teslimAy}. ay) toplam vadenin (${vade} ay) %45'inden önce olamaz.`);
                    }
                }
            }

            if (rowValid) {
                report.kabul_edilen++;
                mappedData.push(mapped);
            } else {
                report.reddedilen++;
            }
        });

        // Dependency Checks
        if (!hasGecikmeGunu) {
            report.eksik_bagimliliklar.push('Gecikme Günü (DPD) verisi bulunamadı. NPL ve DPD analizleri çalışmayacaktır.');
            report.is_valid = false;
        }

        if (!hasSozlesmeTutari) {
            report.eksik_bagimliliklar.push('Sözleşme Tutarı bulunamadı. Hacim tabanlı risk analizleri hesaplanamaz.');
            report.is_valid = false;
        }

        if (report.kabul_edilen === 0) {
            report.is_valid = false;
            report.hatalar.push('Geçerli hiçbir veri satırı bulunamadı. Lütfen sütun isimlerinizi kontrol edin.');
        }

        return { report, mappedData };
    }

    /**
     * Staging'den Canlıya Aktarım (Process & Load)
     */
    async processAndLoadData(mappedData: any): Promise<number> {
        const res = await this.processAndLoadDataWithDetails(mappedData);
        return res.processedCount;
    }

    async processAndLoadDataWithDetails(
        mappedData: any,
        actor: string = 'Excel Veri Yükleme',
        onProgress?: (processed: number, total: number) => void,
    ): Promise<{ processedCount: number; customerIds: string[]; type: string }> {
        if (mappedData && !Array.isArray(mappedData) && mappedData.datasetType === 'BILANCO') {
            const rows: any[] = mappedData.rows || [];
            let successCount = 0;
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                try {
                    await saveBalanceSheetSnapshot(this.prisma, { ...r, kaynak: 'EXCEL_BILANCO' }, actor);
                    successCount++;
                } catch (err: any) {
                    this.logger.error(`Bilanço öz kaynak kaydı yazılırken hata: ${err.message}`);
                }
                if (onProgress && ((i + 1) % 10 === 0 || i + 1 === rows.length)) {
                    onProgress(i + 1, rows.length);
                }
            }
            return { processedCount: successCount, customerIds: [], type: 'BILANCO' };
        }

        if (mappedData && !Array.isArray(mappedData) && mappedData.datasetType === 'LIKIDITE') {
            const rows: any[] = mappedData.rows || [];
            this.logger.log(`Likidite pozisyonu yazılıyor... ${rows.length} günlük kayıt.`);
            let successCount = 0;
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                try {
                    await this.prisma.likiditePozisyonu.upsert({
                        where: { tarih: r.tarih },
                        update: {
                            nakit: r.nakit,
                            likit_varlik: r.likit_varlik,
                            kisa_vadeli_yukumluluk: r.kisa_vadeli_yukumluluk,
                            teslimat_yukumlulugu_30gun: r.teslimat_yukumlulugu_30gun,
                        },
                        create: {
                            tarih: r.tarih,
                            nakit: r.nakit,
                            likit_varlik: r.likit_varlik,
                            kisa_vadeli_yukumluluk: r.kisa_vadeli_yukumluluk,
                            teslimat_yukumlulugu_30gun: r.teslimat_yukumlulugu_30gun,
                        },
                    });
                    successCount++;
                } catch (err) {
                    this.logger.error(`Likidite pozisyonu yazılırken hata: ${err.message}`);
                }
                if (onProgress && ((i + 1) % 25 === 0 || i + 1 === rows.length)) {
                    onProgress(i + 1, rows.length);
                }
            }
            return { processedCount: successCount, customerIds: [], type: 'LIKIDITE' };
        }

        this.logger.log(`Tabloya yazılıyor... ${mappedData.length} kayıt.`);
        
        let successCount = 0;
        const customerIds = new Set<string>();
        
        for (let rowIndex = 0; rowIndex < mappedData.length; rowIndex++) {
            const data = mappedData[rowIndex];
            try {
                // Müşteriyi önce TCKN ile, yoksa ad_soyad ile bul (farklı müşterilerin yanlış birleşmesini önle)
                const cleanTckn = data.tc_kimlik ? String(data.tc_kimlik).replace(/\D/g, '') : '';
                let musteri = cleanTckn
                    ? await this.prisma.musteri.findFirst({ where: { tckn: cleanTckn } })
                    : await this.prisma.musteri.findFirst({ where: { ad_soyad: String(data.ad_soyad) } });

                if (!musteri) {
                    musteri = await this.prisma.musteri.create({
                        data: {
                            ad_soyad: data.ad_soyad || 'Bilinmiyor',
                            tckn: cleanTckn || null,
                            segment: data.segment || 'BİREYSEL',
                            bolge: data.bolge || 'Marmara',
                            sube: data.sube || 'Merkez'
                        }
                    });
                }
                if (musteri?.musteri_id) {
                    customerIds.add(musteri.musteri_id);
                }

                const toplamTutar = Number(data.sozlesme_tutari);
                const vade = Number(data.vade);
                if (!Number.isFinite(toplamTutar) || toplamTutar <= 0 || !Number.isFinite(vade) || vade <= 0) {
                    this.logger.warn(`Geçersiz sözleşme tutarı veya vade nedeniyle satır atlandı: ${data.sozlesme_no || data.ad_soyad}`);
                    continue;
                }
                const taksitTutari = toplamTutar / vade;
                const parsedDate = data.tarih ? new Date(data.tarih) : new Date();
                const baslangicTarihi = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

                // Teslimat Planlanan Tarihi hesapla (Başlangıç Tarihi + Vade Ayı)
                const teslimTarihiPlanlanan = new Date(baslangicTarihi);
                teslimTarihiPlanlanan.setMonth(teslimTarihiPlanlanan.getMonth() + vade);

                // Sozlesme yarat veya guncelle
                const sozlesmeId = String(data.sozlesme_no || `Oto-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`);
                const existingSozlesme = await this.prisma.sozlesme.findUnique({
                    where: { sozlesme_id: sozlesmeId }
                });

                let sozlesme;
                if (existingSozlesme) {
                    sozlesme = await this.prisma.sozlesme.update({
                        where: { sozlesme_id: sozlesmeId },
                        data: {
                            toplam_tutar: toplamTutar,
                            vade: vade,
                            taksit_tutari: taksitTutari,
                            durum: data.iptal_mi ? 'IPTAL' : 'AKTIF',
                            iptal_durumu: !!data.iptal_mi,
                            iptal_tarihi: data.iptal_mi ? (existingSozlesme.iptal_tarihi || new Date()) : null,
                        }
                    });
                } else {
                    sozlesme = await this.prisma.sozlesme.create({
                        data: {
                            sozlesme_id: sozlesmeId,
                            musteri_id: musteri.musteri_id,
                            toplam_tutar: toplamTutar,
                            vade: vade,
                            taksit_tutari: taksitTutari,
                            baslangic_tarihi: baslangicTarihi,
                            teslim_tarihi_planlanan: teslimTarihiPlanlanan,
                            durum: data.iptal_mi ? 'IPTAL' : 'AKTIF',
                            iptal_durumu: !!data.iptal_mi,
                            iptal_tarihi: data.iptal_mi ? new Date() : null,
                        }
                    });
                }

                // Gecikme hareketi ekleme, güncelleme veya 0'a sıfırlama
                if (data.gecikme_gunu !== undefined || data.kalan_bakiye !== undefined) {
                    const existingOdeme = await this.prisma.odemeHareketi.findFirst({
                        where: {
                            sozlesme_id: sozlesme.sozlesme_id,
                            tip: 'GECIKME'
                        }
                    });

                    if (existingOdeme) {
                        await this.prisma.odemeHareketi.update({
                            where: { hareket_id: existingOdeme.hareket_id },
                            data: {
                                tutar: Number(data.kalan_bakiye || 0),
                                gecikme_gun: Number(data.gecikme_gunu || 0),
                                tarih: new Date()
                            }
                        });
                    } else {
                        await this.prisma.odemeHareketi.create({
                            data: {
                                sozlesme_id: sozlesme.sozlesme_id,
                                tarih: new Date(),
                                tutar: Number(data.kalan_bakiye || 0),
                                tip: 'GECIKME',
                                gecikme_gun: Number(data.gecikme_gunu || 0),
                            }
                        });
                    }
                }
                
                successCount++;
            } catch (err) {
                this.logger.error(`Veri yazılırken hata: ${err.message}`);
            } finally {
                if (onProgress && ((rowIndex + 1) % 25 === 0 || rowIndex + 1 === mappedData.length)) {
                    onProgress(rowIndex + 1, mappedData.length);
                }
            }
        }

        return { processedCount: successCount, customerIds: Array.from(customerIds), type: 'SOZLESME' };
    }
}
