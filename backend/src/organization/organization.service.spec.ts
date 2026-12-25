import * as fs from 'fs';
import * as path from 'path';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { AuditLogService } from '../common/logs/audit-log.service';
import type { PrismaService } from '../common/prisma.service';
import { OrganizationService } from './organization.service';
import { BIRIM_TURLERI, kodUret, semaSirasi } from './sema';
import { KadroService } from './kadro.service';

describe('Organizasyon', () => {
    let db: PrismaService, kapat: () => Promise<void>, birimler: OrganizationService, kadro: KadroService;
    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('organizasyon'));
        const kayitlar = new AuditLogService(db);
        birimler = new OrganizationService(db, kayitlar);
        kadro = new KadroService(db, kayitlar);
    }, 60_000);
    afterAll(() => kapat());
    beforeEach(async () => {
        await db.userPromotion.deleteMany(); await db.uyari.deleteMany(); await db.controlItem.deleteMany(); await db.auditableUnit.deleteMany();
        await db.orgUnit.updateMany({ data: { parentId: null } }); await db.orgUnit.deleteMany(); await db.jobTitle.deleteMany(); await db.user.deleteMany();
    });
    const birim = (name: string, ek: object = {}) => birimler.ekle({ name, type: 'Müdürlük', ...ek }).then(b => b.id);
    const kisi = (username: string, ek: object = {}) => db.user.create({ data: { username, email: `${username}@ornek.com`, displayName: username, ...ek } });
    const kontrol = (code: string, department: string, status = 'Aktif') => db.controlItem.create({ data: { code, title: code, department, status, processName: 'Tahsisat', riskTitle: 'Risk' } });
    const oku = async (ad: string) => (await birimler.yonetim()).birimler.find(b => b.name === ad)!;

    it('birim adı değişince kişilerde, kayıtlarda ve özlük geçmişinde birlikte değişir', async () => {
        const id = await birim('Krediler Müdürlüğü'), u = await kisi('ayse', { department: 'Krediler Müdürlüğü' });
        await kontrol('K-1', 'Krediler Müdürlüğü');
        await db.userPromotion.create({ data: { userId: u.id, title: 'Uzman', department: 'X', previousDepartment: 'Krediler Müdürlüğü', promotionDate: new Date() } });
        await db.auditableUnit.create({ data: { name: 'Krediler Müdürlüğü', type: 'Birim', riskLevel: 'Orta', orgUnitId: id } });
        expect(await birimler.guncelle(id, { name: 'Tahsis  Müdürlüğü', type: 'Müdürlük' })).toEqual({ id, degisenKayit: 3 });
        expect([(await db.user.findFirstOrThrow()).department, (await db.controlItem.findFirstOrThrow()).department, (await db.userPromotion.findFirstOrThrow()).previousDepartment, (await db.auditableUnit.findFirstOrThrow()).name]).toEqual(Array(4).fill('Tahsis Müdürlüğü'));
        expect((await birimler.yonetim()).tanimsiz).toEqual([{ ad: 'X', personel: 0, surenIs: 0, toplam: 1 }]);
        expect(await db.auditLog.count({ where: { action: 'Birim adı değiştirildi', targetId: id } })).toBe(1);
    });

    it('aynı ad, aynı kod, kendi altına bağlama ve başka birimin modülü kabul edilmez', async () => {
        const ust = await birim('İç Kontrol Müdürlüğü', { moduller: ['control', 'sanction'], code: 'iç-kontrol' }), alt = await birim('Uyum Birimi', { parentId: ust });
        expect((await oku('İç Kontrol Müdürlüğü')).code).toBe('İÇ-KONTROL');
        await expect(birim('iç kontrol müdürlüğü')).rejects.toThrow('adında bir birim var');
        await expect(birim('Başka', { code: 'İÇ-KONTROL' })).rejects.toThrow('İç Kontrol Müdürlüğü biriminde kullanılıyor');
        await expect(birim('Başka', { code: 'A_B' })).rejects.toThrow('kısa çizgi');
        await expect(birimler.guncelle(ust, { name: 'İç Kontrol Müdürlüğü', type: 'Müdürlük', parentId: alt })).rejects.toThrow('altındaki bir birime');
        await expect(birimler.guncelle(ust, { name: 'İç Kontrol Müdürlüğü', type: 'Müdürlük', parentId: ust })).rejects.toThrow('kendisine');
        await expect(birim('Başka', { moduller: ['sanction'] })).rejects.toThrow('İç Kontrol Müdürlüğü yürütüyor');
        await expect(birim('Başka', { parentId: 'yok' })).rejects.toThrow('Birim bulunamadı');
    });

    it('sorumlu ve vekil ayrı, çalışan kişilerdir; sonradan ayrılan sorumlu birimin düzenlenmesini engellemez', async () => {
        const a = await kisi('ali'), v = await kisi('veli'), p = await kisi('pasif', { isActive: false });
        await expect(birim('A Birimi', { vekilId: v.id })).rejects.toThrow('önce birim sorumlusunu');
        await expect(birim('A Birimi', { sorumluId: a.id, vekilId: a.id })).rejects.toThrow('aynı kişi');
        await expect(birim('A Birimi', { sorumluId: p.id })).rejects.toThrow('artık çalışmıyor');
        const id = await birim('A Birimi', { sorumluId: a.id, vekilId: v.id, bilgiEpostalari: ['x@y.com', 'x@y.com'] });
        await db.user.update({ where: { id: a.id }, data: { isActive: false } });
        await birimler.guncelle(id, { name: 'A Birimi', type: 'Servis', sorumluId: a.id, vekilId: v.id });
        expect(await oku('A Birimi')).toMatchObject({ type: 'Servis', sorumlu: { ad: 'ali', aktif: false }, vekil: { ad: 'veli', aktif: true }, bilgiEpostalari: [] });
    });

    it('pasife alınan birimin personeli, süren işleri ve modülleri devralana geçer; biten kayıt eski adıyla kalır', async () => {
        const eski = await birim('Eski Birim', { moduller: ['risk'] }), yeni = await birim('Yeni Birim', { moduller: ['control'] }), u = await kisi('ayse', { department: 'Eski Birim', title: 'Uzman' });
        await kontrol('K-1', 'Eski Birim'); await kontrol('K-2', 'Eski Birim', 'Yürürlükten Kalktı');
        const gerekce = 'Birimler birleştirildi.';
        await expect(birimler.pasifeAl(eski, { gerekce })).rejects.toThrow('Devralacak birimi seçin');
        await expect(birimler.pasifeAl(eski, { gerekce, devirId: eski })).rejects.toThrow('başka bir birim');
        await birimler.pasifeAl(eski, { gerekce, devirId: yeni });
        expect((await db.controlItem.findMany({ orderBy: { code: 'asc' } })).map(k => k.department)).toEqual(['Yeni Birim', 'Eski Birim']);
        expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).department).toBe('Yeni Birim');
        // Bağımsızlık kuralı kişinin eski birimini bu kayıttan bilir.
        expect(await db.userPromotion.findFirstOrThrow({ where: { userId: u.id } })).toMatchObject({ type: 'Atama', department: 'Yeni Birim', previousDepartment: 'Eski Birim' });
        expect([(await oku('Eski Birim')).isActive, (await oku('Yeni Birim')).moduller]).toEqual([false, ['control', 'risk']]);
        await expect(birimler.pasifeAl(eski, { gerekce })).rejects.toThrow('pasif');
    });

    it('bağlı birimi olan birim pasife alınmaz, üstü pasif birim etkinleşmez, kaydı olan birim silinmez', async () => {
        const ust = await birim('Üst Birim'), alt = await birim('Alt Birim', { parentId: ust }), gerekce = 'Birim lağvedildi.';
        await expect(birimler.pasifeAl(ust, { gerekce })).rejects.toThrow('Alt Birim');
        await birimler.pasifeAl(alt, { gerekce }); await birimler.pasifeAl(ust, { gerekce });
        await expect(birimler.etkinlestir(alt)).rejects.toThrow('Önce bağlı olduğu birimi etkinleştirin');
        await birimler.etkinlestir(ust); await birimler.etkinlestir(alt);
        await expect(birimler.sil(ust)).rejects.toThrow('bağlı birimler var');
        await kontrol('K-1', 'Alt Birim', 'Yürürlükten Kalktı');
        await expect(birimler.sil(alt)).rejects.toThrow('silinmez, pasife alınır');
        await db.controlItem.deleteMany();
        await birimler.sil(alt);
        expect(await db.orgUnit.count()).toBe(1);
    });

    it('birimler aynı yerdekiler arasında sıralanır; en üsttekini yukarı almak bir şey değiştirmez', async () => {
        const ust = await birim('Üst'), [a, , c] = [await birim('A1', { parentId: ust }), await birim('B1', { parentId: ust }), await birim('C1', { parentId: ust })];
        const sira = async () => (await birimler.birimler()).map(b => `${'-'.repeat(b.derinlik)}${b.name}`);
        await birimler.sirala(c, 'yukari'); await birimler.sirala(a, 'yukari');
        expect(await sira()).toEqual(['Üst', '-A1', '-C1', '-B1']);
    });

    it('şemada olmayan ad bir birime bağlanır', async () => {
        const id = await birim('Operasyon Servisi');
        await kisi('ayse', { department: 'Operasyon' }); await kontrol('K-1', 'Operasyon');
        expect((await birimler.yonetim()).tanimsiz).toEqual([{ ad: 'Operasyon', personel: 1, surenIs: 1, toplam: 2 }]);
        await expect(birimler.bagla('Operasyon Servisi', id)).rejects.toThrow('kayıtlı bir birim');
        expect(await birimler.bagla('Operasyon', id)).toEqual({ degisenKayit: 2 });
        await expect(birimler.bagla('Operasyon', id)).rejects.toThrow('kalmamış');
    });

    it('örnek yapı yalnızca boş kurumda eklenir', async () => {
        expect((await birimler.ornek()).eklenen).toBe((await birimler.birimler()).length);
        expect((await birimler.birimler()).filter(b => b.derinlik === 0).map(b => b.name)).toEqual(['Yönetim Kurulu', 'Genel Müdürlük']);
        await expect(birimler.ornek()).rejects.toThrow('hiç birim yokken');
        await kadro.ornek();
        await expect(kadro.ornek()).rejects.toThrow('liste boşken');
    });

    it('ünvan adı değişince kişilerde değişir, kademe bir basamak taşınır, kullanılan ünvan silinmez', async () => {
        const [a, b] = [await kadro.ekle({ name: 'Denetçi', module: 'control' }), await kadro.ekle({ name: 'Başdenetçi', module: 'control' })], g = await kadro.ekle({ name: 'Uzman', module: 'genel' });
        await kisi('ayse', { title: 'Denetçi' }); await kisi('ali', { title: 'Denetci Yrd.' });
        await expect(kadro.ekle({ name: 'DENETÇİ', module: 'genel' })).rejects.toThrow('listede var');
        expect(await kadro.guncelle(a.id, { name: 'Kıdemli Denetçi', module: 'control' })).toEqual({ id: a.id, degisen: 1 });
        await kadro.sirala(a.id, 'yukari');
        expect((await kadro.secilebilir('control')).map(u => u.name)).toEqual(['Başdenetçi', 'Kıdemli Denetçi', 'Uzman']);
        await expect(kadro.sil(a.id)).rejects.toThrow('pasife alınır');
        await kadro.durum(b.id, false); await kadro.sil(g.id);
        expect((await kadro.secilebilir('control')).map(u => u.name)).toEqual(['Kıdemli Denetçi']);
        expect((await kadro.yonetim()).tanimsiz).toEqual([{ ad: 'Denetci Yrd.', kisi: 1 }]);
        expect(await kadro.bagla('Denetci Yrd.', a.id)).toEqual({ degisen: 1 });
    });
});

describe('Şema yardımcıları', () => {
    it('ekrandaki birim türleri sunucudakilerle aynıdır', () => {
        const ekran = fs.readFileSync(path.join(__dirname, '../../../frontend/lib/organization-api.ts'), 'utf8').match(/BIRIM_TURLERI = \[(.*?)\]/)![1];
        expect(ekran.split(',').map(t => t.trim().replace(/'/g, ''))).toEqual(BIRIM_TURLERI);
    });
    it('kod addan üretilir', () => {
        expect(kodUret('Bilgi Teknolojileri Müdürlüğü', 'Müdürlük', [])).toBe('BT-MÜD');
        expect(kodUret('Bilgi Teknolojileri Müdürlüğü', 'Müdürlük', ['BT-MÜD'])).toBe('BT-MÜD-2');
        expect(kodUret('Kadıköy Şubesi', 'Şube', [])).toBe('KADIKÖY-ŞB');
    });
    it('üstü listede olmayan birim en üstte görünür, kaybolmaz', () => {
        expect(semaSirasi([{ id: 'a', name: 'A', parentId: 'yok', sortOrder: 1 }])).toMatchObject([{ id: 'a', derinlik: 0 }]);
    });
});
