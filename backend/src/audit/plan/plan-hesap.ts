import { AuditPlanItem } from '@prisma/client';
import { DENETIM } from '../denetim-durumu';

type Satir = Pick<AuditPlanItem, 'lineKey' | 'title' | 'unitName' | 'auditType' | 'year' | 'startDate' | 'endDate' | 'plannedDays'>;
export type PlanAlani = 'title' | 'unitName' | 'auditType' | 'year' | 'startDate' | 'endDate' | 'plannedDays';
export interface PlanFarki<S> {
    eklenen: S[];
    cikarilan: S[];
    degisen: Array<{ onceki: S; yeni: S; alanlar: PlanAlani[] }>;
}

const ALANLAR: PlanAlani[] = ['title', 'unitName', 'auditType', 'year', 'startDate', 'endDate', 'plannedDays'];
const deger = (x: unknown) => (x instanceof Date ? x.toISOString().slice(0, 10) : x ?? null);

/** İki plan sürümü arasında eklenen, çıkarılan ve değişen denetimler */
export function planFarki<S extends Satir>(eski: S[], yeni: S[]): PlanFarki<S> {
    const eskiler = new Map(eski.map(s => [s.lineKey, s]));
    const kalan = new Set(yeni.map(s => s.lineKey));
    return {
        eklenen: yeni.filter(s => !eskiler.has(s.lineKey)),
        cikarilan: eski.filter(s => !kalan.has(s.lineKey)),
        degisen: yeni.flatMap(s => {
            const onceki = eskiler.get(s.lineKey);
            const alanlar = onceki ? ALANLAR.filter(a => deger(onceki[a]) !== deger(s[a])) : [];
            return onceki && alanlar.length ? [{ onceki, yeni: s, alanlar }] : [];
        }),
    };
}

/**
 * Plan gerçekleşme oranı: tamamlanan denetim / iptal edilenler dışındaki planlı denetim.
 * Planda hesaba girecek denetim yoksa oran null olur; %0 ile karıştırılmaz.
 */
export function planGerceklesmesi(satirlar: Array<{ audit: { status: string } | null }>) {
    const sayilan = satirlar.filter(s => s.audit?.status !== DENETIM.IPTAL);
    const tamamlanan = sayilan.filter(s => s.audit?.status === DENETIM.TAMAMLANDI).length;
    return {
        planlanan: sayilan.length,
        tamamlanan,
        acilan: sayilan.filter(s => s.audit).length,
        oran: sayilan.length ? Math.round((tamamlanan / sayilan.length) * 100) : null,
    };
}

export interface OneriBirimi {
    riskLevel: string | null;
    mandatoryAudit: boolean | null;
    lastAuditDate: string | null;
    nextAuditDate: string | null;
    auditCycle: number | null;
}
const yilOku = (tarih: string | null) => { const m = tarih?.match(/\d{4}/); return m ? Number(m[0]) : null; };

/** Birimin plana neden alınması gerektiği; boşsa özel bir neden yoktur. */
export function planaAlmaNedenleri(
    b: OneriBirimi, yil: number,
    veri: { acikBulgu: number; basarisizKontrol: number; riskUyarisi: number; cokYillikPlanda: boolean },
): string[] {
    const son = yilOku(b.lastAuditDate);
    const sonraki = yilOku(b.nextAuditDate) ?? (son && b.auditCycle ? son + b.auditCycle : null);
    const nedenler: Array<string | false> = [
        !!b.mandatoryAudit && 'Zorunlu denetim',
        veri.cokYillikPlanda && 'Çok yıllık planda bu yıla alınmış',
        ['Yüksek', 'Kritik'].includes(b.riskLevel ?? '') && `Risk seviyesi ${b.riskLevel!.toLocaleLowerCase('tr-TR')}`,
        !son && 'Sistemde denetim kaydı yok',
        !!sonraki && sonraki <= yil && `Denetim sırası ${sonraki} yılında`,
        veri.acikBulgu > 0 && `${veri.acikBulgu} açık bulgu`,
        veri.basarisizKontrol > 0 && `${veri.basarisizKontrol} etkin olmayan kontrol`,
        veri.riskUyarisi > 0 && `${veri.riskUyarisi} açık risk göstergesi uyarısı`,
    ];
    return nedenler.filter((x): x is string => !!x);
}
