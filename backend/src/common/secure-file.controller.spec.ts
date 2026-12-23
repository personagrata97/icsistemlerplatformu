import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { Test, TestingModule } from '@nestjs/testing';
import { SecureFileController } from './secure-file.controller';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../audit/audit-log.service';
import { NotFoundException, ForbiddenException, StreamableFile } from '@nestjs/common';
import * as fs from 'fs';
import { Response } from 'express';

jest.mock('fs');

describe('SecureFileController', () => {
  let controller: SecureFileController;
  const prisma = {
    audit: { count: jest.fn() }, finding: { count: jest.fn() }, evidence: { findFirst: jest.fn() },
    ethicsReport: { count: jest.fn() }, independenceDeclaration: { count: jest.fn() },
  };

  const mockResponse = {
    set: jest.fn().mockReturnThis(),
  } as unknown as Response;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SecureFileController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: AuditLogService, useValue: { createLog: jest.fn() } },
      ],
    }).compile();

    controller = module.get<SecureFileController>(SecureFileController);
    jest.clearAllMocks();
    (fs.createReadStream as jest.Mock).mockReturnValue('stream');
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('kayıt bazlı dosya erişimi', () => {
    const istek = (rol: string) => ({ user: rolKullanicisi(rol, { id: 'u1' }) });
    beforeEach(() => (fs.existsSync as jest.Mock).mockReturnValue(true));

    it('etik ekini kurul üyesine doğrudan, inceleyiciye yalnızca atandığı bildirimde verir', async () => {
      await expect(controller.getEthicsFileAuthenticated('e.pdf', mockResponse, istek(ROL.ETIK_KURULU))).resolves.toBeInstanceOf(StreamableFile);
      expect(mockResponse.set).toHaveBeenCalledWith({ 'Content-Type': 'application/pdf' });
      prisma.ethicsReport.count.mockResolvedValue(0);
      await expect(controller.getEthicsFileAuthenticated('e.pdf', mockResponse, istek(ROL.MUFETTIS))).rejects.toThrow(ForbiddenException);
      prisma.ethicsReport.count.mockResolvedValue(1);
      await expect(controller.getEthicsFileAuthenticated('e.pdf', mockResponse, istek(ROL.MUFETTIS))).resolves.toBeInstanceOf(StreamableFile);
    });

    it('çalışma kâğıdını ve denetim dosyasını yalnızca denetimi görebilene verir', async () => {
      prisma.audit.count.mockResolvedValue(0);
      await expect(controller.getWorkpaperFile('a1', 'f1.png', mockResponse, istek(ROL.MUFETTIS))).rejects.toThrow(ForbiddenException);
      await expect(controller.getAuditReportFile('a1', 'f1.docx', mockResponse, istek(ROL.MUFETTIS))).rejects.toThrow(ForbiddenException);
      prisma.audit.count.mockResolvedValue(1);
      await expect(controller.getWorkpaperFile('a1', 'f1.png', mockResponse, istek(ROL.MUFETTIS))).resolves.toBeInstanceOf(StreamableFile);
      expect(mockResponse.set).toHaveBeenCalledWith({ 'Content-Type': 'image/png' });
    });

    it('bulgu kanıtını yalnızca bulguyu görebilene verir', async () => {
      prisma.evidence.findFirst.mockResolvedValue({ kaynakTuru: 'BULGU', kaynakId: 'b1' });
      prisma.finding.count.mockResolvedValue(0);
      await expect(controller.getEvidenceFile('k.jpg', mockResponse, istek(ROL.MUFETTIS))).rejects.toThrow(ForbiddenException);
      prisma.finding.count.mockResolvedValue(1);
      await expect(controller.getEvidenceFile('k.jpg', mockResponse, istek(ROL.MUFETTIS))).resolves.toBeInstanceOf(StreamableFile);
    });

    it('beyan dosyasını sahibine ve inceleyen müdüre verir', async () => {
      prisma.independenceDeclaration.count.mockResolvedValue(0);
      await expect(controller.getIndependenceFile('b.pdf', mockResponse, istek(ROL.MUFETTIS))).rejects.toThrow(ForbiddenException);
      await expect(controller.getIndependenceFile('b.pdf', mockResponse, istek(ROL.TEFTIS_MUDURU))).resolves.toBeInstanceOf(StreamableFile);
    });
  });

  describe('serveFile Logic', () => {
    const ethicsUser = { user: rolKullanicisi(ROL.ETIK_KURULU) };

    it('should throw NotFoundException if file does not exist', async () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      await expect(controller.getEthicsFileAuthenticated('missing.pdf', mockResponse, ethicsUser))
        .rejects.toThrow(NotFoundException);
    });

    it('should sanitize filename to prevent directory traversal', async () => {
        (fs.existsSync as jest.Mock).mockImplementation((path) => {
            // Check if directory traversal was removed
            if (path.includes('..')) return false;
            return true;
        });

        const result = await controller.getEthicsFileAuthenticated('../../../etc/passwd', mockResponse, ethicsUser);
        expect(result).toBeInstanceOf(StreamableFile);
    });

    it('should set octet-stream for unknown extensions', async () => {
        (fs.existsSync as jest.Mock).mockReturnValue(true);
        await controller.getEthicsFileAuthenticated('test.xyz', mockResponse, ethicsUser);
        expect(mockResponse.set).toHaveBeenCalledWith({ 'Content-Type': 'application/octet-stream' });
    });
  });
});
