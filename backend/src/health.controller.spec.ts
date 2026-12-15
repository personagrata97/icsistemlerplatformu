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
});
