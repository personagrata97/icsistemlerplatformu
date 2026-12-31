import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { BIRIM_SAYFALARI, birimAdresi, birimKoku, birimSayfasi, gorunenMenu, MODULLER, SAYFA_SEKMELERI, sayfaBul, sayfaYetkisi, modulBul } from '../../../frontend/lib/navigation';

const FE = join(__dirname, '../../../frontend');
const dosyalar = (dizin: string): string[] => readdirSync(dizin).flatMap(ad => {
    const yol = join(dizin, ad);
    return statSync(yol).isDirectory() ? dosyalar(yol) : /\.tsx?$/.test(ad) ? [yol] : [];
});
const yollar = dosyalar(join(FE, 'app')).filter(d => d.endsWith('page.tsx')).map(d => relative(join(FE, 'app'), d).replace(/\/?page\.tsx$/, '').replace(/^/, '/'))
    // Birim ekranının bütün sayfaları tek dosyadan açılır.
    .flatMap(y => (y.endsWith('/[[...yol]]') ? Object.keys(BIRIM_SAYFALARI).map(s => [y.replace('/[[...yol]]', ''), s].filter(Boolean).join('/')) : [y]));
/** Modül çerçevesi dışında açılan sayfalar */
const CERCEVESIZ = ['/', '/login', '/ethics'];
const tanimlar = Object.values(MODULLER).flatMap(m => [...m.menu.flatMap(g => g.ogeler).map(o => [o.href, o] as const), ...Object.entries(m.digerSayfalar)]);

