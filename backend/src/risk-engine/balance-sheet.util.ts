export const BALANCE_SHEET_PARAM_CODE = 'RISK_BILANCO_OZKAYNAK_SNAPSHOT';
export const BALANCE_SHEET_HISTORY_CODE = 'RISK_BILANCO_OZKAYNAK_GECMISI';

export interface BalanceSheetSnapshot {
    donemTarihi: string;
    odenmisSermaye: number;
    yedekAkceler: number;
    gecmisYilKarZarar: number;
    donemNetKarZarar: number;
    sermayeBenzeriKrediler: number;
    indirimKalemleri: number;
    hesaplananOzkaynak: number;
    tasarrufFonHavuzu: number;
    bankaVeDisMaliYukumluluk: number;
    kaynak: 'GERCEK_BILANCO' | 'EXCEL_BILANCO';
    guncelleyen: string;
    guncellemeTarihi: string;
}

export interface EffectiveEquityResolution {
    ozkaynak: number;
    tasarrufFonHavuzu: number | null;
    disMaliYukumluluk: number | null;
    kaynak: 'GERCEK_BILANCO' | 'LIKIDITE_FALLBACK';
    donemTarihi: string | null;
    eksikVeriUyarisi: string | null;
}

export function computeEquityFromSnapshot(input: {
    odenmisSermaye?: number;
    yedekAkceler?: number;
    gecmisYilKarZarar?: number;
    donemNetKarZarar?: number;
    sermayeBenzeriKrediler?: number;
    indirimKalemleri?: number;
}): number {
    const odenmis = Number(input.odenmisSermaye || 0);
    const yedek = Number(input.yedekAkceler || 0);
    const gecmisKar = Number(input.gecmisYilKarZarar || 0);
    const donemKar = Number(input.donemNetKarZarar || 0);
    const sermayeBenzeri = Number(input.sermayeBenzeriKrediler || 0);
    const indirim = Number(input.indirimKalemleri || 0);
    return odenmis + yedek + gecmisKar + donemKar + sermayeBenzeri - indirim;
}

export async function resolveEffectiveEquity(prisma: any): Promise<EffectiveEquityResolution> {
    if (typeof prisma?.auditParameter?.findUnique === 'function') {
        try {
            const row = await prisma.auditParameter.findUnique({
                where: { code: BALANCE_SHEET_PARAM_CODE },
            });
            if (row?.value) {
                const parsed = JSON.parse(row.value) as Partial<BalanceSheetSnapshot>;
                const equity = Number(parsed?.hesaplananOzkaynak || 0);
                if (Number.isFinite(equity) && equity > 0) {
                    const havuzRaw = Number(parsed?.tasarrufFonHavuzu ?? 0);
                    const disBorcRaw = Number(parsed?.bankaVeDisMaliYukumluluk ?? 0);
                    return {
                        ozkaynak: equity,
                        tasarrufFonHavuzu: Number.isFinite(havuzRaw) && havuzRaw > 0 ? havuzRaw : null,
                        disMaliYukumluluk: Number.isFinite(disBorcRaw) && disBorcRaw >= 0 ? disBorcRaw : null,
                        kaynak: 'GERCEK_BILANCO',
                        donemTarihi: parsed?.donemTarihi || null,
                        eksikVeriUyarisi: null,
                    };
                }
            }
        } catch {
            // JSON çözümleme veya parametre erişim hatasında likidite pozisyonu yedeğine düş
        }
    }

    return {
        ozkaynak: 0,
        tasarrufFonHavuzu: null,
        disMaliYukumluluk: null,
        kaynak: 'LIKIDITE_FALLBACK',
        donemTarihi: null,
        eksikVeriUyarisi:
            'Gerçek bilanço öz kaynak verisi henüz girilmedi; hesaplama likidite pozisyonundaki nakit + likit varlık üzerinden yaklaşık yürütülmektedir.',
    };
}

