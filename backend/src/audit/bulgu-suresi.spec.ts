import * as ekran from '../../../frontend/lib/bulgu-suresi';
import { birlestir, DEFAULT_GOVERNANCE_CONFIG, setActiveGovernanceConfig } from '../common/governance-config.types';
import { enFazlaGun, sonGun, subeMi, terminKontrolu, uzatmaKontrolu, yilSonundaMi } from './bulgu-suresi';

const K = DEFAULT_GOVERNANCE_CONFIG.findingPolicy;
const POLITIKA = 'Politika, prosedür, iş akışı ve kontrol noktası', SISTEM = 'Sistemsel geliştirme';
const kontrol = (termin: string, ek: object = {}) => () => terminKontrolu({ termin, baslangic: '2026-05-01', risk: 'Orta', cozum: SISTEM, ...ek });

describe('Bulgu süreleri', () => {
    afterEach(() => setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG));

    it('risk ve çözüm kategorisinin süresini payıyla uygular', () => {
        expect(kontrol('2026-06-05', { risk: 'Kritik', cozum: POLITIKA })).not.toThrow();
        expect(kontrol('2026-06-06', { risk: 'Kritik', cozum: POLITIKA })).toThrow('en fazla 30 gün');
        expect(kontrol('2026-05-20', { risk: 'Kritik', cozum: K.solutionCategories[0] })).toThrow('aynı günü seçin');
    });

    it('çözüm kategorisi seçilmemişse riskin en uzun süresi geçerlidir', () => expect(enFazlaGun(K, 'Kritik')).toBe(90));

    it('şube bulgusunda üst sınıra pay eklenmez', () => {
        expect(kontrol('2026-06-30', { sube: true })).not.toThrow();
        expect(kontrol('2026-07-01', { sube: true })).toThrow('en fazla 60 gün');
        expect(subeMi('KADIKÖY ŞUBESİ')).toBe(true);
        expect(subeMi('Muhasebe', null)).toBe(false);
    });

    it('yıl sonu dönemi iki yıla yayılsa da aradaki ayları kapsar', () => {
        const kasim = { ...K, yearEndBlackoutStartMonth: 11, yearEndBlackoutStartDay: 15 };
        expect(['2026-11-30', '2026-12-01', '2027-01-15', '2027-01-16'].map(t => yilSonundaMi(K, t))).toEqual([false, true, true, false]);
        expect(['2026-11-14', '2026-11-15', '2026-12-10', '2027-01-15'].map(t => yilSonundaMi(kasim, t))).toEqual([false, true, true, true]);
        expect(kontrol('2026-12-20')).toThrow('1 Aralık - 15 Ocak');
        expect(yilSonundaMi({ ...K, yearEndBlackoutEnabled: false }, '2026-12-10')).toBe(false);
    });

    it('süre uzatma kuralları ayardan okunur', () => {
        const uzat = (ek: object) => () => uzatmaKontrolu({ risk: 'Orta', sira: 1, eklenen: 185, yeniTermin: new Date('2026-06-01'), ...ek });
        expect(uzat({})).not.toThrow();
        expect(uzat({ eklenen: 186 })).toThrow('en fazla 180 gün');
        expect(uzat({ sira: 2 })).toThrow('Genel Müdür Yardımcısının');
        expect(uzat({ sira: 2, ustOnay: true })).not.toThrow();
        expect(uzat({ sira: 3, ustOnay: true })).toThrow('en fazla 2 kez');
        setActiveGovernanceConfig(birlestir(DEFAULT_GOVERNANCE_CONFIG, { findingPolicy: { maxExtensions: 3 } }));
        expect(uzat({ sira: 3, ustOnay: true })).not.toThrow();
    });

    it('ekrandaki uyarı sunucudaki kuralla aynıdır', () => {
        const bugun = new Date(2026, 4, 1);
        for (const risk of ['Kritik', 'Yüksek', 'Orta', 'Düşük']) for (const cozum of [...K.solutionCategories, '']) for (const sube of [true, false]) {
            expect(ekran.enFazlaGun(K, risk, cozum, sube)).toBe(enFazlaGun(K, risk, cozum, sube));
            const sinir = sonGun(K, risk, cozum, sube);
            for (const ek of [-1, 0, 1]) {
                const termin = new Date(Date.UTC(2026, 4, 1 + Math.max(0, sinir + ek))).toISOString().slice(0, 10);
                let sunucu = true;
                try { terminKontrolu({ termin, baslangic: '2026-05-01', risk, cozum, sube }); } catch { sunucu = false; }
                expect([termin, risk, cozum, !ekran.terminHatasi(K, termin, risk, cozum, sube, bugun)]).toEqual([termin, risk, cozum, sunucu]);
            }
        }
        expect(ekran.enGecTermin(K, 'Kritik', POLITIKA, false, new Date(2026, 10, 10))).toBe('2026-11-30');
    });
});
