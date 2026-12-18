import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './common/prisma.service';
import { Public } from './auth/decorators/public.decorator';
import { computeAuditLogHash } from './common/audit-log-chain.util';

@Controller('health')
@Public()
export class HealthController {
    constructor(private readonly prisma: PrismaService) {}

    @Get()
    async check() {
        const startTime = Date.now();
        let dbStatus = 'up';

        try {
            await this.prisma.$queryRaw`SELECT 1`;
        } catch {
            dbStatus = 'down';
        }

        return {
            status: dbStatus === 'up' ? 'ok' : 'degraded',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            responseTimeMs: Date.now() - startTime,
            services: {
                database: dbStatus,
                smtp: process.env.SMTP_HOST ? 'configured' : 'not_configured',
                auditron: process.env.AUDITRON_ENABLED === 'true' ? 'enabled' : 'disabled',
            },
            version: process.env.npm_package_version || '1.0.0',
        };
    }

    @Get('ready')
    async readiness() {
        const startTime = Date.now();
        let dbUp = false;
        try {
            await this.prisma.$queryRaw`SELECT 1`;
            dbUp = true;
        } catch {
            dbUp = false;
        }

        let wormChainValid = true;
        let checkedEntries = 0;
        if (dbUp && typeof this.prisma.auditLog?.findMany === 'function') {
            try {
                const hashedLogs = await this.prisma.auditLog.findMany({
                    where: { hash: { notIn: ['', '0'] } },
                    orderBy: { id: 'desc' },
                    take: 25,
                    select: {
                        id: true,
                        user: true,
                        action: true,
                        details: true,
                        targetType: true,
                        targetId: true,
                        auditId: true,
                        changeData: true,
                        ipAddress: true,
                        previousHash: true,
                        hash: true,
                    },
                });
                const chronological = [...hashedLogs].reverse();
                for (let i = 0; i < chronological.length; i++) {
                    const row = chronological[i];
                    if (!row.hash || row.hash === '0') continue;
                    if (i > 0 && row.previousHash && row.previousHash !== chronological[i - 1].hash) {
                        wormChainValid = false;
                        break;
                    }
                    const expected = computeAuditLogHash(row.previousHash || '0', row);
                    if (expected !== row.hash) {
                        wormChainValid = false;
                        break;
                    }
                    checkedEntries++;
                }
            } catch {
                wormChainValid = false;
            }
        }

        const memoryRssMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
        const isReady = dbUp && wormChainValid;

        return {
            status: isReady ? 'ready' : 'degraded',
            timestamp: new Date().toISOString(),
            responseTimeMs: Date.now() - startTime,
            checks: {
                database: dbUp ? 'up' : 'down',
                wormAuditChain: wormChainValid ? 'verified' : 'integrity_error',
                wormCheckedEntries: checkedEntries,
                memoryRssMb,
                uptimeSeconds: Math.round(process.uptime()),
            },
        };
    }
}
