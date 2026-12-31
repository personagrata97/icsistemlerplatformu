import { GOSTERGE, GOSTERGELER } from './gostergeler';
import { asilanLimit, dahaAgir, gostergeDegeri, limitHatasi, seviyeBul } from './limitler';
import { lyoIzleme, lyoOrani, Pozisyon, sonHaftaOrtalamasi } from './likidite';
import { GUN, RiskSozlesmesi, RiskVerisi } from './portfoy';
import { VARSAYIMSIZ } from './senaryo';

const bugun = new Date('2026-12-24T09:00:00Z');
const gun = (n: number) => new Date(bugun.getTime() + n * GUN);
const sozlesme = (ek: Partial<RiskSozlesmesi> = {}): RiskSozlesmesi => ({
    musteriId: 'm1', tuzel: false, riskGrubuKodu: null, bolge: 'Marmara', tutar: 100, taksit: 1, vade: 60, baslangic: gun(-365), finansmanVadesi: null, finansmanKonusu: null,
    planTuru: null, grupNo: null, grupTasarrufAySayisi: null, planlananTeslim: gun(400), teslimEdildi: false, gecikme: 0, ...ek,
});
const pozisyon: Pozisyon = { tarih: bugun, nakit: 100, likitVarlik: 100, kisaVadeliYukumluluk: 60, teslimatYukumlulugu: 40 };
const veri = (ek: Partial<RiskVerisi> = {}): RiskVerisi => ({
    bugun, sozlesmeler: [], tamamlanan: { tutar: 0, teslimEdilenTutar: 0 }, iptal: { son30Gun: 0, tarihsiz: 0 }, pozisyon: null, bilanco: null, ...ek,
});
const hesapla = (kod: string, v: Partial<RiskVerisi>, s = {}) => GOSTERGE.get(kod)!.hesapla(veri(v), { ...VARSAYIMSIZ, ...s });
const limit = (karsilastirma: string, esik_deger: number, seviye: string) => ({ karsilastirma, esik_deger, seviye });

describe('Limitler', () => {
    it('seviye limit tablosundan çıkar; aynı seviyede en ileri eşik esas alınır', () => {
        const ust = [limit('GE', 10, 'YELLOW'), limit('GT', 15, 'RED')];
        expect([3, 10, 15, 16].map(d => seviyeBul(d, ust))).toEqual(['GREEN', 'YELLOW', 'YELLOW', 'RED']);
        const alt = [limit('LT', 200, 'YELLOW'), limit('LT', 100, 'RED'), limit('LT', 120, 'YELLOW')];
        expect([210, 150, 110, 95].map(d => asilanLimit(d, alt)?.esik_deger ?? null)).toEqual([null, 200, 120, 100]);
        expect(dahaAgir(alt[2], { seviye: 'YELLOW', esik_deger: 200 })).toBe(true);
        expect(dahaAgir(alt[0], { seviye: 'YELLOW', esik_deger: 120 })).toBe(false);
        expect(dahaAgir(alt[0], { seviye: 'RED', esik_deger: 100 })).toBe(false);
    });

    it('kritik limit erken uyarı eşiğinden sonra gelmelidir', () => {
        expect(limitHatasi([limit('GT', 5, 'YELLOW'), limit('GT', 5, 'RED')], 'YUZDE')).toContain('üstünde olmalı');
        expect(limitHatasi([limit('LT', 3, 'YELLOW'), limit('LT', 4, 'RED')], 'YUZDE')).toContain('altında olmalı');
        expect(limitHatasi([limit('GT', 0.5, 'RED')], 'ADET')).toContain('tam sayı');
    });

    it('bütün göstergelerin başlangıç limitleri kendi içinde tutarlıdır', () => {
        for (const g of GOSTERGELER) expect([g.kod, limitHatasi(g.limitler, g.birim), g.limitler.some(l => l.seviye === 'RED')]).toEqual([g.kod, null, true]);
        expect(new Set(GOSTERGELER.map(g => g.ad)).size).toBe(GOSTERGELER.length);
    });

    it('değer kendi birimiyle yazılır', () => {
        expect([gostergeDegeri(5.236, 'YUZDE'), gostergeDegeri(7500000, 'TUTAR'), gostergeDegeri(3, 'ADET')]).toEqual(['%5,24', '7.500.000 TL', '3 adet']);
    });
});