export async function saveBalanceSheetSnapshot(
    prisma: any,
    input: {
        donemTarihi: string;
        odenmisSermaye: number;
        yedekAkceler?: number;
        gecmisYilKarZarar?: number;
        donemNetKarZarar?: number;
        sermayeBenzeriKrediler?: number;
        indirimKalemleri?: number;
        tasarrufFonHavuzu?: number;
        bankaVeDisMaliYukumluluk?: number;
        kaynak?: 'GERCEK_BILANCO' | 'EXCEL_BILANCO';
    },
    actor: string = 'Risk Yöneticisi'
): Promise<BalanceSheetSnapshot> {
    const hesaplananOzkaynak = computeEquityFromSnapshot(input);
    const snapshot: BalanceSheetSnapshot = {
        donemTarihi: input.donemTarihi,
        odenmisSermaye: Number(input.odenmisSermaye || 0),
        yedekAkceler: Number(input.yedekAkceler || 0),
        gecmisYilKarZarar: Number(input.gecmisYilKarZarar || 0),
        donemNetKarZarar: Number(input.donemNetKarZarar || 0),
        sermayeBenzeriKrediler: Number(input.sermayeBenzeriKrediler || 0),
        indirimKalemleri: Number(input.indirimKalemleri || 0),
        hesaplananOzkaynak,
        tasarrufFonHavuzu: Number(input.tasarrufFonHavuzu || 0),
        bankaVeDisMaliYukumluluk: Number(input.bankaVeDisMaliYukumluluk || 0),
        kaynak: input.kaynak || 'GERCEK_BILANCO',
        guncelleyen: actor,
        guncellemeTarihi: new Date().toISOString(),
    };

    await prisma.auditParameter.upsert({
        where: { code: BALANCE_SHEET_PARAM_CODE },
        create: {
            code: BALANCE_SHEET_PARAM_CODE,
            name: 'TFŞ Bilanço Öz Kaynak ve Fon Havuzu Anlık Görüntüsü',
            value: JSON.stringify(snapshot),
            description: 'Risk motoru (%3 Öz Kaynak, %200 Finansman Limiti, %30 Dış Mali Yükümlülük) gerçek bilanço kaynağı',
            updatedBy: actor,
        },
        update: {
            value: JSON.stringify(snapshot),
            updatedBy: actor,
        },
    });

    const histRow = await prisma.auditParameter.findUnique({ where: { code: BALANCE_SHEET_HISTORY_CODE } });
    let history: BalanceSheetSnapshot[] = [];
    if (histRow?.value) {
        try {
            const parsed = JSON.parse(histRow.value);
            if (Array.isArray(parsed)) history = parsed;
        } catch {
            history = [];
        }
    }
    const filteredHistory = history.filter((h) => h.donemTarihi !== snapshot.donemTarihi);
    filteredHistory.unshift(snapshot);
    const trimmedHistory = filteredHistory.slice(0, 24);

    await prisma.auditParameter.upsert({
        where: { code: BALANCE_SHEET_HISTORY_CODE },
        create: {
            code: BALANCE_SHEET_HISTORY_CODE,
            name: 'TFŞ Bilanço Öz Kaynak Geçmişi',
            value: JSON.stringify(trimmedHistory),
            description: 'Dönemsel TFŞ bilanço ve öz kaynak değişim tarihçesi',
            updatedBy: actor,
        },
        update: {
            value: JSON.stringify(trimmedHistory),
            updatedBy: actor,
        },
    });

    return snapshot;
}

export interface WeeklyLyoSeriesPoint {
    hafta: string;
    baslangic: string;
    bitis: string;
    ortalama_lyo: number;
    gun_sayisi: number;
    durum: 'UYUMLU' | 'ERKEN_UYARI' | 'BDDK_BILDIRIM' | 'IHLAL';
}

