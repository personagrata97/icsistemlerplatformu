import { geciciVeritabani } from '../../test/gecici-veritabani';
import { HesapService } from '../auth/hesap.service';
import { HAZIR_ROLLER, ROL, YETKILER } from '../auth/permission-catalog';
import { oturumKullanicisi, ROLLERIYLE } from '../auth/session-user';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { KullaniciService } from './kullanici.service';
import { RolService } from './rol.service';
import { YetkiTalebiService } from './yetki-talebi.service';

describe('Kullanıcı, rol ve yetki talepleri', () => {
    let db: PrismaService, kapat: () => Promise<void>, talepler: YetkiTalebiService, kullanicilar: KullaniciService, roller: RolService;
    const rol: Record<string, string> = {}, ldap = { etkin: false, izlenir: true, hesapAcikOlmali: jest.fn(), kapaliHesaplar: jest.fn() }, gerekce = 'Görev değişikliği yazısı';
    const kisi = async (id: string) => ({ ...oturumKullanicisi(await db.user.findUniqueOrThrow({ where: { id }, include: ROLLERIYLE })), userId: id });
    const rolleri = async (id: string) => (await db.userRole.findMany({ where: { userId: id }, select: { role: { select: { code: true } } } })).map(r => r.role.code).sort();
    const bekleyen = async () => (await db.yetkiTalebi.findFirstOrThrow({ where: { durum: 'Onay Bekliyor' }, orderBy: { created_at: 'desc' } })).id;
    const ekle = (id: string, ...kodlar: string[]) => db.user.create({ data: { id, username: id, displayName: id, roles: { create: kodlar.map(k => ({ roleId: rol[k] })) } } });

    beforeAll(async () => { ({ db, kapat } = await geciciVeritabani('yetki-talebi')); }, 60000);
    afterAll(() => kapat());
    beforeEach(async () => {
        ldap.etkin = false;
        for (const t of ['yetkiTalebi', 'notification', 'userSession', 'userRole', 'rolePermission', 'user', 'role', 'permission'] as const) await (db[t] as any).deleteMany({});
        const izin: Record<string, string> = {};
        for (const y of YETKILER) izin[y.kod] = (await db.permission.create({ data: { module: y.modul, action: y.islem } })).id;
        for (const h of HAZIR_ROLLER) rol[h.kod] = (await db.role.create({ data: { code: h.kod, name: h.ad, isSystem: true, permissions: { create: h.yetkiler.map(k => ({ permissionId: izin[k], scope: h.kapsam })) } } })).id;
        await ekle('admin', ROL.SISTEM_YONETICISI); await ekle('admin2', ROL.SISTEM_YONETICISI); await ekle('mudur', ROL.TEFTIS_MUDURU); await ekle('risk', ROL.RISK_YONETICISI); await ekle('selim');
        const kayitlar = new AuditLogService(db as any), bildirimler = new NotificationService(db), hesaplar = new HesapService(db, kayitlar);
        talepler = new YetkiTalebiService(db, kayitlar, bildirimler, hesaplar);
        kullanicilar = new KullaniciService(db, kayitlar, bildirimler, hesaplar, ldap as any, talepler);
        roller = new RolService(db, kayitlar, talepler);
    }, 30000);

    it('müfettiş rolü, Teftiş Kurulu Müdürü onaylayınca verilir; isteyen, kişinin kendisi ve öteki sistem yöneticisi onaylayamaz', async () => {
        expect(await kullanicilar.rolleriDegistir('selim', { roller: [rol[ROL.MUFETTIS]], gerekce }, await kisi('admin'))).toMatchObject({ onayda: true });
        expect(await rolleri('selim')).toEqual([]);
        const id = await bekleyen();
        for (const k of ['admin', 'admin2']) await expect(talepler.sonuclandir(id, 'ONAYLA', null, await kisi(k))).rejects.toThrow(/onaylayamaz|yetkiniz yok/);
        await expect(talepler.getir(id, await kisi('risk'))).rejects.toThrow('bulunamadı');
        expect(await db.notification.count({ where: { userId: 'mudur', module: 'audit' } })).toBe(1);
        expect(await talepler.sonuclandir(id, 'ONAYLA', null, await kisi('mudur'))).toMatchObject({ tamam: true });
        expect(await rolleri('selim')).toEqual([ROL.MUFETTIS]);
        await expect(talepler.sonuclandir(id, 'REDDET', gerekce, await kisi('mudur'))).rejects.toThrow('sonuçlanmış');
    });

    it('kimse kendine rol veremez, kendi rolünü ve şifresini buradan değiştiremez', async () => {
        const admin = await kisi('admin');
        await expect(kullanicilar.rolleriDegistir('admin', { roller: [rol[ROL.MUFETTIS]], gerekce }, admin)).rejects.toThrow('Kendi rollerinizi');
        await expect(roller.yetkileriDegistir(rol[ROL.SISTEM_YONETICISI], { yetkiler: [], gerekce }, admin)).rejects.toThrow('Kendi rolünüzün');
        await expect(kullanicilar.sifreSifirla('admin', gerekce, admin)).rejects.toThrow('Kendi şifrenizi');
    });

    it('iki modülün yetkisi iki yöneticinin onayını bekler; ret gerekçe ister', async () => {
        await kullanicilar.rolleriDegistir('selim', { roller: [rol[ROL.MUFETTIS], rol[ROL.RISK_UZMANI]], gerekce }, await kisi('admin'));
        const id = await bekleyen();
        expect((await talepler.getir(id, await kisi('mudur'))).cakisma[0]).toContain('kendi işini denetlemiş');
        expect(await talepler.sonuclandir(id, 'ONAYLA', null, await kisi('mudur'))).toEqual({ tamam: false });
        expect(await rolleri('selim')).toEqual([]);
        await expect(talepler.sonuclandir(id, 'REDDET', 'olmaz', await kisi('risk'))).rejects.toThrow('en az 10');
        await talepler.sonuclandir(id, 'REDDET', 'Kadroda yer yok, uygun değil', await kisi('risk'));
        expect(await rolleri('selim')).toEqual([]);
        expect(await db.notification.count({ where: { userId: 'admin', title: 'Yetki talebiniz reddedildi' } })).toBe(1);
    });

    it('yetki kaldırma beklemez; verme ile birlikteyse bütünü bekler', async () => {
        await ekle('uzman', ROL.MUFETTIS);
        expect(await kullanicilar.rolleriDegistir('uzman', { roller: [], gerekce }, await kisi('admin'))).toMatchObject({ onayda: false });
        expect(await rolleri('uzman')).toEqual([]);
        await ekle('uzman2', ROL.MUFETTIS);
        await kullanicilar.rolleriDegistir('uzman2', { roller: [rol[ROL.RISK_UZMANI]], gerekce }, await kisi('admin'));
        expect(await rolleri('uzman2')).toEqual([ROL.MUFETTIS]);
    });

    it('arada değişiklik olduysa onay eski hâli uygulamaz; aynı kişi için ikinci talep açılmaz', async () => {
        const admin = await kisi('admin'), iste = () => kullanicilar.rolleriDegistir('selim', { roller: [rol[ROL.MUFETTIS]], gerekce }, admin);
        await iste();
        await expect(iste()).rejects.toThrow('onay bekleyen');
        await db.userRole.create({ data: { userId: 'selim', roleId: rol[ROL.BIRIM] } });
        await expect(talepler.sonuclandir(await bekleyen(), 'ONAYLA', null, await kisi('mudur'))).rejects.toThrow('değişmiş');
        await talepler.sonuclandir(await bekleyen(), 'GERI_CEK', null, admin);
        await expect(iste()).resolves.toMatchObject({ onayda: true });
    });

    it('rolün yetkisi, rol birinde varsa onaya gider; rolü taşıyan kişi onaylayamaz', async () => {
        await ekle('uzman', ROL.RISK_UZMANI);
        const admin = await kisi('admin'), r = await roller.getir(rol[ROL.RISK_UZMANI], admin), sil = r.katalog.find(y => y.modul === 'RISK' && y.ad.includes('silme'))!;
        await roller.yetkileriDegistir(r.id, { yetkiler: [...r.yetkiler, { permissionId: sil.id, scope: 'ALL' }], gerekce }, admin);
        expect(await db.rolePermission.count({ where: { roleId: r.id } })).toBe(r.yetkiler.length);
        await talepler.sonuclandir(await bekleyen(), 'ONAYLA', null, await kisi('risk'));
        expect(await db.rolePermission.count({ where: { roleId: r.id } })).toBe(r.yetkiler.length + 1);
        // Kimsede olmayan rol doğrudan düzenlenir, varsayılana döndürülebilir
        const bos = await roller.getir(rol[ROL.UYUM_UZMANI], admin);
        expect(await roller.yetkileriDegistir(bos.id, { yetkiler: bos.yetkiler.slice(1), gerekce }, admin)).toMatchObject({ onayda: false });
        expect(bos.varsayilan).toHaveLength(bos.yetkiler.length);
    });

    it('yetkili kişinin şifresi tek kişiyle sıfırlanmaz; geçici şifreyi onaylayan görür', async () => {
        const admin = await kisi('admin');
        // Yetkisi olmayan kişinin şifresi onay beklemez
        expect(await kullanicilar.sifreSifirla('selim', gerekce, admin)).toEqual({ onayda: false, geciciSifre: expect.any(String) });
        // Modülde onaylayacak başkası yoksa ikinci sistem yöneticisi onaylar, o da yoksa hemen uygulanır
        expect(await kullanicilar.sifreSifirla('risk', gerekce, admin)).toEqual({ onayda: true });
        expect((await talepler.sonuclandir(await bekleyen(), 'ONAYLA', null, await kisi('admin2'))).geciciSifre).toBeDefined();
        await db.user.update({ where: { id: 'admin2' }, data: { isActive: false } });
        expect(await kullanicilar.sifreSifirla('risk', gerekce, admin)).toMatchObject({ onayda: false });
        await ekle('uzman', ROL.MUFETTIS);
        expect(await kullanicilar.sifreSifirla('uzman', gerekce, admin)).toEqual({ onayda: true });
        expect((await db.user.findUniqueOrThrow({ where: { id: 'uzman' } })).passwordHash).toBeNull();
        expect((await talepler.sonuclandir(await bekleyen(), 'ONAYLA', null, await kisi('mudur'))).geciciSifre).toMatch(/^\w{5}-\d{4}-\w{5}$/);
        expect(await db.yetkiTalebi.findMany().then(l => JSON.stringify(l))).not.toMatch(/\w{5}-\d{4}-\w{5}/);
    });

    it('son rol yöneticisi pasife alınamaz, rolü değiştirilemez', async () => {
        await kullanicilar.durumDegistir('admin2', false, gerekce, await kisi('admin'));
        await expect(kullanicilar.durumDegistir('admin', false, gerekce, await kisi('mudur'))).rejects.toThrow('kimse kalmıyor');
        await expect(kullanicilar.rolleriDegistir('admin', { roller: [], gerekce }, await kisi('mudur'))).rejects.toThrow('kimse kalmıyor');
    });

    it('pasife alınan kişinin oturumu kapanır, bekleyen talebi düşer; kullanılmış hesap silinmez', async () => {
        const admin = await kisi('admin');
        await kullanicilar.rolleriDegistir('selim', { roller: [rol[ROL.MUFETTIS]], gerekce }, admin);
        await db.userSession.create({ data: { userId: 'selim', tokenHash: 'x', expiresAt: new Date(Date.now() + 1e6) } });
        await kullanicilar.durumDegistir('selim', false, gerekce, admin);
        expect(await db.userSession.count()).toBe(0);
        expect(await db.yetkiTalebi.count({ where: { durum: 'Onay Bekliyor' } })).toBe(0);
        await db.user.update({ where: { id: 'selim' }, data: { lastLoginAt: new Date() } });
        await expect(kullanicilar.sil('selim', gerekce, admin)).rejects.toThrow('silinemez');
        await ekle('yanlis');
        await kullanicilar.sil('yanlis', gerekce, admin);
        expect(await db.user.count({ where: { id: 'yanlis' } })).toBe(0);
    });

    it('şirket hesapları açıkken yerel hesap gerekçe ister; sicil no iki kişiye verilmez', async () => {
        const admin = await kisi('admin'), yeni = { username: 'Ali.Can', displayName: 'Ali Can', registerNumber: '42' };
        const { id, geciciSifre } = await kullanicilar.ekle(yeni, admin);
        expect(geciciSifre).toBeDefined();
        expect((await db.user.findUniqueOrThrow({ where: { id } })).username).toBe('ali.can');
        await expect(kullanicilar.ekle({ ...yeni, username: 'veli' }, admin)).rejects.toThrow('Ali Can adına kayıtlı');
        ldap.etkin = true;
        await expect(kullanicilar.ekle({ username: 'acil', displayName: 'Acil Durum', yerel: true }, admin)).rejects.toThrow('acil durum');
        expect(await kullanicilar.ekle({ username: 'veli', displayName: 'Veli Can' }, admin)).toMatchObject({ geciciSifre: undefined });
        await kullanicilar.sirketeBagla(id);
        expect(await db.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ isAdUser: true, passwordHash: null, geciciSifreBitis: null });
        await expect(kullanicilar.sifreSifirla(id, gerekce, admin)).rejects.toThrow('dizininde');
    });

    it('şirket dizininde kapatılan hesap pasife alınır, oturumu kapanır; rolleri yönetecek son kişi pasife alınmaz', async () => {
        await db.user.updateMany({ data: { isAdUser: true } });
        ldap.kapaliHesaplar.mockResolvedValue(new Set(['selim', 'admin', 'admin2']));
        for (const userId of ['selim', 'admin2']) await db.userSession.create({ data: { id: `o-${userId}`, userId, tokenHash: `h-${userId}`, expiresAt: new Date(Date.now() + 1e6) } as any });
        await kullanicilar.kapananlariPasifeAl();
        expect(await db.user.findUniqueOrThrow({ where: { id: 'selim' } })).toMatchObject({ isActive: false, separationReason: 'Şirket hesabı kapatıldı.' });
        expect(await db.user.count({ where: { id: { in: ['admin', 'admin2'] }, isActive: true } })).toBe(1);
        expect(await db.userSession.count()).toBe(0);
        ldap.etkin = true;
        ldap.hesapAcikOlmali.mockRejectedValueOnce(new Error('dizininde kapalı'));
        await expect(kullanicilar.durumDegistir('selim', true, gerekce, await kisi('admin'))).rejects.toThrow('kapalı');
    });

    it('kişide olan rol pasife alınmaz; yeniden etkinleşen rol eski kişilere geri dönmez', async () => {
        const admin = await kisi('admin'), { id } = await roller.ekle({ name: 'Şube Kontrolörü', kaynakId: rol[ROL.BIRIM] });
        expect((await db.role.findUniqueOrThrow({ where: { id } })).code).toBe('SUBE_KONTROLORU');
        await expect(roller.ekle({ name: 'şube kontrolörü' })).rejects.toThrow('adında');
        await kullanicilar.rolleriDegistir('selim', { roller: [id], gerekce }, admin);
        expect(await rolleri('selim')).toEqual(['SUBE_KONTROLORU']);
        await expect(roller.durumDegistir(id, false, gerekce, admin)).rejects.toThrow('1 kişide');
        await kullanicilar.rolleriDegistir('selim', { roller: [], gerekce }, admin);
        await roller.durumDegistir(id, false, gerekce, admin);
        await roller.durumDegistir(id, true, gerekce, admin);
        await expect(roller.durumDegistir(rol[ROL.MUFETTIS], false, gerekce, admin)).rejects.toThrow('Hazır rol');
    });

    it('liste durum, rol ve birime göre süzülür', async () => {
        await db.user.update({ where: { id: 'risk' }, data: { lastLoginAt: new Date(Date.now() - 100 * 86400_000), department: 'Risk' } });
        expect((await kullanicilar.liste({ durum: 'KULLANILMIYOR' })).items.map(u => u.id)).toEqual(['risk']);
        expect((await kullanicilar.liste({ rol: 'YOK' })).items.map(u => u.id)).toEqual(['selim']);
        expect(await kullanicilar.liste({ birim: 'Risk' })).toMatchObject({ total: 1, birimler: ['Risk'], ozet: { ETKIN: 5, GIRMEDI: 4 } });
        expect((await kullanicilar.getir('risk', await kisi('admin'))).yetkiler.every(y => ['RISK', 'DOCUMENT'].includes(y.modul))).toBe(true);
    });
});
