import { AkisIslemi } from './akis';
import { DENETIM_ISLEMLERI } from '../audit/denetim-akisi';
import { DENETIM } from '../audit/denetim-durumu';
import { BULGU, BULGU_ISLEMLERI } from '../audit/finding-workflow';
import { ETIK, ETIK_ISLEMLERI } from '../audit/etik-akisi';
import { KAGIT, KAGIT_ISLEMLERI } from '../audit/kagit/kagit-akisi';
import { PLAN, PLAN_ISLEMLERI } from '../audit/plan/plan-akisi';
import { ADIM, ADIM_ISLEMLERI, PROGRAM, PROGRAM_ISLEMLERI } from '../audit/program/program-akisi';
import { ORNEKLEM, ORNEKLEM_ISLEMLERI } from '../audit/sampling/orneklem-akisi';
import { UYARI, UYARI_ISLEMLERI } from '../alert-system/uyari-akisi';
import { DEGERLENDIRME, DEGERLENDIRME_ISLEMLERI } from '../control/degerlendirme-akisi';
import { EKSIKLIK, EKSIKLIK_ISLEMLERI } from '../control/eksiklik-akisi';
import { TEST, TEST_ISLEMLERI } from '../control/test-akisi';
import { RISK_KABULU, RISK_KABULU_ISLEMLERI } from '../risk-kabulu/risk-kabulu-akisi';
import { ESLESME, ESLESME_ISLEMLERI } from '../sanction/eslesme/eslesme-akisi';
import { INCELEME, INCELEME_ISLEMLERI } from '../sanction/inceleme/inceleme-akisi';
import { VAKA, VAKA_ISLEMLERI } from '../sanction/vaka/vaka-akisi';

/**
 * Her iş akışında geri dönüş kuralı: onaya ya da birime giden kayıt geri çekilir veya iade edilir, sonuçlanan kayıt gerekçeyle yeniden açılır.
 * Yeni bir akış ya da durum eklenince buraya da yazılır.
 */