describe('Göstergeler', () => {
    it('veri yokken hiçbir gösterge değer üretmez, nedenini söyler', () => {
        for (const g of GOSTERGELER) {
            const h = g.hesapla(veri(), VARSAYIMSIZ);
            expect([g.kod, h.deger]).toEqual([g.kod, null]);
            expect(h.not).toMatch(/\.$/);
        }
    });

    it('likidite yeterlilik oranı: teslimat şoku girilmiş yükümlülüğe de uygulanır', () => {
        expect(hesapla('LCR', { pozisyon }).deger).toBe(200);
        expect(hesapla('LCR', { pozisyon }, { teslimatArtisi: 0.5 }).deger).toBeCloseTo(166.67, 2);
        expect(hesapla('LCR', { pozisyon }, { likiditeDususu: -0.1 }).deger).toBeCloseTo(220, 6);
        const portfoyden = hesapla('LCR', { pozisyon: { ...pozisyon, teslimatYukumlulugu: 0 }, sozlesmeler: [sozlesme({ planlananTeslim: gun(10), tutar: 140 })] });
        expect([portfoyden.deger, portfoyden.not]).toEqual([100, 'Teslimat yükümlülüğü sözleşmelerden hesaplandı.']);
        expect(hesapla('LCR', { pozisyon: { ...pozisyon, tarih: gun(-10) } }).not).toContain('14.12.2026');
        expect(hesapla('LCR', { pozisyon: { ...pozisyon, teslimatYukumlulugu: 0, kisaVadeliYukumluluk: 0 } }).deger).toBeNull();
    });

    it('teslimat: günü geçen sayılır, teslim edilen sayılmaz, tarihi olmayan bildirilir', () => {
        const sozlesmeler = [
            sozlesme({ planlananTeslim: gun(-5), tutar: 10 }), sozlesme({ planlananTeslim: gun(20), tutar: 20 }), sozlesme({ planlananTeslim: gun(200), tutar: 40 }),
            sozlesme({ planlananTeslim: gun(20), tutar: 1000, teslimEdildi: true }), sozlesme({ planlananTeslim: null, tutar: 1000 }),
        ];
        const h = hesapla('TESLIMAT_YUKUMLULUGU', { sozlesmeler });
        expect([h.deger, h.not]).toEqual([30, '1 sözleşme, planlanan teslim tarihi girilmediği için hesaba katılmadı.']);
        // 70 / (200 nakit + 5 sözleşme × 12 taksit × 1)
        expect(hesapla('TESLIMAT_BASKI', { sozlesmeler, pozisyon }).deger).toBeCloseTo((70 / 260) * 100, 6);
        // Vadesine 3 ay kalan sözleşmeden 3 taksit beklenir; takipteki sözleşmeden beklenmez.
        const kisa = [sozlesme({ vade: 15, planlananTeslim: gun(20) }), sozlesme({ gecikme: 120 })];
        expect(hesapla('TESLIMAT_BASKI', { sozlesmeler: kisa, pozisyon }).kalemler!.at(-1)!.deger).toBe(3);
    });

    it('takipteki alacak: 90 günü aşanların tutar payı, karşılıklar ve gecikme artışı', () => {
        const sozlesmeler = [sozlesme({ tutar: 60 }), sozlesme({ tutar: 20, gecikme: 90 }), sozlesme({ tutar: 10, gecikme: 91 }), sozlesme({ tutar: 10, gecikme: 400 })];
        const h = hesapla('NPL', { sozlesmeler });
        expect(h.deger).toBe(20);
        expect(h.kalemler!.map(k => k.deger)).toEqual([20, 100, 60 * 0.01 + 20 * 0.02, 10 * 0.2 + 10]);
        // İkinci grubun yarısı (10) üçüncü gruba geçer.
        expect(hesapla('NPL', { sozlesmeler }, { gecikmeArtisi: 0.5 }).deger).toBe(30);
        // Üçüncü grubun yarısı (5) ikinci gruba döner.
        expect(hesapla('NPL', { sozlesmeler }, { gecikmeArtisi: -0.5 }).deger).toBe(15);
        expect(hesapla('NPL', { sozlesmeler: [sozlesme({ gecikme: null })] }).deger).toBeNull();
        const eksik = hesapla('NPL', { sozlesmeler: [sozlesme(), sozlesme({ gecikme: null })] });
        expect([eksik.deger, eksik.not]).toEqual([0, '1 sözleşmede gecikme bilgisi olmadığı için gecikme yok sayıldı.']);
    });

    it('iptal oranı: son 30 gün; tarihi girilmemiş iptaller bildirilir', () => {
        const h = hesapla('IPTAL_ORANI', { sozlesmeler: Array.from({ length: 18 }, () => sozlesme()), iptal: { son30Gun: 2, tarihsiz: 3 } });
        expect([h.deger, h.not]).toEqual([10, '3 iptal kaydı, tarihi girilmediği için hesaba katılmadı.']);
    });

    it('öz kaynak oranları yalnızca bilançodan hesaplanır; zararla eriyen öz kaynak gizlenmez', () => {
        const bilanco = { donemTarihi: gun(-85), ozKaynak: 5, fonHavuzu: 45, disMaliYukumluluk: 2 };
        const v = { bilanco, sozlesmeler: [sozlesme({ tutar: 60, teslimEdildi: true }), sozlesme({ tutar: 20 })], tamamlanan: { tutar: 20, teslimEdilenTutar: 20 } };
        expect(['OZKAYNAK_YETERLILIK', 'FINANSMAN_LIMITI', 'MALI_YUKUMLULUK_OZKAYNAK'].map(k => hesapla(k, v).deger)).toEqual([5, 160, 40]);
        const eksi = { ...v, bilanco: { ...bilanco, ozKaynak: -5 } };
        expect(hesapla('OZKAYNAK_YETERLILIK', eksi).deger).toBe(-5);
        expect(hesapla('MALI_YUKUMLULUK_OZKAYNAK', eksi)).toEqual({ deger: null, not: 'Öz kaynak sıfırın altında olduğu için oran hesaplanamaz.' });
        expect(hesapla('FINANSMAN_LIMITI', { ...v, bilanco: { ...bilanco, fonHavuzu: null } }).deger).toBeNull();
        expect(hesapla('OZKAYNAK_YETERLILIK', { ...v, bilanco: null, pozisyon }).deger).toBeNull();
    });

    it('yoğunlaşma: tüzel kişi müşteri türünden, risk grubu koddan belirlenir', () => {
        const sozlesmeler = [
            sozlesme({ musteriId: 'a', tutar: 30, tuzel: true, riskGrubuKodu: 'RG1' }), sozlesme({ musteriId: 'b', tutar: 30, riskGrubuKodu: 'RG1', bolge: 'Ege' }),
            sozlesme({ musteriId: 'c', tutar: 40, bolge: null, vade: 12 }),
        ];
        const deger = (k: string) => hesapla(k, { sozlesmeler });
        expect(deger('KONSANTRASYON_TUZEL').deger).toBe(30);
        expect([deger('KONSANTRASYON_RISK_GRUBU').deger, deger('KONSANTRASYON_RISK_GRUBU').not]).toEqual([60, '1 müşterinin risk grubu kodu yok, her biri tek başına değerlendirildi.']);
        expect(deger('KONSANTRASYON_TEKIL_MUSTERI').deger).toBe(40);
        expect([deger('KONSANTRASYON_BOLGE').deger, deger('KONSANTRASYON_BOLGE').not]).toEqual([30, '1 sözleşmenin müşteri bölgesi girilmemiş.']);
        expect(deger('KONSANTRASYON_VADE').deger).toBe(60);
        expect(hesapla('KONSANTRASYON_RISK_GRUBU', { sozlesmeler: [sozlesme()] }).deger).toBeNull();
        // Müşteri kimliği gösterge ayrıntısına yazılmaz.
        expect(JSON.stringify(deger('KONSANTRASYON_TEKIL_MUSTERI'))).not.toContain('"c"');
        expect(JSON.stringify(deger('KONSANTRASYON_RISK_GRUBU'))).not.toContain('M:c');
    });

    it('azami vade: konu ve finansman vadesi bilinmeden "aykırılık yok" denmez', () => {
        const s = (finansmanKonusu: string | null, finansmanVadesi: number | null, vade = 200) => sozlesme({ finansmanKonusu, finansmanVadesi, vade });
        const h = hesapla('VADE_SINIRI_MEVZUAT_UYUM', { sozlesmeler: [s('KONUT', 120), s('KONUT', 121), s('TASIT', 61), s('TASIT', 60), s(null, 90), s(null, null)] });
        expect([h.deger, h.not]).toEqual([2, '2 sözleşme, finansman konusu ya da vadesi girilmediği için değerlendirilemedi.']);
        expect(hesapla('VADE_SINIRI_MEVZUAT_UYUM', { sozlesmeler: [s(null, null)] }).deger).toBeNull();
    });

    it('çekiliş grubu: ortalama değil, doluluğu en düşük grup', () => {
        const grup = (grupNo: string, uye: number, ay: number) => Array.from({ length: uye }, () => sozlesme({ planTuru: 'CEKILISLI', grupNo, grupTasarrufAySayisi: ay }));
        const h = hesapla('CEKILISLI_GRUP_DOLULUK_ORANI', { sozlesmeler: [...grup('G1', 9, 10), ...grup('G2', 3, 10), sozlesme({ planTuru: 'MUSTERI_BAZLI' })] });
        expect([h.deger, h.kalemler!.map(k => k.deger)]).toEqual([30, [2, 1]]);
        expect(hesapla('CEKILISLI_GRUP_DOLULUK_ORANI', { sozlesmeler: [sozlesme({ planTuru: 'MUSTERI_BAZLI' })] }).not).toBe('Yürürlükte çekilişli grup yok.');
    });
});

