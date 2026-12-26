import type { Prisma } from '@prisma/client';
import { tarihYaz } from '../common/tarih';
import { RISK_KABULU, type RiskKabuluKaynagi, TALEP_SURUYOR } from './risk-kabulu-akisi';

/** Bulgu ya da eksiklik başka bir işlemle sonuçlanınca veya yeniden açılınca süren talep ve yürürlükteki kabul de biter. */
export async function riskKabuluBiter(db: Pick<Prisma.TransactionClient, 'riskKabulu'>, kaynak: RiskKabuluKaynagi, kayitId: string, neden: string): Promise<void> {
    const veri = { sonucNotu: neden, sonucTarihi: new Date(), onayBirimi: null };
    await db.riskKabulu.updateMany({ where: { kaynak, kayitId, durum: { in: TALEP_SURUYOR } }, data: { ...veri, durum: RISK_KABULU.GERI_CEKILDI } });
    await db.riskKabulu.updateMany({ where: { kaynak, kayitId, durum: RISK_KABULU.KABUL }, data: { ...veri, durum: RISK_KABULU.SONA_ERDI } });
}

/** Yürürlükteki kabullerin rapora yazılan özeti */
export async function kabulMetinleri(db: Pick<Prisma.TransactionClient, 'riskKabulu'>, kaynak: RiskKabuluKaynagi, kayitIdleri: string[]): Promise<Map<string, string>> {
    const kabuller = await db.riskKabulu.findMany({ where: { kaynak, kayitId: { in: kayitIdleri }, durum: RISK_KABULU.KABUL } });
    return new Map(kabuller.map(k => {
        const onaylar = (JSON.parse(k.onaylar) as { ad: string; birim: string; makam?: string; tarih: string }[]).map(o => `${o.ad}, ${o.makam ?? o.birim}, ${tarihYaz(new Date(o.tarih))}`).join('\n');
        return [k.kayitId, `Risk ${tarihYaz(k.bitisTarihi)} tarihine kadar kabul edildi.\nOnaylayan: ${onaylar}\nGerekçe: ${k.gerekce}\nAlınacak önlem: ${k.onlem}`];
    }));
}
