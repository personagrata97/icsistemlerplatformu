export interface Kidem { kurumda: string | null; toplam: string | null }
interface Aralik { bas: Date; son: Date }

const gecerli = (t?: Date | string | null) => { const d = t ? new Date(t) : null; return d && !Number.isNaN(+d) ? d : null; };
const aySayisi = ({ bas, son }: Aralik) => (son.getFullYear() - bas.getFullYear()) * 12 + son.getMonth() - bas.getMonth() - (son.getDate() < bas.getDate() ? 1 : 0);
const yaz = (ay: number) => [ay >= 12 && `${Math.floor(ay / 12)} yıl`, (ay % 12 > 0 || ay < 12) && `${ay % 12} ay`].filter(Boolean).join(' ');

/**
 * Kişinin kurumda geçirdiği süre ve bütün çalışma hayatı. Üst üste binen işler bir kez sayılır, ayrılan kişide süre ayrıldığı gün durur.
 * Toplam yalnızca kurumdaki süreden uzunsa verilir; bilinmeyen süre gösterilmez.
 */
export function kidem(
    { jobStartDate, departureDate, deneyimler = [] }: { jobStartDate?: Date | string | null; departureDate?: Date | string | null; deneyimler?: { startDate: Date; endDate: Date | null }[] },
    bugun = new Date(),
): Kidem {
    const kapat = (bas: Date | null, son: Date | null): Aralik | null => {
        const bitis = son && son < bugun ? son : bugun;
        return bas && bas <= bitis ? { bas, son: bitis } : null;
    };
    const kurum = kapat(gecerli(jobStartDate), gecerli(departureDate));
    const araliklar = [kurum, ...deneyimler.map(d => kapat(d.startDate, d.endDate))].filter((a): a is Aralik => !!a).sort((a, b) => +a.bas - +b.bas);
    const birlesik: Aralik[] = [];
    for (const a of araliklar) {
        const son = birlesik[birlesik.length - 1];
        if (son && a.bas <= son.son) { if (a.son > son.son) son.son = a.son; } else birlesik.push({ ...a });
    }
    const kurumAy = kurum ? aySayisi(kurum) : 0, toplamAy = birlesik.reduce((t, a) => t + aySayisi(a), 0);
    return { kurumda: kurum && yaz(kurumAy), toplam: toplamAy > kurumAy ? yaz(toplamAy) : null };
}
