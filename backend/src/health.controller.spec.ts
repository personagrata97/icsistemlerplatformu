import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';

describe('HealthController', () => {
    it('oturumsuz yanıt yalnızca durumu içerir', () => {
        expect(new HealthController({} as any).check()).toEqual({ durum: 'çalışıyor' });
    });

    it('veritabanı yanıt veriyorsa hazırdır, vermiyorsa 503 döner', async () => {
        await expect(new HealthController({ $queryRaw: jest.fn().mockResolvedValue([1]) } as any).readiness()).resolves.toEqual({ durum: 'hazır' });
        await expect(new HealthController({ $queryRaw: jest.fn().mockRejectedValue(new Error('yok')) } as any).readiness())
            .rejects.toBeInstanceOf(ServiceUnavailableException);
    });
});
