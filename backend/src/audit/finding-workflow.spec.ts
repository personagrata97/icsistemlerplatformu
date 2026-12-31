import { readFileSync } from 'fs';
import { join } from 'path';
import { ForbiddenException } from '@nestjs/common';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { ayniKisiMi, farkliKisiOlmali } from '../common/four-eyes.util';
import { BULGU, BULGU_GRUBU, BulguAyarlari, BulguBaglami, BulguIslemi, gozetimGerekli, icerikDuzenlenebilir, sunulanIslemler } from './finding-workflow';

const kisi = (id: string, rol: any) => ({ ...rolKullanicisi(rol), id });
const MUFETTIS = kisi('mufettis', ROL.MUFETTIS);
const GOZETMEN = kisi('gozetmen', ROL.GOZETIM);
const MUDUR = kisi('mudur', ROL.TEFTIS_MUDURU);
const ADMIN = kisi('admin', ROL.SISTEM_YONETICISI);
const BIRIM = kisi('birim', ROL.BIRIM);

const AYAR: BulguAyarlari = { requireManagerApprovalForNotification: true, criticalHighCloseMinRole: 'AUDIT_MANAGER' };
const baglam = (ek: Partial<BulguBaglami> = {}): BulguBaglami => ({
    durum: BULGU.TASLAK, denetimTamam: false, gonderenId: 'mufettis', risk: 'Orta', tebligEdildi: false, denetimdeGiderildi: false, hazirlayanlar: ['mufettis'], gozetimiOnaylayanId: null,
    gozetimSorumlulari: ['gozetmen'], onaylayanlar: ['mudur'], silmeOnaylayanlar: ['mudur'], silmeTalepEdenId: null, eksikAlanlar: [],
    acikAksiyon: 0, bekleyenItiraz: false, bekleyenSureTalebi: false, birimVar: true, terminVar: true, ...ek,
});
const bul = (islem: BulguIslemi, b: BulguBaglami, k: any, ayar = AYAR) => sunulanIslemler(b, k, ayar).find(i => i.islem === islem);
const engeli = (islem: BulguIslemi, b: BulguBaglami, k: any, ayar = AYAR) => {
    const bulunan = bul(islem, b, k, ayar);
    return bulunan ? bulunan.engel : 'SUNULMUYOR';
};

describe('dört göz yardımcıları', () => {
    it('aynı kişiyi, kimliği belirsiz kişiyi reddeder; farklı kişiyi geçirir', () => {
        expect(() => farkliKisiOlmali(['a', null], 'a', 'olmaz')).toThrow(ForbiddenException);
        expect(() => farkliKisiOlmali(['a'], undefined, 'olmaz')).toThrow('olmaz');
        expect(() => farkliKisiOlmali([null, undefined, 'a'], 'b', 'olmaz')).not.toThrow();
        expect(ayniKisiMi([null], null)).toBe(false);
    });
});

