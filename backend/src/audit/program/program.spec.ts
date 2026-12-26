import { readFileSync } from 'fs';
import { join } from 'path';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';
import { DENETIM } from '../denetim-durumu';
import { ADIM, ADIM_AKISI, ADIM_ISLEMLERI, AdimBaglami, PROGRAM, PROGRAM_AKISI, PROGRAM_ISLEMLERI, ProgramBaglami } from './program-akisi';
import { ProgramService } from './program.service';

const kisi = (id: string, rol: any) => rolKullanicisi(rol, { id, displayName: id });
const MUFETTIS = kisi('mufettis', ROL.MUFETTIS);
const BASKA = kisi('baska', ROL.MUFETTIS);
const GOZETMEN = kisi('gozetmen', ROL.GOZETIM);
const MUDUR = kisi('mudur', ROL.TEFTIS_MUDURU);
const ADMIN = kisi('admin', ROL.SISTEM_YONETICISI);
const BIRIM = kisi('birim', ROL.BIRIM);

const program = (ek: Partial<ProgramBaglami> = {}): ProgramBaglami => ({
    durum: PROGRAM.TASLAK, denetimAcik: true, adimSayisi: 2, baslananAdim: 0, hazirlayanlar: ['mufettis'], gonderenId: null, kontrolEdenId: null,
    gorevliler: ['mufettis', 'gozetmen'], gozetimSorumlulari: ['gozetmen'], onaylayanlar: ['mudur'], ...ek,
});
const adim = (ek: Partial<AdimBaglami> = {}): AdimBaglami => ({
    durum: ADIM.SURUYOR, denetimDurumu: DENETIM.SAHADA, kontrolTesti: false, sonuc: 'Başarılı', degerlendirme: 'İncelendi.', tasarimEtkinligi: null, isleyisEtkinligi: null,
    calisanlar: ['mufettis'], gonderenId: null, gorevliler: ['mufettis', 'gozetmen'], gozetimSorumlulari: ['gozetmen'], onaylayanlar: ['gozetmen', 'mudur'], ...ek,
});
const pAdlar = (b: ProgramBaglami, k: any) => PROGRAM_AKISI.sunulan(b, k, null).map(i => i.islem).sort();
const pEngel = (b: ProgramBaglami, k: any, islem: string) => PROGRAM_AKISI.sunulan(b, k, null).find(i => i.islem === islem)?.engel;
const aAdlar = (b: AdimBaglami, k: any) => ADIM_AKISI.sunulan(b, k, null).map(i => i.islem).sort();
const aEngel = (b: AdimBaglami, k: any, islem = 'ONAYA_GONDER') => ADIM_AKISI.sunulan(b, k, null).find(i => i.islem === islem)?.engel;

describe('çalışma programı akışı', () => {
    it('gözetim sorumlusu varsa gözetime, yoksa doğrudan müdüre gider', () => {
        expect(pAdlar(program(), MUFETTIS)).toEqual(['GOZETIME_GONDER', 'SIL']);
        expect(pAdlar(program({ gozetimSorumlulari: [] }), MUFETTIS)).toEqual(['MUDURE_GONDER', 'SIL']);
        expect(pAdlar(program(), GOZETMEN)).toContain('MUDURE_GONDER');
    });

    it('boş program gönderilemez, sonucu girilmiş program silinemez', () => {
        expect(pEngel(program({ adimSayisi: 0 }), MUFETTIS, 'GOZETIME_GONDER')).toContain('en az bir test adımı');
        expect(pEngel(program({ onaylayanlar: [] }), MUFETTIS, 'MUDURE_GONDER')).toContain('başka bir yetkili yok');
        expect(pEngel(program({ baslananAdim: 1 }), MUFETTIS, 'SIL')).toContain('silinemez');
    });

    it('hazırlayan gözetim onayı, hazırlayan ve kontrol eden müdür onayı veremez', () => {
        const kontrol = program({ durum: PROGRAM.KONTROLDE, gonderenId: 'mufettis' });
        expect(pEngel(kontrol, GOZETMEN, 'GOZETIM_ONAY')).toBeNull();
        expect(pEngel({ ...kontrol, hazirlayanlar: ['gozetmen'] }, GOZETMEN, 'GOZETIM_ONAY')).toContain('Kendi hazırladığınız');
        expect(pAdlar(kontrol, MUDUR)).not.toContain('MUDUR_ONAY');
        const onay = program({ durum: PROGRAM.MUDURDE, kontrolEdenId: 'gozetmen', gonderenId: 'mufettis' });
        expect(pEngel(onay, MUDUR, 'MUDUR_ONAY')).toBeNull();
        expect(pEngel({ ...onay, kontrolEdenId: 'mudur' }, MUDUR, 'MUDUR_ONAY')).toContain('onaylayamazsınız');
        expect(pAdlar(onay, MUFETTIS)).toEqual(['GERI_CEK']);
        expect(pAdlar(onay, BASKA)).toEqual([]);
    });

    it('onaylı program ancak gerekçeyle revizyona alınır; denetim kapanınca hiçbir işlem kalmaz', () => {
        expect(pAdlar(program({ durum: PROGRAM.ONAYLANDI }), MUFETTIS)).toEqual(['REVIZYONA_AL']);
        expect(() => PROGRAM_AKISI.denetle('REVIZYONA_AL', program({ durum: PROGRAM.ONAYLANDI }), MUFETTIS, null, 'kısa', 'Programın')).toThrow('en az 10 karakter');
        for (const durum of Object.values(PROGRAM)) {
            for (const k of [MUFETTIS, GOZETMEN, MUDUR]) expect(pAdlar(program({ durum, denetimAcik: false, gonderenId: k.id }), k)).toEqual([]);
            for (const k of [ADMIN, BIRIM, BASKA]) expect(pAdlar(program({ durum }), k)).toEqual([]);
        }
    });
});