export interface LyoRegulatoryTrackers {
    ardisik_200_alti_hafta: number;
    alti_hafta_bildirim_zorunlu: boolean;
    yillik_100_alti_ihlal_sayisi: number;
    yillik_kalan_ihlal_hakki: number;
    haftalik_seri: WeeklyLyoSeriesPoint[];
}

function getIsoWeekKeyAndBounds(dateInput: Date): { key: string; start: string; end: string; year: number } {
    const d = new Date(Date.UTC(dateInput.getUTCFullYear(), dateInput.getUTCMonth(), dateInput.getUTCDate()));
    const dayNum = d.getUTCDay() || 7;
    const monday = new Date(d.getTime());
    monday.setUTCDate(d.getUTCDate() - (dayNum - 1));
    const sunday = new Date(monday.getTime());
    sunday.setUTCDate(monday.getUTCDate() + 6);

    const thursday = new Date(d.getTime());
    thursday.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const isoYear = thursday.getUTCFullYear();
    const yearStart = new Date(Date.UTC(isoYear, 0, 1));
    const weekNo = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);

    return {
        key: `${isoYear}-H${String(weekNo).padStart(2, '0')}`,
        start: monday.toISOString().slice(0, 10),
        end: sunday.toISOString().slice(0, 10),
        year: isoYear,
    };
}

export function computeLyoRegulatoryTrackers(
    positions: Array<{ tarih: Date | string; gunluk_lyo: number }>,
    referenceYear: number = new Date().getFullYear()
): LyoRegulatoryTrackers {
    if (!positions || positions.length === 0) {
        return {
            ardisik_200_alti_hafta: 0,
            alti_hafta_bildirim_zorunlu: false,
            yillik_100_alti_ihlal_sayisi: 0,
            yillik_kalan_ihlal_hakki: 6,
            haftalik_seri: [],
        };
    }

    const weekMap = new Map<string, { start: string; end: string; year: number; sum: number; count: number }>();
    for (const p of positions) {
        const dt = p.tarih instanceof Date ? p.tarih : new Date(p.tarih);
        if (isNaN(dt.getTime())) continue;
        const { key, start, end, year } = getIsoWeekKeyAndBounds(dt);
        const cur = weekMap.get(key) || { start, end, year, sum: 0, count: 0 };
        cur.sum += Number(p.gunluk_lyo || 0);
        cur.count += 1;
        weekMap.set(key, cur);
    }

    const sortedWeeksDesc: WeeklyLyoSeriesPoint[] = Array.from(weekMap.entries())
        .sort((a, b) => b[1].start.localeCompare(a[1].start))
        .map(([hafta, info]) => {
            const avg = info.count > 0 ? info.sum / info.count : 0;
            const durum: WeeklyLyoSeriesPoint['durum'] =
                avg < 100 ? 'IHLAL' : avg < 120 ? 'BDDK_BILDIRIM' : avg < 200 ? 'ERKEN_UYARI' : 'UYUMLU';
            return {
                hafta,
                baslangic: info.start,
                bitis: info.end,
                ortalama_lyo: Number(avg.toFixed(2)),
                gun_sayisi: info.count,
                durum,
            };
        });

    let consecutiveBelow200 = 0;
    for (const w of sortedWeeksDesc) {
        if (w.ortalama_lyo < 200) consecutiveBelow200++;
        else break;
    }

    let yearlyBreaches = 0;
    for (const [, info] of weekMap.entries()) {
        if (info.year !== referenceYear) continue;
        const avg = info.count > 0 ? info.sum / info.count : 0;
        if (avg < 100) yearlyBreaches++;
    }

    return {
        ardisik_200_alti_hafta: consecutiveBelow200,
        alti_hafta_bildirim_zorunlu: consecutiveBelow200 >= 6,
        yillik_100_alti_ihlal_sayisi: yearlyBreaches,
        yillik_kalan_ihlal_hakki: Math.max(0, 6 - yearlyBreaches),
        haftalik_seri: sortedWeeksDesc.slice(0, 12),
    };
}
