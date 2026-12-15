import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { parsePaginationParams, buildPaginatedResponse } from '../common/pagination.util';

const ALLOWED_CONTRACT_SORT_FIELDS = new Set(['created_at', 'toplam_tutar', 'durum', 'teslim_tarihi_planlanan', 'teslim_tarihi_gerceklesen', 'baslangic_tarihi', 'vade']);

const SAFE_MUSTERI_SELECT = {
    musteri_id: true,
    ad_soyad: true,
    segment: true,
    bolge: true,
    sube: true,
    musteriTuru: true,
};

@Controller('contracts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ContractController {
    constructor(private prisma: PrismaService) { }

    /**
     * GET /contracts?durum=TAKIPTE
     * Sözleşmeleri listele (drill-down için)
     */
    @Get()
    @RequirePermissions({ module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' }, { module: 'SANCTION', action: 'VIEW' })
    async getContracts(
        @Query('durum') durum?: string,
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
    ) {
        const { page: p, pageSize: ps, skip, take } = parsePaginationParams({
            page: page ? parseInt(page) : undefined,
            pageSize: pageSize ? parseInt(pageSize) : undefined,
            sortBy,
            sortDir,
        });

        const where: any = {};
        if (durum) where.durum = durum;

        const safeSortBy = sortBy && ALLOWED_CONTRACT_SORT_FIELDS.has(sortBy) ? sortBy : undefined;
        const safeSortDir = sortDir === 'asc' ? 'asc' : 'desc';
        const total = await this.prisma.sozlesme.count({ where });
        const items = await this.prisma.sozlesme.findMany({
            where,
            include: {
                musteri: { select: SAFE_MUSTERI_SELECT },
                odeme_hareketleri: {
                    orderBy: { tarih: 'desc' },
                    take: 5,
                },
            },
            orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { created_at: 'desc' },
            skip,
            take,
        });

        return buildPaginatedResponse(items, total, p, ps);
    }

    /**
     * GET /contracts/npl
     * NPL (Takipte) olan sözleşmeleri döndürür
     */
    @Get('npl')
    @RequirePermissions({ module: 'RISK', action: 'VIEW' }, { module: 'AUDIT', action: 'VIEW' })
    async getNplContracts() {
        return this.prisma.sozlesme.findMany({
            where: {
                odeme_hareketleri: {
                    some: {
                        gecikme_gun: {
                            gt: 90
                        }
                    }
                }
            },
            include: {
                musteri: { select: SAFE_MUSTERI_SELECT },
                odeme_hareketleri: {
                    orderBy: { tarih: 'desc' },
                    take: 3,
                },
            },
            take: 500,
        });
    }
}

