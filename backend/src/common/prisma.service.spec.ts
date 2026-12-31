import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BekleyenKayitlar } from './logs/bekleyen-kayitlar';
import { LogCheckService } from './logs/log-check.service';
import { PrismaService } from './prisma.service';
import { baglamla, ZamanlanmisGorev } from './request-context';

describe('PrismaService', () => {
  let service: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    service = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('onModuleInit', () => {
    it('should call $connect', async () => {
      const connectSpy = jest.spyOn(service, '$connect').mockResolvedValue(undefined);
      const loggerSpy = jest.spyOn((service as any).logger, 'log').mockImplementation();
      
      await service.onModuleInit();
      
      expect(connectSpy).toHaveBeenCalled();
      expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('Veritabanı bağlantısı kuruldu'));
      
      connectSpy.mockRestore();
      loggerSpy.mockRestore();
    });
  });

  describe('onModuleDestroy', () => {
    it('should call $disconnect', async () => {
      const disconnectSpy = jest.spyOn(service, '$disconnect').mockResolvedValue(undefined);
      
      await service.onModuleDestroy();
      
      expect(disconnectSpy).toHaveBeenCalled();
      
      disconnectSpy.mockRestore();
    });
  });

  describe('işlem kayıtları', () => {
    const dosya = path.join(os.tmpdir(), `prisma-islem-${process.pid}.db`);
    const ac = async () => {
      const eski = process.env.DATABASE_URL;
      process.env.DATABASE_URL = `file:${dosya}`;
      const baglanti = new PrismaService();
      jest.spyOn((baglanti as any).logger, 'log').mockImplementation();
      jest.spyOn((baglanti as any).logger, 'error').mockImplementation();
      await baglanti.onModuleInit();
      process.env.DATABASE_URL = eski;
      return baglanti;
    };
    let db: PrismaService;
    const ayse = { userId: 'u1', userName: 'Ayşe Yılmaz', ip: '10.0.0.5' };
    const son = () => db.auditLog.findFirstOrThrow({ orderBy: { sequence: 'desc' } });
    const dogrula = () => new LogCheckService(db, {} as any).kontrolEt();

    beforeAll(async () => {
      fs.rmSync(dosya, { force: true });
      db = await ac();
      await db.$executeRawUnsafe(`CREATE TABLE audit_log (id TEXT PRIMARY KEY, sequence INTEGER UNIQUE, date DATETIME, user TEXT, userId TEXT, action TEXT, kind TEXT, details TEXT,
        targetType TEXT, targetId TEXT, auditId TEXT, changeData TEXT, ipAddress TEXT, requestId TEXT, device TEXT, moduller TEXT, previousHash TEXT, hash TEXT)`);
      await db.$executeRawUnsafe(`CREATE TABLE log_check (id TEXT PRIMARY KEY, date DATETIME, startedBy TEXT, totalChecked INTEGER, brokenCount INTEGER, brokenSequence INTEGER, brokenDate DATETIME, missingTail BOOLEAN, lastSequence INTEGER, lastHash TEXT, seal TEXT)`);
      await db.$executeRawUnsafe(`CREATE TABLE job_title (id TEXT PRIMARY KEY, name TEXT, module TEXT, cadre INTEGER, unitId TEXT, isActive BOOLEAN, createdAt DATETIME, updatedAt DATETIME)`);
      await db.$executeRawUnsafe(`CREATE TABLE senaryo (senaryo_kodu TEXT PRIMARY KEY, ad TEXT, iptalArtisi REAL, gecikmeArtisi REAL, teslimatArtisi REAL, likiditeDususu REAL, created_at DATETIME)`);
    });
    afterAll(async () => {
      await db.$disconnect();
      fs.rmSync(dosya, { force: true });
    });

    const yaz = (tx: any, name = 'Uzman') => tx.jobTitle.create({ data: { name, module: 'audit' } });

    it('çok adımlı işlem kilitlenmez ve kayıtlar onaydan sonra zincire yazılır', async () => {
      await db.$transaction(async tx => { await yaz(tx); await yaz(tx); });
      const kayitlar = await db.auditLog.findMany({ orderBy: { sequence: 'asc' } });
      expect(kayitlar.map(k => k.sequence)).toEqual([1, 2]);
      expect(kayitlar[1].previousHash).toBe(kayitlar[0].hash);
    });

    it('tek satırlık işlemde de kayıt onaydan sonra yazılır', async () => {
      await db.$transaction(tx => yaz(tx, 'Tek'));
      expect((await son()).details).toBe('Ünvan eklendi (Tek).');
    });

    it('dizi biçimindeki işlem de kaydedilir', async () => {
      await db.$transaction([yaz(db, 'Dizi 1'), yaz(db, 'Dizi 2')]);
      const detaylar = (await db.auditLog.findMany()).map(k => k.details);
      expect(detaylar).toEqual(expect.arrayContaining(['Ünvan eklendi (Dizi 1).', 'Ünvan eklendi (Dizi 2).']));
    });

    it('verilen değişiklik verisindeki kişisel bilgiler gizlenir', async () => {
      await db.auditLog.create({ data: { user: 'x', action: 'Personel Güncellendi', details: '', targetType: 'Staff', changeData: { title: 'Uzman', phoneNumber: '0555', email: undefined } as any } });
      expect(JSON.parse((await son()).changeData!)).toEqual({ title: 'Uzman', phoneNumber: '***' });
    });

    it('geri alınan işlemin kaydı yazılmaz', async () => {
      const once = await db.auditLog.count();
      await expect(db.$transaction(async tx => { await yaz(tx); throw new Error('vazgeç'); })).rejects.toThrow('vazgeç');
      expect(await db.auditLog.count()).toBe(once);
    });

    it('güncellemede yapan kişi, IP, önceki ve yeni değer yazılır', async () => {
      const { id } = await yaz(db);
      await baglamla(ayse, async () => await db.jobTitle.update({ where: { id }, data: { name: 'Müfettiş' } }));
      const k = await son();
      expect(k).toMatchObject({ user: 'Ayşe Yılmaz', userId: 'u1', ipAddress: '10.0.0.5', kind: 'update', targetId: id, details: 'Ünvan güncellendi (Müfettiş).' });
      expect(JSON.parse(k.changeData!)).toEqual({ name: { old: 'Uzman', new: 'Müfettiş' } });
    });

    it('çok adımlı işlemin içindeki güncellemede de önceki değer okunur', async () => {
      await baglamla(ayse, async () => await db.$transaction(async tx => {
        const { id } = await yaz(tx, 'Bir');
        await tx.jobTitle.update({ where: { id }, data: { name: 'İki' } });
      }));
      expect(JSON.parse((await son()).changeData!)).toEqual({ name: { old: 'Bir', new: 'İki' } });
    });

    it('silinen kaydın içeriği yazılır, hiçbir şey değiştirmeyen kayıt yazılmaz', async () => {
      const { id } = await yaz(db, 'Silinecek');
      const once = await db.auditLog.count();
      await db.jobTitle.update({ where: { id }, data: { name: 'Silinecek' } });
      await db.jobTitle.updateMany({ where: { id: 'yok' }, data: { name: 'x' } });
      expect(await db.auditLog.count()).toBe(once);
      await db.jobTitle.delete({ where: { id } });
      expect(await son()).toMatchObject({ kind: 'delete', user: 'Sistem', details: 'Ünvan silindi (Silinecek).' });
      expect(JSON.parse((await son()).changeData!)).toMatchObject({ name: 'Silinecek' });
    });

    it('tek kayda yazılan updateMany değişen alanlarıyla kaydedilir', async () => {
      const { id } = await yaz(db, 'Uzman Yardımcısı');
      await db.jobTitle.updateMany({ where: { id }, data: { name: 'Kıdemli Uzman' } });
      const kayit = await son();
      expect(kayit).toMatchObject({ action: 'GÜNCELLEME', details: 'Ünvan güncellendi (Uzman Yardımcısı).', targetId: id });
      expect(JSON.parse(kayit.changeData!)).toEqual({ name: { old: 'Uzman Yardımcısı', new: 'Kıdemli Uzman' } });
    });

    it('kimlik alanının adı id olmayan kayıtta da hedef yazılır, tek kayda updateMany toplu sayılmaz', async () => {
      const { senaryo_kodu } = await db.senaryo.create({ data: { ad: 'Kriz' } });
      expect(await son()).toMatchObject({ kind: 'create', targetType: 'Senaryo', targetId: senaryo_kodu });
      await db.senaryo.updateMany({ where: { senaryo_kodu }, data: { iptalArtisi: 20 } });
      expect(await son()).toMatchObject({ action: 'GÜNCELLEME', targetType: 'Senaryo', targetId: senaryo_kodu });
      await db.senaryo.create({ data: { ad: 'Kriz 2' } });
      await db.senaryo.updateMany({ where: { senaryo_kodu: { not: 'yok' } }, data: { iptalArtisi: 30 } });
      expect(await son()).toMatchObject({ targetType: 'Senaryo', targetId: null });
    });

    it('istek içinde değişiklik ile işlemin adı tek kayıtta birleşir, ilgisiz kayıtlar sırasıyla kalır', async () => {
      const once = await db.auditLog.count();
      const kayitlar = new BekleyenKayitlar();
      let id = '';
      await baglamla({ ...ayse, kayitlar }, async () => {
        ({ id } = await yaz(db, 'Şef'));
        await db.$transaction(async (tx: any) => { await tx.jobTitle.updateMany({ where: { id }, data: { name: 'Müdür' } }); });
        await db.auditLog.create({ data: { user: '', action: 'Ünvan onaylandı', details: 'Not: uygun', targetType: 'JobTitle', targetId: id } });
        await db.auditLog.create({ data: { user: '', action: 'VIEW', details: 'Görüntülendi', targetType: 'JobTitle', targetId: 'baska' } });
      });
      expect(await db.auditLog.count()).toBe(once);
      await baglamla(ayse, () => db.kayitlariYaz(kayitlar.kapat()));
      const yeni = await db.auditLog.findMany({ orderBy: { sequence: 'desc' }, take: 3 });
      expect(await db.auditLog.count()).toBe(once + 3);
      expect(yeni.map(k => k.action)).toEqual(['VIEW', 'Ünvan onaylandı', 'YENİ KAYIT']);
      expect(yeni[1]).toMatchObject({ user: 'Ayşe Yılmaz', details: 'Not: uygun' });
      expect(JSON.parse(yeni[1].changeData!)).toEqual({ name: { old: 'Şef', new: 'Müdür' } });
      await db.auditLog.create({ data: { user: 'x', action: 'x', details: '', targetType: 'JobTitle' } });
      expect((await dogrula()).brokenCount).toBe(0);
    });

    it('kaydı yazan kod kullanıcıyı ve IP adresini belirleyemez', async () => {
      await baglamla(ayse, async () => await db.auditLog.create({ data: { user: 'Başkası', ipAddress: '1.1.1.1', action: 'x', details: '', targetType: 'Finding' } }));
      expect(await son()).toMatchObject({ user: 'Ayşe Yılmaz', ipAddress: '10.0.0.5' });
    });

    it('oturumsuz etik bildiriminde IP yazılmaz, giriş denemesinde yazılır', async () => {
      await baglamla({ ip: '10.0.0.9' }, async () => await db.auditLog.create({ data: { user: 'ANONYMOUS', action: 'ETHICS_SUBMITTED', details: '', targetType: 'ETHICS' } }));
      expect(await son()).toMatchObject({ user: 'Bildirim sahibi', ipAddress: null });
      await baglamla({ ip: '10.0.0.9' }, async () => await db.auditLog.create({ data: { user: 'Ayşe', action: 'Sisteme Giriş', details: '', targetType: 'Auth' } }));
      expect(await son()).toMatchObject({ user: 'Ayşe', kind: 'login', ipAddress: '10.0.0.9' });
    });

    it('zamanlanmış görevin adı yazılır', async () => {
      class Gorev { @ZamanlanmisGorev('0 0 1 1 *', 'Termin takibi') calis() { return yaz(db); } }
      await new Gorev().calis();
      expect((await son()).user).toBe('Zamanlanmış görev: Termin takibi');
      await baglamla(ayse, async () => await new Gorev().calis());
      expect((await son()).user).toBe('Ayşe Yılmaz');
    });

    it('kayıtlar değiştirilemez ve silinemez', async () => {
      const { id } = await son();
      await expect(db.auditLog.update({ where: { id }, data: { hash: 'x' } })).rejects.toThrow('değiştirilemez');
      await expect(db.auditLog.deleteMany()).rejects.toThrow('değiştirilemez');
    });

    it('iki sunucu aynı anda yazdığında zincir tek ve sağlam kalır', async () => {
      const ikinci = await ac();
      const kayit = (user: string) => ({ data: { user, action: 'x', details: '', targetType: 'System' } });
      await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? db : ikinci).auditLog.create(kayit(`k${i}`))));
      await ikinci.$disconnect();
      expect(await dogrula()).toMatchObject({ valid: true, totalChecked: await db.auditLog.count() });
    });

    it.each([
      ['içerik değişirse', `UPDATE audit_log SET details = 'başka' WHERE sequence = 3`],
      ['tarih değişirse', `UPDATE audit_log SET date = '2020-01-01T00:00:00.000Z' WHERE sequence = 3`],
      ['kayıt silinirse', `DELETE FROM audit_log WHERE sequence = 3`],
    ])('%s doğrulama kopan yeri gösterir', async (_ad, sql) => {
      const yedek = fs.readFileSync(dosya);
      await db.$executeRawUnsafe(sql);
      const sonuc = await dogrula();
      expect(sonuc.valid).toBe(false);
      expect([3, 4]).toContain(sonuc.brokenAt!.sequence);
      await db.$disconnect();
      fs.writeFileSync(dosya, yedek);
      await db.$connect();
      expect((await dogrula()).valid).toBe(true);
    });
  });
});
