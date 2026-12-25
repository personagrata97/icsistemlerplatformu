import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';
import { KAGIT, KagitBaglami, kagitAkisi } from './kagit-akisi';

const baglam = (ek: Partial<KagitBaglami> = {}): KagitBaglami => ({
    durum: KAGIT.TASLAK, raporEki: false, denetimAcik: true, gorevliler: ['hazirlayan', 'uye', 'gozetim'], gozetimSorumlulari: ['gozetim'], hazirlayanlar: ['hazirlayan'],
    gozdenGecirenId: null, kilitleyen: null, orneklem: null, bulgu: null, ...ek,
});
const kisi = (id: string, rol: string = ROL.MUFETTIS) => rolKullanicisi(rol, { id });
const islemler = (b: KagitBaglami, k: any) => kagitAkisi.sunulan(b, k, null).map(i => i.islem).sort();

describe('Çalışma kâğıdı akışı', () => {
    it('hazırlayan düzenler ve siler; kendi çalışmasını gözden geçiremez, onaylayamaz, revizyon isteyemez', () => {
        expect(islemler(baglam(), kisi('hazirlayan'))).toEqual(['DUZENLEMEYE_AL', 'SIL', 'YENI_SURUM']);
        expect(islemler(baglam({ durum: KAGIT.INCELENDI }), kisi('hazirlayan', ROL.TEFTIS_MUDURU))).toEqual([]);
    });

    it('sonraki sürümü yükleyen de hazırlayan sayılır', () => {
        const b = baglam({ hazirlayanlar: ['hazirlayan', 'uye'] });
        expect(islemler(b, kisi('uye'))).not.toContain('GOZDEN_GECIR');
        expect(islemler({ ...b, durum: KAGIT.INCELENDI, hazirlayanlar: ['uye', 'gozetim'] }, kisi('gozetim'))).not.toContain('ONAYLA');
    });

    it('gözetim sorumlusu müfettiş rolünde de olsa onaylar; aynı roldeki ekip üyesi onaylayamaz', () => {
        const b = baglam({ durum: KAGIT.INCELENDI, gozdenGecirenId: 'uye' });
        expect(islemler(b, kisi('gozetim'))).toContain('ONAYLA');
        expect(islemler(b, kisi('uye'))).not.toContain('ONAYLA');
    });

    it('üç kişilik ekipte gözden geçirme ile onay ayrı kişilerden alınır, iki kişilik ekipte doğrudan onaylanır', () => {
        expect(islemler(baglam(), kisi('gozetim'))).not.toContain('GOZDEN_GECIR');
        expect(islemler(baglam(), kisi('gozetim'))).not.toContain('ONAYLA');
        expect(islemler(baglam({ gorevliler: ['hazirlayan', 'gozetim'] }), kisi('gozetim'))).toContain('ONAYLA');
        const b = baglam({ durum: KAGIT.INCELENDI, gozdenGecirenId: 'mudur' });
        expect(() => kagitAkisi.denetle('ONAYLA', b, kisi('mudur', ROL.TEFTIS_MUDURU), null, undefined, 'Kâğıt')).toThrow('başka bir yetkili onaylar');
    });

    it('düzenlenen kâğıda yalnızca düzenleyen dosya yükler, kimse karar veremez; kilidi düzenleyen ya da gözetim kaldırır', () => {
        const b = baglam({ kilitleyen: { id: 'uye', ad: 'Mert' } });
        expect(kagitAkisi.engel('YENI_SURUM', b, kisi('hazirlayan'), null)).toContain('Mert');
        expect(kagitAkisi.engel('YENI_SURUM', b, kisi('uye'), null)).toBeNull();
        expect(kagitAkisi.engel('REVIZYON_ISTE', b, kisi('gozetim'), null)).toContain('Mert');
        expect([kisi('uye'), kisi('gozetim'), kisi('mudur', ROL.TEFTIS_MUDURU), kisi('hazirlayan')].map(k => islemler(b, k).includes('DUZENLEMEYI_BIRAK'))).toEqual([true, true, true, false]);
    });

    it('denetimde görevli olmayan müfettiş ve sonuçlanmış denetimde herkes yalnızca okur', () => {
        expect(islemler(baglam(), kisi('baska'))).toEqual([]);
        for (const id of ['hazirlayan', 'uye', 'gozetim']) expect(islemler(baglam({ denetimAcik: false }), kisi(id))).toEqual([]);
    });

    it('onaylı kâğıt, örneklem evreni ve bulgunun dayandığı kâğıt silinemez', () => {
        expect(islemler(baglam({ durum: KAGIT.ONAYLANDI }), kisi('hazirlayan'))).toEqual([]);
        expect(kagitAkisi.engel('SIL', baglam({ orneklem: 'Kadıköy' }), kisi('hazirlayan'), null)).toContain('Kadıköy');
        expect(kagitAkisi.engel('SIL', baglam({ bulgu: 'KAD-2026-001' }), kisi('hazirlayan'), null)).toContain('KAD-2026-001');
    });

    it('onaylı kâğıdı gözetim yeniden açar; denetim kapandıysa açılamaz', () => {
        const b = baglam({ durum: KAGIT.ONAYLANDI });
        expect(islemler(b, kisi('gozetim'))).toEqual(['YENIDEN_AC']);
        expect(islemler({ ...b, denetimAcik: false }, kisi('gozetim'))).toEqual([]);
        expect(() => kagitAkisi.denetle('YENIDEN_AC', b, kisi('gozetim'), null, 'kısa', 'Kâğıt')).toThrow();
    });

    it('rapor eki akışa girmez, yalnızca silinebilir', () => {
        expect(islemler(baglam({ raporEki: true }), kisi('hazirlayan'))).toEqual(['SIL']);
        expect(islemler(baglam({ raporEki: true }), kisi('uye'))).toEqual([]);
    });
});
