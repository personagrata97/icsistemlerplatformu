import { cagir } from './cagir';
import { sorguMetni } from './http';
import { kanitFormu, type KanitBilgisi } from './kanit-api';
import type { AksiyonDuzeltmesi, AksiyonGirdisi, AksiyonKarari, AksiyonSuzgeci } from './aksiyon';
import type { YanitBirimi } from './risk-uyari';
import type {
    Bilesen, DegerlendirmeDetayi, DegerlendirmeIslemi, DegerlendirmeListesi, EksiklikBilgisi, EksiklikDetayi, EksiklikIslemi, EksiklikKaynagi, EksiklikListesi, FormBilgileri, KontrolAksiyonListesi, KontrolBilgisi,
    KontrolDetayi, KontrolIslemi, KontrolListesi, KutuphaneKontrolu, RiskNoktasi, SunucuSuzgeci, TestBilgisi, TestDetayi, TestIslemi, TestListesi,
} from './kontrol';

type Kayit = { id: string; code: string };
const api = <T = unknown>(yol: string, hata: string, method?: string, govde?: object) => cagir<T>(`control/${yol}`, hata, method, govde);
const liste = (suzgec: object) => sorguMetni({ ...suzgec });
const KAYDEDILEMEDI = 'Kaydedilemedi.', YAPILAMADI = 'İşlem yapılamadı.';

