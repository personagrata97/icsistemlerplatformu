import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './common/prisma.service';
import { Public } from './auth/decorators/public.decorator';

/** Oturumsuz erişilir; bu yüzden yapılandırma, sürüm ya da kayıt bilgisi vermez. */
@Controller('health')
@Public()
export class HealthController {
    constructor(private readonly prisma: PrismaService) { }

    @Get()
    check() {
        return { durum: 'çalışıyor' };
    }

    @Get('ready')
    async readiness() {
        try {
            await this.prisma.$queryRaw`SELECT 1`;
        } catch {
            throw new ServiceUnavailableException('Veritabanına ulaşılamıyor.');
        }
        return { durum: 'hazır' };
    }
}
