import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { PrismaService } from './prisma.service';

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
    let db: PrismaService;

    beforeAll(async () => {
      const eski = process.env.DATABASE_URL;
      process.env.DATABASE_URL = `file:${dosya}`;
      db = new PrismaService();
      jest.spyOn((db as any).logger, 'log').mockImplementation();
      await db.onModuleInit();
      process.env.DATABASE_URL = eski;
      await db.$executeRawUnsafe(`CREATE TABLE audit_log (id TEXT PRIMARY KEY, date DATETIME DEFAULT CURRENT_TIMESTAMP, user TEXT, action TEXT, details TEXT,
        targetType TEXT, targetId TEXT, auditId TEXT, changeData TEXT, ipAddress TEXT, previousHash TEXT, hash TEXT)`);
      await db.$executeRawUnsafe(`CREATE TABLE job_title (id TEXT PRIMARY KEY, name TEXT, module TEXT, cadre INTEGER, unitId TEXT, isActive BOOLEAN, createdAt DATETIME, updatedAt DATETIME)`);
    });
    afterAll(async () => {
      await db.$disconnect();
      fs.rmSync(dosya, { force: true });
    });

    const yaz = (tx: any) => tx.jobTitle.create({ data: { name: 'Uzman', module: 'audit' } });

    it('çok adımlı işlem kilitlenmez ve kayıtlar onaydan sonra zincire yazılır', async () => {
      await db.$transaction(async tx => { await yaz(tx); await yaz(tx); });
      const kayitlar = await db.auditLog.findMany();
      expect(kayitlar).toHaveLength(2);
      expect(kayitlar.some(k => k.previousHash === kayitlar.find(x => x.previousHash === '0')?.hash)).toBe(true);
    });

    it('geri alınan işlemin kaydı yazılmaz', async () => {
      const once = await db.auditLog.count();
      await expect(db.$transaction(async tx => { await yaz(tx); throw new Error('vazgeç'); })).rejects.toThrow('vazgeç');
      expect(await db.auditLog.count()).toBe(once);
    });
  });
});