export const kontrolApi = {
    // Kontroller
    kontroller: (s: SunucuSuzgeci & { durum?: string; birim?: string; test?: string; tur?: string }) => api<KontrolListesi>(`inventory?${liste(s)}`, 'Kontroller okunamadı.'),
    kontrol: (id: string) => api<KontrolDetayi>(`inventory/${id}`, 'Kontrol okunamadı.'),
    formBilgileri: () => api<FormBilgileri>('inventory/form', 'Birimler ve çalışanlar okunamadı.'),
    kontrolEkle: (k: KontrolBilgisi) => api<Kayit>('inventory', KAYDEDILEMEDI, 'POST', k),
    kontrolGuncelle: (id: string, k: KontrolBilgisi) => api(`inventory/${id}`, KAYDEDILEMEDI, 'PUT', k),
    kontrolIslemi: (id: string, islem: KontrolIslemi, not?: string) => api(`inventory/${id}/workflow`, YAPILAMADI, 'POST', { islem, not }),
    kutuphane: () => api<KutuphaneKontrolu[]>('inventory/library', 'Kontrol kütüphanesi okunamadı.'),
    kutuphanedenEkle: (kontroller: { kod: string; birim: string }[]) => api<{ eklenen: number }>('inventory/library', 'Kontroller eklenemedi.', 'POST', { kontroller }),
    bilesenler: () => api<Bilesen[]>('inventory/components', 'Bileşenler okunamadı.'),
    riskHaritasi: () => api<RiskNoktasi[]>('inventory/risk-map', 'Risk haritası okunamadı.'),
    /** Seçim kutuları için yürürlükteki bütün kontroller */
    async yururluktekiler() {
        const hepsi: KontrolListesi['items'] = [];
        for (let page = 1; ; page++) {
            const { items, total } = await kontrolApi.kontroller({ page, pageSize: 200, durum: 'Aktif' });
            hepsi.push(...items);
            if (!items.length || hepsi.length >= total) return hepsi;
        }
    },

    // Testler
    testler: (s: SunucuSuzgeci & { durum?: string; sonuc?: string; birim?: string; kontrolId?: string }) => api<TestListesi>(`tests?${liste(s)}`, 'Kontrol testleri okunamadı.'),
    test: (id: string) => api<TestDetayi>(`tests/${id}`, 'Kontrol testi okunamadı.'),
    testEkle: (controlId: string, t: TestBilgisi) => api<{ id: string }>('tests', KAYDEDILEMEDI, 'POST', { controlId, ...t }),
    testGuncelle: (id: string, t: TestBilgisi) => api(`tests/${id}`, KAYDEDILEMEDI, 'PUT', t),
    testIslemi: (id: string, islem: TestIslemi, not?: string) => api(`tests/${id}/workflow`, YAPILAMADI, 'POST', { islem, not }),
    testKaniti: (id: string, dosya: File, bilgi: KanitBilgisi) => api(`tests/${id}/evidence`, 'Kanıt eklenemedi.', 'POST', kanitFormu(dosya, bilgi)),

    // Eksiklikler
    eksiklikler: (s: SunucuSuzgeci & { durum?: string; risk?: string; birim?: string; gecikme?: string }) => api<EksiklikListesi>(`deficiencies?${liste(s)}`, 'Kontrol eksiklikleri okunamadı.'),
    eksiklik: (id: string) => api<EksiklikDetayi>(`deficiencies/${id}`, 'Kontrol eksikliği okunamadı.'),
    eksiklikAc: (kaynak: EksiklikKaynagi, e: EksiklikBilgisi) => api<Kayit>('deficiencies', 'Eksiklik açılamadı.', 'POST', { ...kaynak, ...e }),
    eksiklikGuncelle: (id: string, e: EksiklikBilgisi) => api(`deficiencies/${id}`, KAYDEDILEMEDI, 'PUT', e),
    eksiklikIslemi: (id: string, islem: EksiklikIslemi, not?: string) => api(`deficiencies/${id}/workflow`, YAPILAMADI, 'POST', { islem, not }),
    birimeGonder: (id: string, g: { birim: string; kisiId: string | null; sonYanit: string }) => api(`deficiencies/${id}/send`, 'Eksiklik birime gönderilemedi.', 'POST', g),
    kararGir: (id: string, k: { karar: 'AKSIYON' | 'RISK_KABUL'; makam: string; tarih: string; gerekce: string }) => api(`deficiencies/${id}/decision`, 'Karar kaydedilemedi.', 'POST', k),
    yanitSuresi: (id: string, s: { tarih: string; gerekce: string }) => api(`deficiencies/${id}/deadline`, KAYDEDILEMEDI, 'POST', s),
    yanitBirimleri: () => api<YanitBirimi[]>('units', 'Birimler okunamadı.'),

    // Aksiyonlar
    aksiyonlar: (s: AksiyonSuzgeci) => api<KontrolAksiyonListesi>(`actions?${sorguMetni({ ...s })}`, 'Aksiyonlar okunamadı.'),
    aksiyonEkle: (id: string, a: AksiyonGirdisi) => api(`deficiencies/${id}/actions`, 'Aksiyon eklenemedi.', 'POST', a),
    aksiyonKarari: (id: string, durum: AksiyonKarari, aciklama: string) => api(`actions/${id}/status`, 'Aksiyon güncellenemedi.', 'PUT', { durum, aciklama }),
    aksiyonDuzelt: (id: string, a: AksiyonDuzeltmesi) => api(`actions/${id}`, 'Aksiyon düzeltilemedi.', 'PUT', a),

    // Öz değerlendirme
    degerlendirmeler: (s: SunucuSuzgeci & { durum?: string; donem?: string }) => api<DegerlendirmeListesi>(`assessments?${liste(s)}`, 'Öz değerlendirmeler okunamadı.'),
    degerlendirme: (id: string) => api<DegerlendirmeDetayi>(`assessments/${id}`, 'Öz değerlendirme okunamadı.'),
    degerlendirilecekler: () => api<{ birim: string; kontrol: number }[]>('assessments/units', 'Birimler okunamadı.'),
    degerlendirmeBaslat: (d: { donem: string; birimler: string[]; sonTarih: string }) => api<{ baslatilan: number }>('assessments', 'Öz değerlendirme başlatılamadı.', 'POST', d),
    degerlendirmeIslemi: (id: string, islem: DegerlendirmeIslemi, not?: string) => api(`assessments/${id}/workflow`, YAPILAMADI, 'POST', { islem, not }),
    degerlendirmeSuresi: (id: string, s: { tarih: string; gerekce: string }) => api(`assessments/${id}/deadline`, KAYDEDILEMEDI, 'POST', s),
};