describe('test adımı akışı', () => {
    it('eksik ya da çelişkili sonuç onaya gönderilemez', () => {
        expect(aEngel(adim(), MUFETTIS)).toBeNull();
        expect(aEngel(adim({ sonuc: null }), MUFETTIS)).toContain('test sonucunu seçin');
        expect(aEngel(adim({ degerlendirme: ' ' }), MUFETTIS)).toContain('ulaşılan sonucu yazın');
        expect(aEngel(adim({ kontrolTesti: true }), MUFETTIS)).toContain('tasarım ve işleyiş');
        expect(aEngel(adim({ kontrolTesti: true, sonuc: 'Uygulanamadı' }), MUFETTIS)).toBeNull();
        expect(aEngel(adim({ kontrolTesti: true, tasarimEtkinligi: 'Etkin', isleyisEtkinligi: 'Etkin Değil' }), MUFETTIS)).toContain('başarılı sayılamaz');
        expect(aEngel(adim({ onaylayanlar: ['mufettis'] }), MUFETTIS)).toContain('başka bir yetkili yok');
    });

    it('çalışan kendi adımını onaylayamaz; revizyon gerekçelidir', () => {
        const onay = adim({ durum: ADIM.ONAYDA, gonderenId: 'mufettis' });
        expect(aAdlar(onay, MUFETTIS)).toEqual(['GERI_CEK']);
        expect(aEngel(onay, GOZETMEN, 'ONAYLA')).toBeNull();
        expect(aEngel({ ...onay, calisanlar: ['gozetmen'] }, GOZETMEN, 'ONAYLA')).toContain('Kendi çalıştığınız');
        expect(aAdlar({ ...onay, calisanlar: ['gozetmen'] }, GOZETMEN)).not.toContain('REVIZYON_ISTE');
        expect(aAdlar({ ...onay, gozetimSorumlulari: ['baska'] }, BASKA)).toEqual(['ONAYLA', 'REVIZYON_ISTE']);
        expect(() => ADIM_AKISI.denetle('REVIZYON_ISTE', onay, GOZETMEN, null, ' ', 'Adımın')).toThrow('Revizyon gerekçesi zorunludur');
    });

    it('sahada olmayan denetimde ve görevi olmayan kişide işlem yoktur', () => {
        for (const durum of Object.values(ADIM)) {
            for (const denetimDurumu of [DENETIM.PLANLANDI, DENETIM.MUDURDE, DENETIM.TAMAMLANDI]) expect(aAdlar(adim({ durum, denetimDurumu, gonderenId: 'mufettis' }), MUFETTIS)).toEqual([]);
            for (const k of [ADMIN, BIRIM, BASKA]) expect(aAdlar(adim({ durum }), k)).toEqual([]);
        }
    });

    it('arayüz aynı durum, sonuç ve işlem adlarını kullanır', () => {
        const oku = (yol: string) => readFileSync(join(__dirname, yol), 'utf8');
        const sabitler = (m: string) => m.slice(m.indexOf('export const PROGRAM ='), m.indexOf('\n', m.indexOf('export const ETKINLIK')));
        const arayuz = oku('../../../../frontend/lib/calisma-programi.ts');
        expect(sabitler(arayuz)).toBe(sabitler(oku('program-akisi.ts')));
        const tur = (ad: string) => [...arayuz.slice(arayuz.indexOf(`export type ${ad}`)).split(';')[0].matchAll(/'([A-Z_]+)'/g)].map(m => m[1]).sort();
        expect(tur('ProgramIslemi')).toEqual(Object.keys(PROGRAM_ISLEMLERI).sort());
        expect(tur('AdimIslemi')).toEqual(Object.keys(ADIM_ISLEMLERI).sort());
    });
});