/** Ekranın adı, simgesi ve açıklaması yalnızca frontend/lib/navigation.ts içinde yazılır. */
describe('Ekran adları', () => {
    it('her sayfanın adı ve açıklaması tanımlıdır', () => {
        expect(yollar.length).toBeGreaterThan(60);
        expect(yollar.filter(y => !CERCEVESIZ.includes(y) && !sayfaBul(y.replace('[unitId]', '[id]')))).toEqual([]);
    });

    it('tanımlanan her sayfa gerçekten vardır', () => {
        const var_ = yollar.map(y => y.replace('[unitId]', '[id]'));
        expect(tanimlar.map(([y]) => y).filter(y => !var_.includes(y))).toEqual([]);
        expect(Object.values(SAYFA_SEKMELERI).flat().map(s => s.id).filter(y => !var_.includes(y))).toEqual([]);
    });

    it('açıklamalar kısa ve yalındır', () => {
        const kalip = /[.!:]$|&|\b(merkezi|anlık|canlı|yönetimi|entegre|kapsamlı|akıllı|bütüncül|sunar|sağlar)(?![a-zçğıöşü])|(malı|meli|makta|mekte)dır/i;
        expect(tanimlar.filter(([, s]) => s.aciklama.length > 60 || s.aciklama.length < 8 || kalip.test(s.aciklama) || s.aciklama === s.ad).map(([y, s]) => `${y}: ${s.aciklama}`)).toEqual([]);
    });

    it('bir modülde iki sayfa aynı adı taşımaz', () => {
        for (const m of Object.values(MODULLER)) {
            const adlar = [...m.menu.flatMap(g => g.ogeler), ...Object.values(m.digerSayfalar)].map(s => s.ad);
            expect(adlar.filter((a, i) => adlar.indexOf(a) !== i)).toEqual([]);
        }
    });

    it('sayfalar kendi adını yazmaz', () => {
        const hatalar = ['app', 'components'].flatMap(d => dosyalar(join(FE, d))).filter(d => !d.endsWith('ModuleShell.tsx') && /PageHeader\b|document\.title|<h1/.test(readFileSync(d, 'utf8'))).map(d => relative(FE, d));
        expect(hatalar.filter(h => !/ModuleHeader|InvestigationReportSection|app\/(page|login|ethics|error|global-error|not-found)/.test(h))).toEqual([]);
    });

    it('alt sayfa üst sayfanın yetkisini kaybetmez', () => {
        const yetki = (y: string) => sayfaYetkisi(modulBul(y), y);
        expect(yetki('/audit/staff/skills')).toEqual(['AUDIT:STAFF_MANAGE', 'AUDIT:FINDING_SUPERVISE']);
        expect(yetki('/audit/staff/timesheet')).toEqual(['AUDIT:STAFF_MANAGE']);
        expect(yetki('/audit/logs')).toEqual(['AUDIT:LOG_VIEW']);
        expect(yetki('/audit/findings/abc')).toEqual(['AUDIT:VIEW']);
        expect(yetki('/audit/trash')).toEqual(['AUDIT:DELETE_APPROVE']);
        expect(yetki('/control/birimimiz/audits')).toEqual(['AUDIT:UNIT_RESPOND']);
    });

    describe('birim ekranı', () => {
        const yetkileri = (...kodlar: string[]) => (...istenen: string[]) => istenen.some(k => kodlar.includes(k));
        const BIRIM = ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND'];
        const birim = yetkileri(...BIRIM), risk = yetkileri('RISK:VIEW', ...BIRIM), mufettis = yetkileri('AUDIT:VIEW', 'CONTROL:VIEW', ...BIRIM);
        const birimimiz = (modul: Parameters<typeof gorunenMenu>[0], y: typeof birim) => gorunenMenu(modul, y).find(g => g.ad === 'Birimimiz')?.ogeler.map(o => o.href) ?? [];

        it('iç sistemler çalışanı birimine gelen kayıtları tek bir modülde görür, birim çalışanı kendi ekranında', () => {
            expect(birimimiz('portal', birim)).toContain('/portal/belge-talepleri');
            expect(birimimiz('risk', risk)).toContain('/risk/birimimiz');
            expect(gorunenMenu('portal', risk)).toEqual([]);
            expect(birimimiz('audit', mufettis)).toHaveLength(5);
            expect(birimimiz('control', mufettis)).toEqual([]);
            expect(birimimiz('risk', yetkileri('RISK:VIEW'))).toEqual([]);
        });

        it('yalnızca etik bildirimleri gören kişiye Çalışma Alanım değil Bilgilerim açılır', () => {
            const sayfalari = (...y: string[]) => gorunenMenu('audit', yetkileri(...y)).flatMap(g => g.ogeler.map(o => o.href));
            expect(sayfalari('ETHICS:VIEW_ALL')).toEqual(['/audit/ethics', '/audit/my-info']);
            expect(sayfalari('ETHICS:VIEW_ASSIGNED', 'AUDIT:VIEW')).toContain('/audit/profile');
            expect(sayfalari('ETHICS:VIEW_ASSIGNED', 'AUDIT:VIEW')).not.toContain('/audit/my-info');
        });

        it('bildirimdeki bağlantı herkeste kendi ekranına gider', () => {
            expect(birimKoku(birim)).toBe('/portal');
            expect(birimAdresi('/portal/TEFTIS/f1', birim)).toBeNull();
            expect(birimAdresi('/portal/TEFTIS/f1', risk)).toBe('/risk/birimimiz/TEFTIS/f1');
            expect(birimAdresi('/portal', risk)).toBe('/risk/birimimiz');
            expect(birimAdresi('/portal/profile', risk)).toBe('/risk/profile');
            expect(birimAdresi('/control/birimimiz/audits', risk)).toBe('/risk/birimimiz/audits');
            expect(birimAdresi('/risk/birimimiz/audits', risk)).toBeNull();
            expect(birimAdresi('/portalx', risk)).toBeNull();
        });

        it('adres sayfasını bulur, tanımsız adres açılmaz', () => {
            expect(birimSayfasi([])).toBe('');
            expect(birimSayfasi(['risk-kabulleri', '1'])).toBe('risk-kabulleri/[id]');
            expect(birimSayfasi(['KONTROL', '1'])).toBe('[kaynak]/[id]');
            expect(birimSayfasi(['BASKA', '1'])).toBeNull();
            expect(birimSayfasi(['audits', '1'])).toBeNull();
        });
    });
});
