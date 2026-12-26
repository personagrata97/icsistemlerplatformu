import { Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { ALAN_ADLARI, TEKNIK_KAYIT_ALANLARI } from './log-fields';
import { ISLEM_ADLARI, islemTuru, KAYDI_TUTULMAYANLAR, KAYIT_TURLERI, moduldekiTurler } from './log-catalog';

const kok = path.join(__dirname, '..', '..');
const dosyalar = (dizin: string): string[] => fs.readdirSync(dizin, { withFileTypes: true }).flatMap(d => {
    const yol = path.join(dizin, d.name);
    if (d.isDirectory()) return dosyalar(yol);
    return d.name.endsWith('.ts') && !d.name.endsWith('.spec.ts') ? [yol] : [];
});

/** Kaynak koddaki her createLog / auditLog.create çağrısının gövdesi. */
const cagrilar = dosyalar(kok).flatMap(yol => {
    const metin = fs.readFileSync(yol, 'utf8');
    return [...metin.matchAll(/(?:createLog|auditLog\.create|oturumKaydi)\(\{/g)].map(m => {
        let derinlik = 0;
        let son = m.index! + m[0].length - 1;
        const bas = son;
        do {
            if (metin[son] === '{') derinlik++;
            if (metin[son] === '}') derinlik--;
            son++;
        } while (derinlik > 0 && son < metin.length);
        return { yol: path.relative(kok, yol), govde: metin.slice(bas, son) };
    });
});

describe('İşlem kaydı sözlüğü', () => {
    it('her tablo ya bir modüle bağlıdır ya da kaydı tutulmayanlar arasındadır', () => {
        const eksik = Object.keys(Prisma.ModelName).filter(m => !KAYIT_TURLERI[m] && !KAYDI_TUTULMAYANLAR.has(m));
        expect(eksik).toEqual([]);
    });

    it('kaydı tutulan her alanın Türkçe adı vardır', () => {
        const kayitDisi = new Set(['id', 'createdAt', 'updatedAt', 'created_at', 'updated_at', 'lastLoginAt', 'failedLoginAttempts', 'lockedUntil']);
        const eksik = Prisma.dmmf.datamodel.models
            .filter(m => KAYIT_TURLERI[m.name] && !m.name.startsWith('Ethics'))
            .flatMap(m => m.fields.filter(a => !a.relationName && !kayitDisi.has(a.name) && !ALAN_ADLARI[a.name] && !TEKNIK_KAYIT_ALANLARI.has(a.name)).map(a => `${m.name}.${a.name}`));
        expect(eksik).toEqual([]);
    });

    it('kodda yazılan her kayıt türü sözlükte vardır', () => {
        expect(cagrilar.length).toBeGreaterThan(100);
        const eksik = cagrilar.flatMap(c => [...c.govde.matchAll(/targetType: ([^\n]*)/g)].flatMap(m => [...m[1].split(/, \w+:/)[0].matchAll(/'(\w+)'/g)])
            .map(m => m[1]).filter(t => !KAYIT_TURLERI[t]).map(t => `${c.yol}: ${t}`));
        expect(eksik).toEqual([]);
    });

    it('kodla yazılan her işlemin Türkçe adı vardır', () => {
        const eksik = cagrilar.flatMap(c => [...c.govde.matchAll(/\baction: ([^\n]*)/g)].flatMap(m => [...m[1].split(/, \w+:/)[0].matchAll(/'([A-ZÇĞİÖŞÜ0-9_]+)'/g)])
            .map(m => m[1]).filter(a => !ISLEM_ADLARI[a] && a !== 'DOGRULANDI' && a !== 'KABUL_EDILDI' && a !== 'ONAYLANDI' && a !== 'PEP').map(a => `${c.yol}: ${a}`));
        expect(eksik).toEqual([]);
    });

    it('etik kayıtları yalnızca istenirse teftiş kayıtlarına girer, başka modüle hiç girmez', () => {
        expect(moduldekiTurler('audit')).not.toContain('ETHICS');
        expect(moduldekiTurler('audit', ['ethics'])).toEqual(expect.arrayContaining(['ETHICS', 'EthicsMessage']));
        expect(moduldekiTurler('settings', ['ethics', 'masak'])).not.toContain('ETHICS');
    });

    it('Şüpheli işlem kayıtları yalnızca vakaları görebilene gösterilir', () => {
        expect(moduldekiTurler('sanction')).not.toContain('MasakVaka');
        expect(moduldekiTurler('sanction', ['masak'])).toEqual(expect.arrayContaining(['MasakVaka', 'MasakNot', 'SuspiciousTransaction']));
        expect(moduldekiTurler('audit', ['masak'])).not.toContain('MasakVaka');
    });

    it('MASAK kayıtları teftiş, risk ve iç kontrol kayıtlarında görünmez', () => {
        for (const m of ['audit', 'risk', 'control', 'settings'] as const) {
            expect(moduldekiTurler(m)).not.toContain('MasakVaka');
            expect(moduldekiTurler(m)).not.toContain('SanctionMatch');
        }
    });

    it.each([
        ['YENİ KAYIT', 'Finding', 'create'], ['GÜNCELLEME', 'Finding', 'update'], ['SİLME', 'Finding', 'delete'], ['TOPLU GÜNCELLEME', 'Finding', 'update'],
        ['Bulgu Oluşturuldu', 'Finding', 'create'], ['Bulgu Silindi', 'Finding', 'delete'], ['Bulgu Silme Talebi', 'Finding', 'status'],
        ['BULGU_MUDUR_ONAYLADI', 'Finding', 'status'], ['BULGU_GOZETIM_IADE_ETTI', 'Finding', 'status'], ['Bulgu Geri Yüklendi', 'Finding', 'update'],
        ['VIEW', 'Audit', 'view'], ['RAPOR_İNDİRİLDİ', 'Report', 'view'], ['Sisteme Giriş', 'Auth', 'login'], ['HESAP_KİLİTLENDİ', 'Auth', 'security'], ['YETKISIZ_ERISIM', 'System', 'security'],
        ['Silinen Kayıtlar Temizlendi', 'Audit', 'delete'], ['Belge Yükledi', 'AiDocument', 'create'], ['ETHICS_QUERY', 'ETHICS', 'view'],
        ['Tarama parametresi güncellendi', 'SanctionParameter', 'update'],
    ])('%s işleminin türü bulunur', (islem, tur, beklenen) => {
        expect(islemTuru(islem, tur)).toBe(beklenen);
    });
});