describe('Likidite izleme', () => {
    const p = (tarih: string, oran: number): Pozisyon => ({ tarih: new Date(`${tarih}T00:00:00Z`), nakit: oran, likitVarlik: 0, kisaVadeliYukumluluk: 100, teslimatYukumlulugu: 0 });

    it('çıkış yoksa oran üretilmez', () => {
        expect(lyoOrani({ nakit: 5, likitVarlik: 0, kisaVadeliYukumluluk: 0, teslimatYukumlulugu: 0 })).toBeNull();
    });

    it('haftalık ortalama son pozisyondan geriye yedi takvim gününü kapsar', () => {
        const h = sonHaftaOrtalamasi([p('2026-12-23', 90), p('2026-12-17', 110), p('2026-12-16', 900)])!;
        expect([h.baslangic, h.bitis, h.gunSayisi, h.ortalama, h.durum]).toEqual(['2026-12-17', '2026-12-23', 2, 100, 'BILDIRIM']);
    });

    it('ardışık haftalar arada boşluk varsa kesilir; ihlaller takvim yılına göre sayılır', () => {
        const haftalar = ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'];
        expect(lyoIzleme(haftalar.map(t => p(t, 150)), 2026)).toMatchObject({ ardisikErkenUyari: 6, gerekceBildirimi: true, yillikIhlal: 0, kalanIhlalHakki: 6 });
        expect(lyoIzleme(haftalar.filter(t => t !== '2026-12-07').map(t => p(t, 150)), 2026).ardisikErkenUyari).toBe(2);
        // 28 Aralık 2026 haftasının perşembesi 31 Aralık 2026'dır.
        expect(lyoIzleme([p('2026-12-28', 90), p('2025-06-02', 90)], 2026).yillikIhlal).toBe(1);
    });
});
