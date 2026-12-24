import { REPORT_TYPES } from '../../common/report-types';
import type { RaporIcerigi } from './donem-raporu';

/** Raporun kapsadığı süre: çeyrek ya da yıl, yalnız yıl, ya da raporun alındığı gün */
export type RaporDonemi = 'DONEM' | 'YIL' | 'GUN';
interface RaporTuru { icerik: RaporIcerigi; donem: RaporDonemi; aciklama: string; ad?: string }

/** Teftişin dönem raporları. Adları Kurum Parametreleri ekranındaki rapor türlerinden gelir. */
export const DONEM_RAPORLARI = {
    FAALIYET: { icerik: 'FAALIYET', donem: 'DONEM', aciklama: 'Yürütülen denetimler, yazılan bulgular ve ekibin çalışma süresi' },
    YONETIM_KURULU: { icerik: 'KURUL', donem: 'DONEM', aciklama: 'Açık kritik ve yüksek riskli bulgular ile dönemin denetimleri' },
    DENETIM_KOMITESI: { icerik: 'KURUL', donem: 'DONEM', aciklama: 'Açık kritik ve yüksek riskli bulgular ile dönemin denetimleri' },
    BULGU_OZETI: { icerik: 'BULGU', donem: 'DONEM', aciklama: 'Dönemde yazılan bulguların riske, duruma ve birime göre dağılımı' },
    BILGI_SISTEMLERI_DONEM: { icerik: 'DENETIM', donem: 'DONEM', ad: 'Bilgi Sistemleri Denetimleri Raporu', aciklama: 'Dönemde yürütülen bilgi sistemleri denetimleri ve bulguları' },
    PLAN_ILERLEME: { icerik: 'PLAN', donem: 'YIL', aciklama: 'Onaylı yıllık plandaki denetimlerin gerçekleşmesi' },
    BULGU_YASLANDIRMA: { icerik: 'YASLANDIRMA', donem: 'GUN', aciklama: 'Bugün açık olan bulguların yaşı ve termin gecikmesi' },
    RISK_DEGERLENDIRME: { icerik: 'RISK', donem: 'GUN', aciklama: 'Denetim evrenindeki birim ve süreçlerin bugünkü risk düzeyi' },
} as const satisfies Record<string, RaporTuru>;
export type RaporKodu = keyof typeof DONEM_RAPORLARI;
export const RAPOR_KODLARI = Object.keys(DONEM_RAPORLARI) as RaporKodu[];

export const raporAdi = (kod: string): string => REPORT_TYPES[kod]?.label ?? (DONEM_RAPORLARI as Record<string, RaporTuru>)[kod]?.ad ?? 'Rapor';

/** "2026-Q3" → "2026 Yılı 3. Çeyrek" */
export const donemAdi = (d: string) => { const [yil, c] = d.split('-Q'); return c ? `${yil} Yılı ${c}. Çeyrek` : `${yil} Yılı`; };
export function donemAraligi(d: string): { bas: Date; son: Date } {
    const [yil, c] = d.split('-Q').map(Number), ilkAy = c ? (c - 1) * 3 : 0;
    return { bas: new Date(Date.UTC(yil, ilkAy, 1)), son: new Date(Date.UTC(yil, ilkAy + (c ? 3 : 12), 0, 23, 59, 59, 999)) };
}