describe('bulgu akışı', () => {
    it('gözetim sorumlusu varsa önce ona, yoksa ya da bulguyu o hazırladıysa doğrudan müdüre gider', () => {
        expect(bul('GOZETIME_GONDER', baglam(), MUFETTIS)).toBeTruthy();
        expect(bul('MUDURE_GONDER', baglam(), MUFETTIS)).toBeUndefined();
        for (const ek of [{ gozetimSorumlulari: [] }, { gozetimSorumlulari: ['mufettis'] }, { gozetimSorumlulari: ['mudur'] }]) {
            expect(bul('GOZETIME_GONDER', baglam(ek), MUFETTIS)).toBeUndefined();
            expect(bul('MUDURE_GONDER', baglam(ek), MUFETTIS)).toBeTruthy();
        }
        expect(gozetimGerekli(baglam({ gozetimSorumlulari: ['mudur'], onaylayanlar: ['mudur', 'mudur2'] }))).toBe(true);
    });

    it('eksik bilgiyle ya da başka onaylayan yokken onaya gönderilemez', () => {
        expect(engeli('GOZETIME_GONDER', baglam({ eksikAlanlar: ['kök neden'] }), MUFETTIS)).toContain('kök neden');
        expect(engeli('MUDURE_GONDER', baglam({ gozetimSorumlulari: [], hazirlayanlar: ['mudur'] }), MUDUR)).toBe('Bu bulguyu onaylayabilecek başka yetkili yok.');
    });

    it('gözetim onayını hazırlayan veremez', () => {
        const b = baglam({ durum: BULGU.GOZETIMDE });
        expect(engeli('GOZETIM_ONAY', b, GOZETMEN)).toBeNull();
        expect(engeli('GOZETIM_ONAY', { ...b, hazirlayanlar: ['mufettis', 'gozetmen'] }, GOZETMEN)).toBe('Kendi hazırladığınız bulguya gözetim onayı veremezsiniz.');
        expect(engeli('GOZETIM_IADE', { ...b, hazirlayanlar: ['gozetmen'] }, GOZETMEN)).toBeTruthy();
        expect(bul('GOZETIM_ONAY', b, MUFETTIS)).toBeUndefined();
        expect(engeli('GOZETIM_ONAY', { ...b, gozetimSorumlulari: ['mufettis2'] }, kisi('mufettis2', ROL.MUFETTIS))).toBeNull();
    });

    it('tek müdür gözetim onayını verip akışı kilitleyemez', () => {
        const b = baglam({ durum: BULGU.GOZETIMDE });
        expect(engeli('GOZETIM_ONAY', b, { ...GOZETMEN, id: 'mudur' })).toContain('başka yetkili yok');
    });

    it('müdür onayını hazırlayan ya da gözetim onayını veren veremez', () => {
        const b = baglam({ durum: BULGU.MUDURDE, onaylayanlar: ['mudur', 'mudur2'] });
        const mesaj = 'Hazırladığınız ya da gözetim onayını verdiğiniz bulguyu siz onaylayamazsınız.';
        expect(engeli('MUDUR_ONAY', b, MUDUR)).toBeNull();
        expect(engeli('MUDUR_ONAY', { ...b, hazirlayanlar: ['mudur'] }, MUDUR)).toBe(mesaj);
        expect(engeli('MUDUR_ONAY', { ...b, gozetimiOnaylayanId: 'mudur' }, MUDUR)).toBe(mesaj);
        expect(bul('MUDUR_ONAY', b, GOZETMEN)).toBeUndefined();
        expect(bul('MUDUR_ONAY', { ...b, durum: BULGU.TASLAK }, MUDUR)).toBeUndefined();
    });

    it('tebliğ yalnızca onaylanmış bulguda yapılır', () => {
        for (const durum of [BULGU.TASLAK, BULGU.GOZETIMDE, BULGU.MUDURDE, BULGU.REVIZYON, BULGU.TAMAMLANDI]) {
            expect(bul('TEBLIG_ET', baglam({ durum }), MUDUR)).toBeUndefined();
        }
        expect(engeli('TEBLIG_ET', baglam({ durum: BULGU.TEBLIGE_HAZIR }), MUFETTIS)).toBeNull();
        expect(engeli('TEBLIG_ET', baglam({ durum: BULGU.TEBLIGE_HAZIR, birimVar: false }), MUFETTIS)).toContain('sorumlu birimi');
    });

    it('itiraza karar verilmeden ve risk kabulü talebi sonuçlanmadan bulgu takibe alınamaz, kapatılamaz', () => {
        const b = baglam({ durum: BULGU.BIRIM_YANITLADI, tebligEdildi: true, bekleyenItiraz: true });
        for (const islem of ['TAKIBE_AL', 'KAPAT'] as BulguIslemi[]) {
            expect(engeli(islem, b, MUDUR)).toBe('Birimin itirazına henüz karar verilmedi. Önce itirazı değerlendirin.');
            expect(engeli(islem, { ...b, bekleyenItiraz: false, bekleyenKabul: true }, MUDUR)).toContain('risk kabulü talebi');
        }
    });

    it('birimden yeniden yanıt beklenen bulgu iç onaya gönderilemez, yanıt süresi dolunca gerekçeyle takibe alınır; müfettişin düzelteceği bulgu takibe alınamaz', () => {
        const b = baglam({ durum: BULGU.TEBLIG_EDILDI, tebligEdildi: true });
        expect(bul('GOZETIME_GONDER', b, MUFETTIS)).toBeUndefined();
        expect(bul('SILME_TALEBI', b, MUDUR)).toBeUndefined();
        expect(engeli('TAKIBE_AL', { ...b, yanitBekleniyor: new Date('2027-01-12T09:00:00Z') }, MUFETTIS)).toBe('Birimin yanıt süresi 12.01.2027 tarihinde doluyor.');
        expect(bul('TAKIBE_AL', b, MUFETTIS)).toMatchObject({ engel: null, not: { zorunlu: true } });
        expect(bul('TAKIBE_AL', baglam({ durum: BULGU.REVIZYON }), MUFETTIS)).toBeUndefined();
    });

    it('kritik ve yüksek riskli bulguyu ayardaki rol ve hazırlayandan başkası kapatır', () => {
        const b = baglam({ durum: BULGU.DOGRULAMADA, tebligEdildi: true, risk: 'Kritik', acikAksiyon: 2 });
        const gozetmenAyari: BulguAyarlari = { ...AYAR, criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' };
        expect(engeli('KAPAT', b, MUFETTIS)).toContain('yalnızca müdür');
        expect(engeli('KAPAT', b, GOZETMEN)).toContain('yalnızca müdür');
        expect(engeli('KAPAT', b, GOZETMEN, gozetmenAyari)).toBeNull();
        expect(engeli('KAPAT', b, MUDUR)).toBeNull();
        expect(engeli('KAPAT', { ...b, hazirlayanlar: ['mudur'] }, MUDUR)).toContain('Kendi hazırladığınız');
        expect(engeli('KAPAT', { ...b, risk: 'Düşük' }, MUFETTIS)).toBeNull();
        expect(engeli('KAPAT', { ...b, terminVar: false }, MUDUR)).toContain('Termin');
    });

    it('açık aksiyonu olan yanıtlanmış bulgu kapatılamaz, takibe alınır', () => {
        const b = baglam({ durum: BULGU.BIRIM_YANITLADI, tebligEdildi: true, acikAksiyon: 1 });
        expect(bul('KAPAT', b, MUDUR)).toBeUndefined();
        expect(engeli('TAKIBE_AL', b, MUFETTIS)).toBeNull();
    });

    it('silme talebini açan onaylayamaz; tebliğ edilmiş bulgu silinemez', () => {
        const bekleyen = baglam({ durum: BULGU.SILME_ONAYINDA, silmeTalepEdenId: 'mudur' });
        expect(engeli('SILME_ONAY', bekleyen, MUDUR)).toBe('Kendi silme talebinizi onaylayamazsınız.');
        expect(engeli('SILME_ONAY', { ...bekleyen, silmeTalepEdenId: 'mufettis' }, MUDUR)).toBeNull();
        expect(engeli('SILME_TALEBI', baglam(), MUDUR)).toContain('başka yetkili');
        expect(bul('SILME_TALEBI', baglam({ durum: BULGU.TAKIPTE, tebligEdildi: true }), MUDUR)).toBeUndefined();
    });

    it('onaydaki bulguyu yalnızca gönderen geri çeker', () => {
        for (const durum of [BULGU.GOZETIMDE, BULGU.MUDURDE]) {
            expect(engeli('GERI_CEK', baglam({ durum }), MUFETTIS)).toBeNull();
            expect(bul('GERI_CEK', baglam({ durum }), GOZETMEN)).toBeUndefined();
        }
        expect(bul('GERI_CEK', baglam({ durum: BULGU.TEBLIGE_HAZIR }), MUFETTIS)).toBeUndefined();
    });

    it('silme talebini açan geri çeker, reddi başkası verir', () => {
        const b = baglam({ durum: BULGU.SILME_ONAYINDA, silmeTalepEdenId: 'mudur' });
        expect(bul('SILME_GERI_CEK', b, MUDUR)).toBeTruthy();
        expect(bul('SILME_RED', b, MUDUR)).toBeUndefined();
        expect(bul('SILME_GERI_CEK', { ...b, silmeTalepEdenId: 'mufettis' }, MUDUR)).toBeUndefined();
    });

    it('tebliği müdür gerekçeyle geri alır; denetim tamamlandıysa önce denetim yeniden açılır', () => {
        const b = baglam({ durum: BULGU.TAKIPTE, tebligEdildi: true });
        expect(bul('TEBLIGI_GERI_AL', b, MUFETTIS)).toBeUndefined();
        expect(bul('TEBLIGI_GERI_AL', b, MUDUR)?.not).toMatchObject({ zorunlu: true, enAz: 10 });
        expect(engeli('TEBLIGI_GERI_AL', { ...b, denetimTamam: true }, MUDUR)).toContain('Önce denetimi yeniden açın');
        expect(bul('TEBLIGI_GERI_AL', baglam({ durum: BULGU.REVIZYON }), MUDUR)).toBeUndefined();
    });

    it('birim yanıtı gerekçeyle iade edilir; itiraz beklerken edilemez', () => {
        const b = baglam({ durum: BULGU.BIRIM_YANITLADI, tebligEdildi: true });
        expect(engeli('YANITI_IADE_ET', b, MUFETTIS)).toBeNull();
        expect(engeli('YANITI_IADE_ET', { ...b, bekleyenItiraz: true }, MUFETTIS)).toContain('itirazı');
    });

    it('sonuçlanan bulguyu müdür yeniden açar, başka işlem kalmaz; sistem yöneticisi ve birim hiçbir işlem görmez', () => {
        for (const durum of [BULGU.TAMAMLANDI, BULGU.RISK_KABUL, BULGU.DENETIMDE_GIDERILDI, BULGU.SILINDI]) {
            expect(sunulanIslemler(baglam({ durum, tebligEdildi: true, denetimTamam: true }), MUDUR, AYAR).map(i => i.islem)).toEqual(durum === BULGU.SILINDI ? [] : ['YENIDEN_AC']);
            expect(sunulanIslemler(baglam({ durum, tebligEdildi: true }), MUFETTIS, AYAR)).toEqual([]);
        }
        expect(engeli('YENIDEN_AC', baglam({ durum: BULGU.DENETIMDE_GIDERILDI, denetimTamam: true }), MUDUR)).toContain('Önce denetimi');
        for (const durum of Object.values(BULGU)) {
            expect(sunulanIslemler(baglam({ durum }), ADMIN, AYAR)).toEqual([]);
            expect(sunulanIslemler(baglam({ durum }), BIRIM, AYAR)).toEqual([]);
        }
    });

    it('içerik yalnızca taslakta ve tebliğ öncesi revizyonda değişir', () => {
        expect(icerikDuzenlenebilir({ status: BULGU.TASLAK, notificationDate: null })).toBe(true);
        expect(icerikDuzenlenebilir({ status: BULGU.REVIZYON, notificationDate: null })).toBe(true);
        expect(icerikDuzenlenebilir({ status: BULGU.REVIZYON, notificationDate: new Date() })).toBe(false);
        expect(icerikDuzenlenebilir({ status: BULGU.MUDURDE, notificationDate: null })).toBe(false);
    });
});

describe('ekrandaki durum adları', () => {
    it('frontend/lib/finding-status.ts sunucudaki adları aynen taşır', () => {
        const metin = readFileSync(join(__dirname, '../../../frontend/lib/finding-status.ts'), 'utf8');
        const govde = metin.slice(metin.indexOf('export const BULGU = {'), metin.indexOf('} as const'));
        const ekrandaki = Object.fromEntries([...govde.matchAll(/(\w+): '([^']+)'/g)].map(e => [e[1], e[2]]));
        expect(ekrandaki).toEqual(BULGU);
    });

    it('sayı kartlarının grupları iki tarafta aynıdır ve her durum tek gruptadır', () => {
        const grup = (yol: string) => readFileSync(join(__dirname, yol), 'utf8').match(/export const BULGU_GRUBU = \{[^}]*\}/)?.[0];
        expect(grup('../../../frontend/lib/finding-status.ts')).toBe(grup('finding-workflow.ts'));
        expect(Object.values(BULGU_GRUBU).flat().sort()).toEqual(Object.values(BULGU).filter(d => d !== BULGU.SILINDI).sort());
    });
});
