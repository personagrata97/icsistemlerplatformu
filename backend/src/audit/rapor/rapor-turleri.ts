import { ORG } from '../../common/org-config';
import type { RaporIcerigi } from './donem-raporu';

/** Raporun kapsadığı süre: çeyrek ya da yıl, yalnız yıl, ya da raporun alındığı gün */
export type RaporDonemi = 'DONEM' | 'YIL' | 'GUN';
interface RaporTuru { icerik: RaporIcerigi; donem: RaporDonemi; aciklama: string; ad: string }

/** Teftişin dönem raporları. */
export const DONEM_RAPORLARI = {
    FAALIYET: { icerik: 'FAALIYET', donem: 'DONEM', ad: 'Faaliyet Raporu', aciklama: 'Yürütülen denetimler, yazılan bulgular ve ekibin çalışma süresi' },
    YONETIM_KURULU: { icerik: 'KURUL', donem: 'DONEM', ad: 'Yönetim Kurulu Raporu', aciklama: 'Açık kritik ve yüksek riskli bulgular ile dönemin denetimleri' },
    DENETIM_KOMITESI: { icerik: 'KURUL', donem: 'DONEM', ad: 'Denetim Komitesi Raporu', aciklama: 'Açık kritik ve yüksek riskli bulgular ile dönemin denetimleri' },
    BULGU_OZETI: { icerik: 'BULGU', donem: 'DONEM', ad: 'Bulgu Özeti Raporu', aciklama: 'Dönemde yazılan bulguların riske, duruma ve birime göre dağılımı' },
    BILGI_SISTEMLERI_DONEM: { icerik: 'DENETIM', donem: 'DONEM', ad: 'Bilgi Sistemleri Denetimleri Raporu', aciklama: 'Dönemde yürütülen bilgi sistemleri denetimleri ve bulguları' },
    PLAN_ILERLEME: { icerik: 'PLAN', donem: 'YIL', ad: 'Denetim Planı Gerçekleşme Raporu', aciklama: 'Onaylı yıllık plandaki denetimlerin gerçekleşmesi' },
    BULGU_YASLANDIRMA: { icerik: 'YASLANDIRMA', donem: 'GUN', ad: 'Bulgu Yaşlandırma Raporu', aciklama: 'Bugün açık olan bulguların yaşı ve termin gecikmesi' },
    RISK_DEGERLENDIRME: { icerik: 'RISK', donem: 'GUN', ad: 'Risk Değerlendirme Raporu', aciklama: 'Denetim evrenindeki birim ve süreçlerin bugünkü risk seviyesi' },
} as const satisfies Record<string, RaporTuru>;
export type RaporKodu = keyof typeof DONEM_RAPORLARI;
export const RAPOR_KODLARI = Object.keys(DONEM_RAPORLARI) as RaporKodu[];

/** Faaliyet raporu birimin adını taşır: "Teftiş Kurulu Faaliyet Raporu" */
const birimKisaAdi = () => ORG.departmentName.replace(/ (Müdürlüğü|Başkanlığı|Birimi)$/, '');
export const raporAdi = (kod: string): string => {
    const ad = kod === 'BILGI_NOTU' ? 'Bilgi Notu' : (DONEM_RAPORLARI as Record<string, RaporTuru>)[kod]?.ad ?? 'Rapor';
    return kod === 'FAALIYET' ? `${birimKisaAdi()} ${ad}` : ad;
};

/** "2026-Q3" → "2026 Yılı 3. Çeyrek" */
export const donemAdi = (d: string) => { const [yil, c] = d.split('-Q'); return c ? `${yil} Yılı ${c}. Çeyrek` : `${yil} Yılı`; };
export function donemAraligi(d: string): { bas: Date; son: Date } {
    const [yil, c] = d.split('-Q').map(Number), ilkAy = c ? (c - 1) * 3 : 0;
    return { bas: new Date(Date.UTC(yil, ilkAy, 1)), son: new Date(Date.UTC(yil, ilkAy + (c ? 3 : 12), 0, 23, 59, 59, 999)) };
}
