import { AuditPlanItem } from '@prisma/client';
import { DENETIM } from '../denetim-durumu';
import type { EvrenBirimi } from '../evren/evren-hesabi';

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

type OneriBirimi = Pick<EvrenBirimi, 'seviye' | 'zorunluDenetim' | 'sonDenetim' | 'siradakiDenetim' | 'acikBulguSayisi'> & { sinyaller: Pick<EvrenBirimi['sinyaller'], 'etkinOlmayanKontrol' | 'riskUyarisi'> };

/** Birimin plana neden alınması gerektiği; boşsa özel bir neden yoktur. */
export function planaAlmaNedenleri(b: OneriBirimi, yil: number, cokYillikPlanda: boolean): string[] {
    const sirasi = b.siradakiDenetim?.getFullYear();
    const nedenler: Array<string | false> = [
        b.zorunluDenetim && 'Zorunlu denetim',
        cokYillikPlanda && 'Çok yıllık planda bu yıla alınmış',
        ['Yüksek', 'Kritik'].includes(b.seviye ?? '') && `Risk seviyesi ${b.seviye!.toLocaleLowerCase('tr-TR')}`,
        !b.sonDenetim && 'Daha önce denetlenmemiş',
        !!sirasi && sirasi <= yil && `Denetim sırası ${sirasi} yılında`,
        b.acikBulguSayisi > 0 && `${b.acikBulguSayisi} açık bulgu`,
        b.sinyaller.etkinOlmayanKontrol > 0 && `${b.sinyaller.etkinOlmayanKontrol} etkin olmayan kontrol`,
        b.sinyaller.riskUyarisi > 0 && `${b.sinyaller.riskUyarisi} açık risk uyarısı`,
    ];
    return nedenler.filter((x): x is string => !!x);
}