type Tablo = Record<string, AkisIslemi<any, any>>;
const AKISLAR: { ad: string; tablo: Tablo; durumlar: Record<string, string>; bekleyen: Record<string, string[]>; sonuclanan: Record<string, string> }[] = [
    { ad: 'Denetim planı', tablo: PLAN_ISLEMLERI, durumlar: PLAN, bekleyen: { [PLAN.ONAYDA]: ['GERI_CEK', 'IADE_ET'] }, sonuclanan: { [PLAN.ONAYLANDI]: 'REVIZYON' } },
    {
        ad: 'Denetim', tablo: DENETIM_ISLEMLERI, durumlar: DENETIM,
        bekleyen: { [DENETIM.INCELEMEDE]: ['GERI_CEK', 'SAHAYA_IADE'], [DENETIM.MUDURDE]: ['GERI_CEK', 'MUDUR_IADE'], [DENETIM.SILME_ONAYINDA]: ['SILME_GERI_CEK', 'SILME_RED'] },
        sonuclanan: { [DENETIM.TAMAMLANDI]: 'YENIDEN_AC', [DENETIM.IPTAL]: 'YENIDEN_PLANLA' },
    },
    {
        ad: 'Bulgu', tablo: BULGU_ISLEMLERI, durumlar: BULGU,
        bekleyen: {
            [BULGU.GOZETIMDE]: ['GERI_CEK', 'GOZETIM_IADE'], [BULGU.MUDURDE]: ['GERI_CEK', 'MUDUR_IADE'], [BULGU.TEBLIGE_HAZIR]: ['REVIZYONA_AL'],
            [BULGU.TEBLIG_EDILDI]: ['TEBLIGI_GERI_AL'], [BULGU.BIRIM_YANITLADI]: ['TEBLIGI_GERI_AL', 'YANITI_IADE_ET'], [BULGU.TAKIPTE]: ['TEBLIGI_GERI_AL'],
            [BULGU.TARIHI_GECMIS]: ['TEBLIGI_GERI_AL'], [BULGU.DOGRULAMADA]: ['TEBLIGI_GERI_AL', 'DOGRULAMA_RED'], [BULGU.SILME_ONAYINDA]: ['SILME_GERI_CEK', 'SILME_RED'],
        },
        sonuclanan: { [BULGU.TAMAMLANDI]: 'YENIDEN_AC', [BULGU.RISK_KABUL]: 'YENIDEN_AC', [BULGU.DENETIMDE_GIDERILDI]: 'YENIDEN_AC' },
    },
    { ad: 'Çalışma programı', tablo: PROGRAM_ISLEMLERI, durumlar: PROGRAM, bekleyen: { [PROGRAM.KONTROLDE]: ['GERI_CEK', 'REVIZYON_ISTE'], [PROGRAM.MUDURDE]: ['GERI_CEK', 'REVIZYON_ISTE'] }, sonuclanan: { [PROGRAM.ONAYLANDI]: 'REVIZYONA_AL' } },
    { ad: 'Test adımı', tablo: ADIM_ISLEMLERI, durumlar: ADIM, bekleyen: { [ADIM.ONAYDA]: ['GERI_CEK', 'REVIZYON_ISTE'] }, sonuclanan: { [ADIM.ONAYLANDI]: 'YENIDEN_AC' } },
    { ad: 'Çalışma kâğıdı', tablo: KAGIT_ISLEMLERI, durumlar: KAGIT, bekleyen: { [KAGIT.INCELENDI]: ['REVIZYON_ISTE'] }, sonuclanan: { [KAGIT.ONAYLANDI]: 'YENIDEN_AC' } },
    { ad: 'Örneklem', tablo: ORNEKLEM_ISLEMLERI, durumlar: ORNEKLEM, bekleyen: {}, sonuclanan: { [ORNEKLEM.TAMAMLANDI]: 'YENIDEN_AC', [ORNEKLEM.BULGUDA]: 'YENIDEN_AC' } },
    { ad: 'Etik bildirim', tablo: ETIK_ISLEMLERI, durumlar: ETIK, bekleyen: { [ETIK.BEYANDA]: ['ATAMAYI_DEGISTIR'], [ETIK.ONAYDA]: ['SONUCU_GERI_CEK', 'IADE_ET'] }, sonuclanan: { [ETIK.KAPANDI]: 'YENIDEN_AC' } },
    { ad: 'Kontrol testi', tablo: TEST_ISLEMLERI, durumlar: TEST, bekleyen: { [TEST.ONAYDA]: ['GERI_AL', 'IADE_ET'] }, sonuclanan: { [TEST.ONAYLANDI]: 'YENIDEN_AC' } },
    {
        ad: 'Kontrol eksikliği', tablo: EKSIKLIK_ISLEMLERI, durumlar: EKSIKLIK,
        bekleyen: { [EKSIKLIK.BIRIMDE]: ['GERI_CEK'], [EKSIKLIK.YANITLANDI]: ['GERI_CEK', 'YANITI_IADE_ET'], [EKSIKLIK.UST_YONETIMDE]: ['GERI_CEK'], [EKSIKLIK.AKSIYONDA]: ['GERI_CEK'] },
        sonuclanan: { [EKSIKLIK.KAPANDI]: 'YENIDEN_AC' },
    },
    { ad: 'Öz değerlendirme', tablo: DEGERLENDIRME_ISLEMLERI, durumlar: DEGERLENDIRME, bekleyen: { [DEGERLENDIRME.BIRIMDE]: ['IPTAL_ET'], [DEGERLENDIRME.YANITLANDI]: ['IADE_ET'] }, sonuclanan: { [DEGERLENDIRME.ONAYLANDI]: 'YENIDEN_AC' } },
    { ad: 'Risk uyarısı', tablo: UYARI_ISLEMLERI, durumlar: UYARI, bekleyen: { [UYARI.ATANDI]: ['BIRIMDEN_GERI_AL'], [UYARI.YANITLANDI]: ['YANITI_IADE_ET'] }, sonuclanan: { [UYARI.KAPANDI]: 'YENIDEN_AC' } },
    {
        ad: 'Risk kabulü', tablo: RISK_KABULU_ISLEMLERI, durumlar: RISK_KABULU,
        bekleyen: { [RISK_KABULU.GORUSTE]: ['GERI_CEK', 'IADE_ET'], [RISK_KABULU.IADEDE]: ['GERI_CEK'], [RISK_KABULU.ONAYDA]: ['GERI_CEK', 'ONAY_RED'] }, sonuclanan: { [RISK_KABULU.KABUL]: 'SONA_ERDIR' },
    },
    { ad: 'Yaptırım eşleşmesi', tablo: ESLESME_ISLEMLERI, durumlar: ESLESME, bekleyen: { [ESLESME.ONAYDA]: ['GERI_CEK', 'IADE_ET'] }, sonuclanan: { [ESLESME.DOGRULANDI]: 'YENIDEN_AC', [ESLESME.YANLIS]: 'YENIDEN_AC' } },
    { ad: 'Müşteri incelemesi', tablo: INCELEME_ISLEMLERI, durumlar: INCELEME, bekleyen: { [INCELEME.ONAYDA]: ['GERI_CEK', 'IADE_ET'] }, sonuclanan: { [INCELEME.SONUCLANDI]: 'YENIDEN_AC' } },
    // Gönderilmiş bildirim geri alınamaz; yeni bilgi, gerekçesiyle açılan ek bildirimle gider.
    { ad: 'Şüpheli işlem', tablo: VAKA_ISLEMLERI, durumlar: VAKA, bekleyen: { [VAKA.KARARDA]: ['ONERIYI_GERI_CEK', 'IADE_ET'], [VAKA.HAZIR]: ['DUZELTMEYE_AL', 'KARARI_GERI_AL'], [VAKA.HAZIRLIK]: ['KARARI_GERI_AL'] }, sonuclanan: { [VAKA.KAPANDI]: 'YENIDEN_AC', [VAKA.BILDIRILDI]: 'EK_BILDIRIM' } },
];

