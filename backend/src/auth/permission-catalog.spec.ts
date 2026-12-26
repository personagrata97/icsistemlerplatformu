import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import * as fs from 'fs';
import * as path from 'path';
import { OTURUM_YETERLI_KEY, PERMISSIONS_KEY } from './decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';
import { BIRIME_ACIK_KEY } from './decorators/unit-access.decorator';
import { HAZIR_ROLLER, YETKILER, YetkiKodu } from './permission-catalog';

const SRC = path.join(__dirname, '..');
const KOK = path.join(SRC, '../..');

/** Katalogdan üretilen dosya güncel mi? UC_LISTESI_YAZ=1 ile çalıştırılırsa dosyayı yeniler. */
function uretilen(yol: string, icerik: string) {
    const dosya = path.join(KOK, yol);
    if (process.env.UC_LISTESI_YAZ) fs.writeFileSync(dosya, icerik);
    expect(fs.readFileSync(dosya, 'utf8').replace(/\r\n/g, '\n')).toBe(icerik);
}

const dosyalar = (dizin: string): string[] => fs.readdirSync(dizin, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? dosyalar(path.join(dizin, d.name)) : d.name.endsWith('.ts') && !d.name.endsWith('.spec.ts') ? [path.join(dizin, d.name)] : []);
const kaynaklar = dosyalar(SRC);

interface Uc { yol: string; acik: boolean; oturum: boolean; birim: boolean; yetkiler: YetkiKodu[] }

const uclar: Uc[] = kaynaklar.filter(f => f.endsWith('.controller.ts')).flatMap(f => Object.values(require(f)) as any[])
    .filter(c => typeof c === 'function' && Reflect.hasMetadata(PATH_METADATA, c))
    .flatMap(c => Object.getOwnPropertyNames(c.prototype).map(ad => c.prototype[ad]).filter(m => typeof m === 'function' && Reflect.hasMetadata(METHOD_METADATA, m)).map(m => {
        const oku = (k: string) => Reflect.getMetadata(k, m) ?? Reflect.getMetadata(k, c);
        // Uca en yakın kural geçerlidir (permissions.guard.ts).
        const yer = [m, c].find(h => Reflect.hasMetadata(PERMISSIONS_KEY, h) || Reflect.hasMetadata(OTURUM_YETERLI_KEY, h));
        const oturum = !!yer && !Reflect.hasMetadata(PERMISSIONS_KEY, yer);
        const adres = [Reflect.getMetadata(PATH_METADATA, c), Reflect.getMetadata(PATH_METADATA, m)].map(p => String(p).replace(/^\/|\/$/g, '')).filter(Boolean).join('/');
        return {
            yol: `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, m)]} /${adres}`,
            acik: Boolean(oku(IS_PUBLIC_KEY)), oturum, birim: Boolean(oku(BIRIME_ACIK_KEY)), yetkiler: oturum ? [] : oku(PERMISSIONS_KEY) ?? [],
        };
    }));

describe('Yetki kataloğu', () => {
    const katalog = new Set<string>(YETKILER.map(y => y.kod));

    it('her uç ya herkese açık ya oturumla kullanılabilir ya da katalogdaki bir yetkiye bağlıdır', () => {
        expect(uclar.length).toBeGreaterThan(300);
        expect(uclar.filter(u => !u.acik && !u.oturum && !u.yetkiler.length).map(u => u.yol)).toEqual([]);
        expect(uclar.flatMap(u => u.yetkiler).filter(y => !katalog.has(y))).toEqual([]);
    });

    it('katalogdaki her yetki en az bir uçta ya da serviste aranır', () => {
        const metin = kaynaklar.filter(f => !f.includes(`${path.sep}permission-`)).map(f => fs.readFileSync(f, 'utf8')).join('\n');
        expect(YETKILER.filter(y => !metin.includes(`'${y.kod}'`)).map(y => y.kod)).toEqual([]);
    });

    it('hazır rollerin kodları tektir ve her yetki en az bir hazır rolde bulunur', () => {
        expect(new Set(HAZIR_ROLLER.map(r => r.kod)).size).toBe(HAZIR_ROLLER.length);
        const verilen = new Set(HAZIR_ROLLER.flatMap(r => r.yetkiler));
        expect(YETKILER.filter(y => !verilen.has(y.kod)).map(y => y.kod)).toEqual([]);
    });

    it('sistem yöneticisi iş verisi yetkisi, iş rolleri de sistem yönetimi yetkisi taşımaz', () => {
        for (const r of HAZIR_ROLLER) {
            const yonetim = r.yetkiler.filter(y => y.startsWith('ADMIN:')).length;
            expect(yonetim === 0 || yonetim === r.yetkiler.length).toBe(true);
        }
    });

    it('arayüzün yetki kodları günceldir', () => {
        uretilen('frontend/lib/permission-codes.ts', ['// Bu dosya backend/src/auth/permission-catalog.ts dosyasından üretilir, elle düzenlenmez.', 'export type YetkiKodu =',
            ...YETKILER.map((y, i) => `    | '${y.kod}'${i === YETKILER.length - 1 ? ';' : ''}`), ''].join('\n'));
    });

    // Uç eklenince ya da yetkisi değişince: UC_LISTESI_YAZ=1 npx jest permission-catalog
    it('uç ve yetki listesi belgesi günceldir', () => {
        const satirlar = [...new Set(uclar.map(u => {
            const kosul = u.acik ? 'Herkese açık' : u.yetkiler.length ? u.yetkiler.join(' veya ') : 'Oturum yeterli';
            return `| ${u.yol} | ${kosul} | ${u.birim ? 'Evet' : ''} |`;
        }))].sort();
        const belge = ['# Uç ve yetki listesi', '', 'Bu liste koddan üretilir, elle düzenlenmez. Yetkilerin adları ve hazır roller `backend/src/auth/permission-catalog.ts` dosyasındadır.', '',
            '| Uç | Gereken yetki | Birim kullanıcısına açık |', '|---|---|---|', ...satirlar, ''].join('\n');
        uretilen('docs/plan/uc-yetki-listesi.md', belge);
    });
});
