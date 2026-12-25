import { YETKILER } from '../auth/permission-catalog';
import { gorevCakismasi, onayModulleri, yetkiFarki, yetkiKumesi } from './yetki-farki';

const kume = (...kodlar: string[]) => yetkiKumesi(kodlar.map(k => { const [kod, scope = 'ALL'] = k.split('/'), [module, action] = kod.split(':'); return { scope, permission: { module, action } }; }));
const moduller = (once: string[], sonra: string[]) => onayModulleri(yetkiFarki(kume(...once), kume(...sonra)));

describe('Yetki değişikliğinin etkisi', () => {
    it('yalnızca yeni verilen yetkinin modülü onaylar', () => {
        expect(moduller(['RISK:VIEW'], ['RISK:VIEW', 'AUDIT:VIEW', 'CONTROL:EDIT'])).toEqual(['AUDIT', 'CONTROL']);
        expect(moduller(['RISK:VIEW', 'AUDIT:VIEW'], ['RISK:VIEW'])).toEqual([]);
    });
    it('kapsamın genişlemesi yetki vermektir, daralması değildir', () => {
        expect(moduller(['AUDIT:VIEW/OWN'], ['AUDIT:VIEW/ALL'])).toEqual(['AUDIT']);
        expect(yetkiFarki(kume('AUDIT:VIEW/ALL'), kume('AUDIT:VIEW/OWN'))).toMatchObject({ verilen: [], kaldirilan: [{ ad: expect.stringContaining('bütün kayıtlar') }] });
        // Kapsamı olmayan yetkide eski kayıttan kalan değer fark sayılmaz
        expect(moduller(['RISK:VIEW/OWN'], ['RISK:VIEW/ALL'])).toEqual([]);
    });
    it('birime yanıt verme onay istemez; bilgi bankasını sistem yönetimi onaylar', () => {
        expect(moduller([], ['AUDIT:UNIT_RESPOND', 'RISK:UNIT_RESPOND'])).toEqual([]);
        expect(moduller([], ['DOCUMENT:MANAGE'])).toEqual(['ADMIN']);
        expect(moduller([], ['DOCUMENT:MANAGE', 'RISK:VIEW'])).toEqual(['RISK']);
    });
    it('denetleyen ile denetlenen, yetki veren ile kayıtla çalışan aynı kişide birleşirse uyarır; okuma yetkisi uyarı çıkarmaz', () => {
        expect(gorevCakismasi(kume('AUDIT:EDIT', 'RISK:CALCULATE'))[0]).toContain('kendi işini denetlemiş');
        expect(gorevCakismasi(kume('ADMIN:ROLE_MANAGE', 'SANCTION:SCREEN'))[0]).toContain('Sistem yönetimi ile MASAK Uyum');
        expect(gorevCakismasi(kume('AUDIT:EDIT', 'RISK:VIEW', 'RISK:EXPORT', 'CONTROL:LOG_VIEW', 'ETHICS:INVESTIGATE'))).toEqual([]);
    });
    it('her modülün yetkisini onaylama ayrı bir yetkidir', () => {
        const onay = YETKILER.filter(y => y.islem === 'ROLE_APPROVE').map(y => y.modul);
        expect(onay.sort()).toEqual([...new Set(YETKILER.map(y => y.modul))].filter(m => m !== 'DOCUMENT').sort());
    });
});
