import { resolveContractPeriodParameters, SAVINGS_FINANCE_RULES } from '../../savings-finance-rules';
import { KuralBaglami, KURAL_DENETIMLERI, kuralDenetle, OdemeKaydi, portfoyOlustur, SozlesmeKaydi } from './kural-motoru';
import { isGunuFarki } from '../../../common/is-gunu';

const gun = (s: string) => new Date(`${s}T00:00:00.000Z`);
const odeme = (tarih: string, tutar: number, tip = 'TAKSIT_ODEMESI', alacakliTuru: string | null = null): OdemeKaydi => ({ tarih: gun(tarih), tutar, tip, alacakliTuru });

function sozlesme(degisen: Partial<SozlesmeKaydi> = {}): SozlesmeKaydi {
    return {
        sozlesmeId: 'S1', musteriId: 'M1', musteriTuru: 'GERCEK', riskGrubuKodu: null, tutar: 1_000_000, vade: 40,
        baslangic: gun('2025-07-01'), durum: 'AKTIF', iptal: false, fesihTalepTarihi: null, teslimTarihi: null,
        finansmanKonusu: null, planTuru: null, cekilisteAdiOkundu: null, grupNo: null, grupTasarrufAySayisi: null,
        finansmanVadesi: null, enDusukTaksit: null, enYuksekTaksit: null, organizasyonUcreti: null, tahsisatHakedisTarihi: null,
        konuDegisikligiSayisi: null, teminatTesisTarihi: null, odemeler: [], ...degisen,
    };
}

function denetle(no: string, s: SozlesmeKaydi, digerleri: SozlesmeKaydi[] = [], ek: Partial<KuralBaglami> = {}) {
    const id = Object.keys(KURAL_DENETIMLERI).find(k => k.startsWith(`KURAL_${no}_`)) as string;
    return kuralDenetle(id, s, {
        donem: resolveContractPeriodParameters(s.baslangic, 'AUTO'), portfoy: portfoyOlustur([s, ...digerleri], 'AUTO'),
        bugun: gun('2026-12-01'), resmiTatiller: new Set<string>(), ...ek,
    });
}

