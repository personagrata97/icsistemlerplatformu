import { HealthController } from './health.controller';

describe('HealthController', () => {
    it('should return ok status when database query succeeds', async () => {
        const mockPrisma: any = {
            $queryRaw: jest.fn().mockResolvedValue([{ '1': 1 }]),
        };
        const controller = new HealthController(mockPrisma);
        const res = await controller.check();

        expect(res.status).toBe('ok');
        expect(res.services.database).toBe('up');
        expect(typeof res.uptime).toBe('number');
    });

    it('should return degraded status when database query fails', async () => {
        const mockPrisma: any = {
            $queryRaw: jest.fn().mockRejectedValue(new Error('DB connection lost')),
        };
        const controller = new HealthController(mockPrisma);
        const res = await controller.check();

        expect(res.status).toBe('degraded');
        expect(res.services.database).toBe('down');
    });

    it('should return ready status on /health/ready when DB and WORM chain are valid', async () => {
        const { computeAuditLogHash } = require('./common/audit-log-chain.util');
        const logEntry = {
            id: '1',
            user: 'SYSTEM',
            action: 'TEST',
            details: 'ok',
            targetType: 'Auth',
            targetId: 'u1',
            auditId: null,
            changeData: null,
            ipAddress: null,
            previousHash: '0',
        };
        const hash = computeAuditLogHash('0', logEntry);
        const mockPrisma: any = {
            $queryRaw: jest.fn().mockResolvedValue([{ '1': 1 }]),
            auditLog: {
                findMany: jest.fn().mockResolvedValue([
                    {
                        ...logEntry,
                        hash,
                    },
                ]),
            },
        };
        const controller = new HealthController(mockPrisma);
        const res = await controller.readiness();

        expect(res.status).toBe('ready');
        expect(res.checks.database).toBe('up');
        expect(res.checks.wormAuditChain).toBe('verified');
        expect(res.checks.wormCheckedEntries).toBe(1);
    });
});
