import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { MODULLER, SAYFA_SEKMELERI, sayfaBul, sayfaYetkisi, modulBul } from '../../../frontend/lib/navigation';

const FE = join(__dirname, '../../../frontend');
const dosyalar = (dizin: string): string[] => readdirSync(dizin).flatMap(ad => {
    const yol = join(dizin, ad);
    return statSync(yol).isDirectory() ? dosyalar(yol) : /\.tsx?$/.test(ad) ? [yol] : [];
});
const yollar = dosyalar(join(FE, 'app')).filter(d => d.endsWith('page.tsx')).map(d => relative(join(FE, 'app'), d).replace(/\/?page\.tsx$/, '').replace(/^/, '/'));
/** Modül çerçevesi dışında açılan sayfalar */
const CERCEVESIZ = ['/', '/login', '/ethics', '/audit/staff/[id]/cv', '/audit/staff/[id]/ozgecmis'];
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
        const hatalar = ['app', 'components'].flatMap(d => dosyalar(join(FE, d))).filter(d => !d.endsWith('ModuleShell.tsx') && /PageHeader\b(?<!EthicsPageHeader)|document\.title|<h1/.test(readFileSync(d, 'utf8'))).map(d => relative(FE, d));
        expect(hatalar.filter(h => !/ModuleHeader|control\/reports|InvestigationReportSection|app\/(page|login|ethics|error|global-error|not-found)|ozgecmis|EthicsPageHeader/.test(h))).toEqual([]);
    });

    it('alt sayfa üst sayfanın yetkisini kaybetmez', () => {
        const yetki = (y: string) => sayfaYetkisi(modulBul(y), y);
        expect(yetki('/audit/staff/skills')).toEqual(['AUDIT:STAFF_MANAGE', 'AUDIT:FINDING_SUPERVISE']);
        expect(yetki('/audit/staff/timesheet')).toEqual(['AUDIT:STAFF_MANAGE']);
        expect(yetki('/audit/ethics/reports')).toEqual(['ETHICS:VIEW_ALL']);
        expect(yetki('/audit/logs')).toEqual(['AUDIT:LOG_VIEW']);
        expect(yetki('/audit/findings/abc')).toEqual(['AUDIT:VIEW']);
        expect(yetki('/audit/trash')).toEqual(['AUDIT:DELETE_APPROVE']);
    });
});