describe('Mevzuat kural motoru', () => {
    it('kütüphanedeki her kural motorda tanımlıdır', () => {
        expect(Object.keys(KURAL_DENETIMLERI).sort()).toEqual(SAVINGS_FINANCE_RULES.map(k => k.id).sort());
    });

    it('örneklenemeyen kural denetlenmek istenirse hata verir', () => {
        expect(() => denetle('16', sozlesme())).toThrow('denetlenemez');
    });

    it('K01: aynı müşteride iki taşıt aykırı, konut + taşıt uygun, konu bilinmiyorsa veri eksik', () => {
        const tasit = sozlesme({ finansmanKonusu: 'TASIT' });
        expect(denetle('01', tasit, [sozlesme({ sozlesmeId: 'S2', finansmanKonusu: 'TASIT' })]).durum).toBe('AYKIRI');
        expect(denetle('01', tasit, [sozlesme({ sozlesmeId: 'S2', finansmanKonusu: 'KONUT' })]).durum).toBe('UYGUN');
        expect(denetle('01', tasit, [sozlesme({ sozlesmeId: 'S2' })]).durum).toBe('VERI_EKSIK');
        expect(denetle('01', tasit, [sozlesme({ sozlesmeId: 'S2', finansmanKonusu: 'TASIT', iptal: true })]).durum).toBe('UYGUN');
    });

    it('K02: konu bilinmediğinde yalnızca kesin olan durumlarda karar verir', () => {
        const p = resolveContractPeriodParameters(gun('2025-07-01'), 'AUTO');
        expect(denetle('02', sozlesme({ tutar: p.maxVehicleAmount })).durum).toBe('UYGUN');
        expect(denetle('02', sozlesme({ tutar: p.maxVehicleAmount + 1 })).durum).toBe('VERI_EKSIK');
        expect(denetle('02', sozlesme({ tutar: p.maxVehicleAmount + 1, finansmanKonusu: 'TASIT' })).durum).toBe('AYKIRI');
        expect(denetle('02', sozlesme({ tutar: p.maxHousingAmount, finansmanKonusu: 'KONUT' })).durum).toBe('UYGUN');
    });

    it('K04: güncel dönemde tüzel kişiye konut aykırıdır; gerçek kişi kapsam dışıdır', () => {
        expect(denetle('04', sozlesme({ musteriTuru: 'TUZEL', finansmanKonusu: 'KONUT' })).durum).toBe('AYKIRI');
        expect(denetle('04', sozlesme({ finansmanKonusu: 'KONUT' })).durum).toBe('KAPSAM_DISI');
    });

    it('K05: risk grubu kodu yokken sınırın altındaki kayda uygun demez', () => {
        expect(denetle('05', sozlesme()).durum).toBe('VERI_EKSIK');
        expect(denetle('05', sozlesme({ riskGrubuKodu: 'G1' })).durum).toBe('UYGUN');
    });

    it('K06: teslim yoksa kapsam dışı; çekilişte adı okunan muaf; şart oluşmadıysa aykırı', () => {
        const erken = { teslimTarihi: gun('2026-02-01'), odemeler: [odeme('2025-08-01', 100_000)] };
        expect(denetle('06', sozlesme()).durum).toBe('KAPSAM_DISI');
        expect(denetle('06', sozlesme({ ...erken, planTuru: 'CEKILISLI', cekilisteAdiOkundu: true })).durum).toBe('KAPSAM_DISI');
        expect(denetle('06', sozlesme({ ...erken, planTuru: 'MUSTERI_BAZLI' })).durum).toBe('AYKIRI');
        expect(denetle('06', sozlesme(erken)).durum).toBe('VERI_EKSIK');
        expect(denetle('06', sozlesme({ teslimTarihi: gun('2027-01-01'), odemeler: [odeme('2025-08-01', 450_000)] })).durum).toBe('UYGUN');
    });

    it('K07: teslimden sonraki taksitler sayılmaz', () => {
        const odemeler = ['2025-08-01', '2025-09-01', '2025-10-01', '2025-11-01', '2026-03-01'].map(t => odeme(t, 25_000));
        expect(denetle('07', sozlesme({ teslimTarihi: gun('2026-02-01'), odemeler })).durum).toBe('AYKIRI');
        expect(denetle('07', sozlesme({ teslimTarihi: gun('2026-04-01'), odemeler })).durum).toBe('UYGUN');
    });

    it('K08: finansman vadesi yalnızca gerektiğinde istenir', () => {
        expect(denetle('08', sozlesme({ vade: 60 })).durum).toBe('UYGUN');
        expect(denetle('08', sozlesme({ vade: 200, finansmanKonusu: 'KONUT' })).durum).toBe('VERI_EKSIK');
        expect(denetle('08', sozlesme({ vade: 200, finansmanKonusu: 'KONUT', finansmanVadesi: 121 })).durum).toBe('AYKIRI');
        expect(denetle('08', sozlesme({ vade: 90, finansmanKonusu: 'TASIT', finansmanVadesi: 61 })).durum).toBe('AYKIRI');
    });

    it('K09: ilk tahsilat %50 altındaysa aykırı; önceki dönem kapsam dışı', () => {
        const u = { organizasyonUcreti: 100, odemeler: [odeme('2025-07-01', 40, 'ORGANIZASYON_UCRETI'), odeme('2025-08-01', 60, 'ORGANIZASYON_UCRETI')] };
        expect(denetle('09', sozlesme(u)).durum).toBe('AYKIRI');
        expect(denetle('09', sozlesme({ ...u, odemeler: [odeme('2025-07-01', 50, 'ORGANIZASYON_UCRETI')] })).durum).toBe('UYGUN');
        expect(denetle('09', sozlesme({ ...u, baslangic: gun('2024-07-01') })).durum).toBe('KAPSAM_DISI');
    });

    it('K10: en düşük taksit en yüksek taksitin üçte birinden az olamaz', () => {
        expect(denetle('10', sozlesme({ enDusukTaksit: 10_000, enYuksekTaksit: 30_001 })).durum).toBe('AYKIRI');
        expect(denetle('10', sozlesme({ enDusukTaksit: 10_000, enYuksekTaksit: 30_000, planTuru: 'MUSTERI_BAZLI' })).durum).toBe('UYGUN');
    });

    it('K13: cayma iadesinde kesinti ve süre aşımı aykırıdır', () => {
        const temel = { iptal: true, durum: 'IPTAL', fesihTalepTarihi: gun('2025-07-10') };
        expect(denetle('13', sozlesme({ ...temel, odemeler: [odeme('2025-07-01', 100), odeme('2025-07-20', 90, 'CAYMA_IADESI')] })).durum).toBe('AYKIRI');
        expect(denetle('13', sozlesme({ ...temel, odemeler: [odeme('2025-07-01', 100), odeme('2025-07-20', 100, 'CAYMA_IADESI')] })).durum).toBe('UYGUN');
        expect(denetle('13', sozlesme(temel)).durum).toBe('AYKIRI');
        expect(denetle('13', sozlesme()).durum).toBe('KAPSAM_DISI');
    });

    it('K14: iş günü hesabı hafta sonunu ve resmi tatili saymaz', () => {
        expect(isGunuFarki(gun('2026-01-02'), gun('2026-01-05'), new Set())).toBe(1);
        expect(isGunuFarki(gun('2025-12-31'), gun('2026-01-05'), new Set(['2026-01-01']))).toBe(2);
        expect(denetle('14', sozlesme({ teslimTarihi: gun('2026-02-01') })).durum).toBe('VERI_EKSIK');
        expect(denetle('14', sozlesme({ konuDegisikligiSayisi: 2 })).durum).toBe('AYKIRI');
    });

    it('K15: sözleşmeden önceki tahsilat ve müşteriye tahsisat aykırıdır', () => {
        expect(denetle('15', sozlesme({ odemeler: [odeme('2025-06-30', 10)] })).durum).toBe('AYKIRI');
        expect(denetle('15', sozlesme({ odemeler: [odeme('2025-07-01', 10, 'TAKSIT_ODEMESI', 'MUSTERI')] })).durum).toBe('UYGUN');
        expect(denetle('15', sozlesme({ odemeler: [odeme('2026-07-01', 10, 'TAHSISAT_ODEMESI', 'MUSTERI')] })).durum).toBe('AYKIRI');
    });

    it('geçersiz sözleşme tarihinde güncel dönem uygulanır', () => {
        expect(resolveContractPeriodParameters('bozuk', 'AUTO').periodCode).toBe('DONEM_3_2025_GUNCEL');
        expect(resolveContractPeriodParameters('5.7.2024', 'AUTO').periodCode).not.toBe('DONEM_3_2025_GUNCEL');
    });

    it.each([
        [{}, 'UYGUN'],
        [{ teminatTesisTarihi: '2026-03-01' }, 'AYKIRI'],
        [{ teminatTesisTarihi: '2026-03-01', tahsisatHakedisTarihi: '2026-04-01', teslimTarihi: '2026-05-01' }, 'AYKIRI'],
        [{ teminatTesisTarihi: '2026-04-20', tahsisatHakedisTarihi: '2026-04-01', teslimTarihi: '2026-05-01' }, 'UYGUN'],
        [{ teminatTesisTarihi: '2026-05-02', tahsisatHakedisTarihi: '2026-04-01', teslimTarihi: '2026-05-01' }, 'AYKIRI'],
        [{ teslimTarihi: '2026-05-01' }, 'VERI_EKSIK'],
        [{ teminatTesisTarihi: '2026-04-20', teslimTarihi: '2026-05-01' }, 'VERI_EKSIK'],
    ])('teminat kuralı tarihlerden çalışır: %p → %s', (tarihler, beklenen) => {
        const ek = Object.fromEntries(Object.entries(tarihler).map(([k, v]) => [k, gun(v)]));
        expect(denetle('12', sozlesme(ek)).durum).toBe(beklenen);
    });
});
