import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationService } from './organization.service';
import { PrismaService } from '../common/prisma.service';

describe('OrganizationService', () => {
  let service: OrganizationService;

  const mockPrismaService = {
    orgUnit: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    jobTitle: {
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<OrganizationService>(OrganizationService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getTree', () => {
    it('should build hierarchical tree from flat orgUnits', async () => {
      const flatUnits = [
        { id: '1', name: 'Genel Müdürlük', parentId: null, type: 'Genel Müdürlük', level: 1 },
        { id: '2', name: 'Teftiş Kurulu Müdürlüğü', parentId: '1', type: 'Müdürlük', level: 2 },
        { id: '3', name: 'İç Kontrol Müdürlüğü', parentId: '1', type: 'Müdürlük', level: 2 },
        { id: '4', name: 'Bilgi Sistemleri Denetimi', parentId: '2', type: 'Servis', level: 3 },
      ];
      mockPrismaService.orgUnit.findMany.mockResolvedValue(flatUnits);

      const tree = await service.getTree();

      expect(tree).toHaveLength(1);
      expect(tree[0].name).toBe('Genel Müdürlük');
      expect(tree[0].children).toHaveLength(2);
      expect(tree[0].children[0].name).toBe('Teftiş Kurulu Müdürlüğü');
      expect(tree[0].children[0].children).toHaveLength(1);
      expect(tree[0].children[0].children[0].name).toBe('Bilgi Sistemleri Denetimi');
    });

    it('should handle multi-root hierarchies', async () => {
      const flatUnits = [
        { id: '1', name: 'Root A', parentId: null, level: 1 },
        { id: '2', name: 'Root B', parentId: null, level: 1 },
      ];
      mockPrismaService.orgUnit.findMany.mockResolvedValue(flatUnits);

      const tree = await service.getTree();
      expect(tree).toHaveLength(2);
    });
  });

  describe('createNode', () => {
    it('should create orgUnit with computed child level', async () => {
      mockPrismaService.orgUnit.findUnique.mockResolvedValue({ id: 'parent-1', level: 1 });
      mockPrismaService.orgUnit.create.mockResolvedValue({
        id: 'new-id',
        code: 'TKM',
        name: 'Teftiş Kurulu Müdürlüğü',
        level: 2,
        isActive: true,
      });

      const result = await service.createNode({
        code: 'TKM',
        name: 'Teftiş Kurulu Müdürlüğü',
        parentId: 'parent-1',
        sortOrder: '5',
      });

      expect(mockPrismaService.orgUnit.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          code: 'TKM',
          name: 'Teftiş Kurulu Müdürlüğü',
          level: 2,
          sortOrder: 5,
          isActive: true,
        }),
      });
      expect(result.id).toBe('new-id');
    });

    it('should handle missing optional fields with safe defaults', async () => {
      mockPrismaService.orgUnit.create.mockResolvedValue({ id: 'id', name: 'N', isActive: true });
      await service.createNode({ name: 'N' });
      expect(mockPrismaService.orgUnit.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: 'N',
          type: 'Müdürlük',
          parentId: null,
          level: 1,
          sortOrder: 0,
          isActive: true,
        }),
      });
    });
  });

  describe('updateNode', () => {
    it('should update orgUnit and handle partial fields', async () => {
      mockPrismaService.orgUnit.update.mockResolvedValue({ id: '1', name: 'Updated', isActive: false });

      await service.updateNode('1', { name: 'Updated', isActive: false });

      expect(mockPrismaService.orgUnit.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: expect.objectContaining({
          name: 'Updated',
          isActive: false,
        }),
      });
    });
  });

  describe('deleteNode', () => {
    it('should soft-deactivate orgUnit by setting isActive false', async () => {
      mockPrismaService.orgUnit.update.mockResolvedValue({ id: 'delete-me', isActive: false });

      await service.deleteNode('delete-me');

      expect(mockPrismaService.orgUnit.update).toHaveBeenCalledWith({
        where: { id: 'delete-me' },
        data: { isActive: false },
      });
    });
  });
});