// KALKTI: yerine yeni sürümü geçen plan. PLANLANDI: sonucu girilince ilerleyen test adımı.
// REDDEDILDI, DURDURULDU, GERI_CEKILDI, SONA_ERDI: biten talep yeniden açılmaz, birim aksiyon planı girer ya da yeni talep açar.
const SON_DURUMLAR = ['SILINDI', 'IPTAL', 'ARSIV', 'KALKTI', 'REDDEDILDI', 'DURDURULDU', 'GERI_CEKILDI', 'SONA_ERDI'];
const ISLEMSIZ_BASLANGIC: Record<string, string> = { 'Test adımı': 'PLANLANDI' };

describe('Geri dönüş kuralı', () => {
    it.each(AKISLAR)('$ad: bekleyen kayıt geri çekilir ya da iade edilir', ({ tablo, bekleyen }) => {
        for (const [durum, islemler] of Object.entries(bekleyen)) {
            for (const islem of islemler) expect(tablo[islem].kaynak).toContain(durum);
        }
    });

    it.each(AKISLAR)('$ad: sonuçlanan kayıt yalnızca gerekçeyle yeniden açılır', ({ tablo, sonuclanan }) => {
        for (const [durum, islem] of Object.entries(sonuclanan)) {
            expect(tablo[islem].kaynak).toContain(durum);
            const zorunlu = tablo[islem].not?.zorunlu;
            expect(typeof zorunlu === 'function' ? zorunlu({ requireJustificationOnStatusReturn: true }) : zorunlu).toBe(true);
        }
    });

    it.each(AKISLAR)('$ad: çıkışı olmayan durum yalnızca silinen, iptal edilen ve yerine yenisi geçen kayıttır', ({ ad: akis, tablo, durumlar }) => {
        const kaynaklar = new Set(Object.values(tablo).flatMap(i => i.kaynak));
        expect(Object.keys(durumlar).filter(ad => !kaynaklar.has(durumlar[ad])).filter(ad => !SON_DURUMLAR.includes(ad) && ISLEMSIZ_BASLANGIC[akis] !== ad)).toEqual([]);
    });
});