describe('çalışma programı servisi', () => {
    let prisma: any; let servis: ProgramService; let denetim: any; let kayit: any;
    beforeEach(() => {
        denetim = {
            id: 'a1', auditCode: 'D-1', title: 'D', status: DENETIM.SAHADA, creatorId: 'mudur', supervisorId: 'gozetmen', auditableUnitId: 'b1', department: 'Operasyon',
            teamMembers: [{ userId: 'mufettis', rol: 'EKIP_UYESI' }, { userId: 'gozetmen', rol: 'GOZETIM' }],
        };
        kayit = {
            id: 's1', title: 'Adım', status: ADIM.SURUYOR, controlId: null, testResult: 'Başarılı', conclusion: 'x', testedById: 'mufettis', submittedById: null,
            program: { id: 'p1', auditId: 'a1', baslik: 'P', onayDurumu: PROGRAM.ONAYLANDI },
        };
        const yaz = () => jest.fn().mockResolvedValue({ count: 1 });
        prisma = {
            audit: { findFirst: jest.fn(async () => denetim) },
            auditTest: { findUnique: jest.fn(async () => kayit), updateMany: yaz(), deleteMany: yaz(), create: jest.fn(({ data }) => data) },
            auditProgram: { findUnique: jest.fn(async () => ({ ...kayit.program, steps: [] })) },
            auditSample: { findFirst: jest.fn().mockResolvedValue(null) },
            control: { findMany: jest.fn().mockResolvedValue([]) },
            evidence: { updateMany: yaz() }, notification: { createMany: jest.fn() },
            user: { findMany: jest.fn().mockResolvedValue([{ id: 'gozetmen' }, { id: 'mudur' }]) },
            $transaction: jest.fn(async (is: any) => (typeof is === 'function' ? is(prisma) : Promise.all(is))),
        };
        servis = new ProgramService(prisma, { createLog: jest.fn() } as any, { ilerlemeyiGuncelle: jest.fn() } as any, { ekle: jest.fn().mockResolvedValue({ id: 'k1', ad: 'K' }) } as any);
    });

    it('sonuç yalnızca sahada ve onaylı programda girilir', async () => {
        await servis.sonucKaydet('s1', { testResult: 'Başarılı', conclusion: 'y' }, MUFETTIS);
        expect(prisma.auditTest.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: 's1', status: ADIM.SURUYOR }, data: { testedById: 'mufettis' } });
        denetim.status = DENETIM.PLANLANDI;
        await expect(servis.sonucKaydet('s1', {}, MUFETTIS)).rejects.toThrow('saha çalışması başlayınca');
        denetim.status = DENETIM.SAHADA; kayit.program.onayDurumu = PROGRAM.TASLAK;
        await expect(servis.sonucKaydet('s1', {}, MUFETTIS)).rejects.toThrow('programı onaylanınca');
        await expect(servis.kanitEkle('s1', undefined, {}, MUFETTIS)).rejects.toThrow('programı onaylanınca');
        kayit.program.onayDurumu = PROGRAM.ONAYLANDI;
        await expect(servis.sonucKaydet('s1', {}, BASKA)).rejects.toThrow('görevli olanlar');
    });

    it('onaylanan adımda yalnızca başkasının kanıtı doğrulanır; araya giren değişiklik ezilmez', async () => {
        Object.assign(kayit, { status: ADIM.ONAYDA, submittedById: 'mufettis' });
        await servis.adimIslemi('s1', 'ONAYLA', undefined, GOZETMEN);
        expect(prisma.auditTest.updateMany.mock.calls[0][0].data).toMatchObject({ status: ADIM.ONAYLANDI, reviewerId: 'gozetmen' });
        expect(prisma.evidence.updateMany.mock.calls[0][0].where).toMatchObject({ kaynakId: 's1', yukleyenId: { not: 'gozetmen' } });
        prisma.auditTest.updateMany.mockResolvedValue({ count: 0 });
        await expect(servis.adimIslemi('s1', 'ONAYLA', undefined, GOZETMEN)).rejects.toThrow('bu sırada güncellendi');
    });

    it('onaylı program değişmez; ekip dışından sorumlu ve başka birimin kontrolü seçilemez', async () => {
        await expect(servis.adimEkle('p1', [{ title: 'Yeni' }], MUFETTIS)).rejects.toThrow('revizyona alın');
        kayit.program.onayDurumu = PROGRAM.TASLAK;
        await expect(servis.adimEkle('p1', [{ title: 'Yeni' }], MUFETTIS)).resolves.toEqual({ eklenen: 1 });
        await expect(servis.adimEkle('p1', [{ title: 'Yeni', assigneeId: 'baska' }], MUFETTIS)).rejects.toThrow('denetim ekibinden');
        await expect(servis.adimEkle('p1', [{ controlId: 'k9' }], MUFETTIS)).rejects.toThrow('birimin süreçlerinde bulunamadı');
    });

    it('çalışılmaya başlanan adım silinemez, görülemeyen denetim bulunamaz', async () => {
        kayit.program.onayDurumu = PROGRAM.REVIZYON;
        prisma.auditTest.deleteMany.mockResolvedValue({ count: 0 });
        await expect(servis.adimSil('s1', MUFETTIS)).rejects.toThrow('silinemez');
        prisma.audit.findFirst.mockResolvedValue(null);
        await expect(servis.listele('a1', MUFETTIS)).rejects.toMatchObject({ status: 404 });
    });
});
